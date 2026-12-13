"""Shared projection, data access, and geometry primitives.
All horizontal points are (x east, z south). Vertical positions are metres NGF.
"""
from pathlib import Path
import json, math, gzip, os
from functools import lru_cache
import numpy as np
from pyproj import Transformer
import shapely as shp
from shapely import affinity
from shapely.geometry import Polygon, LineString, Point, box, shape
from scipy.ndimage import map_coordinates
from fetch import GIS, ORIGIN
from environs import SUB,SECTORS,OUTER,SURVEY,MARGINS
SECTORS={**SECTORS,**MARGINS}

ROOT = GIS.parents[1]
WIDE=os.environ.get('LANGEAIS_EXTENT','wide')=='wide'
WORK=ROOT/('data/wide' if WIDE else 'data/work')
OUT=WORK/'release'
for d in [OUT,WORK]:d.mkdir(exist_ok=True,parents=True)
PR = Transformer.from_crs(4326,2154,always_xy=True).transform
RECT=OUTER if WIDE else (-1500,-1500,1500,1500)
X0,Z0,X1,Z1=RECT
NX,NZ=X1-X0,Z1-Z0
SHIFT=np.array([-X0,-Z0]);MID=SHIFT-.5
BOUND=(X0+20,Z0+20,X1-20,Z1-20)
PLAY = box(*BOUND)
GUARD = box(X0+5,Z0+5,X1-5,Z1-5)
LANDMARKS={'batiment.327502':'chateau','batiment.327770':'eglise','batiment.327716':'gare'}
for site,ids in {'college':[*range(328964,328972),329118,329119,20062938],'gymnase':[*range(328463,328468),328633],
                 'sports':[328981,328982,328629],'stade':[11231798,327525],
                 'mairie':[327767,327663,327672,327673],'saint_laurent':[328329,328208,328205,328206,328209]}.items():
    if (ROOT/f'public/assets/landmark_{site}.glb').exists():
        LANDMARKS.update({f'batiment.{i}':site for i in ids})
def xz(p):
    x,y=PR(p['lon'],p['lat'])
    return (x-ORIGIN[0],ORIGIN[1]-y)
def features(layer):
    rows=json.loads((GIS/(layer+'.json')).read_bytes())['features']
    if not WIDE:return rows
    unique={f['id'] for f in rows}
    for zone in SECTORS:
        others=json.loads((SUB/(zone+'-'+layer+'.json')).read_bytes())['features']
        for f in others:
            if f['id'] in unique:continue
            unique.add(f['id']);rows.append(f)
    return rows
def local(g):
    return affinity.affine_transform(shp.force_2d(shape(g)),[1,0,0,-1,-ORIGIN[0],ORIGIN[1]])
def ign(layer):
    for f in features(layer):
        geom=local(f['geometry'])
        if not geom.is_valid:geom=shp.make_valid(geom)
        if not geom.is_empty and geom.intersects(GUARD):
            yield f['id'],geom,f['properties']
def parts(g,kind=Polygon):
    if g.is_empty:return
    if isinstance(g,kind):yield g
    elif hasattr(g,'geoms'):
        for sub in g.geoms:yield from parts(sub,kind)
def osm():
    rows=json.loads((GIS/'osm.json').read_bytes())['elements']
    if not WIDE:return rows
    unique={(e['type'],e['id']) for e in rows}
    for file in ('osm.json','margin-osm.json'):
        for row in json.loads((SUB/file).read_bytes())['elements']:
            key=(row['type'],row['id'])
            if key not in unique:
                rows.append(row);unique.add(key)
    return rows
def pack(g):
    return np.round(g,3).tolist()
def dump(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
def zipdata(path,data):
    raw=data if type(data)==bytes else json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
    path.write_bytes(gzip.compress(raw,compresslevel=7,mtime=0))
@lru_cache
def raster(k):
    src=np.fromfile(GIS/(k+'.bil'),dtype='<f4').reshape(3000,3000)
    if not WIDE:return src
    full=np.empty((NZ,NX),'f4')
    full[-1500-Z0:1500-Z0,-1500-X0:1500-X0]=src
    for area,(x,z,u,v) in SECTORS.items():
        file=SUB/(area+'-'+k+'.bil')
        full[z-Z0:v-Z0,x-X0:u-X0]=np.fromfile(file,dtype='<f4').reshape(v-z,u-x)
    assert np.isfinite(full).all()
    return full
def photo_origin(x,z):
    return int((x+1500)//1000)*1000-1500,int((z+1500)//1000)*1000-1500
def photo_tile(x,z):
    if -1500<=x<1500 and -1500<=z<1500:
        k=int((x+1500)//1000)+(2-int((z+1500)//1000))*3
        return GIS/f'ortho{k}.jpg'
    u=int((x+1500)//1000)*1000-1500;v=int((z+1500)//1000)*1000-1500
    return SUB/f'ortho{u}_{v}.jpg'
def sample(field,x,z):
    x,z=np.broadcast_arrays(x,z)
    return map_coordinates(field,[z.ravel()+MID[1],x.ravel()+MID[0]],order=1,mode='nearest').reshape(x.shape)
def segments(coords, spacing=2):
    pts=np.asarray(coords,dtype='f8')
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts[:,:2],axis=0),axis=1))]
    cuts=np.linspace(0,d[-1],max(1,math.ceil(d[-1]/spacing))+1)
    return np.stack([np.interp(cuts,d,v) for v in pts.T],axis=1)
def linepos(c,s):
    p=np.asarray(c);v=np.diff(p[:,:2],axis=0)
    d=np.r_[0,np.cumsum(np.linalg.norm(v,axis=1))]
    a=np.clip(np.searchsorted(d,s)-1,0,len(d)-2)
    return p[a]+(p[a+1]-p[a])*((s-d[a])/max(1e-6,d[a+1]-d[a])),v[a]/max(1e-6,d[a+1]-d[a])
def raster_pts(c,k=1):
    return np.round((np.asarray(c)+SHIFT)*k-.5).astype('int32')
def lines(g):
    yield from parts(g,LineString)
def polys(g):
    yield from parts(g,Polygon)
def approved_buildings():
    for key,g,p in ign('batiment'):
        if p['etat_de_l_objet']!='En service':continue
        for poly in polys(g):
            if poly.area>3 and poly.is_valid:
                yield key,shp.orient_polygons(poly),p
