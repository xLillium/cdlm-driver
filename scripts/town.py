"""Langeais town kit, generated from BD TOPO polygons and the IGN height raster.
Keep façades, stonework and roofs separate for editing in Blender and culling.
"""
from geo import *
from meshpack import MeshPack, Batch, tint
from collections import defaultdict, Counter
from shapely.ops import split
from scipy.spatial import cKDTree
import shopfronts,random,time,sys,roofmesh,vistas,quartiers
from historic import SIDES as HANDMADE
from gambetta_roofs import corrected, unmodelled
from solids import Frame,colour

R=random.Random(3107)
white=np.ones(3)
stone=tint([218,205,185])
bright=tint([234,222,199])
shadow=tint([78,71,65])
iron=tint([54,61,60])
zinc=tint([110,116,117])
wood=tint([87,68,52])
brick=tint([162,94,67])
slates=[tint(c) for c in [(216,224,225),(242,238,227),(189,201,211),(196,197,196),(226,219,207),(215,209,204)]]
glazes=[tint(c) for c in [(239,235,222),(210,208,196),(255,246,230),(238,219,187),(220,221,210),(232,214,190),(255,249,230),(242,225,199),(243,233,212)]]
class Wall:
    def __init__(self,a,b,batch):
        x,z=a
        dx=b[0]-x;dz=b[1]-z
        self.l=float(np.hypot(dx,dz))
        self.tx=dx/self.l;self.tz=dz/self.l
        self.x=x;self.z=z
        self.batch=batch
    def p(self,u,y,out=0):return (self.x+self.tx*u-self.tz*out,y,self.z+self.tz*u+self.tx*out)
    def rect(self,x0,x1,y0,y1,d,color,mat='detail',uv=None):
        p=[self.p(x0,y0,d),self.p(x1,y0,d),self.p(x1,y1,d),self.p(x0,y1,d)]
        self.batch[mat].face(p,color,uv)
    def block(self,x0,x1,y0,y1,d0,d1,color,cap=True):
        # A moulding has a lit upper face, two end returns and a darker soffit.
        b=self.batch['detail']
        a,u,v,w=[self.p(x,y,d1) for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]
        e,f,g,h=[self.p(x,y,d0) for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]
        b.face([a,u,v,w],color)
        b.face([w,v,g,h],color*1.03)
        b.face([e,f,u,a],color*.59)
        if cap:
            b.face([a,w,h,e],color*.88);b.face([u,f,g,v],color*.88)
    def panel(self,k,x0,x1,y0,y1,d,uv,color=white):
        l,b,r,t=uv[k]
        self.rect(x0,x1,y0,y1,d,color,'facades',[(l,b),(r,b),(r,t),(l,t)])

def chimney(batch,p,y,h):
    size=R.uniform(.66,1.05);deep=R.uniform(.44,.62)
    color=brick*R.uniform(.7,1.05) if R.random()<.54 else stone
    x,z=p
    u0=(x-size*.5,z-deep*.5);u1=(x+size*.5,z-deep*.5)
    w=Wall(u0,u1,batch)
    w.block(0,size,y,y+h,-.5*deep,.5*deep,color)
    w.rect(size,0,y,y+h,-.5*deep,color*.87)
    w.block(-.064,size+.064,y+h-.12,y+h+.051,-deep*.5-.05,deep*.5+.05,stone*.74)
    for i in [size*.28,size*.72]:
        w.block(i-.097,i+.097,y+h,y+h+.35,-.091,.091,brick*.82)
        w.block(i-.112,i+.112,y+h+.30,y+h+.37,-.11,.11,brick)
def dormer(w,m,y,uv,style):
    # A petite lucarne with a stepped pediment and two pitched cheeks.
    b=w.batch['detail']
    left=m-.60;right=m+.60
    w.block(left,right,y-.18,y+1.23,-1.59,-.41,stone)
    w.panel('window'+str(style),m-.43,m+.43,y+.035,y+1.12,-.38,uv)
    w.block(m-.55,m+.55,y-.07,y+.045,-.46,-.28,bright)
    b.face([w.p(left,y+1.23,-.406),w.p(right,y+1.23,-.406),w.p(m,y+1.85,-.406)],stone)
    for sign in [-1,1]:
        a=m+sign*.76
        b.face([w.p(a,y+1.16,-.20),w.p(m,y+1.91,-.20),w.p(m,y+1.91,-2.16),w.p(a,y+1.16,-2.16)],iron,flip=sign<0)
        b.face([w.p(a,y+1.11,-.19),w.p(m,y+1.86,-.19),w.p(m,y+1.95,-.19),w.p(a,y+1.20,-.19)],zinc)

def roof_accessories(roof,props,uv,style):
    for kind,x,z,cap,width,depth,tx,tz in props:
        f=Frame(x,z,0,tx,tz)
        floor=roof.height((x,z))
        if cap-floor<.41:continue
        if kind=='flue':
            # A surveyed stack receives a lead apron, mortar capping and
            # turned chimney pots. Cap is the highest point in the cluster.
            w=max(.45,min(1.25,width));d=max(.33,min(.82,depth))
            top=cap-.21
            batch=roof.batch['capping']
            f.box(batch,0x645e58,0,0,floor-.2,w+.08,d+.08,.89)
            shade=R.choice([0x965842,0xb36a4c,0x8a5442,0xcebb9c,0xd4c19e,0xbeaca1])
            bottom=floor-1.10
            if bottom<top:f.box(batch,shade,0,0,(bottom+top)*.5,w,d,top-bottom)
            f.box(batch,0x887563,0,0,top-.116,w+.085,d+.072,.085)
            f.box(batch,0xc0ad95,0,0,top-.038,w+.135,d+.103,.08)
            for u in [-w*.231,w*.231] if w>.63 else [0]:
                b=roof.batch['gutter']
                f.post(b,0x975837,u,0,top-.005,.225,.21,8,.183)
                f.post(b,0xae6d49,u,0,cap-.045,.228,.048,8)
                f.post(b,0x44332b,u,0,cap+.003,.155,.003,8)
        elif cap-floor>.9:
            # Wall.p points outward down the slope. The dormer cheek enters
            # the roof behind the measured opening.
            w=Wall(f.xy(-1,-.97),f.xy(1,-.97),roof.batch)
            dormer(w,1,cap-1.86,uv,style)

def roofs(poly,v,high,batch,kind,roof_code,old):
    # Longest oriented axis, then take the LiDAR upper quantile to estimate
    # pitch above the IGN eaves. Clipped roof planes preserve concave footprints.
    rect=np.array(poly.minimum_rotated_rectangle.exterior.coords)[:4]
    a=np.roll(rect,-1,axis=0)-rect;length=np.linalg.norm(a,axis=1)
    long=a[length.argmax()]/max(.001,length.max())
    side=np.array([-long[1],long[0]])
    center=rect.mean(0)
    span=max(.45,length.min()*.5)
    flat=poly.area>530 or kind in ('Industriel','Sportif') or span<1.6
    expect=min(5,span*(.96 if old else .73))
    rise=.22 if flat else float(np.clip(high,expect*.63,expect*1.31)) if high>0 else expect
    if rise>5.3:rise=5.3
    def roof_h(p):
        return v+rise*max(0,1-abs(float((p-center)@side))/span)
    axis=LineString([center-long*200,center+long*200])
    plan=poly.buffer(.128 if old else .167,join_style='mitre',mitre_limit=1.5)
    pieces=split(plan,axis) if not flat else plan
    col=R.choice(slates)
    mat='slate'
    if roof_code in ['10','12'] and R.random()>.13:
        mat='tiles';col=np.array([1.,.85,.78])*R.uniform(.68,1)
    if flat:mat='detail';col=tint(R.choice([(101,105,109),(104,107,105),(128,124,118),(147,146,137)]))
    for g in polys(pieces):
        if g.area<.005:continue
        tris=shp.get_parts(shp.constrained_delaunay_triangles(g))
        if not len(tris):continue
        for tri in shp.get_coordinates(tris).reshape(-1,4,2)[:,:3]:
            # Outward normal of the roof faces up in +Y.
            if (tri[1,0]-tri[0,0])*(tri[2,1]-tri[0,1])>(tri[1,1]-tri[0,1])*(tri[2,0]-tri[0,0]):tri=tri[::-1]
            p3=[(x,roof_h((x,z))+.08,z) for x,z in tri]
            uv=[((p-center)@long/3.5,(p-center)@side*math.hypot(1,rise/span)/3.3) for p in tri]
            batch[mat].face(p3,col,uv)
        if old or R.random()<.35:
            edge=np.asarray(g.exterior.coords)
            for q,r in zip(edge,edge[1:]):
                y0,y1=roof_h(q),roof_h(r)
                batch['detail'].face([(q[0],y0-.027,q[1]),(r[0],y1-.027,r[1]),(r[0],y1+.08,r[1]),(q[0],y0+.08,q[1])],zinc*.73)
    if not flat and poly.area>31 and R.random()<(1 if old else .65):
        pt=center+long*R.choice([-1,1])*(length.max()*.5-R.uniform(.5,1.14))+side*R.uniform(-.75,.75)
        if not poly.contains(Point(pt)):pt=np.asarray(poly.representative_point().coords[0])
        chimney(batch,pt,roof_h(pt)-.86,1.85)
    return roof_h,center,side,rise

def openings(w,bas,eaves,floors,style,uv,shop,old,near,dormers,rise,private):
    L=w.l
    if L<1.75 or eaves-bas<2.10:return
    count=max(1,min(11,int((L+.23)/(2.55 if old else 3.18))))
    step=L/count
    size=min(1.16,step*.53)
    trim=bright*R.uniform(.82,1.0)
    reveal=stone*R.uniform(.74,.97)
    shutters=R.random()<.44 and step>2.42
    door=R.randint(0,count-1)
    for f in range(floors):
        y=bas+(eaves-bas)*f/floors
        fh=(eaves-bas)/floors
        if not f and shop and L>3.32:
            # Painted timber storefront positioned at the closest useful street wall.
            wide=min(L-.24,9.3)
            x0=(L-wide)*.5;x1=L-x0
            h=min(fh-.09,3.55)
            w.panel(shop,x0,x1,y+.04,y+h,.081,uv)
            w.block(x0-.034,x1+.034,y+h-.05,y+h+.074,.015,.23,iron*.85)
            for x in [x0,x1]:w.block(x-.074,x+.074,y,y+h,.032,.144,reveal)
            if L>4 and R.random()<.57:
                awn=R.choice([tint([103,23,24]),tint([26,53,70]),tint([55,84,66]),tint([153,107,62])])
                panels=max(6,int(wide/.36));a=y+h-.46
                for j in range(panels):
                    l=x0+wide*j/panels;r=x0+wide*(j+1)/panels
                    color=awn if j%2 else awn*1.34
                    w.batch['detail'].face([w.p(l,a,.14),w.p(r,a,.14),w.p(r,a-.30,1.17),w.p(l,a-.30,1.17)],color,flip=True)
                    w.rect(l,r,a-.41,a-.30,1.17,color*.77)
            continue
        for j in range(count):
            u=(j+.5)*step
            main=(f==0 and j==door and not private)
            h=min(2.40 if main else 1.68 if old else 1.50,fh-(.35 if main else .93))
            y0=y+(.018 if main else max(.51,(fh-h)*.58))
            y1=y0+h
            if h<.62:continue
            l,r=u-size*.5,u+size*.5
            k='door'+str(style) if main else 'window'+str((style+f)%12)
            w.panel(k,l,r,y0,y1,.023,uv,white*R.uniform(.83,1))
            if near or old:
                w.block(l-.133,r+.133,y0-.082,y0+.026,.0,.165,trim)
                w.block(l-.118,r+.118,y1-.008,y1+.133,.0,.084,trim,False)
                for x in [l-.061,r+.061]:
                    w.block(x-.054,x+.054,y0,y1,.0,.072,reveal,False)
                if shutters and not main:
                    for side in (-1,1):
                        mid=u+side*size*.854
                        w.panel('shutter'+str(style),mid-size*.24,mid+size*.24,y0,y1,.079,uv)
                if f>0 and old and R.random()<.18:
                    w.block(l-.14,r+.14,y0-.10,y0+.035,0,.37,trim)
                    w.block(l-.12,r+.12,y0+.55,y0+.589,.30,.344,iron)
                    for x in np.linspace(l-.11,r+.11,10):w.rect(x-.014,x+.014,y0+.03,y0+.55,.32,iron)
            if dormers and f==floors-1 and j%2==0 and L>4 and rise>1.92:
                dormer(w,u,eaves,uv,style)
# Preserve the shop atlas layout when a frontage gets its own lettering.
# Only suppress a sign once its building is included in this survey.
SHOP_FRONTS={
    'La Blanche Hermine':(327501,),
    'MARGUERITE':(327493,),
    "Boulangerie de l'Église":(327653,),
    "L'ami James":(327655,),
    "Café Restaurant de l'église":(327639,),
    "L'Atelier Gourmand":(328853,328855),
    'Bar du Marché':(328993,),  # The public entrance stays on halles_boyer.
    'Les Agapes':(327782,),
    'AXA':(327484,),
    'Eve conduite':(327657,),
    'Le Salon by Gwen':(327814,),
    'Le Precept':(327565,),
}

def prepare_shops(data,buildings,roadtree):
    candidates=[]
    for x,z,name,kind in data['shops']:
        if not (-260<x<388 and -208<z<230):continue
        if kind in ('marketplace','library','social_facility','school','post_office'):continue
        candidates.append((x,z,name,kind))
    uv=shopfronts.create([n for x,z,n,k in candidates])
    available={}
    for i,(b,poly) in enumerate(buildings):
        if poly.area>12 and b['h']>2.8 and b['id'] not in LANDMARKS:
            p=np.array(poly.exterior.coords)
            for j,(a,c) in enumerate(zip(p,p[1:])):
                L=np.linalg.norm(c-a)
                if L<3.36 or abs(a[0])>420 or abs(a[1])>250:continue
                center=(a+c)*.5
                d=((c-a)/L)
                out=np.array([d[1],-d[0]])
                roadDist,nearest=roadtree.query(center)
                bearing=(roadtree.data[nearest]-center)/max(.15,roadDist)
                if out@bearing<.45 or roadDist>13:continue
                available[(i,j)]=(LineString((a,c)),roadDist)
    handled=quartiers.handled()
    shops={}
    for x,z,name,kind in candidates:
        if any(f'batiment.{n}' in handled for n in SHOP_FRONTS.get(name,())):continue
        if name not in uv or not available:continue
        pt=Point(x,z)
        def score(k):
            l,d=available[k]
            return l.distance(pt)+.30*d-.6*min(8,l.length)/8
        k=min(available,key=score)
        if score(k)<16:
            shops[k]=name
            del available[k]
    print('street signs assigned',len(shops),'of',len(candidates),flush=True)
    return uv,shops

def arcade(base,poly,entry,batch):
    """Keep the original upper storey and cut a drive-through at street level."""
    beam=entry['ceiling']
    gate=Polygon(entry['cut'])
    def finish(p,q,soffit=False):
        if np.linalg.norm(q-p)<.025:return
        w=Wall(q,p,batch)
        tone=tint([189,182,154])
        w.rect(0,w.l,base-.55,beam+.018,0,tone*(.80 if soffit else 1),'stone',
            [(0,0),(w.l/3.65,0),(w.l/3.65,1.08),(0,1.08)])
        w.block(0,w.l,base-.3,base+.46,-.01,.035,tone*.62,False)
        if soffit:
            w.block(.04,w.l-.04,beam-.27,beam-.01,-.02,.08,stone*.68)
            for u in [.13,w.l-.13]:
                w.block(u-.13,u+.13,base-.4,beam,-.006,.095,stone*.84)
        elif w.l>2.9:
            n=round(w.l/3)
            for j in range(n):
                u=(j+.5)*w.l/n
                w.block(u-.63,u+.63,base+.86,base+2.34,-.03,.04,bright)
                w.rect(u-.52,u+.52,base+.98,base+2.24,.052,tint([50,66,72]))
                w.block(u-.043,u+.043,base+.96,base+2.26,.04,.074,bright)
                w.block(u-.70,u+.70,base+.76,base+.90,0,.19,stone)
    for solid in polys(shp.orient_polygons(poly.difference(gate))):
        pts=np.asarray(solid.exterior.coords)
        for a,b in zip(pts,pts[1:]):
            middle=Point(*(a+b)*.5)
            finish(a,b,middle.distance(gate)<.02)
    roof=gate.intersection(poly)
    for tri in shp.get_parts(shp.constrained_delaunay_triangles(roof)):
        p=shp.get_coordinates(shp.orient_polygons(tri))[:-1]
        batch['detail'].face([(x,beam,z) for x,z in p],tint([135,128,112]))

def build():
    source=json.loads((WORK/'land.json').read_bytes())
    fitted=json.loads((WORK/'roofs.json').read_bytes())
    finishes=json.loads((WORK/'rooffinish.json').read_bytes())
    field=np.load(WORK/'terrain.npy')
    can=raster('canopy')
    roadtree=cKDTree(np.concatenate([np.array(w['p'])[:,:2] for w in source['ways'] if not w['private'] and w['kind']!='service']))
    buildings=[]
    for b in source['buildings']:
        poly=Polygon(b['pts'],b['holes']).simplify(0 if 'portal' in b else .12)
        if not poly.is_valid or poly.area<3 or b['id'] in LANDMARKS or b['id'] in quartiers.handled():continue
        buildings.append((b,shp.orient_polygons(poly)))
    uv,shops=prepare_shops(source,buildings,roadtree)
    dump(WORK/'shops.json',[dict(b=buildings[i][0]['id'],side=j,name=v) for (i,j),v in shops.items()])
    sectors=defaultdict(list)
    for i,(b,poly) in enumerate(buildings):
        x,z=poly.centroid.coords[0]
        sectors[int((x+120)//240),int((z+120)//240)].append(i)
    mesh=MeshPack('houses')
    start=time.time()
    for part,key in enumerate(sorted(sectors)):
        batch=defaultdict(Batch)
        for i in sectors[key]:
            b,poly=buildings[i]
            R.seed(3107+int(b['id'].split('.')[-1]))
            center=poly.centroid
            old=abs(center.x)<475 and -236<center.y<345
            near=roadtree.query(center.coords[0])[0]<25
            rim=np.array(poly.exterior.coords)
            floors=b['floors'] or max(1,min(4,round(b['h']/3.10)))
            eaves=b['base']+b['h']
            terrain=sample(field,*rim.T)
            # Ground-floor thresholds are adapted to the local conditioned DEM.
            if abs(np.median(terrain)-b['base'])>1.9:eaves=float(np.median(terrain))+b['h']
            if eaves-np.min(terrain)<1.6:eaves=np.min(terrain)+1.6
            style=R.randint(0,11)
            tone=R.choice(glazes)
            # Exclude flues and neighbouring trees from the height estimate.
            x0,z0,x1,z1=np.array(poly.bounds)+np.tile(SHIFT,2)
            cut=can[max(0,int(z0)):min(NZ,int(z1)+1),max(0,int(x0)):min(NX,int(x1)+1)]
            top=(np.percentile(cut,82)-b['h'] if cut.size else 0)
            survey=fitted.get(b['id'])
            if WIDE:survey=corrected(survey,poly)
            finish=finishes.get(b['id'],{})
            roof=None
            if survey:
                kind=finish.get('mat','slate')
                col=R.choice(slates)
                if kind=='dark':kind='slate';col=col*.73
                if kind=='tiles':col=np.array([.92,.76,.61])*R.uniform(.74,1)
                roof=roofmesh.SurveyRoof(survey,poly,batch,kind,col,old or near)
                props=finish.get('props',[])
                roof_accessories(roof,unmodelled(b['id'],props) if WIDE else props,uv,style)
            else:
                hfun,origin,side,rise=roofs(poly,eaves,top,batch,b['use'],b['roof'],old)
            if 'portal' in b:arcade(b['base'],poly,b['portal'],batch)
            if b['use']=='Industriel':tone=tint([181,190,195])
            for ringno,ring in enumerate([poly.exterior,*poly.interiors]):
                points=np.asarray(ring.coords)
                el=sample(field,*points.T)
                for j,(a,q) in enumerate(zip(points,points[1:])):
                    if np.linalg.norm(q-a)<.04:continue
                    w=Wall(q,a,batch)
                    base=min(el[j],el[j+1])-.64
                    bas=(el[j]+el[j+1])*.5+.059
                    if 'portal' in b:base=bas=b['portal']['ceiling']
                    # Break the gable at the exact roof ridge, preserving party walls.
                    if roof:
                        pieces=roof.outline(q,a)
                        low=min(min(ly,ry) for _,_,ly,ry,_ in pieces)
                        eaves=min(max(ly,ry) for _,_,ly,ry,_ in pieces)
                        eaves=min(eaves,low+.50)
                        rise=roof.top-eaves
                    else:
                        e0=(q-origin)@side;e1=(a-origin)@side
                        cuts=[0,w.l]
                        if e0*e1<0:cuts.insert(1,w.l*e0/(e0-e1))
                        pieces=[]
                        for l,r in zip(cuts,cuts[1:]):
                            p=w.p(l,0);p2=w.p(r,0)
                            pieces.append((l,r,hfun((p[0],p[2]))+.014,hfun((p2[0],p2[2]))+.014,None))
                    if WIDE and not ringno and (b['id'],j) in HANDMADE:
                        if roof:roof.soffit(w,pieces,True,True)
                        # This face and its openings are editable in landmark_gambetta.blend.
                        continue
                    mat='stone' if old and style in (1,4,7,10) else 'render'
                    for l,r,ly,ry,_ in pieces:
                        face=[w.p(l,base),w.p(r,base),w.p(r,ry),w.p(l,ly)]
                        tex=[(l/3.65,base/3.4),(r/3.65,base/3.4),(r/3.65,ry/3.4),(l/3.65,ly/3.4)]
                        batch[mat].face(face,[tone*.62,tone*.62,tone,tone],tex)
                    if w.l<1.72 or ringno:
                        if roof:roof.soffit(w,pieces,False,old)
                        continue
                    midpoint=w.p(w.l*.5,0,.25)
                    streetDist,n=roadtree.query([midpoint[0],midpoint[2]])
                    toward=roadtree.data[n]-[midpoint[0],midpoint[2]]
                    facing=toward@np.array([-w.tz,w.tx])>0
                    show=(facing and streetDist<20) or (i,j) in shops
                    if roof:roof.soffit(w,pieces,show,old)
                    topEdge=not roof and abs(w.tx*side[0]+w.tz*side[1])<.27
                    if show or old:
                        if topEdge:
                            w.block(-.06,w.l+.06,eaves-.08,eaves+.02,-.018,.20,zinc,False)
                            w.block(0,w.l,eaves-.23,eaves-.088,-.012,.12,bright,False)
                        if show:
                            w.rect(.01,w.l-.01,base+.1,bas+.31,.016,tone*.51,'detail')
                            if w.l>3.4:
                                w.block(.08,.15,bas,eaves,.02,.111,zinc,False)
                                w.block(.055,.175,bas,bas+.58,.012,.12,iron,False)
                    res=b['use'] in ('Résidentiel','Commercial et services') or (old and poly.area>30)
                    if not b['light'] and (res or show) and eaves-bas>2.24:
                        openings(w,bas,eaves,min(floors,max(1,int((eaves-bas)/2.16))),style,uv,shops.get((i,j)),old and show,show,topEdge and old and show and R.random()<.69,rise,not facing)
        first=len(mesh.headers)
        for mat,b in batch.items():
            detail=mat in ('detail','gutter')
            b.flush(mesh,mat,'house' if not detail else 'moulding',228 if detail else 437 if mat=='capping' else 520 if mat=='facades' else 1300)
        if WIDE:vistas.roofs(mesh,batch,first,key)
        if part%16==0:print('sectors',part,'/',len(sectors),round(time.time()-start,1),flush=True)
    mesh.save()
if __name__=='__main__':build()
