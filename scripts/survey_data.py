"""Cadastre and classified LiDAR point clouds. Optional raw inputs for the high detail pass."""
from fetch import GIS, BOX, download
import requests, time, concurrent.futures as cf, json, os
from pathlib import Path
LIDAR=GIS/'lidar'
def fetch_index():
    for layer,file in [('IGNF_LIDAR-HD_METADONNEE:metadata','point-index'),('CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle','parcels')]:
        download(file+'.json','https://data.geopf.fr/wfs/ows',dict(service='WFS',version='2.0.0',request='GetFeature',typeNames=layer,outputFormat='application/json',bbox=BOX+',EPSG:2154',srsName='EPSG:2154',count=5000),lambda r:len(r.json()['features'])>0 and int(r.json()['numberMatched'])==len(r.json()['features']))
def complete(path,record):
    import laspy
    try:
        with laspy.CopcReader.open(path) as cloud:
            c=cloud.copc_info
            # The WFS estimate includes duplicate boundary points. Use the
            # actual compressed octree footer, header and spatial sample.
            if c.hierarchy_root_offset+c.hierarchy_root_size>path.stat().st_size:return False
            return abs(cloud.header.point_count/record['nombre_points']-1)<.01 and len(cloud.query(level=0))>0
    except Exception:return False
def tile(item):
    p=item['properties']
    url=p['url_npl']
    target=LIDAR/(p['coordonnees_nw']+'.laz')
    if target.exists():return
    temp=target.with_suffix('.part')
    if temp.exists() and complete(temp,p):
        os.replace(temp,target)
        return
    for trial in range(5):
        try:
            start=temp.stat().st_size if temp.exists() else 0
            with requests.get(url,timeout=(22,100),stream=True,headers={'Range':f'bytes={start}-','User-Agent':'Langeais-Local-3D/1.0'}) as r:
                r.raise_for_status()
                if r.status_code==200:start=0
                length=r.headers.get('Content-Range','/').split('/')[-1]
                expected=int(length or r.headers.get('Content-Length') or 0)
                with temp.open('ab' if start else 'wb') as out:
                    for part in r.iter_content(2**19):
                        out.write(part)
                if expected and temp.stat().st_size!=expected:raise ValueError((expected,temp.stat().st_size))
            if not complete(temp,p):raise ValueError('Incomplete point cloud '+str(temp))
            os.replace(temp,target)
            print(target.name,round(target.stat().st_size/1e6,1),'MB',flush=True)
            return
        except Exception as e:
            print(target.name,e,flush=True)
            if trial==4:raise
            time.sleep(2**trial)
def sort(item):
    x,y=map(int,item['properties']['coordonnees_nw'].split('-'))
    return (x-503.66)**2+(y-6695.49)**2
if __name__=='__main__':
    fetch_index()
    LIDAR.mkdir(exist_ok=True)
    all_tiles=json.loads((GIS/'point-index.json').read_bytes())['features']
    with cf.ThreadPoolExecutor(2) as pool:
        list(pool.map(tile,sorted(all_tiles,key=sort)))
