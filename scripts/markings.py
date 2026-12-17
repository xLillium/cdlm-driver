"""Road markings, wear and pavement edging. Dimensions in metres.

White line styles come from ground photographs and BD ORTHO. Coverage between
photographs, fading, wear, dashed intervals and stop offsets are estimates.
Project every polygon to the supporting road triangles rather than the DEM.
"""
from geo import *
from transfer import MeshPack,Projection,tint
from collections import defaultdict,Counter
from shapely.ops import substring
from network import BRIDGE_START,BRIDGE_DIR,BRIDGE_LENGTH
import random,time,paving,mistrais,lotissements,boyer,juillet,martin

WHITE=tint([226,225,209])
FADED=tint([189,186,172])
YELLOW=tint([225,173,68])
BLUE=tint([76,130,169])
R=random.Random(437)

class Road:
    def __init__(self,w):
        self.row=w;self.id=w['id'];self.p=np.asarray(w['p']);self.line=LineString(self.p[:,:2])
        self.L=self.line.length;self.half=w['width']*.5
    def at(self,s,offset=0):
        p,t=linepos(self.p,np.clip(s,0,self.L))
        return p[:2]+np.array([-t[1],t[0]])*offset
    def pos(self,x,z):return self.line.project(Point(x,z))
    def frame(self,s,offset=0):
        p=self.at(s,offset);t=self.at(s+1.6)-self.at(s-1.6)
        t/=max(.001,np.linalg.norm(t))
        return p,t,np.array([-t[1],t[0]])
    def s_of(self,n):
        return self.pos(*self.p[self.row['idx'][self.row['ns'].index(n)],:2])

def rectangle(p,a,b,x0,x1,y0,y1):
    return Polygon([p+a*x+b*y for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]])

def build():
    start=time.time()
    data=json.loads((WORK/'land.json').read_bytes())
    roads={w['id']:Road(w) for w in data['ways']}
    mesh=MeshPack('roadwork')
    paint=[];repairs=[];stone=[]
    def patch(g,c=WHITE,ref=None,target=paint):
        for poly in polys(g):
            if poly.area<.0008:continue
            if not poly.is_valid:poly=poly.buffer(0)
            target.append((poly,c*R.uniform(.91,1.05),ref if ref is not None else 9999))
    def bar(points,width=.112,c=WHITE,ref=None):
        patch(LineString(points).buffer(width*.5,cap_style='flat',join_style='mitre'),c,ref)
    def stripe(w,x0=0,end=None,off=0,width=.114,style=None,c=WHITE):
        x1=w.L if end is None else min(end,w.L)
        ds,period=style if style else (12.5,12.5)
        s=x0
        while s<x1-.04:
            a,b=s,min(x1,s+ds)
            if b-a>.04:
                p=substring(w.line,a,b)
                if off:p=p.offset_curve(off,quad_segs=2)
                if not p.is_empty and p.length>0.04:
                    h=linepos(w.p,(a+b)*.5)[0][2]
                    patch(p.buffer(width*.5,cap_style='flat',join_style='mitre'),c,h)
            s+=period
    def zebra(w,s,depth=3.10,mean=.91):
        p,t,u=w.frame(s)
        start=-w.half+.14
        count=max(2,round(-start*2/mean))
        inc=(-start*2)/count
        for i in range(count):
            off=start+inc*(i+.50)
            patch(rectangle(p,t,u,-depth*.5,depth*.5,off-.241,off+.241),WHITE)
    def stop(w,s,dir,solid):
        p,t,u=w.frame(s)
        x0,x1=(-w.half+.11,w.half-.11) if w.row['one'] or w.half<1.95 else ((.06,w.half-.10) if dir>0 else (-w.half+.1,-.06))
        if solid:
            patch(rectangle(p,t,u,-.236,.236,x0,x1))
            if w.half>=2 and not w.row['one']:
                bar([p,p-dir*t*7.2],.109)
        else:
            n=max(3,round((x1-x0)/.68));size=(x1-x0)/n
            for i in range(n):
                y=x0+(i+.5)*size
                patch(rectangle(p,t,u,-.216,.216,y-.27*size,y+.27*size))
    def arrow(p,t,u,scale=1,dir=1):
        a=[(-2.20,-.085),(-2.20,.085),(.34,.085),(.34,.38),(1.96,0),(.34,-.38),(.34,-.085)]
        patch(Polygon([p+scale*(x*t*dir+y*u) for x,y in a]))
    # No centre lines in the jumble of old stones and narrow shopping streets.
    for id in (171234697,23453430,171599798,1297372555,39195762,171599804,
              170450261,170450262,171599790,170471922,170471923,170471924,170471925,
              89117674,345780727,1530865024,1530865025,1394246755,300233366):
        w=roads[id]
        stripe(w,0,None,0,.108 if id in [23453430,171234697] else .119,None,
               FADED if id in [171234697,23453430,39195762] else WHITE*.81)
    for id in (911444330,181096270,1394246943,552199702,83656583,89117675,175836853):
        w=roads[id];stripe(w,1,w.L-.9,0,.112,(3,13),FADED)
    for id in [345780727,1530865024,1394246755,300233366,89117674,170471922,170471923,170471924,170471925]:
        w=roads[id]
        for side in (-1,1):stripe(w,0,w.L,side*(w.half-.26),.125,(3,6.65),WHITE*.82)
    # The right-hand cycle lane on the uphill Rue Rabelais.
    for id in [89117667,1221386751,1221386752,1474693712]:
        w=roads[id]
        stripe(w,1,w.L-1,w.half-1.17,.169,(2.93,6.32),WHITE*.89)
    # Painted tapers of the physical lane islands, verified on the north bank.
    for a,b in [(171599793,171603654),(171603649,171603650),(171603652,171603653),
                (345780728,1297372556),(171599787,345780728),(1168073770,1168073769),
                (1168073771,1168073772),(1168073766,1168073765),(1168073767,1168073768),
                (933844278,933844279),(171603655,171603656)]:
        left=roads[a];right=roads[b]
        assert left.row['ns'][0]==right.row['ns'][-1]
        l=r=None
        for s in np.arange(0,min(left.L,right.L,39.6)-.1,.91):
            p=left.at(s);q=right.at(right.L-s)
            gap=np.linalg.norm(q-p);edge=(q-p)/max(.001,gap)*min(gap*.5,1.62)
            c=p+edge;d=q-edge
            if l is not None:
                bar([l,c],.107,WHITE*.93)
                if gap>3.32:bar([r,d],.107,WHITE*.93)
                if gap>4.25 and int(round(s/.91))%4==0:
                    u=left.at(s)-left.at(s-.88)
                    bar([c-u*.61,d+u*.48],.30,WHITE*.91)
            l,r=c,d
            if gap>6.04:break
    for id,x,z in [(171603649,-211.99,386.65),(171603651,-209.30,366.97),
                     (22745032,-235.30,387.13),(171599815,22.17,291.52),
                     (1168073767,996,-645),(1168073770,1026,-669)]:
        w=roads[id];stop(w,w.pos(x,z),1,False)
    stop(roads[338056550],roads[338056550].L-3.85,1,True)
    zebra(roads[39195762],roads[39195762].pos(17.60,198.42),3.22)
    zebra(roads[171599804],1.02,3.04)
    for a in data['controls']:
        if a['type']=='unmarked' or a['paint']=='surface':continue
        ways=[w for w in roads.values() if a['id'] in w.row['ns']]
        if not ways:continue
        w=max(ways,key=lambda t:t.L)
        s=w.s_of(a['id'])
        if a['kind']=='crossing':
            if (WIDE and (a['id'] in mistrais.CROSS or a['id'] in (9856121355,11360509284,469467071,1949153257))) or a['x'] in [1.146,-2.311]:continue
            zebra(w,s,3.12 if w.half<3.2 else 3.64)
        elif a['kind'] in ('give_way','stop'):stop(w,s,a['dir'] or (1 if s>w.L/2 else -1),a['kind']=='stop')
        elif a['kind']=='mini_roundabout':
            p=Point(a['x'],a['z'])
            patch(p.buffer(2.40).difference(p.buffer(2.20)),FADED)
            patch(p.buffer(2.19),tint([184,168,143]),target=stone)
            for theta in (0,np.pi*2/3,np.pi*4/3):
                r=np.array([math.cos(theta),math.sin(theta)])
                arrow(np.array(p.coords[0])+r*3.4,np.array([r[1],-r[0]]),r,.55)
    for x,z in [(13.4,298.6),(-224.4,375.4)]:
        if x>0:
            w=roads[171599815]
            arrow(*w.frame(w.pos(x,z)),.83)
    # Fouling and bituminous seals at joints, short repairs along each wheel rut.
    for w in roads.values():
        if w.L<24 or not w.row['paved'] or w.row['private']:continue
        if w.id==23453430 or w.row['kind']=='service':continue
        for i in range(int(w.L/49)):
            s=R.uniform(4.5,w.L-4.5);l=R.uniform(.42,2.4)
            off=R.uniform(-w.half+.54,w.half-.54)
            p,t,u=w.frame(s,off)
            a=R.uniform(.15,.55)
            turn=R.uniform(-.18,.2)
            v=t+u*turn;d=u-t*turn
            g=rectangle(p,v,d,-l,l,-a,a).buffer(.07,quad_segs=2)
            patch(g,tint([R.randint(64,84)]*3),target=repairs)
            patch(g.buffer(.026).difference(g),tint([52,51,48]),target=repairs)
    mistrais.paint(patch,bar,WHITE,FADED,YELLOW)
    lotissements.paint(patch,bar,WHITE,FADED)
    boyer.paint(patch,bar,stone,WHITE,FADED)
    juillet.paint(patch,bar,stone,WHITE,FADED)
    martin.paint(patch,bar,stone,WHITE,FADED)
    if WIDE:
        import fourchine_parking
        fourchine_parking.paint(bar,WHITE,FADED)
        # Allée du Lac. Project the seven bars on the sloping public
        # carriageway. The private bays are part of the pool apron.
        from etang import POOL
        for v in (21.35,22.18,23.01,23.84,24.67,25.5,26.33):
            bar([POOL.p(-5.25,-v),POOL.p(-3.719,-v-.217)],.403,WHITE)
    # Crosswalk ramp details, stone edges and gullies share one supporting mesh.
    print('paint',len(paint),'repairs',len(repairs),flush=True)
    deck=Projection(('road','parking','cobbles'))
    deck.add(mesh,paint,'stripe',rise=.0065,scale=2.2)
    deck.add(mesh,repairs,'repair',rise=.0032,scale=4.2,distance=165)
    deck.add(mesh,stone,'island',rise=.006,scale=2.2)
    del deck
    # Approach finish stops at the shoulder and lower towpath. Preserve all
    # photographed landings, including the bevel on the stair entrance.
    ramp=shp.union_all([paving.ramp(w,True) for w in data['paths'] if w['id'] in (27016817,364904252,171599803)])
    base=Projection(('path','sidewalk'),box(-239,327,-154,375))
    base.add(mesh,[(ramp,tint([246,239,237]))],'cycle',rise=.0045,scale=3.4,distance=460)
    del base
    print('projected',round(time.time()-start,1),flush=True)
    mesh.save()
if __name__=='__main__':build()
