"""Compile a routable, directed network with shared path and physics elevations."""
from geo import *
from scipy.ndimage import gaussian_filter, gaussian_filter1d, median_filter
from scipy.spatial import cKDTree
import cv2, collections
import bridges,alignment,access

BRIDGE_START=np.array([-35.3853,736.5387])
BRIDGE_END=np.array([-201.65865,417.28144])
BRIDGE_DIR=(BRIDGE_END-BRIDGE_START)/359.961
BRIDGE_LENGTH=359.961
def profile(s):
    t=s/BRIDGE_LENGTH
    return np.where((s<0)|(s>BRIDGE_LENGTH),np.interp(s,[-30,-20,-15,-10,-5,0,359.961,365,370,375,380,385],[45.17,45.59,45.74,45.89,46.06,46.2101,46.2436,46.07,45.88,45.74,45.64,45.55]),46.2101+2.6722*t-2.6387*t*t)
def deck_params(c):
    p=np.asarray(c)-BRIDGE_START
    return p@BRIDGE_DIR,p@np.array([-BRIDGE_DIR[1],BRIDGE_DIR[0]])

WIDTH={'primary':6.8,'secondary':5.8,'tertiary':5.4,'unclassified':4.5,'residential':4.4,'service':3.5,'living_street':3.6,'track':3.1,'primary_link':3.6,'secondary_link':3.6}
# Nominal outer-to-outer carriageway widths. Exceptions measured on BD ORTHO
# independently of cycle paths, islands and unpaved shoulders.
OVERRIDE={230358813:3.34,1102698135:3.16,23453430:6,171234697:6,171603649:3.9,171603650:3.9,
 22745033:6.4,22745031:6.2,39195760:5.7,1168073773:6.5,
 11408498:6.5,170120613:6.5,39195762:5,171599815:3.7,171599813:3.6,
 171599804:5.8,338056550:3.6,171599792:4.2,171599793:4.2,171603651:4.2,171603654:4.2,
 22745032:4.25,39195764:4.25,171599787:3.9,345780728:3.7,1297372556:3.7,
 109508029:3.65,1297372558:3.65,542274871:3.9,89117684:4.6,39195357:3.85,
 39195761:5.6,1151011752:5.8,1297372557:5.8,1475509964:5.7,171600299:5.8,109508028:5.6,
 1297372555:6.25,1151011751:5.9,1231747176:5.9}
# Place and road names only for unnamed slips carrying an OSM route number.
NAMES={23453430:'Pont suspendu de Langeais',22745033:'D 57 · D 952',22745031:'Route de Nantes',39195760:'Rue Pierre de Ronsard'}
def ign_roads():
    pts=[];info=[]
    for k,g,tags in ign('troncon_de_route'):
        if not tags.get('largeur_de_chaussee') or tags['nature'] in ('Sentier','Escalier','Piste cyclable'):continue
        for line in lines(g):
            p=segments(line.coords,3)
            for a,b in zip(p,p[1:]):
                pts.append((a+b)*.5)
                info.append((k,tags['largeur_de_chaussee'],(b-a)/max(.001,np.linalg.norm(b-a))))
    return cKDTree(pts),info
def measure(way,coords,oneway,tree,lookup):
    key=way['id'];t=way['tags'];kind=t['highway']
    if key in OVERRIDE:return OVERRIDE[key], 'deck' if key==23453430 else 'photo'
    if t.get('width'):
        try:return float(t['width'].replace('m','').strip()),'osm'
        except ValueError:pass
    p=segments(coords,7)
    d=np.diff(p,axis=0);d/=np.maximum(np.linalg.norm(d,axis=1)[:,None],.001)
    ds,idx=tree.query((p[:-1]+p[1:])*.5,k=6)
    counts=collections.Counter()
    for a,dd,ii in zip(d,ds,idx):
        for dist,i in zip(dd,ii):
            k,w,b=lookup[i]
            if dist>5.5:break
            if abs(a@b)>.86:
                counts[(k,w)]+=1
                break
    if counts:
        (k,w),n=counts.most_common(1)[0]
        if (oneway and w>5.5 and t.get('lanes')!='2') or (kind=='service' and w>=6):
            return 3.8,'estimate'
        return max(2.4,w),k
    return min(WIDTH[kind],3.7) if oneway else WIDTH[kind],'estimate'
def read_roads():
    tree,lookup=ign_roads()
    ways=[];rules=[];nodes={};signs=[];paths=[];rail=[];parking=[];shops=[];riv=[]
    controls=[];motorway=[]
    verifier=access.Access() if WIDE else None
    for e in osm():
        t=e.get('tags',{});kind=t.get('highway')
        if e['type']=='relation':
            members={m['role']:m['ref'] for m in e['members']}
            if all(a in members for a in ('from','via','to')):
                rules.append([members['from'],members['via'],members['to'],t['restriction']])
            continue
        if e['type']=='node':
            p=pack(xz(e))
            if kind in ('crossing','stop','give_way','traffic_signals','mini_roundabout'):
                signs.append([*p,kind])
                direction={'forward':1,'backward':-1}.get(t.get('direction'),0)
                controls.append(dict(id=e['id'],x=p[0],z=p[1],kind=kind,dir=direction,
                    paint=t.get('crossing:markings',''),type=t.get('crossing',''),lit=t.get('lit','')))
            if t.get('name') and ('shop' in t or 'amenity' in t):
                shops.append([*p,t['name'],t.get('shop',t.get('amenity'))])
            continue
        if 'geometry' not in e:continue
        c=np.array([xz(q) for q in e['geometry']])
        if len(c)<2:continue
        line=LineString(c)
        if not line.intersects(GUARD):continue
        if kind=='motorway':
            motorway.append(dict(id=e['id'],bridge='bridge' in t,pts=pack(c),ref=t.get('ref','')))
        if t.get('railway')=='rail':
            rail.append(dict(id=e['id'],bridge='bridge' in t,main='service' not in t,pts=pack(c)))
        if t.get('amenity')=='parking' and len(c)>3 and line.is_closed:parking.append(pack(c))
        if t.get('name')=='La Roumer' and 'tunnel' not in t:
            for sub in lines(line.intersection(GUARD)):riv.append(pack(sub.coords))
        if kind in ('path','footway','pedestrian','cycleway','track','steps') and 'tunnel' not in t:
            if e['id']==222773643:
                # The actual footpath passes north of the Pichard-Goujon
                # touchline rail. Three samples trace the LiDAR grass verge.
                assert np.linalg.norm(c[10]-[504.36,-147.28])<1.0
                c[9:12]=[[490.03,-142.64],[503.50,-149.06],[527.56,-160.53]]
            if e['id']==355807462:
                # The upper and lower landings are distinct from the main
                # stair alignment seen in the classified height returns.
                c=np.array([c[0],[-206.24,360.74],[-209.25,359.03],[-215.14,355.69],[-218.14,353.98],c[-1]])
            paths.append(dict(type=kind,pts=pack(c),area=t.get('area')=='yes',id=e['id'],
                name=t.get('name',''),surface=t.get('surface',''),bridge='bridge' in t,
                private=t.get('access') in ('no','private','customers')))
        if kind not in WIDTH or t.get('area')=='yes':continue
        inferred={}
        if kind=='track' and verifier:
            inferred=verifier.track(e,line)
            # The towpath runs below the bridge on its own level and has no
            # motor connection. Keep that route pedestrian and cycle only.
            if not inferred or e['id'] in (1297372552,270645491,302446814,270645480):continue
        elif kind=='track' and t.get('surface') not in ('asphalt','paved'):continue
        if t.get('motor_vehicle')=='no' or t.get('vehicle')=='no':continue
        if e['id']==23453430:
            # OSM extents include the abutments. Align the deck to the surveyed axis.
            s,_=deck_params(c)
            c=BRIDGE_START+s[:,None]*BRIDGE_DIR
        nd=e['nodes']
        if t.get('oneway')=='-1':nd=nd[::-1];c=c[::-1]
        one=t.get('oneway') in ('yes','true','1','-1') or t.get('junction')=='roundabout'
        w,ref=measure(e,c,one,tree,lookup)
        name=t.get('name',NAMES.get(e['id'],t.get('ref','')))
        speed=t.get('maxspeed','')
        speed=int(speed) if speed.isnumeric() else 70 if kind=='primary' else 30 if kind in ('service','residential') else 50
        private=t.get('access') in ('no','private','customers') or t.get('motor_vehicle')=='private' or (t.get('service')=='driveway' and t.get('access') not in ('permissive','yes','public'))
        row=dict(id=e['id'],kind=kind,name=name,width=w,source=ref,one=one,ring=t.get('junction')=='roundabout',private=private,limit=speed,ns=nd,bridge='bridge' in t,ref=t.get('ref',''),paved=t.get('surface','') not in ('dirt','earth','ground','unpaved','gravel','fine_gravel','grass'))
        if inferred:
            row.update(paved=inferred['paved'],name=name or inferred['ban'],limit=15,access='IGN / OSM')
        if e['id']==355571900:
            # OSM service=driveway without access restriction. IGN 18392405
            # classifies the entire named lane and junction as Libre.
            row.update(private=False,access='IGN 18392405',width=3.12)
        if e['id'] in (110187009,111159976) and not t.get('access'):
            # IGN identifies these stone lanes as motor access. An OSM
            # driveway label alone describes their form, not a prohibition.
            key='4814568' if e['id']==110187009 else '4816211'
            row.update(private=False,access='IGN '+key,width=3.12,paved=False,limit=15)
            if not name:row['name']='Chemin des Bourdezeaux'
        ways.append(row)
        for n,p in zip(nd,c):
            if n not in nodes or e['id']==23453430:nodes[n]=p
    # Cut only at the data boundary. Keep shared OSM node ids and distinct slips.
    kept=[];new=-1
    for way in ways:
        ns=way['ns']; coords=np.array([nodes[n] for n in ns])
        l=LineString(coords)
        if GUARD.contains(l):kept.append(way);continue
        bits=sorted(lines(l.intersection(GUARD)),key=lambda g:-g.length)
        for k,bit in enumerate(bits):
            ib=[]
            for pt in bit.coords:
                i=int(np.argmin(np.linalg.norm(coords-pt,axis=1)))
                if np.linalg.norm(coords[i]-pt)<.01:ib.append(ns[i])
                else:nodes[new]=np.array(pt);ib.append(new);new-=1
            if len(ib)>1:
                # A continuous OSM way can leave and re-enter the project.
                # Preserve the source ID for provenance on the secondary piece.
                record=dict(way,ns=ib)
                if k:record.update(sourceId=way['id'],id=-10000000000*k-way['id'])
                kept.append(record)
    assert len(set(q['id'] for q in kept))==len(kept)
    if verifier:
        verifier.write()
        drivable={w['id'] for w in kept if w['kind']=='track'}
        paths=[w for w in paths if w['id'] not in drivable]
    return alignment.adjust(dict(ways=kept,motorway=motorway,rules=rules,signs=signs,controls=controls,shops=shops,rail=rail,parking=parking,paths=paths,roumer=riv),nodes)

def road_grade(data,nodes):
    field=raster('alti-native')*.30+raster('terrain-hd')*.70
    base=gaussian_filter(field,.94)
    def grade(pts):
        x,z=pts.T; h=sample(base,x,z)
        s,offset=deck_params(pts)
        at=(s>=-30)&(s<=385)&(abs(offset)<10)
        h[at]=profile(s[at])
        return h
    rows=[];height={};curves=[];widths=[];axis=[]
    cnt=collections.Counter(n for w in data['ways'] for n in w['ns'])
    transitions=alignment.lane_transitions(data,nodes)
    for way in data['ways']:
        p=np.array([nodes[n] for n in way['ns']]);ns=way['ns']
        # Keep every original vertex, distributing additional samples uniformly.
        pieces=[segments((a,b),1.6)[:-1] for a,b in zip(p,p[1:])]
        cuts=np.r_[0,np.cumsum(list(map(len,pieces)))]
        arr=np.concatenate(pieces+[p[-1:]])
        alignment.spread(arr,transitions.get(way['id']))
        h=grade(arr)
        # Reconstruct the two rail underpasses beneath the interpolated terrain.
        for cx,cz,y,r in [(24.9,226,40.05,19),(-26,250,40.3,15),(893,-199,39.65,15),(-605,515,39.9,15)]:
            if way['kind']=='primary' and cx<0:continue
            d=np.linalg.norm(arr-[cx,cz],axis=1)
            if d.min()<7:
                mask=np.clip((r-d)/(r-4),0,1)
                h=h+(np.minimum(h,y)-h)*mask
        h=gaussian_filter1d(median_filter(h,3,mode='nearest'),2.1,mode='nearest')
        s,o=deck_params(arr)
        if way['id'] in [171234697,23453430,171603649,171603650]:
            keep=(s>=-30)&(s<=385);h[keep]=profile(s[keep])
        bridges.correct(way,arr,h)
        for n,i in zip(ns,cuts):
            if n not in height or way['kind'] not in ('service','unclassified'):height[n]=float(h[i])
        rows.append((way,arr,h,cuts))
    bridges.join_ends(data,nodes,rows,height)
    # Solve grade limits over a common graph. All meeting road legs share a height.
    for _ in range(7):
        totals=collections.defaultdict(list)
        for way,arr,h,cuts in rows:
            h[cuts]=[height[n] for n in way['ns']]
            d=np.maximum(.02,np.linalg.norm(np.diff(arr,axis=0),axis=1))
            maxs=.105 if way['kind'] in ('primary','secondary','tertiary') else .19
            for i,delta in enumerate(d*maxs):
                h[i+1]=min(h[i]+delta,max(h[i]-delta,h[i+1]))
            for i in range(len(h)-2,-1,-1):
                h[i]=min(h[i+1]+maxs*d[i],max(h[i+1]-maxs*d[i],h[i]))
            for n,i in zip(way['ns'],cuts):totals[n].append(h[i])
        for n,hh in totals.items():height[n]=sum(hh)/len(hh)
    for way,arr,h,cuts in rows:
        h[cuts]=[height[n] for n in way['ns']]
        s,offset=deck_params(arr)
        if way['id']==23453430:h=profile(s)
        way['idx']=cuts.tolist()
        way['p']=pack(np.column_stack([arr,h]))
        way['ns']=[int(n) for n in way['ns']]
        at=np.ones(len(arr),bool)
        if way['id']==23453430:at=(s<3)|(s>356.96)
        if way['id'] in bridges.SEPARATE:at[:]=False
        curves.append(np.column_stack([arr[at],h[at]]));widths.extend([way['width']*.5]*int(at.sum()))
    # Condition the terrain near roads. Outside the shoulder the original 1 m DEM is retained.
    c=np.concatenate(curves);w=np.asarray(widths,dtype='f4')
    tree=cKDTree(c[:,:2])
    road_dist=np.zeros(field.shape,dtype='f4')
    for j in range(0,NZ,100):
        z,x=np.mgrid[j:j+100,0:NX]
        p=np.stack([x.ravel(),z.ravel()],axis=1)-MID
        dd,ii=tree.query(p,k=3,distance_upper_bound=14,workers=4)
        mask=dd[:,0]<14
        i=np.minimum(ii[mask],len(c)-1)
        weight=np.exp(-.32*(dd[mask]-dd[mask,:1])**2)/(.45+dd[mask]**2)
        ww=weight.sum(1)
        avg=(c[i,2]*weight).sum(1)/ww
        dist=dd[mask,0]-w[i[:,0]]
        f=np.clip(1-(dist-1.6)/4.3,0,1)
        view=field[j:j+100].reshape(-1)
        view[mask]+=(avg-view[mask])*(f*f*(3-2*f))
        view=road_dist[j:j+100].reshape(-1);view[:]=14;view[mask]=dist
    smooth=gaussian_filter(field,.94)
    blend=np.clip((5-road_dist)/3,0,1)
    field+=(smooth-field)*blend
    bridges.set_abutments(data,field,road_dist)
    import mistrais,lotissements,boyer,martin
    martin.condition(field)
    boyer.condition(field)
    mistrais.condition(field)
    lotissements.condition(field)
    # Store one shared road profile, measured directly from the conditioned surface.
    for way in data['ways']:
        c=np.array(way['p'])
        if 'deck' in way:continue
        if way['id']!=23453430:c[:,2]=sample(field,c[:,0],c[:,1])
        else:
            s,_=deck_params(c[:,:2]);c[:,2]=profile(s)
        way['p']=pack(c)
    np.save(WORK/'road_distance.npy',road_dist)
    np.save(WORK/'grade.npy',field)
    return field
def main():
    data,nodes=read_roads();field=road_grade(data,nodes)
    import addressing,municipality
    municipality.mark(data)
    connected={w['id'] for w in addressing.reachable(data)}
    for w in data['ways']:
        if not w['private'] and w['id'] not in connected:w['local']=True
    data['origin']=ORIGIN;data['bounds']=BOUND;data['extent']=RECT
    data['bridge']=dict(start=BRIDGE_START.tolist(),end=BRIDGE_END.tolist(),length=BRIDGE_LENGTH,h=[46.2101,2.6722,-2.6387])
    dump(WORK/'network.json',data)
    km=sum(LineString(np.array(w['p'])[:,:2]).length for w in data['ways'])/1000
    print(len(data['ways']),'ways',round(km,2),'km',collections.Counter(w['source'].split('.')[0] for w in data['ways']))
    print('rule count',len(data['rules']))
    for w in data['ways']:
        if w['name'] in ['Rue François Villon','Rue Anne de Bretagne','Rue Gambetta','Place Pierre de Brosse','Rue de Tours','Pont suspendu de Langeais','Route de Lignières'] or w['id']==22745033:
            p=np.array(w['p']);print(w['id'],w['name'],w['width'],w['source'],np.round([p[0,2],p[-1,2],p[:,2].min(),p[:,2].max()],2))
if __name__=='__main__':main()
