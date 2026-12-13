"""Download the map once. Local caches are inputs to every subsequent build."""
from pathlib import Path
import concurrent.futures as cf, json, time, requests, sys
from urllib.parse import urlencode

GIS = Path(__file__).resolve().parents[1] / 'data/gis'
GIS.mkdir(parents=True,exist_ok=True)
ORIGIN = 504100,6694800
EXTENT = 502600,6693300,505600,6696300
BOX = ','.join(map(str,EXTENT))
OSM_BOUNDS = "47.312,0.388,47.3385,0.425"
def download(file,endpoint,p,check):
    path=GIS/file
    if path.exists(): return
    for attempt in range(4):
        try:
            r=requests.get(endpoint,params=p,timeout=140,headers={'User-Agent':'Langeais-Local-3D/1.0 (private game map build)'})
            r.raise_for_status()
            if not check(r): raise ValueError(str(r.content[:480]))
            path.write_bytes(r.content)
            path.with_suffix(path.suffix+'.url').write_text(r.url, encoding="utf8")
            print(file,len(r.content),flush=True)
            return
        except Exception as e:
            print(file,e,flush=True)
            if attempt==3: raise
            time.sleep(3*2**attempt)
def vector(layer):
    download(layer+'.json','https://data.geopf.fr/wfs/ows',dict(service='WFS',version='2.0.0',request='GetFeature',typeNames='BDTOPO_V3:'+layer,outputFormat='application/json',bbox=BOX+',EPSG:2154',srsName='EPSG:2154',count=5000),lambda r:len(r.json()['features'])>0 and int(r.json()['numberMatched'])==len(r.json()['features']))
def image(file,layer,bounds,w,h,format):
    download(file,'https://data.geopf.fr/wms-r',dict(SERVICE="WMS",VERSION="1.3.0",REQUEST="GetMap",LAYERS=layer,CRS="EPSG:2154",BBOX=','.join(map(str,bounds)),WIDTH=w,HEIGHT=h,FORMAT=format,STYLES=""),lambda r:len(r.content)==w*h*4 if 'bil' in format else r.content[:2]==b'\xff\xd8')
def topo():
    image('alti-native.bil','RGEALTI-MNT_PYR-ZIP_FXX_LAMB93_WMS',EXTENT,3000,3000,'image/x-bil;bits=32')
    image('terrain-hd.bil','IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93',EXTENT,3000,3000,'image/x-bil;bits=32')
    image('canopy.bil','IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93',EXTENT,3000,3000,'image/x-bil;bits=32')
    image('valley.bil','RGEALTI-MNT_PYR-ZIP_FXX_LAMB93_WMS',(496600,6687300,511600,6702300),1500,1500,'image/x-bil;bits=32')
def photo(i):
    x=EXTENT[0]+i%3*1000
    y=EXTENT[1]+i//3*1000
    image('ortho%d.jpg'%i,'ORTHOIMAGERY.ORTHOPHOTOS',(x,y,x+1000,y+1000),5000,5000,"image/jpeg")
def osm():
    parts=['way['+k+']' for k in ['highway','waterway','railway','natural','landuse','leisure','amenity=parking','barrier']]+['node['+k+']' for k in ['highway','natural=tree','amenity','shop']]+['rel[type=restriction]']
    query='[out:json][timeout:120];('+''.join(f'{x}({OSM_BOUNDS});' for x in parts)+');out body geom;'
    download('osm.json','https://overpass-api.de/api/interpreter',dict(data=query),lambda r:len(r.json()['elements'])>500)
if __name__=='__main__':
    with cf.ThreadPoolExecutor(3) as pool:
        jobs=[pool.submit(vector,l) for l in ['troncon_de_route','batiment','surface_hydrographique']]+[pool.submit(topo),pool.submit(osm)]+[pool.submit(photo,i) for i in [4,1,3,5,0,2,6,7,8]]+[pool.submit(vector,l) for l in ['troncon_de_voie_ferree','zone_de_vegetation','troncon_hydrographique','construction_lineaire']]
        for job in jobs:job.result()
