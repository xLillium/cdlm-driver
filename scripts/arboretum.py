"""Grow leaf clusters around branch forks and rasterise far canopy impostors.

A second depth projection estimates direct illumination per tuft. No sky,
photographic tree or ground pixels are embedded in the atlas. Tree coordinates
are in metres (horizontal, vertical, towards the observer) before atlas fitting.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image
import cv2
from materials import TEX
pi=math.pi
def vector(angle,width,h):
    return np.array([math.cos(angle)*width,h,math.sin(angle)*width])
def normalized(a):
    return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1.e-6)
def plant(style,W=512,H=640):
    rng=np.random.default_rng(85583+style*109)
    mix=rng.uniform
    pine=style==4
    low=style>=5
    pole=style==1
    river=style==2
    branches=[];heads=[]
    hue=np.array([(111,127,59),(119,139,73),(121,142,96),(92,119,61),(77,100,70),
                  (101,121,55),(80,109,49),(137,146,69)][style],dtype=np.float32)
    def twig(a,b,r):
        bend=a*.41+b*.59+vector(mix(0,6.28),mix(.047,.16),mix(-.11,.25))
        branches.extend([(a,bend,r),(bend,b,r*.64)])
    def head(center,scale,k):
        for i in range(k):
            p=center+vector(mix(0,6.28),mix(.07,.61)*scale,mix(-.51,.59)*scale)
            radius=np.array([mix(.43,.88),mix(.43,.84),mix(.38,.84)])*scale
            if pine:radius[1]*=.56
            if river:radius[1]*=1.46
            heads.append((p,radius))
    if pine:
        root=np.zeros(3)
        twig(root,vector(.42,.07,9.96),.167)
        for i in range(109):
            t=(i+mix(0,.84))/109
            angle=2.4*i+mix(-.55,.55)
            start=vector(.4,.062*t,1.+8.98*t)
            width=(1.03-t)**.819*mix(2.42,3.98)
            for k in range(3):
                tip=start+vector(angle+mix(-.17,.17),width*(.4+k*.298),mix(-.255,.29)-width*.06)
                twig(start,tip,.037*(1.16-t))
                head(tip,.41*(1-t*.58),4)
    else:
        sets=9 if low else 4 if not pole else 2
        origin=np.zeros(3)
        alpha=mix(0,2*pi)
        base=vector(alpha,mix(.04,.31),.35 if low else 2.64 if style==3 else 1.77)
        twig(origin,base,.205 if not low else .1)
        for i in range(sets):
            az=i*2*pi/sets+mix(-.42,.42)+alpha
            length=9.91 if i==0 else mix(6.7,9.14)
            if low:length=mix(4.1,7.44)
            lean=(mix(.3,.55) if i==0 else mix(.66,1.75))*(.45 if pole else 1.28)
            top=vector(az,lean,length)
            main=base*.52+top*.48+vector(az,.48,mix(-.59,.41))
            twig(base,main,.115);twig(main,top,.061)
            for j in range(7 if low else 23 if pole else 12):
                t=mix(.08,.99)
                a=base+(main-base)*2*t if t<.5 else main+(top-main)*(2*t-1)
                angle=az+mix(-1.6,1.63) if i else az+2.39*j
                extent=math.sin((.12+.85*t)*pi)**.62
                if pole:extent*=.45
                if low:extent*=1.33
                outer=a+vector(angle,mix(1.11,2.77)*extent,mix(.7,1.87)-t*.55)
                elbow=.45*a+.55*outer+vector(angle+1.6,mix(-.245,.245),mix(-.14,.33))
                twig(a,elbow,.063);twig(elbow,outer,.037)
                for n in range(6):
                    end=outer*.86+elbow*.14+vector(angle+mix(-2.31,2.31),mix(.11,1.04),mix(-.52,1.02))
                    if river:end[1]-=mix(.33,.9)
                    twig(elbow,end,.019)
                    head(end,mix(.545,.939),4 if n else 7)
            head(top,.77,5)
    centers,sz=map(np.asarray,zip(*heads))
    radii=sz*np.array([1.13,1.10,1.12])
    n=460 if not pine else 175
    norm=normalized(rng.standard_normal((len(heads),n,3)))
    spread=(mix(.001,1,(len(heads),n,1))**.35)*radii[:,None,:]
    leaf=centers[:,None,:]+norm*spread
    leaf[:,:,1]+=np.sin(leaf[:,:,0]*6.32)*.055+np.sin(leaf[:,:,2]*4.7)*.052
    if pine:leaf[:,:,1]+=np.cos(leaf[:,:,0]*11.23)*.082
    cloud=leaf.reshape(-1,3)
    # Centre on the trunk and keep the silhouette asymmetric.
    half=max(abs(cloud[:,0].min()),cloud[:,0].max())*1.013
    high=np.max(cloud[:,1])*1.018
    space=np.array([W*.48/half,-(H-12)/high,W*.47/half])
    offset=np.array([W*.5,H-3,0.])
    frame=np.zeros((H,W,4),'u1')
    for start,end,r in branches:
        a,b=((np.array([start,end])*space+offset)[:,:2]).astype(int)
        width=max(1,int(round(r*1.64*space[0])))
        tone=.62+.041*end[1]
        cv2.line(frame,tuple(a),tuple(b),(71*tone,63*tone,50*tone,255),width,cv2.LINE_AA)
        if width>4:cv2.line(frame,tuple(a-[width//4,0]),tuple(b-[width//4,0]),(103*tone,96*tone,79*tone,255),max(1,width//4),cv2.LINE_AA)
    normal=normalized(norm.reshape(-1,3)*.84+normalized(cloud-[0,high*.65,0])*.79)
    sun=normalized(np.array([-.57,.811,.42]))
    right=normalized(np.cross([0,1,0],sun))
    up=np.cross(sun,right)
    p=cloud@np.stack([right,up,sun],axis=1)
    s=np.rint((p[:,:2]-p[:,:2].min(axis=0))*27).astype(int)
    depth=np.full((s[:,1].max()+2,s[:,0].max()+2),-12,'f4')
    np.maximum.at(depth,(s[:,1],s[:,0]),p[:,2])
    depth=cv2.dilate(depth,np.ones((3,3),'u1'))
    exposed=np.exp(-np.maximum(0,depth[s[:,1],s[:,0]]-p[:,2])*.956)
    sky=np.clip(cloud[:,1]/high,0,1)
    sunlit=np.clip(normal@sun,-.24,1)
    energy=(.378+.341*sky+.20*normal[:,1]+(.53+.462*sunlit)*exposed)*mix(.65,1.32,len(cloud))
    colors=np.clip(energy[:,None]*hue+np.array([-2,0,9])+exposed[:,None]*[12,7,-4],13,223).astype('u1')
    # Z-buffer small elongated leaf marks from near and far forks.
    xy=cloud*space+offset
    screen=xy[:,:2].astype(int)
    order=np.argsort(xy[:,2])
    takes=screen[order,1]*W+screen[order,0]
    valid=(screen[order,1]>1)&(screen[order,1]<H-2)
    order=order[valid];takes=takes[valid]
    index=np.full((H*W),-1,dtype='i4')
    ranks=np.arange(len(takes),dtype='i4')
    for dx,dy in [(0,0),(-1,0),(0,1),(1,0),(0,-1),(-1,-1),(1,1)]:
        np.maximum.at(index,takes+dy*W+dx,ranks)
    out=frame.reshape(-1,4)
    at=index>=0
    out[at,:3]=colors[order[index[at]]];out[at,3]=255
    return frame

def dilate(a):
    # Pad the leaf colours through alpha gaps before computing mipmaps.
    mask=a[:,:,3]
    present=(mask>4).astype('u1')
    color=a[:,:,:3].copy()
    for _ in range(5):
        blur=cv2.boxFilter(color.astype('f4'),-1,(3,3),normalize=False)
        has=cv2.boxFilter(present.astype('f4'),-1,(3,3),normalize=False)
        color=np.where(present[:,:,None]!=0,color,blur/np.maximum(1,has)[:,:,None]).astype('u1')
        present=(has>0).astype('u1')
    return np.dstack((color,mask))
if __name__=='__main__':
    all=[]
    for i in range(8):
        f=plant(i)
        print(i,round((f[:,:,3]>100).mean(),3),flush=True)
        all.append(dilate(f))
    atlas=np.vstack([np.hstack(all[:4]),np.hstack(all[4:])])
    Image.fromarray(atlas).save(TEX/'bocage.webp',quality=92,exact=True,method=5)
