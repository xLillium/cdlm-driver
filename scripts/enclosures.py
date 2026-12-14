"""Fitted garden boundary geometry, placed on the graded terrain."""
from geo import *
from curtilage import GO
from solids import Tiles,Frame,prism,colour
from meshpack import MeshPack
from collections import Counter
import random,time
R=random.Random(27741)
posts=[0x49584b,0x434d45,0x444348,0x75796a,0x776a57,0x424e47]
cream=[0xd3c5a6,0xc0ad8e,0xd7cbb4,0xcdbb9e,0xbfab8e]
def shade(c,k):return tuple(q*k for q in c)
def rep(c,k):
    return shade(colour(c) if isinstance(c,int) else c,k)
def strip(f,batch,c,a,b,low,high,w,tile=1.,s0=.682,s1=.167):
    x,h=a;y,k=b
    p=f.p
    w=w/2
    pts=tuple(p(u,v,h0+hh) for hh in (low,high) for u,v,h0 in ((x,-w,h),(y,-w,k),(y,w,k),(x,w,h)))
    prism(batch,pts,rep(c,1-s0),tile,5,rep(c,1-s1))
def end(f,batch,s,u,h,w,c,detail):
    f.box(batch,c,s,0,u+h*.5-.041,w,w,h+.152,2.1,5,shade(c,1.083))
    if detail:
        f.box(batch,shade(c,1.118),s,0,u+h+.071,w+.063,w+.063,.092,2.,5)
        f.box(batch,shade(c,.611),s,0,u+h+.018,w+.052,w+.053,.021,2.,5)
def gate(f,batch,st,l,hy,hv,h,k,stone,paint):
    # A two-leaf vehicle entrance or narrow pedestrian wicket. Keep hinge
    # pillars upright even when the sill rises along the property line.
    end(f,batch,.104,hy,h+.177,.261,paint,True)
    end(f,batch,l-.104,hv,h+.177,.261,paint,True)
    n=2 if l>2.219 else 1
    span=(l-.512)/n
    for i in range(n):
        a=.261+span*i;b=a+span-.019
        y=hy+(hv-hy)*a/l;z=hy+(hv-hy)*b/l
        for t in (a+.016,b-.016):
            f.box(st,stone,t,0,(y if t<a+.1 else z)+h*.519,.046,.078,h-.055,faces=5)
        for t in (.137,h-.087):
            f.beam(st,stone,(a,0,y+t),(b,0,z+t),.068,.073,faces=4)
        width=b-a-.041
        div=max(3,int(width/(.143 if k<.6 else .087)))
        if k<.3:
            for j in range(7):
                t=.196+(h-.31)*(j+.5)/7
                strip(f,st,stone,(a,y),(b,z),t-(h-.319)/15,t+(h-.319)/15,.041,0,.233,.026)
        elif k<.6:
            for j in range(div):
                x=a+.019+(j+.5)/div*width
                f.box(st,stone,x,0,(hy+(hv-hy)*x/l)+h*.515,width/div-.011,.044,h-.024,faces=5)
        else:
            strip(f,st,stone,(a,y),(b,z),.086,h*.47,.046,0,.376,.064)
            f.beam(st,stone,(a,0,y+h*.47),(b,0,z+h*.47),.076,.05,faces=4)
            for j in range(div):
                x=a+.019+(j+.5)/div*width
                f.box(st,stone,x,0,(hy+(hv-hy)*x/l)+h*.733,.021,.022,h*.497,faces=5)
        if i==0:
            f.box(st,0xcac5ad,b-.087,.049,y+min(h*.759,1.016),.171,.051,.035)
            f.box(st,0xcac5ad,b-.087,-.049,y+min(h*.759,1.016),.171,.051,.035)
def build():
    import quartiers
    custom=quartiers.gardens()
    s=time.time()
    R.seed(27741)
    rows=json.loads((GO/'boundaries.json').read_bytes())
    rows.sort(key=lambda r:((r['a'][0]+r['b'][0])//328,(r['a'][1]+r['b'][1])//328))
    field=np.load(WORK/'terrain.npy')
    from PIL import Image
    art=ROOT/'blender_out/landmark_textures'
    for name in ['moellon','mailles']:
        for ext,code in [('color',''),('normal','-n')]:
            path=art/(name+'-'+ext+('.png' if ext=='color' and name=='mailles' else '.jpg'))
            with Image.open(path) as img:
                img.save(ROOT/'public/textures'/(name+code+'.webp'),quality=94,lossless=img.mode=='RGBA',method=4)
    mesh=MeshPack('enclosures')
    tile=Tiles(164)
    planting=[];segments=[];measured=[]
    if WIDE:
        from riparian import banks
        stream=banks()
    for i,rec in enumerate(rows):
        if i and i%750==0:
            tile.emit(mesh)
        kind=rec['type']
        a=rec['a'];b=rec['b'];w=rec['w'];h=rec['h']
        l=math.dist(a,b)
        if l<.51 or custom.intersects(LineString([a,b])):continue
        f=Frame(*a,0,b[0]-a[0],b[1]-a[1])
        edge=rec['side']
        near=edge<10.1
        x=(a[0]+b[0])*.5;z=(a[1]+b[1])*.5
        rural= z>410 or x<-880 or x>891 or z<-1560
        centre=abs(x-80)<421 and abs(z+38)<316
        n=max(1,math.ceil(l/(2.58 if kind=='hedge' else 3.27)))
        ends=np.linspace(0,l,n+1)
        elev=sample(field,a[0]+f.dx*ends,a[1]+f.dz*ends)
        if np.max(abs(np.diff(elev)))>max(.625,l/n*.53):continue
        if WIDE and -319<x<12 and -117<z<-12:
            a,b,elev=stream.boundary(a,b,elev)
            f=Frame(*a,0,b[0]-a[0],b[1]-a[1])
        # The supporting wall or masonry plinth has real thickness.
        # Shrub collars tolerate a little foliage penetration at the edge.
        surfaces=tile.get(x,z,'rubble' if centre or rural else 'gardenWall','street',294)
        metal=tile.get(x,z,'fretwork','street',167)
        steel=R.choice(posts)
        paint=colour(R.choice(cream))
        pick=R.random()
        facing=(h>1.3 and near and edge<5.7 and pick<.73)
        if kind=='hedge':
            variation=R.random()
            value=R.uniform(.54,1.126)
            model=0 if variation>.338 else 1
        solid='wall' if kind=='wall' else 'hedge' if kind=='hedge' else 'fence'
        if kind=='gate':gate(f,surfaces,metal,l,elev[0],elev[-1],h,pick,steel,paint)
        for j in range(n):
            if kind=='gate':break
            u,v=ends[j:j+2]
            hy,hv=elev[j:j+2]
            size=v-u
            head=(u+v)*.5
            m=(hy+hv)*.5
            slope=math.atan2(hv-hy,size)
            q,r=f.xy(head,0)
            if kind=='hedge':
                h0=h*R.uniform(.979,1.026)
                planting.append([q,m-.038,r,-math.atan2(f.dz,f.dx),slope,
                        (size/math.cos(slope)+.021)/2.4,h0/1.53,w*.945,model,value*R.uniform(.952,1.052)])
                if edge<2.1 and near and h>.851 and pick<.51:
                    strip(f,surfaces,paint,(u,hy),(v,hv),-.184,.221,min(w+.019,.72),2.3,.61,.09)
                continue
            if kind=='wall':
                strip(f,surfaces,paint,(u,hy),(v,hv),-.341,h-.061,w,3.8,.454,.039)
                strip(f,surfaces,rep(paint,1.144),(u,hy),(v,hv),h-.089,h,w+.061,3.26,.39,.01)
                if near and h>.81:
                    strip(f,surfaces,rep(paint,.76),(u,hy),(v,hv),-.169,.142,w+.036,3.11,.39,.04)
                continue
            # A metal post and continuous stringers. Two-sided cutout mesh
            # uses the original chain-link map developed for the sports court.
            footing=.226*h if near else .036
            if near:strip(f,surfaces,paint,(u,hy),(v,hv),-.17,footing,.196,3.,.45,.17)
            f.box(metal,steel,u,0,hy+h*.492,.052,.054,h+.174,0,5)
            if j==n-1:f.box(metal,steel,v,0,hv+h*.492,.054,.054,h+.174,0,5)
            if near or h>1.1:
                f.beam(metal,steel,(u,0,hy+h),(v,0,hv+h),.045,.05,faces=4)
            if pick>.763 and near and h>1.118:
                # Slatted privacy screen observed in the residential districts.
                col=colour(R.choice([0x625e54,0x8e8477,0x998474,0x6b6660,0x776451,0x938265]))
                count=math.ceil((h-footing)/.175)
                for k in range(count):
                    y=footing+(k+.5)*(h-footing)/count
                    dh=(h-footing)/count-.019
                    f.face(metal,col,[(u,0,hy+y-dh*.5),(v,0,hv+y-dh*.5),(v,0,hv+y+dh*.5),(u,0,hy+y+dh*.5)])
            else:
                wire=tile.get(x,z,'meshFence','street',121)
                f.face(wire,rep(steel,1.26),[(u,0,hy+footing),(v,0,hv+footing),(v,0,hv+h),(u,0,hy+h)],
                    [(0,0),(size/.969,0),(size/.969,(h-footing)/.969),(0,(h-footing)/.969)])
        if kind=='wall' and near and pick<.73:
            for j in [0,-1]:
                y=elev[j];d=ends[j]
                u=d+(.111 if not j else -.111)
                ht=h+(.254 if h>1.3 else R.uniform(.179,.56))
                end(f,surfaces,u,y,ht,min(.457,w+.105),paint,True)
                if j==0 and 1.<ht<1.977 and facing:
                    f.box(metal,R.choice([0x5a6056,0x383c3c,0x68706e,0xb3aea2]),u,-.218,y+1.062,.282,.127,.319,faces=6)
                    f.box(metal,0xd8d2bb,u,-.286,y+1.127,.211,.017,.024,faces=5)
        # One segment per fitted run, with a radius for a filled capsule.
        radius=.25*w if solid=='hedge' else (.52*w+.012 if solid=='wall' else .075)
        if solid!='hedge' or h>.813:
            measured.append([*rec['a'],*rec['b'],round(radius,3)])
            segments.append([*a,*b,round(radius,3),round(float(elev.min())-.376,3),round(float(elev.max())+h,3),['wall','fence','hedge'].index(solid)])
    tile.emit(mesh);mesh.save()
    print('plants',len(planting),'segments',len(segments),'elapsed',round(time.time()-s,1))
    dump(GO/'hedges.json',pack(planting))
    # Detection uses the raw survey footprint. A local height fit must not
    # shift the seeded distribution of unrelated trees or ground cover.
    dump(WORK/'enclosure-mask.json',dict(segments=measured))
    dump(WORK/'enclosures.json',dict(segments=segments))
    append_plants()
def append_plants():
    import quartiers
    custom=quartiers.gardens()
    rows=json.loads((GO/'hedges.json').read_bytes())
    cover=GO/'bushes.json'
    if cover.is_file():
        for x,z,y,h,u,v,angle,k in json.loads(cover.read_bytes()):
            rows.append([x,y,z,angle,0,u,h*.5,v,k,.731+math.sin(11.62*x+z*2.7)*.192])
    buf=np.asarray(rows,'<f4')
    buf=buf[~shp.contains_xy(custom,buf[:,0],buf[:,2])]
    assert buf.shape[1]==10 and np.isfinite(buf).all()
    if WIDE:
        from riparian import banks
        banks().roots_at(buf,(0,2,1))
    zipdata(OUT/'planting.bin.gz',buf.tobytes())
    print('plants published',len(rows))
if __name__=='__main__':build()
