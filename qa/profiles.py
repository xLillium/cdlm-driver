"""Named campus frames and diagnostic rasters from the IGN point cloud.

Read only QA. Axes of a frame are in the same east/north convention as Blender.
The profile rows are ordered with positive y at the top. Colour and interpolation
are only visualization aids for the original cloud.
"""
from pathlib import Path
import math,sys
sys.path[:0]=[str(Path(__file__).resolve().parents[1]/folder) for folder in ('scripts','blender_src')]
import numpy as np
from coteau import Plan,T,Image,ImageDraw,cv2
from landmarks_school_site import A,F,N
from scipy.spatial import cKDTree
from functools import lru_cache

def points(frame,x,y,w,h,datum=87,classes=None):
    a=Plan(frame.x,-frame.y,-np.rad2deg(frame.angle),datum)
    p=a.crop(x,-y,w,h,classes);p[:,1]*=-1
    return p

def draw(p,bounds,scale=8,step=5,mode='height',plane=(0,0,0),pins=(),size=.15):
    x0,y0,x1,y1=bounds;w,h=round((x1-x0)*scale),round((y1-y0)*scale)
    z=p[:,2]-plane[0]*p[:,0]-plane[1]*p[:,1]-plane[2]
    road=(p[:,3]==2)&(abs(z)<.95)
    mask=road if mode!='elevation' else p[:,2]>-.9
    q=p[mask];t=cKDTree(q[:,:2])
    iy,ix=np.mgrid[:h,:w]
    dist,j=t.query(np.c_[x0+(ix.ravel()+.5)/scale,y1-(iy.ravel()+.5)/scale])
    if mode=='height':val=np.clip(.41+1.827*z[mask],0,1)
    if mode=='elevation':val=np.clip((.3+z[mask])/7.02,0,1)
    if mode=='reflectance':val=np.clip((q[:,4]-205)/2120,0,1)
    buf=np.uint8(np.clip(val[j].reshape((h,w))*255,0,255))
    a=cv2.applyColorMap(buf,cv2.COLORMAP_TURBO)[:,:,::-1]
    a[dist.reshape(h,w)>.56]=np.array([17,26,34])
    m=Image.fromarray(a);d=ImageDraw.Draw(m,'RGBA')
    def xy(x,y):return (x-x0)*scale,(y1-y)*scale
    for x in np.arange(math.ceil(x0/step)*step,x1,step):
        u,v=xy(x,y1)
        d.line((u,0,u,h),fill=(255,250,230,102))
        for i in range(0,h,200):
            d.text((u+2,i+1),f'{x:g}',fill='white',stroke_width=1,stroke_fill='#0e151d')
    for y in np.arange(math.ceil(y0/step)*step,y1,step):
        u,v=xy(x0,y)
        d.line((0,v,w,v),fill=(209,244,249,102))
        for i in range(0,w,300):
            d.text((i+4,v-14),f'{y:g}',fill='white',stroke_width=1,stroke_fill='#0e151d')
    for x,y in pins:
        u,v=xy(x,y)
        d.ellipse((u-3,v-3,u+3,v+3),outline='white',width=2)
    return m

def panels(p,location,bounds,scale=8,step=5,modes=('height','reflectance','elevation'),**kw):
    m=[draw(p,bounds,scale,step,k,**kw) for k in modes]
    a=Image.new('RGB',(m[0].width,sum(k.height for k in m)))
    for i,k in enumerate(m):a.paste(k,(0,i*k.height))
    a.save(T/(location+'.jpg'),quality=96)
