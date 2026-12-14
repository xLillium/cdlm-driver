"""Original ground microsurfaces and grass seed heads for the Loire valley.

A surface tile represents 4.6 m of soil, and the verge atlas eight distinct
fore- and background bunches in four variations. Each run uses local seeds.
"""
import math
import numpy as np
from PIL import Image,ImageDraw
from materials import field,fractal,normal,unit,save,TEX
from arboretum import dilate
import cv2

def thatch(n=1024):
    rng=np.random.default_rng(95442)
    a=field(n,9,10)*1.17+field(n,38)*.41
    grain=rng.standard_normal((n,n),dtype='f4')
    ground=field(n,239,319)*.38+grain*.51+field(n,444)*.29
    # Lay individual grass blades in wind-blown whorls with a periodic edge.
    mat=np.zeros((n+72,n+72),'f4')
    which=np.zeros_like(mat)
    z,x=rng.integers(0,n,(2,124800));t=a[z,x]+rng.normal(0,.889,len(x))
    l=rng.uniform(6,29,len(x))
    u=np.rint(np.cos(t)*l).astype(int);v=np.rint(np.sin(t)*l).astype(int)
    value=rng.uniform(-.68,1.19,len(x));light=rng.uniform(-.8,1.1,len(x))
    for k in range(len(x)):
        p=(int(x[k]+36),int(z[k]+36));q=(int(p[0]+u[k]),int(p[1]+v[k]))
        cv2.line(mat,p,q,float(value[k]),1)
        cv2.line(which,p,q,float(light[k]),1)
    def wrap(m):
        m[36:72]+=m[n+36:]
        m[n:n+36]+=m[:36]
        m[:,36:72]+=m[:,n+36:]
        m[:,n:n+36]+=m[:,:36]
        return m[36:n+36,36:n+36]
    line=wrap(mat);fibres=wrap(which)
    turf=fractal(n,4,8,.729)
    blades=unit(.447+.099*turf+.26*line+.081*ground+.041*a)
    bare=unit(.491+.057*fractal(n,5,7,.74)+.179*ground)
    flow=unit(.487+.194*field(n,7,9)+.144*field(n,19,17)+.088*field(n,112)+fibres*.165)
    # Store separate grain / blade / variation channels, sampled as linear data.
    save('thatch',np.stack([blades,bare,flow],2)*255,ground*.11+line*.25+turf*.21,.89)

def grass(k):
    rng=np.random.default_rng(34170+k)
    w=768
    img=Image.new('RGBA',(w,w));d=ImageDraw.Draw(img)
    tint=np.array([(132,150,71),(202,177,106),(131,149,69),(102,140,82)][k])
    def col(c,f=1):
        return tuple(max(5,min(252,int(a*f))) for a in c)
    # A band of clumps with gaps, broad low leaves and split flowering spikes.
    for j in range(13):
        cx=rng.uniform(.09,.915)*w
        stem=rng.uniform(.33,.905)*w*(.815 if k==2 else 1)
        wind=rng.uniform(-72,59)+43
        for a in range(23 if k!=3 else 14):
            x=cx+rng.uniform(-34,34);h=stem*rng.uniform(.372,1.126)
            b=rng.normal(wind,.171*w)
            b=np.clip(b,-x+3,w-x-3)
            f=rng.uniform(.585,1.21)
            breadth=rng.uniform(1,3.8) if k!=3 else rng.uniform(2.4,6.1)
            p=(x,w-1);m=(x+.28*b,w-.61*h);q=(x+b,w-h)
            d.polygon([(x-breadth,w),(m[0]-breadth*.63,m[1]),q,(m[0]+breadth*.78,m[1]),(x+breadth,w)],col(tint,f))
            d.line([m,q],fill=col(tint,f*1.17))
            if k in [1,3] and a%8==0:
                x,y=q;L=rng.uniform(22,72);off=.47*b/h*L
                d.line([(x,y),(x+off,y-L)],fill=col((242,216,149),f),width=2)
                for i in range(9):
                    u=i/9;sg=(-1)**i
                    d.line([(x+off*u,y-L*u),(x+off*u+sg*5,y-L*u-9)],fill=col((236,215,156),f),width=3)
            if k==2 and a%10==0:
                x,y=q
                for i in range(6):
                    angle=math.pi*i/3
                    u=x+6*math.cos(angle);v=y+5*math.sin(angle)
                    d.ellipse((u-3.23,v-2.8,u+3.23,v+2.8),fill=col((243,235,216),f))
                d.ellipse((x-3.6,y-3.1,x+3.6,y+3.2),fill=col((249,186,55),f))
    return dilate(np.asarray(img.resize((512,512),Image.Resampling.LANCZOS)))

if __name__=='__main__':
    thatch()
    A=[grass(k) for k in range(4)]
    Image.fromarray(np.vstack([np.hstack(A[:2]),np.hstack(A[2:])])).save(TEX/'graminees.webp',quality=96,exact=True)
