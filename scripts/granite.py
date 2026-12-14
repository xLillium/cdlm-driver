"""Original road materials for Rue Gambetta.

The colours are estimates against the Panoramax ground sequence. All cells,
joints, chips, tar, oxidation and ironwork are constructed in metric space.
Convention: the origin of each chart is its lower left UV corner.
"""
from pathlib import Path
import math
import cv2
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/textures'
F=np.float32
def sat(x):return np.clip(x,0.,1.)
def fall(x,width):return np.exp(-np.square(x/width))
def mix(a,b,t):return a+(b-a)*t
def colour(a):return F(a)
def rgb(a):return a[...,None]
def grid(w,h,length,width,seed):
    rng=np.random.default_rng(seed)
    y,x=(np.mgrid[0:h,0:w].astype('f4')+.5)
    x/=w;y/=h
    def noise(pitch):
        if not pitch:return rng.standard_normal((h,w),dtype='f4')
        a,b=max(2,round(length/pitch)),max(2,round(width/pitch))
        v=rng.standard_normal((b,a),dtype='f4')
        return cv2.remap(v,x*a,y*b,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
    return x*length,y*width,noise,rng

def save(key,albedo,mm,rough,ppm):
    # mm of relief into a physical tangent-space slope. Downsample the
    # scalar roughness channel, retaining high-frequency joints in normals.
    x=(np.roll(mm,1,1)-np.roll(mm,-1,1))*(ppm*.0005)
    y=(np.roll(mm,1,0)-np.roll(mm,-1,0))*(ppm*.0005)
    unit=np.sqrt(x*x+y*y+1)
    n=127.5+127.5*np.stack([x/unit,y/unit,1/unit],axis=2)
    r=cv2.resize(rough,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)
    for code,img,q in [('',albedo,91),('-n',n,88),('-r',np.repeat(rgb(r),3,axis=-1),84)]:
        path=OUT/(key+code+'.webp')
        assert np.isfinite(img).all()
        im=Image.fromarray(np.uint8(np.clip(img[::-1]+.5,0,255)))
        im.save(path,quality=q,method=4)
        print(path.name,im.size,path.stat().st_size,np.round(img.mean(axis=(0,1)),2),flush=True)

def calade():
    # 24 courses, each 132 mm high, 144 mm nominal along the road.
    # Split the stone with opposed wedges, then ease the corners. The
    # along-course offset is inherited by neighbouring blocks at a joint.
    n=1536;side=3.168
    x,y,f,rng=grid(n,n,side,side,371301)
    y0=y+f(.33)*.0019+f(.04)*.00088
    row=np.floor(y0/.132).astype(np.int32)%24
    phase=rng.uniform(-.135,.135,24).astype('f4')[row]
    dx=x/.144+.5*(row%2)+phase+f(.21)*.017+f(.026)*.007
    index=np.floor(dx).astype('i4')
    col=index%22
    def speck():return rng.standard_normal((24,22),dtype='f4')[row,col]
    # Adjacent blocks share each vertical cut. Clamp the cuts at both
    # extremes before moving the local origin into a block.
    cuts=rng.uniform(-.09,.09,(24,22)).astype('f4')
    left=cuts[row,col]
    col=(index-np.int32(dx%1<left)+np.int32(dx%1>1+cuts[row,(col+1)%22]))%22
    t0=cuts[row,col];t1=1+cuts[row,(col+1)%22]
    u=((dx-col+.5)%22-.5-t0)/(t1-t0)
    v=(y0/.132)%1
    # Signed distance in millimetres. A few edges have lost their corners.
    radius=np.clip(7.7+speck()*2.2,3.8,14)
    a=abs(u-.5)*144-72+radius
    b=abs(v-.5)*132-66+radius
    dist=radius-(np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0))
    grit=f(None)
    veins=f(.055)
    grain=f(.008)
    pits=sat((f(.011)+f(.018)*.69-1.6)*1.56)
    d=dist-grain*.68-abs(veins)*.32-pits*3.86-grit*.27
    face=sat((d-1.13)/2.13)
    crown=sat((d-1.4)/6.6)
    lip=fall(d-5.3,1.9)
    worn=(1.-(1.-crown)**2)
    flake=sat(.83*f(.013)+.41*f(.021)-1.38)
    mm=3.84*worn+.78*face+speck()*.52*face
    mm+=.109*grit+.178*grain+.165*veins+.134*f(.19)-.68*flake-.96*pits*lip
    # Sand and pink feldspar run through the pale limestone. A minority of
    # bluestone repairs interrupt the stagger, without regular checker rows.
    tone=speck()
    rose=sat(speck()*.79+.21)
    slate=sat((speck()-1.3)*1.6)
    color=colour([207,181,146])+rgb(tone*10.4)+rgb(rose)*colour([1,-7,7])
    color+=rgb(slate)*colour([-30,-18,-4])
    color+=rgb(veins*3.6+f(.43)*3.76+grain*5.08+lip*8.6-pits*8.11-4*flake)
    quartz=sat(grain+grit-2.)
    sand=colour([100,83,70])+rgb(f(.065)*9.1+grain*7.7)
    color=mix(sand,color,rgb(face))+rgb(grit*6.2+quartz*15.3)
    rough=232-41*face-speck()*9+grit*6.4+veins*6.9+10*pits
    save('calade',color,mm,rough,n/side)

def ruban():
    # Straight course under the tyres, a small dressing of pink setts on
    # either side and the longer pale gutter stones beyond. No painted line.
    w=2560;h=640;length=15.36;width=3.84
    x,y,f,rng=grid(w,h,length,width,371302)
    y-=width*.5
    grain=f(None);base=f(.033);mist=f(.382)
    # A soft pair of wheel tracks and a dull, less travelled middle.
    lane=fall(abs(y)-.777+.045*f(1.43),.221)
    binder=fall(y,.305)
    rut=lane*(.82+.19*f(.87))
    bit=grain*.71+f(.014)*.62+base*.32
    stone=sat((bit-1.1)*.84)
    tar=sat((-bit-1.07)*1.45)
    border=1.504+.008*f(.231)+.0023*base+.003*grain
    inside=border-abs(y)
    dusty=fall(inside-.031,.106)*sat(.55+f(.41)*.32+grain*.14)
    # Shallow, torn edge patches and short, broken bitumen seals.
    patch=sat((-inside+.102+.15*f(1.33)+.037*mist+.01*base)*71.)
    blotch=sat((f(.79)+.5*f(.267)+.2*base-1.17)*.9)
    cracks=np.zeros((h,w),dtype='f4')
    for s,off,drift,steps in [(1.3,-1.64,.8,53),(5.9,1.55,-2.14,36),
                               (11.4,-1.62,1.33,26),(8.,1.62,-.52,49)]:
        p=np.array([s,off+1.92])*w/length
        a=drift
        for i in range(steps):
            a=.68*a+.32*drift+rng.normal(0,.41)
            q=p+np.array([math.cos(a),math.sin(a)])*rng.uniform(1,8)
            cv2.line(cracks,tuple(np.rint(p).astype(int)),tuple(np.rint(q).astype(int)),
                     float(rng.uniform(.36,1)),2 if i<9 else 1)
            p=q
    cracks=cv2.GaussianBlur(cracks,(3,3),.52)
    albedo=colour([85.2,83.,83.4])+rgb(bit*13.4+stone*11-tar*6+mist*2.35+base*2)
    albedo+=rgb(3.9*rut-3.6*binder-5.5*patch-6*blotch-34*cracks+4*f(1.5))
    albedo+=rgb(dusty)*colour([43,27,13])
    relief=bit*.63+base*.29+mist*.3-2.7*cracks-1.6*patch-.6*tar
    rough=213+10*grain-36*rut-15*binder-16*patch-31*cracks+22*dusty
    # Two distinct runs in the references. The stone setting is part of
    # the drivable cross-section, with the original contact and camber.
    side=(y>0).astype('i4')
    gutter=abs(y)
    for size,origin,breadth,srgb,drop in [(.128,1.504,.114,[185,146,118],.0),
                                           (.768,1.618,.252,[198,175,154],2.2)]:
        u=(x+.0018*base+.0009*grain+side*.211)/size
        ix=np.int32(np.floor(u))%round(length/size)
        v=(gutter-origin-.001*grain-.0017*f(.12))/breadth
        random=rng.standard_normal((2,round(length/size)),dtype='f4')[side,ix]
        a=(.5-abs(u%1-.5))*size
        b=(.5-abs(v-.5))*breadth
        d=np.minimum(a,b)-.0018*np.maximum(0,(grain+base*.4-.71))
        edge=sat((d-.0003)*213.)
        mixin=sat((v+.042)*14.)*sat((1.04-v)*15.)
        if size<.2:mixin*=sat((.007-inside)*152.)
        dirt=sat(f(.26)*.46+mist*.31+.2)
        rgb1=colour(srgb)+rgb(base*5.4+grain*10+random*8.75+mist*3.4)
        rgb1-=rgb(dirt*(14+drop)+69*(1-edge))
        albedo=mix(albedo,rgb1,rgb(mixin))
        rough=mix(rough,197+grain*14+random*11-dirt*18+(1-edge)*31,mixin)
        relief=mix(relief,2.38+random*.63+base*.32+grain*.38-4.9*(1-edge)-drop*fall(v-.51,.28),mixin)
    save('ruban',albedo,relief,rough,w/length)

if __name__=='__main__':
    calade()
    ruban()
