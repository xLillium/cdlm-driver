"""Public entrances and GPS access points from the Base Adresse Nationale.

The address is retained at the surveyed location. The driving destination is
a separate point on a legal approach. No new road links are introduced.
"""
from geo import *
from addresses import label,fetch
from collections import Counter,defaultdict,deque

def canon(name):
    key=label(name).replace(" 3 "," trois ").replace(" saint "," st ").replace(" des "," de ").replace(" du "," de ")
    for a,b in (('ruelle de caves','impasse de caves'),('chemin rural de','chemin de'),('allee de l ','allee de '),('d ormesson','dormesson')):
        key=key.replace(a,b)
    return key

def reachable(data):
    graph=defaultdict(list);rev=defaultdict(list)
    for way in data['ways']:
        if way['private']:continue
        for a,b in zip(way['ns'],way['ns'][1:]):
            graph[a].append(b);rev[b].append(a)
            if not way['one']:graph[b].append(a);rev[a].append(b)
        if way['id']==23453430:origin=way['ns'][0]
    def collect(src):
        pending=deque([origin]);done=set()
        while pending:
            node=pending.popleft()
            if node in done:continue
            done.add(node);pending.extend(src[node])
        return done
    joined=collect(graph)&collect(rev)
    return [w for w in data['ways'] if not w['private'] and all(i in joined for i in w['ns'])]

def locate(data):
    src=GIS/'ban-langeais.json'
    pts=json.loads(src.read_bytes()) if src.exists() else fetch()
    ways=reachable(data)
    lines=[LineString(np.asarray(w['p'])[:,:2]) for w in ways]
    index=shp.STRtree(lines)
    names=[canon(w['name']) for w in ways]
    out=[];unplaced=[];estimated=[];count=Counter()
    for r in pts:
        x,z=r['x'],r['z']
        pt=Point(x,z)
        if not PLAY.contains(pt):continue
        name=canon(r['name'])
        cand=index.query(pt,predicate='dwithin',distance=345)
        if not len(cand):
            unplaced.append([r['id'],r['name'],x,z]);continue
        best=float('inf')
        for idx in cand:
            w=ways[idx]
            d=lines[idx].distance(pt)
            penalty=0. if names[idx]==name else 13. if names[idx] else 11.
            if w['kind']=='service' and not names[idx]:penalty+=2.5
            score=d+penalty+(10. if w['bridge'] else 0)
            if score<best:
                best=score;nearest=idx;gap=d
        l=lines[nearest];w=ways[nearest]
        s=l.project(pt)
        s=max(min(2.4,l.length*.5),min(s,max(l.length-2.4,l.length*.5)))
        num=f"{r['n']}{' '+r['rep'] if r['rep'] else ''}"
        out.append([x,z,num,r['name'],w['id'],round(float(s),2)])
        if names[nearest]!=name:
            estimated.append([r['id'],r['name'],w['name'],round(float(gap),2),w['id']])
        count['at most 10m' if gap<=10 else '10-30m' if gap<=30 else '>30m']+=1
    out.sort(key=lambda r:(label(r[3]),int(r[2].split()[0]) if r[2].split()[0].isdigit() else 0,r[2]))
    if __name__=='__main__' or WIDE:
        report=dict(total=len(out)+len(unplaced),routable=len(out),counts=dict(count),unplaced=unplaced,
                    inferredApproaches=estimated,usage='Public approach selection by proximity. The address marker remains at its BAN coordinate.')
        dump(ROOT/'artifacts/address-navigation.json',report)
    print('addresses',len(out),'roads',len(ways),'unnamed or other approach',len(estimated),'unplaced',len(unplaced),count,flush=True)
    return out

if __name__=='__main__':
    data=json.loads((WORK/'land.json').read_bytes())
    rows=locate(data);dump(WORK/'addresses.json',rows)
    world=json.loads(gzip.decompress((OUT/'world.json.gz').read_bytes()))
    world['addresses']=rows
    zipdata(OUT/'world.json.gz',world)
