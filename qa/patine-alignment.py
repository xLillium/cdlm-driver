"""Compare the release GLBs themselves to the prior street export."""
from pathlib import Path
import json
import struct
import subprocess
import numpy as np
from scipy.spatial import cKDTree

ROOT=Path(__file__).resolve().parents[1]
ASSET='public/assets/landmark_gambetta.glb'

def prior(path):
    return subprocess.check_output(['git','show','v0.6.2:'+path],cwd=ROOT)

def streams(raw):
    size=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:size+20])
    def data(i):
        a=doc['accessors'][i];b=doc['bufferViews'][a['bufferView']]
        n={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
        typ={5126:np.float32,5123:np.uint16,5125:np.uint32}[a['componentType']]
        return np.frombuffer(raw,typ,count=a['count']*n,
            offset=28+size+b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
    for p in doc['meshes'][0]['primitives']:
        attrs=p['attributes']
        name=doc['materials'][p['material']]['name'].split(' | ')[-1]
        yield name,tuple(data(attrs[key]) for key in ('POSITION','NORMAL','TEXCOORD_0'))+(data(p['indices']).reshape(-1,3),)

def check():
    old=dict(streams(prior(ASSET)))
    new=dict(streams((ROOT/ASSET).read_bytes()))
    report={}
    for group in ('Logis','Veille'):
        for a,b in zip(old[group],new[group]):
            assert np.array_equal(a,b),group
        report[group]=len(old[group][-1])//2
    for path in ('blender_src/gambetta_site.json',ASSET.replace('.glb','_lod.glb')):
        assert prior(path)==(ROOT/path).read_bytes(),path
    plan=json.loads((ROOT/'blender_src/patine_layout.json').read_bytes())
    X,N,T,I=new['Patine']
    U=T.copy()
    U[:,1]=1.-U[:,1]
    U*=plan['size']
    # Select only UVs belonging to walls or their moulded 30 mm bases,
    # leaving out the four small charts for projecting materials.
    use=np.zeros(len(U),dtype=bool)
    for row in plan['walls'].values():
        x,y,w,h=row['box']
        use|=(U[:,0]>x)&(U[:,0]<x+w)&(U[:,1]>y)&(U[:,1]<y+h)
    reference=np.concatenate([old[k][0] for k in ('Tuffeau','Enduit','Soubassement','Mineral')])
    err=cKDTree(reference).query(X[use])[0]
    assert err.max()<1.e-4,err.max()
    seen=np.unique(X[use],axis=0)
    report.update(walls=len(plan['walls']),wallTriangles=int(use[I].all(axis=1).sum()),
        corners=len(seen),maxDriftMm=float(err.max())*1e3)
    return report

if __name__=='__main__':
    print(json.dumps(check(),indent=2))
