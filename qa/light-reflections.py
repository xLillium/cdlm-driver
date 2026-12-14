"""Solid-angle weighted RGB error for the output of qa/reflectors.mjs.
The reference is the actual game street at the exact same time and eye.
Comparisons stay in HDR before tone mapping, the paint BRDF and exposure.
"""
from pathlib import Path
import numpy as np,json,cv2 as cv
cv.setNumThreads(1)
src=Path('qa/tmp')
def f16(path,w=128):
 v=np.fromfile(path,np.float16).astype('float32')
 size=int((v.size/24)**.5)
 return np.stack([cv.resize(t,(w,w),interpolation=cv.INTER_AREA)for t in v.reshape(6,size,size,4)])[:,:,:,:3]
def mirror(path,size):
 w,h=size
 return np.fromfile(path,np.float16).astype('float32').reshape(h,w,4)[:,:,:3]
def scale(v):
 # Bounded logarithmic distance, independent of output exposure.
 return np.log2(1+v.clip(0,32)*10)
def mask(size=128):
 q=(np.arange(size)+.5)*2/size-1
 w=(1+q[:,None]**2+q[None,:]**2)**-1.5
 return w/w.mean()
def compare(a,b):
 d=np.abs(scale(a)-scale(b)).mean(-1)
 return np.mean(d*mask()) if a.ndim==4 else d.mean()
def measures(folder,ref):
 x=src/folder
 j=json.loads((x/'report.json').read_bytes())
 r={}
 for v in j['views']:
  name=v['name'];c=f16(x/(name+'-cube.f16'));t=f16(src/ref/(name+'-real.f16'))
  row=r[name]=dict(cubeError=round(float(compare(c,t)),5),floorLinear=round(float(c[3].mean()),5),realFloor=round(float(t[3].mean()),5),tris=v.get('paintTriangles',0),calls=v.get('paintDraws',0))
  if v['draws']:
   filename=name+'-mirror.f16'
   m=mirror(x/filename,v['mirrorSize']);b=mirror(src/ref/filename,v['mirrorSize'])
   delta=np.max(np.abs(scale(m)-scale(b)),axis=-1)
   row['mirror']=dict(draws=v['draws'],triangles=v['triangles'],error=round(float(compare(m,b)),6),pixels=int((delta>.05).sum()),peak=round(float(delta.max()),5))
 return r

# WebGPU cube faces in world coordinates after Three's X flip.
# The same projective map is used in both directions. Bilinear taps on
# face boundaries clamp to that face in this offline error estimate.
basis=np.array([[[-1,0,0],[0,0,-1],[0,-1,0]],
                [[1,0,0],[0,0,1],[0,-1,0]],
                [[0,1,0],[-1,0,0],[0,0,1]],
                [[0,-1,0],[-1,0,0],[0,0,-1]],
                [[0,0,1],[-1,0,0],[0,-1,0]],
                [[0,0,-1],[1,0,0],[0,-1,0]]],np.float32)
def dot(a,b):
    return (a*b).sum(-1,keepdims=True)
def unit(q):
    return q/np.sqrt(dot(q,q))
def rays(size):
    q=(np.arange(size,dtype=np.float32)+.5)*2/size-1
    return unit(basis[:,0,None,None]+basis[:,1,None,None]*q[None,None,:,None]+basis[:,2,None,None]*q[None,:,None,None])
def sample(cube,d):
    size=cube.shape[1];tex=cube.reshape(-1,size,cube.shape[-1])
    i=np.argmax(np.abs(d),axis=-1)
    f=i*2+((np.take_along_axis(d,i[...,None],axis=-1)[...,0]<0)^(i==0))
    def uv(n):return ((dot(d,basis[f,n])[...,0]/np.max(abs(d),axis=-1)+1)*size*.5-.5).clip(0,size-1)
    coords=np.stack([uv(1),uv(2)+f*size],-1)
    return cv.remap(tex,coords.astype(np.float32).reshape(-1,size,2),None,cv.INTER_LINEAR).reshape(cube.shape)

def displaced(d,delta,cube):
    along=dot(d,delta)
    def step(q):
        dist=sample(cube,q)[...,3:4]*256
        r=dist*dist-dot(delta,delta)+along*along
        t=np.maximum(np.sqrt(np.maximum(r,.005))-along,.45)
        return unit(delta+d*t)
    a=step(d);b=step(a)
    # Same cubic transition as the stable probe shader.
    step=np.clip((abs(sample(cube,d)[...,3:4]-sample(cube,a)[...,3:4])*256-2)/3,0,1)
    stable=unit(a+(b-a)*.5*(1-step*step*(3-2*step)))
    return [d,a,b,unit(a+b),stable]
def probe_offsets(folder):
    root=src/folder
    report=json.loads((root/'report.json').read_bytes())
    totals={}
    for v in report['views']:
        name=v['name'];s=v['faceWidth'];d=rays(s)
        cube=np.fromfile(root/(name+'-cube.f16'),np.float16).reshape(6,s,s,4).astype('float32')
        assert np.allclose(sample(cube,d),cube,atol=2e-4,rtol=1e-4)
        row=[]
        for i,q in enumerate(v['offsets']):
            k=np.asarray(q['delta'],np.float32)
            target=f16(root/(name+'-offset'+str(i)+'.f16'))
            row.append([round(float(compare(sample(cube,r)[...,:3],target)),5) for r in displaced(d,k,cube)])
        totals[name]=row
    return totals

def sky_coverage(folder):
    root=src/folder
    report=json.loads((root/'report.json').read_bytes())
    totals={}
    for v in report['views']:
        name=v['name'];s=v['faceWidth'];d=rays(s)
        load=lambda kind:np.fromfile(root/(name+'-'+kind+'.f16'),np.float16).reshape(6,s,s,4).astype('float32')
        cube=load('cube')
        # The sky return is limited to this angular band on the body.
        band=mask(s)*((d[...,1]>.29)&(d[...,1]<.86))
        band/=band.sum()
        def sky(x):
            f=np.clip((x[...,3]-.41)/.58,0,1)
            return f*f*(3-2*f)
        taps=.012*np.array([[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]],np.float32)
        row=[]
        for i,q in enumerate(v['offsets']):
            proxy=load('proxy'+str(i))
            # Compare broad visibility at the displaced point. Filter by
            # one texel to avoid using hard raster edges as the target.
            target=np.stack([cv.GaussianBlur(x,(5,5),1) for x in sky(proxy)])
            projected=displaced(d,np.asarray(q['delta'],np.float32),cube)[1]
            soft=np.mean([sky(sample(cube,projected+t)) for t in taps],axis=0)
            row.append([round(float(np.sum(abs(val-target)*band)),6) for val in [1,sky(cube),soft]])
        totals[name]=row
    return totals

if __name__=='__main__':
    import sys
    if len(sys.argv)<3:
        raise SystemExit('usage: light-reflections.py reference capture [capture ...]')
    for folder in sys.argv[2:]:
        report=measures(folder,sys.argv[1])
        # Exterior and cabin have the same probe at this location.
        unique=[v['cubeError'] for k,v in report.items() if k!='at1466cockpit']
        data=dict(views=report,mean=round(float(np.mean(unique)),6))
        if (src/folder/'at1466-offset0.f16').exists():
            offsets=probe_offsets(folder)
            data.update(offsets=offsets,scheme=['none','single','refine','mid','stable'])
            data['meanByScheme']=np.mean(list(offsets.values()),axis=(0,1)).round(6).tolist()
        if (src/folder/'at1466-proxy0.f16').exists():
            coverage=sky_coverage(folder)
            data.update(coverage=coverage,visibility=['none','sky','soft'])
            data['meanSkyError']=np.mean(list(coverage.values()),axis=(0,1)).round(6).tolist()
        (src/folder/'errors.json').write_text(json.dumps(data,indent=2)+'\n')
        print(folder,data['mean'],data.get('meanByScheme',[]))
