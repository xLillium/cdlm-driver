"""Trace the municipal limit separately from the playable survey limit."""
from geo import *
from fetch import download
from collections import Counter

def border():
    file='langeais-37123.geojson'
    download(file,'https://geo.api.gouv.fr/communes/37123',dict(format='geojson',geometry='contour'),lambda r:'geometry' in r.json())
    geom=shape(json.loads((GIS/file).read_bytes())['geometry'])
    return affinity.affine_transform(shp.transform(geom,PR,interleaved=False),[1,0,0,-1,-ORIGIN[0],ORIGIN[1]])
def mark(data):
    region=border()
    clipped=region.intersection(PLAY)
    data['commune']=[pack(p.exterior.simplify(.23).coords) for p in polys(clipped)]
    for w in data['ways']:
        p=LineString(np.asarray(w['p'])[:,:2])
        w['langeais']=p.intersects(region)
if __name__=='__main__':
    import network,addressing
    d,n=network.read_roads();area=border()
    allowed={w['id'] for w in addressing.reachable(d)}
    print('Langeais km2',area.area/1e6,'covered',area.intersection(PLAY).area/1e6)
    for way in d['ways']:
        if way['private'] or way['id'] in allowed:continue
        axis=LineString([n[i] for i in way['ns']])
        print(way['id'],way['name'],way['kind'],round(axis.length),round(axis.distance(area)),round(axis.intersection(area).length))
