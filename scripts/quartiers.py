"""One source of truth for replacement buildings and their garden outlines.

The .blend exporter commits both the mesh and a metric site sidecar. Retain
the original BD TOPO polygons as source data. The ordinary housing,
clôture and planting generators yield only inside these explicit areas.
"""
from geo import *
from functools import lru_cache

@lru_cache
def areas():
    if not WIDE:return []
    regions=[]
    for path in sorted((ROOT/'blender_src').glob('quartier_*.json')):
        site=json.loads(path.read_bytes())
        key=site['asset']
        for suffix in ('','_lod'):
            assert (ROOT/'public/assets'/('landmark_'+key+suffix+'.glb')).is_file(),key
        for cover in site.get('ceilings',[]):
            p=cover['ring']
            assert len(p)==4 and np.isfinite(cover['ceiling']),key
            for i,(x,z) in enumerate(p):
                a,b=p[i-1];c,d=p[(i+1)%4]
                assert (x-a)*(d-z)>(z-b)*(c-x),('inverted or concave cover',key)
        regions.append(site)
    return regions

@lru_cache
def handled():
    return {f'batiment.{n}' for rec in areas() for n in rec['buildings']}

@lru_cache
def gardens():
    region=shp.union_all([Polygon(r) for rec in areas() for r in rec['clear']])
    shp.prepare(region)
    return region

def restrict(grids):
    import cv2
    for r in areas():
        for p in r['clear']:
            for field in grids:cv2.fillPoly(field,[raster_pts(p)],1)
def integrate(world):
    sites=areas()
    if not sites:return
    fields=('asset','position','range','solids','floors','buildings')
    world['quarters']=[]
    for v in sites:
        q={key:v[key] for key in fields}
        for key in ('ceilings','luminaires'):
            if key in v:q[key]=v[key]
        world['quarters'].append(q)
    hide=gardens()
    trees=world['trees']
    x,z=np.asarray(trees)[:,:2].T
    keep=~shp.contains_xy(hide,x,z)
    world['trees']=[v for i,v in enumerate(trees) if keep[i]]
    # Tree positions are measured in game coordinates. Store one local trunk
    # for each authored tree instead of a ring of lidar crown maxima.
    for site in sites:world['trees'].extend(site.get('trees',[]))
    print('Neighbourhoods',len(sites),'buildings',len(handled()),'local planting replaces',len(keep)-sum(keep))
