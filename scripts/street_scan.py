"""Spatial summary of last / multiple lidar returns in local 100 m cells.

Vegetation and intensity are measurements. Thresholds for gravel, paved drive,
lawn and ornamental planting are estimates. No geographic image is a texture.
"""
from geo import *
from cloud_cache import ROOT_C,load,FIELDS
from scipy.ndimage import gaussian_filter
import cv2,time,sys
D=WORK/'street-survey'
D.mkdir(exist_ok=True,parents=True)
R=3
C=100*R
def tile(i,j):
    return D/f'{i}_{j}.npy'
def scan(i,j,ref):
    src=ROOT_C/f'{i}_{j}.bin'
    if not src.is_file():return
    f=np.fromfile(src,dtype=FIELDS)
    z=(f['z'].astype(np.int32)*R)//100
    x=(f['x'].astype(np.int32)*R)//100
    key=z*C+x
    out=np.zeros((C*C,9),'u1')
    def aggregate(zone,d,peak=None):
        keys=key[zone]
        if not len(keys):return
        n=np.bincount(keys,minlength=C*C)
        val=np.bincount(keys,weights=f['energy'][zone],minlength=C*C)/np.maximum(1,n)
        out[:,d]=np.minimum(255,n)
        out[:,d+1]=np.minimum(255,val/20)
        if peak is not None:
            top=np.zeros(C*C,dtype='f4')
            np.maximum.at(top,keys,peak[zone])
            out[:,d+2]=np.minimum(255,top*40)
    kind=f['kind']
    aggregate(kind==2,0)
    # NGF heights in the source are rounded to centimetres.
    u=i*100+MID[0]+f['x'].astype('f4')*.01
    v=j*100+MID[1]+f['z'].astype('f4')*.01
    h=f['y'].astype('f4')*.01-map_coordinates(ref,[v,u],order=1,mode='nearest')
    veg=(kind>=3)&(kind<=5)
    aggregate(veg&(h>.196)&(h<4.276),2,h)
    aggregate((kind==1)&(h>.159)&(h<6.35),5,h)
    top=np.zeros(C*C,'f4')
    k=veg&(h>=4.276)
    np.maximum.at(top,key[k],h[k])
    out[:,8]=np.minimum(255,top*8)
    np.save(tile(i,j),out.reshape(C,C,9))
def layer(i,j,b=3,pad=21):
    # Gather a neighbourhood with overlap. Pixel centres are half a cell in.
    step=b*C
    a=np.zeros((step+pad*2,step+pad*2,9),'u1')
    for n in range(-1,b+1):
        for k in range(-1,b+1):
            p=tile(i+k,j+n)
            if not p.exists():continue
            u=k*C+pad;v=n*C+pad
            x0=max(0,u);x1=min(step+2*pad,u+C)
            z0=max(0,v);z1=min(step+2*pad,v+C)
            a[z0:z1,x0:x1]=np.load(p,mmap_mode='r')[z0-v:z1-v,x0-u:x1-u]
    return a
def main():
    ref=raster('terrain-hd')
    start=time.time()
    rng=[(i,j) for i in range(X0//100,X1//100) for j in range(Z0//100,Z1//100)]
    rng.sort(key=lambda t:math.hypot((t[0]-1)*.86,t[1]+6))
    for k,(i,j) in enumerate(rng):
        if not tile(i,j).exists() or '--force' in sys.argv:scan(i,j,ref)
        if k%225==0:print(k,'/',len(rng),'elapsed',round(time.time()-start,1),flush=True)
    print(round(time.time()-start,1),'s')
if __name__=='__main__':main()
