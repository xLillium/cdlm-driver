"""Select public street photographs for visual study only.

Never imports a photo into the graphics build. The compact credit manifest
records the original image, collection, photographer and date of each view.
"""
from geo import *
from urllib.parse import urljoin
from collections import Counter
import requests,sys,time

REF=ROOT/'qa/tmp/references'
REF.mkdir(exist_ok=True,parents=True)
to_ll=Transformer.from_crs(2154,4326,always_xy=True).transform
def catalog(outer=False):
    path=REF/('outer.json' if outer else 'metadata.json')
    if path.exists():return json.loads(path.read_bytes())
    all_rows={}
    session=requests.Session()
    boxes=[(0,0,410),(-120,610,460),(132,-811,454),(-562,-330,394),(733,-485,436),(1088,-926,442),(588,8,361),(-909,343,635),(-357,-1039,521),(620,-1091,492)]
    if outer:boxes=[(2112,-1270,514),(1973,-2029,615),(-1132,-1155,730),(-1526,-292,641),
                    (-2271,532,867),(-3054,1390,667),(-1604,1305,573),(-1500,-1917,688),
                    (133,-759,240),(-120,-243,235),(1140,-690,365),(0,0,160)]
    for x,z,w in boxes:
        bbox=[*to_ll(504100+x-w,6694800-z-w),*to_ll(504100+x+w,6694800-z+w)]
        r=session.get('https://api.panoramax.xyz/api/search',params={'bbox':','.join('%.7f'%b for b in bbox),'limit':500},timeout=45)
        if not r.ok:print(r.status_code,r.content[:128]);continue
        g=r.json();print('Photos around',x,z,len(g['features']))
        for f in g['features']:
            lon,lat=f['geometry']['coordinates'][:2];px,pz=xz({'lon':lon,'lat':lat})
            t=f['properties']
            all_rows[f['id']]={'x':round(px,2),'z':round(pz,2),'id':f['id'],'url':f['assets']['sd']['href'],
               'thumb':f['assets']['thumb']['href'],'by':f.get('providers',[{}])[0].get('name',''),
               'date':t.get('datetime',''),'heading':t.get('view:azimuth','?'),
               'collection':f['collection'],'license':t.get('license')}
        time.sleep(.28)
    rows=sorted(all_rows.values(),key=lambda g:(g['date'],g['id']))
    if rows:dump(path,rows)
    return rows

def select(rows,targets):
    store=REF/'selection.json'
    output={r['key']:r for r in json.loads(store.read_bytes())} if store.exists() else {}
    session=requests.Session()
    for name,x,z in targets:
        row=min(rows,key=lambda g:math.hypot(g['x']-x,g['z']-z)+(14 if g['date']<'2022' else 0))
        dx=round(math.hypot(row['x']-x,row['z']-z))
        print(name,dx,(row['x'],row['z']),row['date'][:10],row['heading'],row['by'],flush=True)
        if dx>68:continue
        dst=REF/(name+'.jpg')
        if not dst.exists():
            r=session.get(row['url'],timeout=35)
            if r.ok and r.content[:2]==b'\xff\xd8':
                dst.write_bytes(r.content)
            else:print(r.status_code);continue
            time.sleep(.36)
        output[name]=dict(row,key=name)
        dump(store,list(output.values()))
    return list(output.values())
targets=[
 ('villon',25,221),('ron',80,161),('gare',335,44),('falloux',209,-14),('juillet',173,-58),
 ('gambetta1',145,-47),('gambetta2',102,-41),('gambetta3',68,-35),('place',43,-40),
 ('charles1',20,-73),('charles2',-3,-130),('jeanne',-79,-140),
 ('anne1',40,10),('anne2',-35,90),('anne3',-165,189),('moulin',-224,334),
 ('loire1',62,935),('loire2',-8,790),('loire3',-71,670),('loire4',-126,558),('loire5',-210,394),
 ('motte',190,-650),('gymnase',158,-790),('college',24,-703),('racan',80,-718),
 ('mistrais1',-110,-615),('mistrais2',-262,-424),('mistrais3',-387,-191),
 ('rabelais1',189,-312),('rabelais2',405,-590),('rabelais3',365,-899),
 ('boissimon',-246,-216),('tours1',510,-322),('tours2',937,-621),('lac',958,-541),('eppstein',1019,-651),
 ('saintlaurent',-540,-336),('douve',-169,-30),('routeNantes',-395,328),
 ('sud',80,960),('culée',-33,739),('pile1',-55,696),('pile2',-96,617),('pile4',-181,457),
 ('nord',-193,432),('giratoire',-215,367),('sortie',-181,364),('levee1',-122,345),
 ('levee2',-40,330),('levee3',9,302),('tourne',23,291),('passage1',30,250),
 ('passage2',16,195),('ronsard1',18,186),('ronsard2',136,125),('ronsard3',222,84),
 ('falloux2',241,30),('falloux3',188,-32),('gare2',374,15),('gare3',266,42),
 ('saint1',-563,-326),('saint2',-605,-267),('laurent',-633,-217),
 ('tuffeau',-42,-145),('chardon',-141,-132),('pontRabelais',220,-154),
 ('preau',125,-768),('clermont',348,-978),('fort',17,-94),('roumer',9,-111),
 ('thiers1',209,-108),('thiers2',186,-72),('mairie',172,-49),
 ('boutique1',134,-44),('boutique2',118,-41),('boutique3',93,-39),
 ('boutique4',80,-37),('boutique5',52,-34),('tour',34,-51)]
if __name__=='__main__':
    rows=catalog()
    print(len(rows),Counter(r['by'] for r in rows))
    if rows:select(rows,targets)
