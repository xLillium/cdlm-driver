"""Street-level reference photographic checklist, for analysis only.

Source types, creator, date and URLs are recorded in the comparison directory.
The game does not load or embed any of this image content.
"""
from references import *
from PIL import Image
def panorama(row,session,quality):
    target=REF/(row['key']+'.jpg')
    if target.exists() and (quality=='sd' or Image.open(target).width>2048):return row
    if quality=='hd':
        url='https://api.panoramax.xyz/api/collections/'+row['collection']+'/items/'+row['id']
        r=session.get(url,timeout=22)
        r.raise_for_status()
        row['full']=r.json()['assets']['hd']['href']
    u=row['full'] if quality=='hd' else row['url']
    r=session.get(u,timeout=50);r.raise_for_status()
    if r.content[:2]!=b'\xff\xd8':raise ValueError(r.content[:10])
    target.write_bytes(r.content)
    print(row['key'],Image.open(target).size,round(len(r.content)/1e6,1),flush=True)
    time.sleep(.28)
    return row
def collect(rows,quality='hd'):
    save=REF/'selection.json'
    known={g['key']:g for g in json.loads(save.read_bytes())} if save.exists() else {}
    session=requests.Session()
    for key,source in rows:
        try:
            row=dict(source,key=key)
            known[key]=panorama(row,session,quality)
        except Exception as e:
            print(key,e,flush=True)
            if quality=='hd':
                try:known[key]=panorama(dict(source,key=key),session,'sd')
                except Exception as err:print(key,err,flush=True)
        dump(save,list(known.values()))
def gambetta():
    photos=sorted([m for m in catalog() if -60<m['z']< -18 and 40<m['x']<165
        and abs(m['z']+32+.138*(m['x']-40))<4 and m['date'].startswith('2026')],key=lambda m:m['x'])
    return [('rue%03d'%round(r['x']),r) for r in photos]
if __name__=='__main__' and len(sys.argv)==1:collect(gambetta())


def bourg():
    """Successive stations from the turn on Place Pierre de Brosse to
    Rue Jeanne d'Arc. Stable names and chronological order for triangulation."""
    cases={g['id']:g for g in catalog()+catalog(True) if
        g['collection']=='bcbd9ac1-a955-4f14-8f5e-e19ac8ffd281'
        and '2026-06-27T14:07:08'<=g['date']<'2026-06-27T14:08:12'}
    return [('bourg%02d'%j,r) for j,r in enumerate(sorted(cases.values(),key=lambda g:g['date']))]

if __name__=='__main__' and 'bourg' in sys.argv: collect(bourg())
