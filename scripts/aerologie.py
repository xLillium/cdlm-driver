"""Synthetic advecting cumulus layer for the middle Loire valley.

Coordinates in the volume are east, south, height. Each voxel represents a
48 m cube. R is liquid water, G and B are integrated sunlight at two solar
angles. A is a second, deeper stratus deck. No sky photography or assets.
"""
from geo import ROOT,zipdata
from materials import TEX
import numpy as np
from scipy.ndimage import gaussian_filter
import cv2,struct,json

SKY=json.loads((ROOT/'src/ephemeris.json').read_text(encoding='utf8'))
CELL=48

def unit(v):
    return np.clip(v,0,1)

def noise(rng,shape,sigma):
    n=rng.standard_normal(shape,dtype='f4')
    if sigma>0:n=gaussian_filter(n,sigma,mode='wrap',truncate=3.0)
    return (n-n.mean())/n.std()

def beam_direction(sample):
    az,h=sample[0:2] if sample[1]>np.deg2rad(-1.5) else sample[2:4]
    return np.sin(az)*np.cos(h),-np.cos(az)*np.cos(h),np.sin(h)

def projection(dx,dz,dy):
    # Same low-angle correction as the integration of the sky hemisphere.
    distance=np.sqrt(dy*dy+.0035)
    return dx/distance,dz/distance

def cast(q):
    """Sun and Moon optical paths for the full astronomical time range.
    Index by the ray's intersection with the cloud centroid. The renderer
    computes that point per surface, so even elongated evening shadows
    can travel between adjacent time slices without crossfade ghosts.
    """
    depth,h,w=q.shape
    x,z=np.meshgrid(np.arange(w,dtype='f4'),np.arange(h,dtype='f4'))
    mass=q.sum(axis=(1,2),dtype='f8')
    mid=np.sum(mass*(np.arange(depth)+.5))/mass.sum()
    result=[]
    for row in SKY['samples']:
        dx,dz,dy=beam_direction(row)
        u,v=projection(dx,dz,dy)
        paths=np.zeros((h,w),'f4')
        for j in range(depth):
            if not np.any(q[j]):continue
            offset=j+.5-mid
            paths+=cv2.remap(q[j],x+np.float32(u*offset),z+np.float32(v*offset),
                             cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        shade=1-np.exp(-paths*(.85/max(dy,.118)))
        shade=gaussian_filter(shade,1.08,mode='wrap')
        result.append(np.rint(unit(shade)*255).astype('u1'))
    key=TEX/'ombrage.bin.gz'
    phase=struct.pack('<4I3f',0x31444853,w,len(result),CELL,mid*CELL,SKY['start'],SKY['step']/60)
    zipdata(key,phase+np.stack(result).tobytes())
    print('Shadow film',len(result),'slices, centroid',round(mid*CELL,1),'m,',key.stat().st_size,'bytes')

def direct(q,dx,dz,dy):
    """Beer-Lambert optical depth towards a directional light. Integrate
    through consecutive horizontal slabs and filter each slab slightly to
    approximate the low-frequency multiple scattering contribution.
    """
    d,h,w=q.shape
    x,z=np.meshgrid(np.arange(w,dtype='f4'),np.arange(h,dtype='f4'))
    du,dv=projection(dx,dz,dy)
    u=x+np.float32(du);v=z+np.float32(dv)
    light=np.empty_like(q)
    depth=np.zeros((h,w),'f4')
    for j in reversed(range(d)):
        depth=cv2.remap(depth,u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        depth=depth+q[j]*(.48/dy)
        light[j]=.69*np.exp(-depth)+.31*np.exp(-.237*depth)
        depth=depth+q[j]*(.48/dy)
    # Retain shadows in clear voxels bordering a plume. Trilinear sampling
    # across a density boundary would otherwise create bright slices.
    return light

def cumulus(rng,shape):
    d,h,w=shape
    layer=noise(rng,(h,w),17)
    humidity=noise(rng,(h,w),5.2)*.24+layer*.73+noise(rng,(h,w),32)*.44
    hum=unit(humidity*.31+.55)
    q=np.zeros(shape,'f4')
    # Group cumulus humilis and rising turrets around damp convergence lines.
    # Choose the base of each cell from a slowly varying condensation level.
    for j in range(119):
        ix,iz=rng.integers(0,w,2)
        wet=hum[iz,ix]
        if rng.random()>.13+wet**2:continue
        size=rng.uniform(3.2,12.4)*(.64+.91*wet)
        base=6.6+layer[iz,ix]*1.3+rng.normal(0,1.45)
        top=rng.uniform(.39,1.52)*size
        n=rng.integers(7,22)
        direction=rng.normal(-.19,.47)
        for k in range(n):
            angle=direction+rng.normal(0,.23)
            t=rng.normal(0,.79)
            x=ix+size*(np.cos(angle)*t+rng.normal(0,.29))
            z=iz+size*(np.sin(angle)*t+rng.normal(0,.31))
            land=base+rng.normal(0,.67)
            s=np.exp(-.22*t*t)
            radius=size*rng.uniform(.22,.91)*s
            height=top*s*rng.uniform(.25,1.07)
            a=radius*1.14;b=radius*.86;c=.42*height+.234*radius
            y=land+.46*c
            i0=int(np.floor(x-a*1.44-4));i1=int(np.ceil(x+a*1.44+4))
            k0=int(np.floor(z-b*1.44-4));k1=int(np.ceil(z+b*1.44+4))
            j1=min(int(y+1.6*c+2),d)
            xx=np.arange(i0,i1);zz=np.arange(k0,k1)
            X=xx[None,None,:].astype('f4')-x
            Z=zz[None,:,None].astype('f4')-z
            Y=np.arange(j1,dtype='f4')[:,None,None]-y
            el=1.-((X-.19*Y)/a)**2-((Z+.065*Y)/b)**2-(Y/c)**2
            wall=np.minimum(el,(Y+(y-land))*.38)
            index=np.ix_(np.arange(j1),zz%h,xx%w)
            q[index]=np.maximum(q[index],wall)
    # Erode the boundary with turbulent filaments. Small detail is also
    # advected at runtime inside the raymarch so a formation changes shape.
    cloud=noise(rng,shape,2.4)*.141+noise(rng,shape,.91)*.092+noise(rng,shape,0)*.038
    air=np.arange(d,dtype='f4')[:,None,None]
    veil=unit(q*5.)
    q=unit((q+cloud*1.28-.103)*1.388)*veil
    q*=unit((d-1-air)*.34)*unit(air*.35)
    storm=noise(rng,shape,4.7)*.163+noise(rng,shape,1.5)*.064
    deck=.49+layer*.13+storm+.37*q+.12*humidity
    deck=unit(deck-np.abs(air-14)*.044)*unit(air*.33)*unit((d-1-air)*.33)
    print('fair area',round((q.sum(0)>.47).mean()*100,1),'storm',round((deck.sum(0)>.47).mean()*100,1),flush=True)
    cast(q)
    def light(hour,minute):
        i=((hour-SKY['start'])*60+minute)//SKY['step']
        return direct(q,*(float(v) for v in beam_direction(SKY['samples'][i])))
    return np.stack([q,light(9,20),light(17,40),deck],axis=3)

def build():
    rng=np.random.default_rng(451372)
    w=320;d=44
    field=cumulus(rng,(d,w,w))
    raw=np.rint(unit(field)*255).astype('u1')
    # Quantize only the low frequency shadow terms and storm deck.
    raw[:,:,:,1:3]|=3
    raw[:,:,:,3]=raw[:,:,:,3]//8*8
    n=72;shape=(n,n,n)
    fine=unit(.53+noise(rng,shape,4.1)*.151+noise(rng,shape,1.79)*.111+
              noise(rng,shape,.72)*.084+noise(rng,shape,0)*.027)
    blob=struct.pack('<4I',w,d,n,CELL)+raw.tobytes()+np.rint(fine*255).astype('u1').tobytes()
    path=TEX/'nuages.bin.gz'
    zipdata(path,blob)
    print('Weather field',len(blob),'bytes, compressed',path.stat().st_size)
if __name__=='__main__':build()
