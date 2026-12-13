"""Download surrounding sectors without replacing any centre survey file.

Extends the continuous mapped town to the west via the Liziers, the northern
residential streets and the eastern industrial area. The base origin is fixed.
"""
from fetch import *
from pyproj import Transformer
import csv,gzip
SUB=GIS/'environs'
SUB.mkdir(exist_ok=True)
SURVEY=(-3500,-2500,2500,1500)
OUTER=(-3500,-2700,2800,1700)
# Narrow edge strips keep junctions that would otherwise be cut off. These
# lie on the exact same 35 classified LiDAR sheets as the 6 x 4 km grid.
MARGINS={'rive_sud':(-3500,1500,2800,1700),'plateau':(-3500,-2700,2800,-2500),
         'viaduc':(2500,-2500,2800,1500)}
SECTORS={'ouest':(-3500,-1500,-1500,1500),'nord_ouest':(-3500,-2500,-500,-1500),
        'nord_est':(-500,-2500,2500,-1500),'est':(1500,-1500,2500,1500)}
def l93(rect):
    x,z,u,v=rect
    return (x+ORIGIN[0],ORIGIN[1]-v,u+ORIGIN[0],ORIGIN[1]-z)
def expandOSM(extra=False):
    ll=Transformer.from_crs(2154,4326,always_xy=True).transform
    box=ll(*l93(OUTER if extra else SURVEY)[:2])+ll(*l93(OUTER if extra else SURVEY)[2:])
    bounds=','.join(f'{v:.6f}' for v in [box[1]-.00135,box[0]-.00145,box[3]+.00135,box[2]+.00145])
    parts=['way['+k+']' for k in ['highway','waterway','railway','natural','landuse','leisure','amenity=parking','barrier']]+['node['+k+']' for k in ['highway','natural=tree','amenity','shop','traffic_sign','railway=level_crossing']]+['rel[type=restriction]']
    query='[out:json][timeout:120];('+''.join(f'{x}({bounds});' for x in parts)+');out body geom;'
    download('environs/'+('margin-osm.json' if extra else 'osm.json'),'https://overpass-api.de/api/interpreter',dict(data=query),lambda r:len(r.json()['elements'])>1400)
def vectors(name,rect):
    for layer in ['troncon_de_route','batiment','surface_hydrographique','troncon_de_voie_ferree','zone_de_vegetation','troncon_hydrographique','construction_lineaire','parcels','point-index']:
        ident={'parcels':'CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle','point-index':'IGNF_LIDAR-HD_METADONNEE:metadata'}.get(layer,'BDTOPO_V3:'+layer)
        download('environs/'+name+'-'+layer+'.json','https://data.geopf.fr/wfs/ows',dict(service='WFS',version='2.0.0',request='GetFeature',typeNames=ident,
            outputFormat='application/json',bbox=','.join(map(str,l93(rect)))+',EPSG:2154',srsName='EPSG:2154',count=5000),lambda r:int(r.json()['numberMatched'])==len(r.json()['features']))
def rasters(name,rect):
    for k,layer in [('alti-native','RGEALTI-MNT_PYR-ZIP_FXX_LAMB93_WMS'),('terrain-hd','IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'),('canopy','IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93')]:
        path='environs/'+name+'-'+k
        a,b,c,d=rect
        if c-a>5000:
            # The WMS limits each dimension. Join the two raw float rasters
            # row by row to retain exact one-metre pixel centres.
            import numpy as np
            parts=[]
            for x,u in [(a,a+3000),(a+3000,c)]:
                file=path+'-'+str(x)+'.bil'
                image(file,layer,l93((x,b,u,d)),u-x,d-b,'image/x-bil;bits=32')
                parts.append(np.fromfile(GIS/file,'<f4').reshape(d-b,u-x))
            if not (GIS/(path+'.bil')).exists():np.hstack(parts).tofile(GIS/(path+'.bil'))
        else:image(path+'.bil',layer,l93(rect),c-a,d-b,'image/x-bil;bits=32')
    for x in range((rect[0]+1500)//1000*1000-1500,rect[2],1000):
        for z in range((rect[1]+1500)//1000*1000-1500,rect[3],1000):
            image(f'environs/ortho{x}_{z}.jpg','ORTHOIMAGERY.ORTHOPHOTOS',l93((x,z,x+1000,z+1000)),5000,5000,"image/jpeg")
def survey():
    from survey_data import tile,sort
    idx={}
    for path in SUB.glob('*-point-index.json'):
        for f in json.loads(path.read_bytes())['features']:
            ix,iy=map(int,f['properties']['coordonnees_nw'].split('-'))
            x=ix*1000-ORIGIN[0];z=ORIGIN[1]-iy*1000
            if x+1000>OUTER[0] and x<OUTER[2] and z+1000>OUTER[1] and z<OUTER[3]:
                idx[f['id']]=f
    with cf.ThreadPoolExecutor(2) as pool:list(pool.map(tile,sorted(idx.values(),key=sort)))
def pn():
    a,b,c,d=l93(OUTER)
    download('environs/pn.json','https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/liste-des-passages-a-niveau/records',
             {'where':f'x_l93>{a} AND x_l93<{c} AND y_l93>{b} AND y_l93<{d}'},lambda r:'results' in r.json())
if __name__=='__main__':
    with cf.ThreadPoolExecutor(3) as pool:
        jobs=[pool.submit(expandOSM),pool.submit(expandOSM,True)]
        jobs+=[pool.submit(vectors,k,r) for k,r in {**SECTORS,**MARGINS}.items()]
        jobs+=[pool.submit(rasters,k,r) for k,r in {**SECTORS,**MARGINS}.items()]
        jobs+=[pool.submit(pn)]
        for job in jobs:job.result()
    survey()
