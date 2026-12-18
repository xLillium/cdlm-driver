"""Rebuild one or more measured sites in an existing wide survey.

    python scripts/build_quartier.py parvis --publish
    python scripts/build_quartier.py place_juillet pellet --views hotelVille passage
    python scripts/build_quartier.py --district bourg --survey --publish

All calculations run locally. A model edit never implies a redownload or
another LiDAR classification. Use --survey for road and ground changes.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter
import argparse, hashlib, json, os, shutil, subprocess, sys

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'blender_src'
WORK=ROOT/'data/wide'
CACHE=WORK/'quartier-build.json'
OUT=WORK/'release'
LOG=ROOT/'qa/tmp/build'
SITES={'cinema':['anglade','place_boyer','halles_boyer','boyer_ouest'],
       'mairie':['pellet','kiosque','place_juillet','fringale'],
       'gare':['landmark_gare','parvis'],
       'thiers':['office','thiers','brosse','brosse_coeur'],
       'anne':['anne','anne_flanks','anne_sud','anne_bout'],
       'saint_jean':['saint_jean','saint_jean_nord','precept_dunois'],
       'foulques':['foulques_nerra'],
       'heights':['avenue','autocar','residence','motte'],
       'lac':['lac','parc_lac'],'halles':['halles'],'fourchine':['fourchine']}
SITES['bourg']=SITES['cinema']+SITES['mairie']+SITES['gare']+SITES['thiers']+SITES['anne']+SITES['saint_jean']+SITES['foulques']
SITES['all']=SITES['bourg']+SITES['heights']+SITES['lac']+SITES['halles']+SITES['fourchine']

def sha(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,separators=(',',':')).encode()).hexdigest()

def fingerprints():
    sites=[json.loads(p.read_bytes()) for p in sorted(SRC.glob('quartier_*.json'))]
    def source(*names):
        return [hashlib.sha256((ROOT/'scripts'/(name+'.py')).read_bytes()).hexdigest() for name in names]
    # The town generator has to omit the same footprints as the renderer.
    buildings=sorted(i for site in sites for i in site['buildings'])
    clear=[p for site in sites for p in site['clear']]
    return {'town':sha([buildings,source('town','quartiers','roofmesh','shopfronts')]),
            'enclosures':sha([clear,source('quartiers','enclosures','riparian','douve')]),
            'meadows':sha([clear,source('quartiers','meadows','riparian','douve','habitat')]),
            'decor':sha([sites,source('decor','quartiers','stationnement','fourchine_parking','etang')]),
            'markings':sha(source('markings','fourchine_parking','etang'))}

def changes(old,new,force=False):
    dirty={key for key,v in new.items() if old.get(key)!=v or force}
    if 'enclosures' in dirty:dirty.update(('meadows','decor'))
    return dirty

def stamp():
    return {f.name:[f.stat().st_size,f.stat().st_mtime_ns] for f in OUT.glob('*.gz')}

def run(name,*cmd,**env):
    start=perf_counter()
    log=LOG/(name+'.log')
    with log.open('wb') as f:
        p=subprocess.run(cmd,cwd=ROOT,env={**os.environ,'LANGEAIS_EXTENT':'wide',
            'PYTHONUTF8':'1','OPENBLAS_NUM_THREADS':'1',**env},stdout=f,stderr=subprocess.STDOUT)
    if p.returncode:
        print(log.read_text(encoding='utf-8',errors='replace')[-1750:],flush=True)
        raise SystemExit(f'Failed {name}. See {log}')
    print(f'{name:24} {perf_counter()-start:6.1f} s',flush=True)

def step(name,*args):
    run('-'.join([name,*args]),sys.executable,'-u','scripts/'+name+'.py',*args)

def main():
    parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('models',nargs='*',help='Blender Python stems relative to blender_src')
    parser.add_argument('--district',choices=SITES)
    parser.add_argument('--survey',action='store_true',help='Rebuild network, ground, pavement and planting from cached GIS')
    parser.add_argument('--refresh',action='store_true',help='Force all layers affected by local building replacements')
    parser.add_argument('--paint',action='store_true',help='Reproject the marking layer')
    parser.add_argument('--publish',action='store_true',help='Update public/map only after local checks')
    parser.add_argument('--blender',default=os.getenv('BLENDER') or shutil.which('blender') or
                        str(Path.home()/'tools/blender/blender.exe'))
    parser.add_argument('--jobs',type=int,choices=[1,2,3,4],default=2)
    parser.add_argument('--views',nargs='+',help='Names in qa/centre.json or qa/plateau.json. Requires npm run dev')
    parser.add_argument('--webgl',action='store_true')
    ns=parser.parse_args()
    start=perf_counter()
    LOG.mkdir(exist_ok=True,parents=True)
    if not (WORK/'land.json').is_file():parser.error('Run the initial wide map build before editing its sites.')
    models=list(dict.fromkeys(ns.models+SITES.get(ns.district,[])))
    for m in models:
        if not m.isidentifier() or not (SRC/(m+'.py')).is_file():parser.error('Unknown model '+m)
    def bake(m):
        run(m,ns.blender,'--background','--factory-startup','--threads','4','--python-exit-code','1',
            '--python',str(SRC/(m+'.py')))
    old=json.loads(CACHE.read_bytes()) if CACHE.is_file() else {}
    if stamp()!=old.get('layers'):old={}
    if ns.survey:
        for name in ('network','land','alluvium','surfaces'):step(name)
        step('plateau_site','bourg')
        if set(models)&set(SITES['lac']):step('plateau_site','lac')
        if ns.district in ('heights','all') or set(models)&set(SITES['heights']):step('plateau_site')
    with ThreadPoolExecutor(max_workers=ns.jobs) as pool:
        list(pool.map(bake,models))
        new=fingerprints()
        dirty=changes(old.get('inputs',{}),new,ns.refresh or ns.survey)
        # No joint writes. Fences feed both the planting mask and the map
        # registry. Houses and paint can finish during those calculations.
        seeds=[]
        if 'enclosures' in dirty:seeds.append(pool.submit(step,'enclosures'))
        if ns.survey:seeds.append(pool.submit(step,'habitat','masks'))
        tail=[]
        if 'town' in dirty:tail.append(pool.submit(step,'town'))
        if 'markings' in dirty or ns.paint:tail.append(pool.submit(step,'markings'))
        for job in seeds:job.result()
        if ns.survey:
            step('canopy')
            step('meadows','soil')
            step('vistas')
        if 'meadows' in dirty:tail.append(pool.submit(step,'meadows','scatter'))
        if 'decor' in dirty:tail.append(pool.submit(step,'decor'))
        for job in tail:job.result()
    print('Reused',', '.join(sorted(set(new)-dirty)) or 'no site layers',flush=True)
    run('verify',sys.executable,'blender_src/landmarks_verify.py')
    for test in ('quarters','parking','centre'):run(test,'node','qa/'+test+'.mjs')
    stage='wide'
    if ns.publish:
        step('release_map')
        run('ordinary','node','qa/quarters.mjs','public/map')
        stage=''
    if ns.views:
        run('views','node','qa/transects.mjs',*ns.views,QA_OUT='qa/tmp/build/views',QA_W='1280',QA_H='800',
            QA_PARAM=stage+('&webgl' if ns.webgl else ''))
    CACHE.write_text(json.dumps({'inputs':new,'layers':stamp()},indent=2)+'\n',encoding='utf8')
    print(f'Completed {len(models)} models in {perf_counter()-start:.1f} s. Logs in {LOG}')

if __name__=='__main__':main()
