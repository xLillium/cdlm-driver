"""Existing A85 and the twin Langeais viaduct over Rue de Tours and the railway.

Only the two surveyed through carriageways. No future interchange or slips.
The bridge lengths, outer widths and pier count are from contractor references.
Levels follow class 17 laser returns. Sections, bearings and intermediate
supports are estimates fitted to the street views, road and rail clearances.
"""
from geo import *
from meshpack import MeshPack,tint
from solids import Frame,Tiles,prism,colour
from scipy.ndimage import gaussian_filter1d,median_filter
from scipy.spatial import cKDTree

ROAD=0xebe8e3
WHITE=0xeee9da
SILVER=0xa8acb1
WEB=0x38536b
CONCRETE=0xe7ded2
class Axis:
    def __init__(self,line,b,field):
        self.forward=line.coords[0][0]<line.coords[-1][0]
        if not self.forward:line=line.reverse()
        self.a=line.project(Point(b.coords[0]));self.b=line.project(Point(b.coords[-1]))
        self.a,self.b=sorted([self.a,self.b])
        self.L=line.length
        self.length=self.b-self.a
        self.bridgeWidth=10.35 if self.forward else 16.
        p=segments(line.coords,1.42)
        self.s=np.linspace(0,self.L,len(p))
        self.q=p
        u=np.gradient(p,axis=0);u/=np.linalg.norm(u,axis=1,keepdims=True)
        self.u=u;self.r=np.c_[-u[:,1],u[:,0]]
        stations=self.s-self.a
        self.deck=np.clip(1.-np.maximum(-stations,stations-self.length)/32.,0,1)
        # Overhead returns follow y=67.69/67.32 - 0.0206 s within ~0.3 m.
        self.top=(67.69 if self.forward else 67.32)-.0206*stations
        h=sample(field,*p.T)
        h=gaussian_filter1d(median_filter(h,11),5)
        self.y=h+(self.top-h)*self.deck
        self.width=9.87+self.deck*(self.bridgeWidth-9.87)
        # Align the steel edge lines with the outside lips and median seen on
        # the orthophoto. On the eastbound bridge the surveyed lip lies ~6.1
        # metres towards the Loire from the OSM line.
        self.offset=self.deck*(.94 if self.forward else -1.84)
    def at(self,s):
        i=max(0,min(self.s.searchsorted(s)-1,len(self.s)-2))
        t=(s-self.s[i])/(self.s[i+1]-self.s[i])
        def v(q):return q[i]+t*(q[i+1]-q[i])
        p=v(self.q)+v(self.offset)*v(self.r)
        f=Frame(*p,float(v(self.y)),*v(self.u))
        f.width=float(v(self.width));f.road=-float(v(self.offset))
        return f

def piers(axis,tiles,field,solids):
    # Numbered west to east. Confirm enough clearance for the real crossing
    # at s 141.9 and 151.2, and the two tracks near s 532 and 542.
    length=axis.length
    first=61.1 if axis.forward else 50.8
    for i,station in enumerate(np.linspace(first,length-48.7,10)):
        f=axis.at(axis.a+station)
        low=float(sample(field,f.x,f.z))-f.y-1.6
        concrete=tiles.get(f.x,f.z,'concrete','street',1480)
        metal=tiles.get(f.x,f.z,'galvanised','street',760)
        shade=tiles.get(f.x,f.z,'detail','street',410)
        dx=1.35;dz=2.38
        top=-3.48
        flare=axis.bridgeWidth*.39
        knee=top-2.46
        if low>=knee:low=knee-.78
        # Eight-sided shafts, formwork ribs and flared cross-heads.
        bevel=.41
        def row(h,w,d,r):
            return [f.p(x,z,h) for x,z in [(-w+r,-d),(w-r,-d),(w,-d+r),(w,d-r),(w-r,d),(-w+r,d),(-w,d-r),(-w,-d+r)]]
        a=row(low,dx,dz,bevel)
        b=row(knee,dx,dz,bevel)
        c=row(top-.61,dx+.14,flare-.025,bevel)
        d=row(top,dx+.14,flare,.30)
        for k,rim in enumerate([(a,b),(b,c),(c,d)]):
            p,q=rim
            for j in range(8):
                size=math.dist(p[j-1],p[j])/3.9;height=math.dist(p[j],q[j])/3.9
                concrete.face([p[j-1],p[j],q[j],q[j-1]],colour(CONCRETE if k!=1 else 0xcac0b2),[(0,0),(size,0),(size,height),(0,height)],True)
        f.box(concrete,0xa89b8d,0,0,top-.12,dx*2+.22,flare*2-.18,.23,3.8)
        f.box(concrete,0xb6b0a7,0,0,low+.75,dx*2+.54,dz*2+.63,1.46,3.8)
        for sign in (-1,1):
            o=axis.bridgeWidth*.278*sign
            f.box(metal,0x4f565b,0,o,top+.138,1.02,1.17,.302)
            f.box(metal,0x7e8184,0,o,top+.26,1.24,1.37,.11)
            for x in (-1,1):
                f.box(concrete,0xb3ada2,x*(dx+.016),sign*.76,(knee+low)*.5,.047,.165,knee-low,3.4)
                for h in np.arange(knee-1.45,low,-1.5):
                    f.box(shade,0x746e67,x*(dx+.007),.94*sign,h,.029,1.98,.026)
        ring=[(p[0],p[2]) for p in a]
        solids.append(dict(name='Viaduc A85 · '+str(i+1),ring=pack(ring),base=round(f.y+low,2),top=round(f.y+knee,2)))
    for s in (axis.a,axis.b):
        f=axis.at(s)
        concrete=tiles.get(f.x,f.z,'concrete','street',1480)
        f.box(concrete,CONCRETE,0,0,-12.1,2.1,f.width+.2,23.5,3.5)
        for sign in (-1,1):
            f.box(concrete,0xc0b5a8,(-2 if s==axis.a else 2),sign*(f.width*.5-.19),-4.9,4.6,.59,9.86,3.5)

def skin(A,T,field,solids):
    street=[]
    snaps=np.unique(np.r_[np.linspace(0,A.L,math.ceil(A.L/4.)+1),A.a,A.b])
    frames=[A.at(s) for s in snaps]
    tracks=[]
    for f in frames:tracks.append([*f.xy(0,f.road),f.y])
    for n,(s,t) in enumerate(zip(snaps,snaps[1:])):
        p=frames[n];q=frames[n+1]
        a=p.width*.5;b=q.width*.5
        deck=A.a<=(s+t)*.5<=A.b
        far=1270 if deck else 760
        road=T.get(p.x,p.z,'road','base',far)
        cement=T.get(p.x,p.z,'concrete','street',far)
        iron=T.get(p.x,p.z,'galvanised','street',650)
        mark=T.get(p.x,p.z,'stripe','decal',390)
        def band(batch,color,l,r,j,k,y=0,h=None,tile=4.2,flip=False):
            if h is None:h=y
            v=math.hypot(r-l,h-y)/tile
            uv=[(s/tile,0),(s/tile,v),(t/tile,v),(t/tile,0)]
            batch.face([p.p(0,l,y),p.p(0,r,h),q.p(0,k,h),q.p(0,j,y)],colour(color),uv,flip)
        def spine(batch,color,l,r,w,y,h):
            band(batch,color,l-w/2,l+w/2,r-w/2,r+w/2,y)
            band(batch,color,l+w/2,l-w/2,r+w/2,r-w/2,h)
            for k in (-1,1):band(batch,color,l+k*w/2,l+k*w/2,r+k*w/2,r+k*w/2,y,h,flip=k<0)
        band(road,ROAD,-a,a,-b,b)
        # Shoulders and central dashes.
        for x in (-3.48,0,3.48):
            if not x and n%4!=0:continue
            u=p.road+x;v=q.road+x
            band(mark,WHITE,u-.079,u+.079,v-.079,v+.079,.014)
        for side in (-1,1):
            l=a*side;r=b*side
            if deck:
                band(cement,CONCRETE,l,l,r,r,.06,-.53,flip=side<0)
                spine(cement,0xc4bdaf,l-side*.21,r-side*.21,.435,.229,-.12)
            else:
                band(cement,0x887f73,l,l+side*1.05,r,r+side*1.05,0,-.8,flip=side<0)
            l-=side*.18;r-=side*.18
            for y in (.63,.93) if deck else (.68,):
                band(iron,SILVER,l,l,r,r,y+.094,y-.094)
                band(iron,0xd7d8d1,l-.085,l+.085,r-.085,r+.085,y+.094)
            p.box(iron,0xa8a49e,0,l,.468,.13,.115,.96)
            if deck:p.box(iron,0xb1aeac,(t-s)*.5,l,.468,.13,.115,.96)
        if not deck:continue
        band(cement,0x9f9585,a,-a,b,-b,-.53)
        # The two plate girders carry the lighter, closely spaced diaphragms.
        for side in (-1,1):
            l=a*.556*side;r=b*.556*side
            band(iron,WEB,l,l,r,r,-.48,-3.15)
            spine(iron,0x243b51,l,r,.83,-3.085,-3.196)
            spine(iron,0x30475e,l,r,.72,-.509,-.648)
            p.box(iron,0x273b4e,0,l,-1.853,.057,.342,2.49)
        p.box(iron,0x344354,0,0,-.859,.15,a*1.115,.666)
        p.box(iron,0x243847,0,0,-1.184,.33,a*1.115,.081)
    piers(A,T,field,solids)
    return pack(tracks if A.forward else tracks[::-1])

def main():
    data=json.loads((WORK/'land.json').read_bytes())
    all_rows=data['motorway']
    merged=shp.line_merge(shp.MultiLineString([LineString(r['pts']) for r in all_rows]),directed=True)
    packfile=MeshPack('autoroute')
    T=Tiles(239);field=np.load(WORK/'terrain.npy')
    rows=[];solids=[];sides=[]
    for l in lines(merged):
        line=l.intersection(GUARD)
        forward=line.coords[0][0]<line.coords[-1][0]
        b=next(w for w in all_rows if w['bridge'] and (w['pts'][0][0]<w['pts'][-1][0])==forward)
        axis=Axis(line,LineString(b['pts']),field)
        tracks=skin(axis,T,field,solids)
        rows.append(tracks)
        # Keep all vehicles on the correct side of the continuous guardrail.
        side=1 if forward else -1
        left=[]
        for s in np.linspace(0,axis.L,math.ceil(axis.L/5.5)+1):
            f=axis.at(s);x,z=f.xy(0,side*(f.width*.5-.18))
            left.append([x,z,f.y])
        sides.append(pack(left))
    T.emit(packfile);packfile.save()
    zipdata(OUT/'autoroute.json.gz',dict(lanes=rows,solids=solids,sides=sides))
    print('viaduct works',len(solids),'through axes',len(rows))
if __name__=='__main__':main()
