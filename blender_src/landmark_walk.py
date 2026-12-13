"""Numerical walk-through of the landmark masks including the stair turns.

Run with the map .venv (NumPy, Shapely, SciPy). This checks geometry and
elevations. The playable game's locomotion is tested separately.
"""
import numpy as np
from pathlib import Path
import math,json
import shapely
from scipy.ndimage import map_coordinates
from landmark_site import *

P=assemble()
route=[
 L.xy(-.58,0),L.xy(5.742,0),U.xy(-2.511,0),U.xy(3.441,0),
 B.xy(0,-4.109),B.xy(0,9.094),G.xy(57.211,10.447),G.xy(36.99,8.21),
 G.xy(27.588,-13.42),G.xy(15.096,-13.42),G.xy(-37.572,-13.617),G.xy(-49.126,-13.619),
 G.xy(-47.674,-6.61),K.xy(-8.732,7.244),K.xy(-2.761,7.245),K.xy(-2.757,5.647),
 K.xy(-7.573,5.645),K.xy(-7.574,1.662),K.xy(4.683,1.71)
]


def sample(points,spacing=.049):
    points=np.asarray(points)
    d=np.linalg.norm(np.diff(points,axis=0),axis=1)
    s=np.r_[0,np.cumsum(d)]
    at=np.arange(0.,s[-1],spacing)
    e,n=[np.interp(at,s,t) for t in points.T]
    result=np.stack((e,n),axis=1)
    dem=np.load(ROOT/'data'/'work'/'terrain.npy')
    ground=map_coordinates(dem,[1499.5-n,1499.5+e],order=1)
    top=ground.astype(float)
    names=np.array(['terrain']*len(at),dtype='U64')
    shape={}
    for k,items in P.data.items():
        shape[k]=[]
        for f in items:
            p=shapely.Polygon(f['ring'])
            assert p.is_valid,(k,f['name'],shapely.is_valid_reason(p))
            shape[k].append(p)
    for f,ring in zip(P.data['floors'],shape['floors']):
        selection=shapely.intersects_xy(ring,e,n)
        z=height(f['plane'],e,n)
        m=selection&(z>top)
        top[m]=z[m]; names[m]=f['name']
    rise=np.diff(top)
    jumps=np.where(abs(rise)>.235)[0]
    np.savez_compressed(ROOT/'qa'/'landmarks'/'landmark_path.npz',samples=np.stack((e,n,top),axis=1),
                         distances=at)
    for j in jumps:
        print('Step',at[j],result[j],top[j],top[j+1],names[j],names[j+1])
    blockers=[]
    body=shapely.points(e,n)
    for f,ring in zip(P.data['solids'],shape['solids']):
        dx=shapely.distance(ring,body)
        m=(dx<.309)&(top<f['top']-.18)&(top+1.79>f['base'])
        if np.any(m):
            j=np.flatnonzero(m)[0]
            print('Contact',f['name'],at[j],result[j],names[j],np.round(dx[m].min(),3))
            blockers.append((j,f['name']))
    idx=np.where(names[:-1]!=names[1:])[0]
    arr={'source':'landmarks_grounds.json',
         'routeENU':np.array([[*xy,top[np.argmin(abs(at-t))]] for xy,t in zip(points,s)]).round(3).tolist(),
         'length':round(s[-1],2),'samples':len(at),'spacing':spacing,
         'contactCount':len(blockers),'stepCount':len(jumps),
         'maxSampleStep':round(abs(rise).max(),3),
         'min_NGF':round(top.min(),3),'max_NGF':round(top.max(),3)}
    print('Route',arr['length'],'samples',arr['samples'],'steps',len(jumps),'contacts',len(blockers))
    print('Transitions',', '.join(names[np.r_[0,idx+1]]))
    return arr


if __name__=='__main__':
    data=sample(route)
    (ROOT/'qa'/'landmarks'/'landmark_walk.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
    assert data['contactCount']==0 and data['stepCount']==0
