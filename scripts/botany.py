"""Original foliage kit. Painted leaflet, bark, grass and distant crown atlases.
No photography is included. Each texture has a deterministic seed.
"""
import math,random
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from materials import TEX,field,fractal,save
from pathlib import Path
import cv2
R=random.Random(809)
pi=math.pi
def col(rgb,fac=1):return tuple(max(0,min(255,round(k*fac))) for k in rgb)
def paint(im,name):
    a=np.asarray(im).copy()
    # Dilate colour through transparent pixels for clean mipmapped silhouettes.
    for _ in range(3):
        spread=cv2.dilate(a[:,:,:3],np.ones((3,3),'u1'))
        a[:,:,:3]=np.where((a[:,:,3:4]>0),a[:,:,:3],spread)
    Image.fromarray(a).save(TEX/(name+'.png'),optimize=True)
def ellipse_leaf(d,x,y,ang,r,shade,width):
    dx=math.cos(ang)*r;dy=math.sin(ang)*r;u=-dy*width;v=dx*width
    col0=col((158,181,96),shade)
    tip=(x+dx,y+dy)
    half=(x+.55*dx,y+.55*dy)
    d.polygon([(x,y),(x+.36*dx+u*.88,y+.36*dy+v*.88),(half[0]+u,half[1]+v),tip,(half[0]-u,half[1]-v),(x+.38*dx-u,y+.38*dy-v)],fill=col0)
    d.polygon([(x,y),(x+.33*dx+u*.88,y+.33*dy+v*.88),(half[0]+u,half[1]+v),tip],fill=col(col0,1.14))
    if r>15:d.line([(x,y),tip],fill=col(col0,1.19),width=1)
def leaves(style):
    im=Image.new('RGBA',(768,768));d=ImageDraw.Draw(im)
    width=[.31,.27,.12,.19][style]
    def branch(x,y,ang,length,depth,b):
        for i in range(6):
            ang+=R.uniform(-.135,.135)
            x1=x+math.cos(ang)*length/6;y1=y+math.sin(ang)*length/6
            d.line([(x,y),(x1,y1)],fill=col((92,83,60),b),width=max(1,int((depth+1)*1.44-i*.44)))
            if depth and i>0:
                sign=1 if i%2 else -1
                branch(x1,y1,ang+sign*R.uniform(.6,1.2),length*R.uniform(.48,.68),depth-1,b*R.uniform(.83,1.17))
            if depth==0:
                for s in [-1,1]:
                    ellipse_leaf(d,x1,y1,ang+R.uniform(.15,1.5)*s,R.uniform(14,32),b*R.uniform(.64,1.18),width)
            x,y=x1,y1
    for i in range(8):
        a=-pi/2+(i-3.5)*.51+R.uniform(-.18,.18)
        branch(384+R.uniform(-45,45),451+R.uniform(-32,33),a,R.uniform(151,213),2,R.uniform(.62,1))
    return im.resize((512,512),Image.Resampling.LANCZOS)
def distant(style):
    im=Image.new('RGBA',(768,1024));d=ImageDraw.Draw(im)
    trunk=(77,66,47)
    cx=384;cy=1016;top=400
    d.polygon([(cx-19,cy),(cx-8,322),(cx+9,322),(cx+21,cy)],fill=trunk)
    samples=[]
    for i in range(67):
        a=R.random()*2*pi
        k=R.random()**.59
        x=math.cos(a)*k;z=math.sin(a)*k
        if style==1:x*=.67-.32*max(0,-z)
        px=384+x*285;py=416+z*305
        if style==2:py+=67*abs(x)
        bend=R.uniform(-44,44)
        d.line([(cx,880),(cx+bend,771),(px*.6+cx*.4,py+105),(px,py)],fill=col(trunk,R.uniform(.73,1.2)),width=R.randint(5,14))
        samples.append((px,py,k))
    for cx,cy,k in sorted(samples,key=lambda v:-v[1]):
        rad=R.uniform(58,125)
        fac=(1.34-cy/1024)*R.uniform(.78,1.04)
        for j in range(310):
            a=R.uniform(0,2*pi);r=R.random()**.58
            x=cx+math.cos(a)*rad*r*(.61 if style==1 else 1);y=cy+math.sin(a)*rad*r*(1.56 if style==2 else 1.04)
            width=R.uniform(4.5,17)*(1-r*.38)
            shade=fac*(1-.18*math.sin(a)*r)*R.uniform(.81,1.20)
            c=col((127,149,79),shade)
            d.ellipse((x-width,y-width*.82,x+width,y+width),fill=c)
            if j%3==0:
                d.line([(x,y),(x+width,y+width)],fill=col(c,1.24),width=2)
    return im.resize((384,512),Image.Resampling.LANCZOS)
def blades(style):
    im=Image.new('RGBA',(512,512));d=ImageDraw.Draw(im)
    for i in range(128):
        x=R.uniform(75,435);u=R.gauss((x-250)*.34,41)
        h=R.uniform(100,467)*(1-.37*abs(x-250)/255)
        w=R.uniform(1,6)
        c=col([(171,179,93),(182,169,93),(155,170,87),(142,151,78)][style],R.uniform(.43,1.08))
        d.polygon([(x,511),(x+u*.25-w,512-h*.61),(x+u,512-h),(x+u*.3+w,512-h*.57),(x+w*1.6,511)],fill=c)
        if i%9==0:
            y=512-h
            if style==2:
                for j in range(6):
                    a=j*pi/3
                    p=x+u+math.cos(a)*5;q=y+math.sin(a)*5
                    d.ellipse((p-4,q-4,p+4,q+4),fill=(234,222,184))
                d.ellipse((x+u-3,y-3,x+u+3,y+3),fill=(235,179,49))
            else:d.line([(x+u,y),(x+u-5,y+29)],fill=(195,175,115),width=3)
    return im
def main():
    for name,fn,w in [('sprays',leaves,512),('distant',distant,384),('blades',blades,512)]:
        im=Image.new('RGBA',(2*w,1024))
        for i in range(4):im.paste(fn(i),(w*(i%2),512*(i//2)))
        paint(im,name)
    a=field(1024,73,11)+field(1024,158,14)*.72+field(1024,303,56)*.49
    f=fractal(1024,9,7)
    h=a*.25+f*.092
    save('bark',np.array([104,91,71])+h[...,None]*46,h,2.4)
if __name__=='__main__':main()
