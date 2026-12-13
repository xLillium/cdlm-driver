"""Survey urban coverage and associate house numbers with real street doors."""
from geo import *
from fetch import download
import csv,unicodedata,re
from collections import Counter,defaultdict

def label(s):
    v=unicodedata.normalize("NFKD",s.lower().replace("œ","oe").replace("’","\x27"))
    return ' '.join(re.findall('[0-9a-z]+',v.encode('ascii','ignore').decode()))
def fetch():
    path=GIS/'ban37.csv.gz'
    download(path.name,'https://adresse.data.gouv.fr/data/ban/adresses/latest/csv/adresses-37.csv.gz',{},lambda r:r.content[:2]==b'\x1f\x8b')
    rows=[]
    with gzip.open(path,'rt',encoding='utf-8-sig') as file:
        for record in csv.DictReader(file,delimiter=';'):
            if record['code_insee']!='37123':continue
            x=float(record['x'])-ORIGIN[0];z=ORIGIN[1]-float(record['y'])
            name=record['nom_voie'];num=record['numero']
            rows.append(dict(id=record['id'],x=round(x,2),z=round(z,2),name=name,n=num,rep=record['rep'],
                    kind=record['type_position'],parcels=record['cad_parcelles'].split('|')))
    dump(GIS/'ban-langeais.json',rows)
    return rows
def audit():
    pts=fetch()
    d=json.loads((WORK/'land.json').read_bytes())
    print(len(pts),Counter(p['kind'] for p in pts))
    ways=defaultdict(list)
    for w in d['ways']+d['paths']:
        if not w.get('name'):continue
        ways[label(w['name'])].append(w)
    result=[]
    for name in sorted(set(x['name'] for x in pts)):
        group=[x for x in pts if x['name']==name]
        roads=ways[label(name)]
        coords=np.array([[p['x'],p['z']] for p in group])
        inside=shp.contains_xy(PLAY,*coords.T)
        near=shp.contains_xy(PLAY.buffer(920),*coords.T)
        center=coords.mean(0)
        if not near.any():continue
        row=dict(name=name,x=round(center[0]),z=round(center[1]),inside=int(inside.sum()),adjacent=int(np.sum(near&~inside)),
                 total=len(group),access=sorted(set(w.get('kind',w.get('type')) for w in roads)),ids=[w['id'] for w in roads])
        result.append(row)
        if not roads or row['adjacent']:print(name,round(center[0]),round(center[1]),row['inside'],row['adjacent'],row['access'])
    print('in playable area',sum(r['inside'] for r in result),'buffer',sum(r['adjacent'] for r in result))
    dump(ROOT/'artifacts/address-check.json',result)
if __name__=='__main__':audit()
