"""Solid, surveyed roof skins with party steps, ridges and metal roof drainage."""
from geo import *
from meshpack import Batch,tint
from solids import Frame,colour
from scipy.spatial import cKDTree
import random

def face3(p,q,v,h):return [(p[0],v,p[1]),(q[0],h,q[1])]
def clamp(v,a,b):return max(a,min(b,v))
def angle(p,q):
    u=q[0]-p[0];v=q[1]-p[1];l=math.hypot(u,v)
    return u/l,v/l,l
class Facet:
    def __init__(self,row,low,high):
        self.p=shp.orient_polygons(Polygon(row['ring'],row['holes']))
        self.lo=low;self.hi=high
        self.a,self.b,self.c=row['plane']
        self.slope=math.hypot(self.a,self.b)
    def h(self,x,z):
        return clamp(self.a*x+self.b*z+self.c,self.lo,self.hi)
    def surface(self,dst,mat,col):
        a,b=self.a,self.b
        pitch=self.slope
        length=math.hypot(1,pitch)
        # Keep every slate course horizontal regardless of the orientation
        # of its parent polygon. Nominal exposed course height is 145 mm.
        if pitch<.035:a,b=0.,1.;pitch=1.
        u,v=b/pitch,-a/pitch
        if self.slope<.135:mat='sheet'
        pieces=shp.get_parts(shp.constrained_delaunay_triangles(self.p))
        for tri in shp.get_coordinates(pieces).reshape(-1,4,2)[:,:3]:
            if (tri[1,0]-tri[0,0])*(tri[2,1]-tri[0,1])>(tri[1,1]-tri[0,1])*(tri[2,0]-tri[0,0]):tri=tri[::-1]
            verts=[(x,self.h(x,z),z) for x,z in tri]
            uv=[((x*u+z*v)/3.3,(z*u-x*v)*length/2.63) for x,z in tri]
            dst[mat].face(verts,col,uv)
class SurveyRoof:
    def __init__(self,row,poly,batch,kind,col,full):
        self.row=row
        self.p=poly
        self.batch=batch
        self.rim=[]
        self.full=full
        self.faces=[]
        self.ids=[]
        self.ridge=[]
        self.mat=kind
        lo,hi=row['span']
        self.faces=[Facet(p,lo,hi) for p in row['facets']]
        self.outer=[(w.p,shp.get_coordinates(w.p)) for w in self.faces]
        self.hull=poly.boundary
        self.lo=lo;self.hi=hi
        for i,f in enumerate(self.faces):
            if not f.p.is_valid:f.p=shp.make_valid(f.p)
            f.surface(batch,kind,col)
            for poly in polys(f.p):
                for ring in [poly.exterior,*poly.interiors]:
                    pts=list(ring.coords)
                    for a,b in zip(pts,pts[1:]):
                        if math.hypot(a[0]-b[0],a[1]-b[1])<.001:continue
                        self.edge(f,i,a,b)
        self.top=max([f.h(x,z) for f in self.faces for x,z in shp.get_coordinates(f.p)])
    def facet(self,x,z):
        for f in self.faces:
            if shp.intersects_xy(f.p,x,z):return f
        q=Point(x,z)
        return min(self.faces,key=lambda f:q.distance(f.p))
    def height(self,p):return self.facet(*p).h(*p)
    def edge(self,f,i,a,b):
        dx,dz,l=angle(a,b)
        x,z=(a[0]+b[0])*.5,(a[1]+b[1])*.5
        h=f.h(*a);k=f.h(*b)
        frame=Frame(a[0],a[1],0,dx,dz)
        mid=Point(x,z)
        if self.hull.distance(mid)<.00025:
            self.rim.append((a,b,f))
            return
        n=None
        for j,g in enumerate(self.faces):
            if g is f:continue
            if g.p.distance(mid)<.00023:
                if i>j:return
                n=g;break
        if not n:return
        m=n.h(*a);v=n.h(*b)
        step=max(abs(h-m),abs(k-v))
        if step>.032:
            # Close roof steps on both sides. Adjacent slopes may cross.
            verts=face3(a,b,h,k)+face3(b,a,v,m)
            self.batch['gables'].face(verts,colour(0xdbd1be),[(0,h/3.5),(l/3.5,k/3.5),(l/3.5,v/3.5),(0,m/3.5)])
        if l<.29 or step>.49:return
        height1=max(h,m)+.006;height2=max(k,v)+.006
        peak=f.a*dz-f.b*dx>0
        if peak and (l>1 or self.full):
            mat=self.batch['capping']
            for side in (-1,1):
                u=side*.095
                verts=[frame.p(0,u,height1-.048),frame.p(l,u,height2-.048),frame.p(l,0,height2+.048),frame.p(0,0,height1+.048)]
                mat.face(verts,colour(0x88847b if self.mat!='tiles' else 0xbb7350),flip=side<0)
            if l>1.3:self.ridge.append((a,b,height1,height2))
        elif self.full:
            self.batch['capping'].face([frame.p(0,-.077,height1+.037),frame.p(0,.077,height1+.037),
                          frame.p(l,.077,height2+.037),frame.p(l,-.077,height2+.037)],colour(0x6a7074))
    def outline(self,a,b):
        # Break every wall exactly at the regional edges that touch it.
        dx,dz,l=angle(a,b)
        result=[]
        for p,q,f in self.rim:
            cross0=(p[0]-a[0])*dz-(p[1]-a[1])*dx
            cross1=(q[0]-a[0])*dz-(q[1]-a[1])*dx
            if abs(cross0)>.001 or abs(cross1)>.001:continue
            u=(p[0]-a[0])*dx+(p[1]-a[1])*dz
            v=(q[0]-a[0])*dx+(q[1]-a[1])*dz
            start,end=max(0,min(u,v)),min(l,max(u,v))
            if end-start>.00001:result.append((start,end,f))
        result.sort(key=lambda q:q[0])
        if not result or sum(t-s for s,t,_ in result)<l-.001:
            result=[(0,l,self.facet((a[0]+b[0])*.5,(a[1]+b[1])*.5))]
        rows=[]
        for i,(start,end,f) in enumerate(result):
            if i==0:start=0
            if i==len(result)-1:end=l
            u=f.h(a[0]+dx*start,a[1]+dz*start)
            v=f.h(a[0]+dx*end,a[1]+dz*end)
            rows.append((start,end,u,v,f))
        return rows
    def soffit(self,w,lines,show,old):
        for l,r,ya,yb,face in lines:
            if r-l<.026:continue
            fade=colour(0x776b59 if old else 0x585858)
            zinc=colour(0x838581)
            x=-w.tz*face.a+w.tx*face.b
            w0=.126 if old else .192
            y0=ya+clamp(x*w0,-.14,.075)
            y1=yb+clamp(x*w0,-.14,.075)
            # Use two profiles along the rake with a folded dark lower lip.
            h=self.batch['capping']
            h.face([w.p(l,ya),w.p(r,yb),w.p(r,y1,w0),w.p(l,y0,w0)],colour(0x4c535b if self.mat!='tiles' else 0x88513a))
            h.face([w.p(l,y0-.10,w0),w.p(r,y1-.10,w0),w.p(r,y1,w0),w.p(l,y0,w0)],zinc)
            if not show:continue
            h.face([w.p(l,ya-.1),w.p(r,yb-.1),w.p(r,y1-.1,w0),w.p(l,y0-.1,w0)],fade)
            if abs(y0-y1)<.22*(r-l) and x<.11:
                d=self.batch['gutter']
                for x0,j0,x1,j1 in [(0,.016,.02,-.067),(.02,-.067,.095,-.078),(.095,-.078,.129,-.042),(.129,-.042,.118,.016)]:
                    d.face([w.p(l,y0+j0,w0+x0),w.p(r,y1+j0,w0+x0),w.p(r,y1+j1,w0+x1),w.p(l,y0+j1,w0+x1)],zinc)
                if old:
                    d.face([w.p(l,ya-.11),w.p(r,yb-.11),w.p(r,yb-.255,.071),w.p(l,ya-.255,.071)],colour(0xc3b89e))
                    d.face([w.p(l,ya-.265,.10),w.p(r,yb-.265,.10),w.p(r,yb-.198,.10),w.p(l,ya-.198,.10)],colour(0xe4d5bb))
