"""Check the two short hips against the original IGN points, in metres.

This is an alignment check, not an independent holdout. Estimate the eave
height from the near-edge returns and compare competing roof surfaces over
the first three metres. Include dormer and chimney points in the result.
"""
import json
from pathlib import Path
import sys
import numpy as np
import shapely as shp
from shapely.geometry import Polygon

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from gambetta_roofs import HIPS, corrected, frame
from cloud_cache import crop


def heights(row,xy):
    out=np.full(len(xy),np.nan)
    for f in row['facets']:
        p=Polygon(f['ring'],f['holes'])
        select=shp.intersects_xy(p,*xy.T)
        a,b,c=f['plane']
        out[select]=np.clip(xy[select]@[a,b]+c,*row['span'])
    return out


def check(key,building,row):
    edge,y,_,_=HIPS[key]
    p=shp.orient_polygons(Polygon(building['pts'],building['holes']).simplify(.12))
    q,normal=frame(p,edge)
    v=np.asarray(p.exterior.coords)[edge+1]
    across=(v-q)/np.linalg.norm(v-q)
    w=np.linalg.norm(v-q)
    mesh=corrected(row,p)
    cloud=crop(p.buffer(.65).bounds,[6])[:,:3].astype('f8')
    height=cloud[:,2]
    depth=(cloud[:,:2]-q)@normal
    along=(cloud[:,:2]-q)@across
    strip=(along>0)&(along<w)&(height>building['base']+4.5)
    eave=strip&(depth>=-.445)&(depth<=.162)
    observed=np.median(height[eave])
    profile=q+np.linspace(.025,w-.025,100)[:,None]*across+.001*normal
    assert np.max(np.abs(heights(mesh,profile)-y))<.002
    selected=strip&(depth>=0)&(depth<3)&shp.contains_xy(p,*cloud[:,:2].T)
    raw=cloud[selected]
    measured=[]
    for f in (row,mesh):
        pred=heights(f,raw[:,:2])
        assert np.isfinite(pred).all()
        delta=abs(pred-raw[:,2])
        a=heights(f,profile)
        measured.append(dict(meanAbsoluteMetres=round(float(delta.mean()),4),
            medianAbsoluteMetres=round(float(np.median(delta)),4),
            edgeRangeMetres=[round(float(t),3) for t in (a.min(),a.max())]))
    # No footprint or far roof adjustment. Sample the backs where there
    # are actual measured returns, independently of the front fit.
    back=shp.contains_xy(p,*cloud[:,:2].T)&(depth>3.2)
    lhs,rhs=[heights(f,cloud[back,:2]) for f in (row,mesh)]
    assert np.allclose(lhs,rhs,equal_nan=True) and len(lhs)>30
    assert len(raw)>100 and abs(observed-y)<.12
    assert measured[1]['meanAbsoluteMetres']<measured[0]['meanAbsoluteMetres']
    return dict(building=key,eavesNGF=y,eaveSamples=int(eave.sum()),edgeMedianNGF=round(float(observed),3),
                checkedRoofPoints=len(raw),unchangedRearPoints=len(lhs),old=measured[0],new=measured[1])


if __name__=='__main__':
    source=ROOT/'data/wide'
    roofs=json.loads((source/'roofs.json').read_bytes())
    buildings={b['id']:b for b in json.loads((source/'land.json').read_bytes())['buildings']}
    print(json.dumps([check(k,buildings[k],roofs[k]) for k in HIPS],indent=2))
