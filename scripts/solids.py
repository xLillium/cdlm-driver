"""Small, metric solid-modelling tools for the editable town and GPU mesh tiles.

Frame (s,d,h) follows an east/south baseline. The d axis lies to the right,
h is metres above the given datum. Linear vertex tints modulate tiled PBR maps.
"""
from functools import lru_cache
from collections import defaultdict
from math import hypot,sin,cos,tau
import numpy as np
from meshpack import Batch,tint

@lru_cache(maxsize=2048)
def colour(rgb):
    if isinstance(rgb,int):rgb=(rgb>>16,(rgb>>8)&255,rgb&255)
    return tuple((max(0,min(i,255))/255)**2.2 for i in rgb)

class Tiles:
    def __init__(self,size=170):
        self.size=size
        self.batches=defaultdict(Batch)
    def get(self,x,z,mat='detail',layer='street',distance=255):
        return self.batches[(int(x//self.size),int(z//self.size),mat,layer,distance)]
    def emit(self,pack):
        for (_,_,mat,layer,distance),b in self.batches.items():b.flush(pack,mat,layer,distance)
        self.batches.clear()

def material_uv(a,b,d,tile):
    x=tuple(b[i]-a[i] for i in range(3));y=tuple(d[i]-a[i] for i in range(3))
    u=hypot(*x)/tile;v=hypot(*y)/tile
    return ((0,0),(u,0),(u,v),(0,v))

# Keep hard normals at bevels and object corners. Cuboid sides are useful for
# profile strips as well as extrusions where the bottom is completely buried.
SIDES=((0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,7,6,5),(0,1,2,3))
def prism(batch,pts,c,tile=0,faces=6,shade=None):
    if isinstance(c,int):c=colour(c)
    for k in range(faces):
        a,b,d,e=SIDES[k]
        f=pts[a],pts[b],pts[d],pts[e]
        uv=material_uv(f[0],f[1],f[-1],tile) if tile else None
        batch.face(f,c if not shade else [c,c,shade,shade] if k<4 else shade if k==4 else c,uv,k<4)

class Frame:
    def __init__(self,x,z,y,dx=1.,dz=0.):
        self.x=x;self.z=z;self.y=y
        length=hypot(dx,dz)
        self.dx=dx/length;self.dz=dz/length
    def p(self,s,d,h):
        return (self.x+self.dx*s-self.dz*d,self.y+h,self.z+self.dz*s+self.dx*d)
    def at(self,s,d,h):
        x,y,z=self.p(s,d,h)
        return Frame(x,z,y,self.dx,self.dz)
    def xy(self,s,d):
        return (self.x+self.dx*s-self.dz*d,self.z+self.dz*s+self.dx*d)
    def local(self,x,z):
        x-=self.x;z-=self.z
        return (x*self.dx+z*self.dz,z*self.dx-x*self.dz)
    def box(self,batch,c,s,d,h,w,l,t,tile=0,faces=6,shade=None):
        a=w*.5;b=l*.5;v=t*.5
        p=self.p
        lo=h-v;hi=h+v
        pts=(p(s-a,d-b,lo),p(s+a,d-b,lo),p(s+a,d+b,lo),p(s-a,d+b,lo),
             p(s-a,d-b,hi),p(s+a,d-b,hi),p(s+a,d+b,hi),p(s-a,d+b,hi))
        prism(batch,pts,c,tile,faces,shade)
    def beam(self,batch,c,a,b,width,height=None,tile=0,faces=6):
        x,z,y=a;u,v,h=b
        dx=u-x;dz=v-z;dy=h-y
        at=hypot(dx,dz)
        if at<1e-6:
            return self.box(batch,c,x,z,(y+h)/2,width,height or width,abs(dy),tile,faces)
        # lateral axis is in the ground plane. The second offset follows the
        # plane normal, even on steeply raked braces and tapered piers.
        dx/=at;dz/=at
        r=(height or width)*.5/hypot(at,dy)
        a1=dz*width*.5;a2=-dx*width*.5
        u1=-dx*dy*r;u2=-dz*dy*r;u3=at*r
        pts=[]
        for sign in (-1,1):
            for (p,q,t),k in ((a,1),(b,1),(b,-1),(a,-1)):
                pts.append(self.p(p+a1*k+u1*sign,q+a2*k+u2*sign,t+u3*sign))
        prism(batch,pts,c,tile,faces)
    def post(self,batch,c,x,z,h,w,t,n=8,top=None,tile=0):
        c=colour(c) if isinstance(c,int) else c
        top=w if top is None else top
        r=[(cos(i*tau/n),sin(i*tau/n)) for i in range(n)]
        a=[self.p(x+u*w*.5,z+v*w*.5,h) for u,v in r]
        b=[self.p(x+u*top*.5,z+v*top*.5,h+t) for u,v in r]
        for j in range(n):
            f=a[j-1],a[j],b[j],b[j-1]
            batch.face(f,c,material_uv(f[0],f[1],f[-1],tile) if tile else None,True)
        for j in range(1,n-1):batch.face([b[0],b[j+1],b[j]],c)
    def face(self,batch,c,pts,uv=None,flip=False):
        batch.face([self.p(*p) for p in pts],colour(c) if isinstance(c,int) else c,uv,flip)
