"""Langeais double-track alignment, grade control and openings.

The line is stored west to east. Positive offset is the south bank side.
Axes, level crossing, measured pole positions, openings and platform lengths
use OSM and IGN HD. The transverse dimensions are fits or estimates.
"""
from geo import *
from solids import Frame
from scipy.spatial import cKDTree
# Half opening along rails, half span of deck including banking,
# skew of opening per lateral metre, deck depth, north/south faces.
PROFILES=[
    (2.20,3.54,.05,1.04,-4.73,5.62),
    (5.48,7.44,.0,1.09,-5.22,5.26),
    (2.13,3.13,.0,.81,-7.76,5.19),
    (1.84,2.88,.03,.87,-7.46,5.58),
    (4.39,7.68,-.17,1.04,-5.85,5.73),
    (2.12,3.26,.0,.92,-7.31,4.52),
    (3.77,5.18,.0,1.05,-7.60,6.35),
    (2.78,4.68,.0,1.14,-5.01,6.94),
    (2.78,4.22,-.04,1.06,-6.11,4.36),
    (2.96,4.23, .0,1.02,-5.30,5.25)]
class Line:
    def __init__(self):
        self.src=json.loads((WORK/'rail.json').read_bytes())
        self.pts=np.array(self.src['centre'])
        self.q=self.pts[:,:2]
        self.s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(self.q,axis=0),axis=1))]
        self.length=float(self.s[-1])
        self.cross=self.src['crossing']
        t=np.gradient(self.q,axis=0)
        self.t=t/np.linalg.norm(t,axis=1,keepdims=True)
        self.r=np.c_[-self.t[:,1],self.t[:,0]]
    def at(self,s):
        i=max(0,min(self.s.searchsorted(s)-1,len(self.s)-2))
        t=(s-self.s[i])/(self.s[i+1]-self.s[i])
        x,z,y,w=self.pts[i]+t*(self.pts[i+1]-self.pts[i])
        f=Frame(x,z,y,*self.t[i])
        f.width=w
        return f
    def spans(self):
        for i,(g,profile) in enumerate(zip(self.src['gaps'],PROFILES)):
            s=g['s']+(1.33 if i==1 else 1.95 if i==7 else 0)
            yield i,g,s,self.at(s),profile
    def axes(self):
        return [np.c_[self.q+self.r*self.pts[:,3:]*sign*.5,self.pts[:,2]] for sign in (-1,1)]
    def ground(self,data,field,dist):
        c=self.cross
        x=np.arange(max(X0,math.ceil(self.q[:,0].min())),min(X1,math.floor(self.q[:,0].max())))+.5
        z=np.floor(np.interp(x,self.q[:,0],self.q[:,1]))
        x,z=np.broadcast_arrays(x[:,None],z[:,None]+np.arange(-20,21)+.5)
        points=np.c_[x.ravel(),z.ravel()]
        points=points[(points[:,1]>Z0)&(points[:,1]<Z1)]
        _,i=cKDTree(self.q).query(points)
        delta=points-self.q[i]
        s=self.s[i]+np.sum(delta*self.t[i],axis=1)
        w=np.sum(delta*self.r[i],axis=1)
        h=self.pts[i,2]
        slip=abs(s-c+.42-w*.54)
        x,z=(points+MID).T.astype(int)
        # Keep the actual underpass road and flood channels below each span.
        depth=np.zeros(len(i));protect=np.zeros(len(i),bool)
        for k,g,u,frame,profile in self.spans():
            width,span,skew,base,n,l=profile
            b=np.abs(s-u-skew*w)
            low=(b<width+.15)&(w>n-3)&(w<l+3)
            protect|=(np.abs(s-u)<span)&(w>n-1)&(w<l+1)
            depth[low]=np.maximum(depth[low],(h[low]-g['floor'])*np.clip((width+.6-b[low])*1.9,0,1))
        old=field[z,x]
        edge=np.clip((5.5-np.abs(w))*.70,0,1)*np.clip((slip-4.9)*.74,0,1)
        edge[protect|((dist[z,x]<1.2)&(slip>6))]=0
        target=h-.36-.17*np.clip(np.abs(w)-3.,0,1)
        level=old+(target-old)*edge
        low=(depth>.25)&(dist[z,x]>1.15)
        level[low]=np.minimum(level[low],h[low]-depth[low]+.17)
        transition=np.clip((8.5-np.abs(w))*.44,0,1)*np.clip((7.5-slip)*.65,0,1)
        level+=(43.728-level)*transition
        field[z,x]=level
        grounds=data['grounds']
        rail=dict(axes=[pack(pts) for pts in self.axes()],stop=self.src['stop'],crossing=c,length=round(self.length,2),underpasses=[])
        for k,g,u,f,profile in self.spans():
            width,span,skew,base,n,l=profile
            name=g['name']
            ring=pack([f.xy(a,b) for a,b in [(-span,n),(span,n),(span,l),(-span,l)]])
            rail['underpasses'].append(dict(name=name,ring=ring,floor=g['floor'],ceiling=round(f.y-base,3)))
            for sign in [-1,1]:
                r=[]
                for b in (n-1.6,n,l,l+1.6):
                    a=b*skew+sign*(width+max(0,n-b,b-l)*.23)
                    r.append(f.xy(a,b))
                wall=r+[(x+sign*f.dx*.59,z+sign*f.dz*.59) for x,z in reversed(r)]
                grounds['solids'].append(dict(name='Voie ferrée · '+name,ring=pack(wall),base=g['floor']-.8,top=round(f.y-base,3)))
        # Save low platforms as walkable planes. Each section follows rail slope.
        for plat in self.src['platforms']:
            a,b,k=plat['start'],plat['end'],plat['side']
            stations=np.linspace(a,b,math.ceil((b-a)/10)+1)
            for s,t in zip(stations,stations[1:]):
                p,q=self.at(s),self.at(t)
                dh=(q.y-p.y)/(t-s);A=p.dx*dh;B=p.dz*dh
                C=p.y+.41-A*p.x-B*p.z
                ring=[p.xy(0,k*3.47),q.xy(0,k*3.47),q.xy(0,k*7.68),p.xy(0,k*7.68)]
                grounds['floors'].append(dict(name='Quai',ring=pack(ring),plane=[A,B,C]))
        # There is no open way through the embankment except these openings.
        data['railway']=rail
