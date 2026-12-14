"""One command for two frozen WebGPU runs and one matched moving replay."""
import argparse
import json
import math
import os
from pathlib import Path
import re
from statistics import median
import subprocess
import sys
import time

import cv2 as cv
import numpy as np

tmp = Path('qa/tmp')
world = 'at335dusk at1466 at1490duskhood motte at1464rain at1464nightrain'.split()
car = 'at1466 at335dusk at1490duskhood at1466Quarter at335duskTyres at1464nightrain at1532nightraincockpit at1466cockpit'.split()
cabin = 'at1466cockpit at335duskcockpit at520raincockpit at1532nightraincockpit mottecockpit at1490duskcockpit'.split()


def check(ok, message):
    if not ok:
        raise ValueError(message)


def capture(folder, query, views, args):
    folder.mkdir(parents=True)
    env = dict(os.environ, QA_OUT=str(folder), QA_PARAM='' if query == 'default' else query,
               QA_FROZEN='1', QA_ROLL='1', QA_REFLECTIONS=str(int(args.rive or args.cabin)),
               QA_CABIN=str(int(args.cabin)), QA_SUBFRAMES=str(int(args.subframes)), QA_FRAMES='72')
    with (folder/'capture.log').open('w', encoding='utf8') as log:
        proc = subprocess.run(['node', 'qa/gpu.mjs', *views], env=env, stdout=log, stderr=subprocess.STDOUT)
    check(proc.returncode == 0, f"capture failed, see {folder/'capture.log'}")


def read(path):
    return json.loads(path.read_bytes())


def analyse(a, b, views, args):
    # Reject mismatches before computing deltas. Earlier archives lack the
    # protocol field, so report those comparisons as legacy evidence.
    records, protocols = {}, []
    for name in views:
        pair = [read(folder/(name+'.json')) for folder in (a, b)]
        ref, test = pair
        check(all(p['device'] == 'WebGPU' and p['size'] == [1920,1080,1] and p['samples'] == 4 for p in pair),
              f'{name} requires native 1080p WebGPU 4x MSAA')
        check('worldTime' in ref and 'worldTime' in test, f'{name} missing simulation timestamp')
        check(len(ref['pose']) == len(test['pose']) == 20 and
              np.allclose(ref['pose'], test['pose'], atol=1e-6, rtol=0) and
              abs(ref['worldTime']-test['worldTime']) < 1e-6, f'{name} camera or time mismatch')
        check(ref.get('protocol') == test.get('protocol') and ref.get('mirror') == test.get('mirror'),
              f'{name} capture protocol mismatch')
        protocol = ref.get('protocol')
        protocols.append(protocol)
        n = len(ref['results'])
        if protocol is not None:
            check(protocol == dict(frames=n, reflections=args.rive or args.cabin, cabin=args.cabin,
                                   subframes=args.subframes, motion=True), f'{name} check the requested capture mode')
        check(n == len(test['results']), f"{name} sample counts differ ({n} vs {len(test['results'])})")
        check(n >= 60 and
              all(math.isfinite(r['total']) and r['total'] > 0 for p in pair for r in p['results']),
              f'{name} missing or invalid timestamps')
        passes = sorted({key for p in pair for row in p['results'] for key in row})
        ms = {k: [median(row.get(k, 0) for row in p['results']) for p in pair] for k in passes}
        images = [cv.imread(str(folder/(name+'.png'))) for folder in (a,b)]
        check(all(im is not None and im.shape == (1080,1920,3) for im in images), f'{name} missing image')
        diff = cv.absdiff(*images).max(axis=2)
        records[name] = dict(samples=n, ms=ms, changed=int((diff >= 6).sum()), peak=int(diff.max()))
    check(all(p == protocols[0] for p in protocols), 'mixed capture protocols')
    check(len({r['samples'] for r in records.values()}) == 1, 'sample counts vary between views')
    for folder in (a,b):
        replay = read(folder/'motion.json')
        check(len(replay) == 84 and not any(x['hits'] for x in replay), f'{folder} motion or contact mismatch')
    tracker = [sys.executable, 'qa/light-motion.py', '--json'] + (['--rive'] if args.rive else []) + [a.name,b.name]
    job = subprocess.run(tracker, capture_output=True, text=True)
    if job.returncode:
        raise ValueError((job.stderr or job.stdout).strip().splitlines()[-1])
    motion = json.loads(job.stdout)
    summary = {k: [median(r['ms'][k][i] for r in records.values() if k in r['ms']) for i in [0,1]]
               for k in sorted({p for r in records.values() for p in r['ms']})}
    return dict(reference=a.name, candidate=b.name, protocol=protocols[0], frames=84,
                motion=motion, views=records, medians=summary)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reference')
    parser.add_argument('candidate')
    parser.add_argument('--capture', nargs=2, metavar=('QUERY_A','QUERY_B'),
                        help='Capture new folders with these query strings. Use default for normal play.')
    parser.add_argument('--subframes', action='store_true', help='Render every 120 Hz physics step')
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--rive', action='store_true', help='RIVE only, including unchanged chase background guard')
    modes.add_argument('--cabin', action='store_true', help='Cockpit camera and mirror captures')
    args = parser.parse_args()
    check(__debug__, 'run with Python checks enabled')
    check(all(re.fullmatch(r'[A-Za-z0-9_-]+', k) for k in [args.reference,args.candidate]), 'use simple run names')
    a, b = tmp/args.reference, tmp/args.candidate
    check(a.resolve() != b.resolve() and all(p.resolve().parent == tmp.resolve() for p in (a,b)), 'use separate runs in qa/tmp')
    views = cabin if args.cabin else car if args.rive else world
    start = time.monotonic()
    if args.capture:
        check(not a.exists() and not b.exists(), 'choose fresh run names to protect existing evidence')
        for folder,query in zip([a,b], args.capture):
            capture(folder, query, views, args)
    report = analyse(a,b,views,args)
    path = b/('vs-'+a.name+'.json')
    path.write_text(json.dumps(report,indent=2)+'\n', encoding='utf8')
    times = report['medians']
    def change(v):
        return abs(times[v][1]-times[v][0])
    top = sorted((k for k in times if k != 'total'), key=lambda k: (-change(k),k))[:3]
    samples = report['views'][views[0]]['samples']
    legacy = '' if report['protocol'] else ' (legacy, protocol unrecorded)'
    print(f'{a.name} -> {b.name} | WebGPU 1080p 4x | {len(views)}x{samples} + 84 motion{legacy}')
    print('GPU ms', ' '.join(f'{k} {times[k][0]:.3f}->{times[k][1]:.3f}' for k in ['total',*top]))
    print('Tracked jumps >12', ' '.join(k+' '+'->'.join(str(m[k]['above12'])+'%' for m in report['motion'])
          for k in ('day','nightRain')))
    print(f'{path} | {time.monotonic()-start:.1f}s')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(f'Pair rejected. {exc}')
