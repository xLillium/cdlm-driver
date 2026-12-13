"""Scratch-built cutout maps for the clipped planting at the Château.

System Python, NumPy, Pillow and SciPy. The four motifs are generated from
ordered leaves, stems, sepals and petals. No imported artwork or photograph.
The three outputs are packed directly into the garden .blend and .glb.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

DEST=Path(__file__).resolve().parents[1]/'blender_out'/'landmark_textures'
COUNT=1024
RES=COUNT*2
N=RES//2
rng=np.random.default_rng(371303)


def make_tile(index):
    rgba=np.zeros((N,N,4),dtype='float32')
    lift=np.zeros((N,N),dtype='float32')
    shade=np.zeros((N,N),dtype='float32')
    micro=rng.standard_normal(lift.shape,dtype='float32')
    def lance(a,b,width,pigment,mode='leaf',curve=0.,tone=1.):
        # UV source geometry, with a short padded margin for mipmapped copies.
        length=math.dist(a,b)
        if length<.001:return
        x,y=a
        tx,ty=(b[0]-x)/length,(b[1]-y)/length
        lo=np.maximum(.018,np.minimum(a,b)-width*1.35-abs(curve))
        hi=np.minimum(.982,np.maximum(a,b)+width*1.35+abs(curve))
        x0,y0=np.int32(lo*N)
        x1,y1=np.int32(hi*N)
        if x1<=x0 or y1<=y0:return
        j,i=np.mgrid[y0:y1,x0:x1].astype('float32')
        i=(i+.5)/N-x;j=(j+.5)/N-y
        t=np.clip((i*tx+j*ty)/length,0.,1.)
        s=(j*tx-i*ty+curve*(4*t*(1-t)))/width
        amp=np.sin(np.pi*t).clip(min=0.)
        noise=micro[y0:y1,x0:x1]
        vein=abs(s)
        if mode=='branch':
            taper=(1.-t*.52)
            profile=.28+.64*(1-abs(s))+.14*noise
            color=.741+.26*profile+.041*noise
            rough=.834
        elif mode=='petal':
            taper=(np.sin(np.pi*t**1.62).clip(min=0.)**.39)*(.873+.102*np.cos(s*9.5))
            profile=1.42+.716*(s*s)+.24*np.sin(7*s)+.032*noise
            color=.691+.36*t+.065*np.sin(8*s)+.016*noise
            rough=.59
        elif mode=='grass':
            taper=(1-t)**.756
            profile=.5+(.7-abs(s))*.321
            color=.542+.575*t+.081*s+.041*noise
            rough=.812
        else:
            serration=.036*np.sin(2*np.pi*(t*18.31+vein**2))+.016*noise
            taper=amp**(.623 if mode=='leaf' else .827)*(1+serration)
            secondary=(np.abs(np.sin((t-.223*vein)*38.2))<.142)*.09
            rib=np.exp(-vein*23)
            profile=.51+.476*t+.527*(1-vein)+.12*rib+secondary+.056*noise
            color=.746+.301*t+.092*s+.051*np.sin(9*s)+.016*noise+secondary+.221*rib
            rough=.732
        select=(vein<taper)&(t>0.)&(t<1.)
        if not select.any():return
        image=rgba[y0:y1,x0:x1]
        image[select,:3]=np.asarray(pigment,'float32')*(color[select]*tone)[:,None]
        image[select,3]=255.
        lift[y0:y1,x0:x1][select]=profile[select]
        shade[y0:y1,x0:x1][select]=rough
    def move(p,angle,r):
        return p[0]+math.cos(angle)*r,p[1]+math.sin(angle)*r
    def bloom(x,y,r,pigment):
        # Ruffled, cupped petals in two concentric rows.
        for n,k,phase in ((8,1.,.51),(6,.63,1.67)):
            for i in range(n):
                angle=math.tau*i/n+phase+rng.uniform(-.083,.083)
                q=move((x,y),angle,r*rng.uniform(.764,1.146)*k)
                lance((x,y),q,.591*r*k,pigment,'petal',rng.uniform(-.005,.014),rng.uniform(.947,1.21))
        for i in range(10):
            a=math.tau*i/10
            lance(move((x,y),a,-r*.09),move((x,y),a,r*.262),r*.13,(247,171,45),'petal')
    green=[(87,122,53),(96,123,62),(97,126,60),(78,108,57),(124,148,69),(90,115,55)]
    if index==3:
        for i in range(129):
            x=rng.uniform(.073,.927)
            y=rng.uniform(.018,.19)
            u=rng.uniform(-.29,.29)
            v=rng.uniform(.333,.963)
            pigment=rng.choice([(116,146,63),(143,156,76),(98,121,59),(161,161,87),(139,147,73)])
            lance((x,y),(x+u,v),rng.uniform(.0045,.012),pigment,'grass',u*.34,rng.uniform(.74,1.07))
        for x,y in ((.167,.467),(.336,.696),(.692,.757),(.77,.54)):
            lance((x-.073,.047),(x,y),.006,(101,131,75),'branch',.046)
            bloom(x,y,rng.uniform(.029,.049),(249,229,178))
    else:
        wide=index==1
        flowers=index==2
        total=(5,4,5)[index]
        blooms=[]
        root=(.494,.027)
        for k in rng.permutation(total):
            left=(k-(total-1)*.5)/(total-1)
            x=rng.uniform(.46,.538)+left*.701
            y=rng.uniform(.811,.911)-abs(left)*rng.uniform(.33,.51)
            tip=(x,y)
            theta=math.atan2(y-root[1],x-root[0])
            length=math.dist(tip,root)
            lance(root,tip,.008,(118,103,63),'branch')
            n=6 if wide else 9
            for i in range(n):
                alt=1. if i%2 else -1.
                p=move(root,theta,length*(.196+.793*(i+.22)/n))
                branch_angle=theta+alt*rng.uniform(.544,1.175)
                m=length*rng.uniform(.084,.209)
                q=move(p,branch_angle,m)
                lance(p,q,.005,(124,129,64),'branch')
                size=rng.uniform(.126,.221) if wide else rng.uniform(.071,.147)
                for side in (-1,1,0):
                    t=move(p,branch_angle,m*(.53 if side else .816))
                    head=move(t,branch_angle+side*rng.uniform(.513,1.047),size*rng.uniform(.73,1.133))
                    color=rng.choice(green)
                    lance(t,head,size*(.362 if wide else .276),color,'leaf',
                          rng.uniform(-.148,.163)*size,rng.uniform(.638,1.206))
            if flowers:
                blooms.append((x,y,rng.uniform(.076,.124)))
            else:
                lance(move(root,theta,length*.871),move(tip,theta,.081),.043,rng.choice(green))
        for k,(x,y,r) in enumerate(blooms):
            blossom=[(238,216,190),(252,240,221),(230,103,114),(206,80,89),(242,192,185)][k]
            bloom(x,y,r,blossom)
    return rgba,lift,shade


def bake():
    global rng
    rng=np.random.default_rng(371303)
    DEST.mkdir(parents=True,exist_ok=True)
    pixels=np.zeros((RES,RES,4),dtype='float32')
    bump=np.zeros((RES,RES),dtype='float32')
    rough=np.zeros_like(bump)
    for i in range(4):
        y=(i//2)*N;x=(i%2)*N
        px,b,r=make_tile(i)
        pixels[y:y+N,x:x+N]=px
        bump[y:y+N,x:x+N]=b
        rough[y:y+N,x:x+N]=r
    # Fill colour and tangent-normal gutters, keeping the opacity edges crisp.
    empty=pixels[...,3]==0
    j,i=ndi.distance_transform_edt(empty,return_distances=False,return_indices=True)
    pixels[empty,:3]=pixels[j[empty],i[empty],:3]
    rough[empty]=rough[j[empty],i[empty]]
    bump[empty]=bump[j[empty],i[empty]]
    bump=ndi.gaussian_filter(bump,.91)
    ny,nx=np.gradient(-bump*1.88)
    q=127.5/np.sqrt(1+nx*nx+ny*ny)
    norm=np.stack((127.5+nx*q,127.5+ny*q,127.5+q),axis=-1)
    orm=np.stack((np.full_like(bump,255),rough*255,np.zeros_like(bump)),axis=-1)
    def write(label,a):
        a=a[::-1].reshape(COUNT,2,COUNT,2,-1).mean(axis=(1,3))
        im=Image.fromarray(np.uint8(np.clip(a+.5,0,255)))
        if label=='color':
            im.save(DEST/'rameaux-color.png',optimize=True)
        else:
            im.save(DEST/('rameaux-'+label+'.jpg'),quality=92,optimize=True,subsampling=0)
    write('color',pixels)
    write('normal',norm)
    write('orm',orm)


if __name__=='__main__':bake()
