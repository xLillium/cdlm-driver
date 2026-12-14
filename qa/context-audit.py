"""Replay the released drive evidence. No conversation or network access required
after installing tiktoken and caching its o200k_base vocabulary.
"""
import json
import re
import subprocess
from collections import Counter
from pathlib import Path

import tiktoken

root = Path(__file__).resolve().parents[1]
enc = tiktoken.get_encoding('o200k_base')


def tokens(text):
    return len(enc.encode_ordinary(text))


def key(row):
    return row['renderer'], tuple(row['resolution']), row['quality'], row['budgetMs']


def scale(rows):
    if any('scaleCounts' not in row for row in rows):
        return None
    return sum(count for row in rows for ratio, count in row['scaleCounts'].items() if float(ratio) < 1)


def facts(rows):
    return dict(runs=len(rows), frames=sum(r['frames'] for r in rows),
                late=sum(r['late'] for r in rows), worst=max(r['worst'] for r in rows),
                scaled=scale(rows), incomplete=sum(not r['completed'] for r in rows),
                collisions=sum(r['collisions'] for r in rows), errors=sum(r['errors'] for r in rows),
                warnings=sum(r['warnings'] for r in rows))


def decode(text):
    """Recover the facts from the same short text the reader sees."""
    result = []
    for line in text.splitlines()[1:]:
        m = re.fullmatch(r'(\S+) (\d+)×(\d+) (\w+) (\d+) runs? (\d+)/(\d+) over 16\.67ms '
                         r'worst ([\d.]+)ms scaled (\?|\d+) incomplete (\d+) collisions (\d+) errors (\d+) warnings (\d+)', line)
        assert m, line
        api, w, h, quality, n, late, frames, worst, scaled, missing, hits, errors, warnings = m.groups()
        result.append(dict(renderer=api, resolution=[int(w), int(h)], quality=quality, runs=int(n),
                           frames=int(frames), late=int(late), worst=float(worst), budgetMs=1000 / 60,
                           scaled=None if scaled == '?' else int(scaled), incomplete=int(missing),
                           collisions=int(hits), errors=int(errors), warnings=int(warnings)))
    return result


def main():
    # Fixed evaluation set. No test depends on a later release.
    paths = sorted(p for p in (root / 'docs/releases').glob('v*/checks.json')
                   if (0, 2, 0) <= tuple(map(int, p.parent.name[1:].split('.'))) <= (0, 9, 0))
    assert len(paths) == 16
    command = ['node', 'qa/brief.mjs'] + [p.parent.name for p in paths]
    raw = subprocess.check_output(command, cwd=root).decode('utf-8')
    structured = json.loads(subprocess.check_output(command + ['--json'], cwd=root))
    plain = re.split(r'(?m)(?=^v[0-9])', raw.strip())[1:]
    assert len(paths) == len(structured) == len(plain)
    counts, totals, samples = Counter(), Counter(), []
    for path, brief, text in zip(paths, structured, plain):
        source = path.read_text(encoding='utf-8')
        data = json.loads(source)
        name = path.parent.name
        assert name == data['version'] == brief['version']
        assert data['runtime'].startswith(brief['runtime']) and data['unitTests'] == brief['tests']
        # Reconstruct the historical cohorts independently. The first two
        # archives have no controls. v0.8.0 labels multiple paths on one build.
        rows = data['driving']
        if name in ('v0.2.0', 'v0.2.1'):
            shipped = rows
        elif name == 'v0.8.0':
            shipped = [r for r in rows if r['variant'] == 'default']
        else:
            shipped = [r for r in rows if name in (r.get('version'), r.get('build'))]
        assert len(rows) - len(shipped) == brief['excluded']
        assert len(brief['groups']) == len(set(map(key, shipped)))
        counts['reports'] += 1
        counts['allRows'] += len(rows)
        counts['shippedRows'] += len(shipped)
        counts['reportsWithControls'] += len(rows) != len(shipped)
        decoded = decode(text)
        assert decoded == brief['groups']
        assert text.startswith(name + ' · ' + brief['runtime'] + ' · ' + str(data['unitTests']) + ' tests')
        for group in decoded:
            cohort = [r for r in shipped if key(r) == key(group)]
            expected = facts(cohort)
            assert all(group[field] == value for field, value in expected.items()), name
            assert group['budgetMs'] == 1000 / 60
            counts['groups'] += 1
            counts['exactFields'] += len(expected)
            counts['unknownScale'] += expected['scaled'] is None
            counts['reducedScale'] += bool(expected['scaled'])
            counts['withCollisions'] += expected['collisions'] > 0
            counts['withLateFrames'] += expected['late'] > 0
            # Ablations keep every other key intact. Count groups where the
            # reported frame numerator or denominator changes.
            for field, stripped in {
                'buildOrVariant': [r for r in rows if key(r) == key(group)],
                'renderer': [r for r in shipped if key(r)[1:] == key(group)[1:]],
                'resolution': [r for r in shipped if key(r)[0] == key(group)[0] and key(r)[2:] == key(group)[2:]],
            }.items():
                other = facts(stripped)
                counts[field + 'Wrong'] += other['frames'] != expected['frames'] or other['late'] != expected['late']
                counts[field + 'Flips'] += bool(other['late']) != bool(expected['late'])
        for r in shipped:
            if r['late']:
                counts['lateRuns'] += 1
                counts['avgFalsePass'] += r['avgFps'] >= 60
                counts['p95FalsePass'] += r['p95'] <= r['budgetMs']
                counts['p99FalsePass'] += r['p99'] <= r['budgetMs']
        # Compare actual source, minified source and the actual CLI text.
        def size(obj):
            return tokens(json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
        keys = set(brief['groups'][0]) | {'scaleCounts', 'completed', 'build', 'version', 'variant'}
        slim = [{k: v for k, v in r.items() if k in keys} for r in rows]
        row = dict(source=tokens(source), minified=size(data), drivesOnly=size(rows), selectedColumns=size(slim),
                   brief=tokens(text.strip()))
        totals.update(row)
        samples.append(dict(version=name, **row))
    result = dict(encoding='o200k_base', totals=totals, checks=counts, byRelease=samples)
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
