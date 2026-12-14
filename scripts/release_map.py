"""Publish the tested Lambert-93 map without touching the old survey or vehicle."""
from pathlib import Path
import gzip, hashlib, json, os, shutil, subprocess, time
ROOT=Path(__file__).resolve().parents[1]
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def publish():
    source=ROOT/'data/wide/release'
    dest=ROOT/'public/map'
    old=ROOT/'data/work/release'
    dest.mkdir(exist_ok=True,parents=True)
    old.mkdir(exist_ok=True,parents=True)
    essential='world.json ground.bin land.bin houses.bin roadwork.bin valley.bin railway.bin autoroute.bin autoroute.json'.split()
    if (source/'planting.bin.gz').exists():essential.extend(['planting.bin','enclosures.bin'])
    essential.extend(['meadow.bin','coppice.bin'])
    files=[source/(f+'.gz') for f in essential]
    # Catch a fresh Blender export paired with an older world before replacing
    # any runtime layers. This reads the same data as the default-URL check.
    subprocess.run(['node','qa/quarters.mjs','data/wide/release'],cwd=ROOT,check=True)
    manifest={}
    for p in files:
        assert p.is_file(),p
        raw=gzip.decompress(p.read_bytes())
        assert len(raw)>100
        if p.name=='world.json.gz':
            world=json.loads(raw)
            assert world['highwayScene'] and len(world['addresses'])>=2167
            assert len(world['buildings'])>=4500 and len(world['terraces']['solids'])>=125
            assert world['origin'][:2]==[504100,6694800]
        if p.name=='ground.bin.gz':
            assert len(raw)==3150*2200*4
        manifest[p.name]={'sha256':sha(p),'bytes':p.stat().st_size}
    # The small centre-only build is preserved for independent comparisons.
    prior=dest/'world.json.gz'
    if prior.is_file() and not json.loads(gzip.decompress(prior.read_bytes())).get('highwayScene'):
        for p in dest.glob('*.gz'):
            if not (old/p.name).exists():shutil.copy2(p,old/p.name)
    for p in sorted(files,key=lambda p:p.name=='world.json.gz'):
        q=dest/p.name
        if q.is_file() and sha(q)==manifest[q.name]['sha256']:continue
        tmp=dest/(p.name+'.publishing')
        shutil.copyfile(p,tmp)
        assert sha(tmp)==manifest[p.name]['sha256']
        # A dev server or indexer can hold a short read handle on Windows.
        # Keep the atomic swap, including publishing the registry last.
        for attempt in range(10):
            try:
                if os.name=='nt' and q.exists():
                    import ctypes
                    # ReplaceFileW supports an existing shared file and keeps
                    # the original access control list on the new layer.
                    if not ctypes.windll.kernel32.ReplaceFileW(str(q),str(tmp),None,0,None,None):
                        raise ctypes.WinError()
                else:os.replace(tmp,q)
                break
            except PermissionError:
                if attempt==9:raise
                time.sleep(min(.66,.035*2**attempt))
    from skyfield import main as bake_skylight
    from lamplight import main as bake_lamplight
    bake_skylight(manifest)
    bake_lamplight(manifest)
    (ROOT/'artifacts').mkdir(exist_ok=True)
    (ROOT/'artifacts/map-release.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
    print('Published',len(manifest),'layers /',sum(q['bytes'] for q in manifest.values()),'bytes')
if __name__=='__main__':publish()
