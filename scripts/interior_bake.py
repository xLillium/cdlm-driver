"""Project the same geometry used in logis.blend onto five walls and three
cutout planes. Trace a window sky and the practicals separately. No Blender
renders are needed. All dimensions in the source kit are metres.
"""
from pathlib import Path
import math
import sys
import time
import cv2
import numpy as np
from PIL import Image
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'blender_src'))
from logis import make,W,D,H,R,SILL

N=256
PAD=8
S=N-2*PAD
TAGS=('paint','wood','plaster','metal','glaze','paper','leaf','petal','fabric','mirror','linen','bulb','shade')
F=np.float32


def dot(u,v):
    return (u*v).sum(axis=-1)


def unit(x):
    return x/np.sqrt(np.maximum(1e-10,dot(x,x)))[:,None]


def trace(tris):
    s=EmbreeScene()
    TriangleMesh(s,np.ascontiguousarray(tris,dtype='f4'))
    return s


def geometry(room):
    layers=[]
    all_tris=[]
    for i in range(8):
        pts=[];col=[];mat=[]
        for (j,_),items in room.items.items():
            if j!=i:continue
            for rgb,key,vertices,faces in items:
                value=tuple(((rgb>>s)&255)/255 for s in (16,8,0))
                code=TAGS.index(key)
                for f in faces:
                    for k in range(1,len(f)-1):
                        pts.append((vertices[f[0]],vertices[f[k]],vertices[f[k+1]]))
                        col.append(value)
                        mat.append(code)
        tris=F(pts)
        tags=np.uint8(mat)
        layers.append((trace(tris),np.power(F(col),2.2),tags))
        # Emitters have a soft shade. Skip the shade in the opaque shadow
        # model so a bulb inside it can still illuminate the room.
        if i!=7:all_tris.append(tris[tags<TAGS.index('bulb')])
    return layers,trace(np.concatenate(all_tris))


def rays(i,dim):
    v,u=np.meshgrid(*[np.arange(dim,dtype='f4')]*2,indexing='ij')
    u=(u.ravel()+.5)/dim
    v=1-(v.ravel()+.5)/dim
    x=(u-.5)*W
    z=v*H
    c=np.zeros_like(u)
    if i==1 or i==2:
        s=-1 if i==1 else 1
        return np.stack((c,u*D,z),1),F((s,0,0))
    if i==3 or i==4:
        s=1 if i==3 else -1
        return np.stack((x,v*D,c+H/2),1),F((0,0,s))
    if i==7:x=(u-.5)*1.20;z=SILL+v*1.82
    return np.stack((x,c-.6,z),1),F((0,1,0))


def falloff(scene,p,n,source,rng,num,jitter):
    flux=np.zeros(len(p),dtype='f4')
    for _ in range(num):
        l=source+rng.uniform(-1,1,(len(p),3)).astype('f4')*jitter-p
        d2=np.maximum(1.e-5,dot(l,l))
        d=np.sqrt(d2)
        direction=l/d[:,None]
        hit=scene.run(p,direction,query='DISTANCE')
        clear=hit+.016>d
        cosine=np.maximum(0,dot(n,direction))
        flux+=(.04+.96*clear)*cosine/(.81+d2)
    return flux/num


def occlusion(scene,p,n,rng,num):
    result=np.zeros(len(p),dtype='f4')
    for _ in range(num):
        d=unit(n+unit(rng.standard_normal(p.shape,dtype='f4')))
        hit=scene.run(p,d,query='DISTANCE')
        result+=np.maximum(0,1.-hit/.596)**1.43
    return np.clip(1.-.89*result/num,.22,1)


def pigment(p,n,mat,color,rng):
    # The grain stays in local coordinates across the joints.
    x,y,z=p.T
    grain=rng.standard_normal(len(p),dtype='f4')
    value=np.ones(len(p),dtype='f4')
    value+=grain*.034
    def tag(kind):return mat==TAGS.index(kind)
    q=z+y*.4+.003*np.sin(x*11+y*7)+.018*np.sin(x*1.65+y*2.7+z*2.9)
    value+=tag('wood')*(np.sin(q*711)*.03+np.sin(q*174)*.044+np.sin(q*45)*.056)
    value+=tag('plaster')*(np.sin(x*3+y*3+z*.91)*.049+grain*.033)
    value+=(tag('fabric')|tag('linen'))*(np.sin(z*722)*.044+grain*.055)
    value+=tag('leaf')*(n[:,2]*.15+grain*.095)
    return color*np.clip(value,.65,1.42)[:,None]


def weighted_resize(rgb,opacity,dim):
    # Premultiply only for filtering. Then extend the nearest colours into
    # empty texels so hardware mips cannot draw a black fringe at the edge.
    a=opacity.reshape(dim,dim)
    rgb=rgb.reshape(dim,dim,3)
    if dim!=S:
        summed=cv2.resize(rgb*a[:,:,None],(S,S),interpolation=cv2.INTER_AREA)
        a=cv2.resize(a,(S,S),interpolation=cv2.INTER_AREA)
        rgb=summed/np.maximum(a[:,:,None],1e-5)
    rgb=np.uint8(np.clip(rgb*255+.5,0,255))
    if (a==0).any():
        known=(a>0)
        for _ in range(5):
            touched=cv2.dilate(known.astype('uint8'),np.ones((3,3),'uint8'))>0
            valid=touched&~known
            rgb[valid]=cv2.dilate(rgb,np.ones((3,3),'uint8'))[valid]
            known=touched
    data=np.dstack((rgb,np.uint8(np.clip(a*255+.5,0,255))))
    return np.pad(data,((PAD,PAD),(PAD,PAD),(0,0)),mode='edge')


def draw(room,index,src,all_scene,ss):
    scene,colors,mats=src
    rng=np.random.default_rng(72641+room.i*17+index)
    dim=S*ss
    eye,direction=rays(index,dim)
    rays_full=np.broadcast_to(direction,eye.shape).copy()
    sample=scene.run(eye,rays_full,output=1)
    ids=sample['primID']
    valid=(ids>=0)
    if index<5:assert valid.all(),(room.title,index,np.mean(valid))
    p=eye[valid]+direction*sample['tfar'][valid,None]
    n=unit(sample['Ng'][valid])
    n*=np.where(dot(n,direction)>0,-1.,1.).astype('f4')[:,None]
    p+=n*.006
    ids=ids[valid]
    mat=mats[ids]
    base=pigment(p,n,mat,colors[ids],rng)
    def tag(k):return (mat==TAGS.index(k))[:,None]
    ao=occlusion(all_scene,p,n,rng,6 if ss==1 else 4)[:,None]
    sun=falloff(all_scene,p,n,F([-.18,-.116,1.831]),rng,4,F([.621,.023,.852]))[:,None]
    shade=np.zeros_like(sun)
    for x,y,z,strength in room.lights:
        shade+=falloff(all_scene,p,n,F([x,y,z]),rng,4,F([.132,.132,.112]))[:,None]*strength
    # Filter indirect and penumbra noise before tinting the surfaces. The
    # value and silhouette guides keep narrow chair legs and book spines.
    def soften(field,edge):
        buf=np.zeros((dim*dim,2),'f4')
        buf[valid,0]=field[:,0]
        buf[valid,1]=1.
        weights=buf[:,1].reshape(dim,dim)
        avg=cv2.GaussianBlur(buf[:,0].reshape(dim,dim),(0,0),ss*1.45)
        avg/=np.maximum(cv2.GaussianBlur(weights,(0,0),ss*1.45),1e-6)
        avg=avg.reshape(-1)[valid,None]
        keep=np.clip((np.abs(field-avg)-edge)*1.8,0,.60)
        return avg*(1.-keep)+keep*field
    ao=soften(ao,.172)
    sun=soften(sun,.29)
    shade=soften(shade,.27)
    q=np.clip(p[:,2:3]/H,0,1)
    fade=np.clip(p[:,1:2]/D,0,1)
    day=base*(F([.165,.201,.244])*(.75+.32*q)*(1.26-.63*fade)*ao+
              F([1.13,1.15,1.24])*sun*2.23*ao**.29+F([.103,.086,.068])*ao)
    warm=F([1.,.515,.217])
    night=base*(F([.231,.123,.064])*(.71+.62*q)*ao+
                warm*shade*2.716*ao**.41+F([.048,.062,.105])*sun)
    glint=tag('glaze')*.115+tag('metal')*.215+tag('mirror')*.257
    bright=np.maximum(0,dot(n,F([-.27,-.78,.566])))[:,None]**15
    day+=glint*bright*F([.81,.94,1.03])
    night+=glint*bright*warm*.88
    # Double-sided foliage and curtain weave at the aperture.
    day+=tag('leaf')*F([.027,.073,.021])
    day+=tag('linen')*F([.16,.145,.131])
    night+=tag('linen')*base*warm*.21
    night+=tag('petal')*base*warm*.19
    night+=tag('bulb')*F([2.,1.2,.776])
    night+=tag('shade')*(base*F([1.21,.785,.395])+F([.641,.243,.068]))
    alpha=np.zeros(len(valid),'f4')
    alpha[valid]=np.where(tag('linen')[:,0],.82,1.)
    def compress(linear):
        rgb=np.zeros_like(eye)
        rgb[valid]=np.power(1.-np.exp(-np.maximum(0,linear)*1.48),1./2.2)
        return weighted_resize(rgb,alpha,dim)
    return compress(day),compress(night)


def generate(i,ss):
    room=make(i)
    layers,world=geometry(room)
    day=[];night=[]
    for index,data in enumerate(layers):
        a,b=draw(room,index,data,world,ss)
        day.append(a);night.append(b)
    return np.concatenate([*day,*night],axis=1)


def main():
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--draft',action='store_true',help='Use one coverage sample per pixel.')
    parser.add_argument('--row',type=int,choices=range(8),help='Preview a single room under qa/tmp.')
    opt=parser.parse_args()
    start=time.monotonic()
    cv2.setNumThreads(1)
    sets=[]
    for i in range(8) if opt.row is None else [opt.row]:
        sets.append(generate(i,1 if opt.draft else 2))
        print(i,round(time.monotonic()-start,1),'s',flush=True)
    full=np.vstack(sets)
    if opt.row is None:
        dst=ROOT/'public/textures/logis.webp'
        assert full.shape==(2048,4096,4)
        Image.fromarray(full).save(dst,quality=92,method=5,exact=True)
    else:
        dst=ROOT/'qa/tmp'/f'logis-{opt.row}.png'
        dst.parent.mkdir(exist_ok=True,parents=True)
        Image.fromarray(full).save(dst)
    print(dst,dst.stat().st_size,round(time.monotonic()-start,1),'s')


if __name__=='__main__':main()
