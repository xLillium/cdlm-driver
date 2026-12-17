"""Sample the conditioned game TIN for each neighbourhood.
The small fixed-point rasters allow Blender to seat gates, gardens and the
aprons of the houses reproducibly without any dependency on GIS libraries.
"""
from geo import *
from transfer import Projection
import sys

BOUNDS=(-146,-1100,373,-422)
DATUM=73
PIXEL=.25
def build(name="plateau",bounds=BOUNDS,datum=DATUM):
    x0,z0,x1,z1=bounds
    h=round((z1-z0)/PIXEL)+1;w=round((x1-x0)/PIXEL)+1
    t=Projection(('ground','sidewalk','road','parking','path','paving','cobbles'),box(*bounds))
    grid=np.zeros((h,w),np.int16)
    field=np.load(WORK/'terrain.npy')
    for s in range(0,h,115):
        z,x=np.mgrid[s:min(s+115,h),0:w]
        p=np.c_[x.ravel()*PIXEL+x0,z.ravel()*PIXEL+z0]
        y=t.lookup(p)
        y=np.where(y>10,y,sample(field,*p.T))
        mm=np.rint((y-datum)*1000).reshape(x.shape)
        assert mm.min()>=-32768 and mm.max()<32768
        grid[s:s+len(x)]=mm
    base=ROOT/'blender_src'/(name+'_sol')
    base.with_suffix('.h16').write_bytes(grid.astype('<i2').tobytes())
    manifest=dict(bounds=list(bounds),width=w,height=h,spacing=PIXEL,datum=datum,unit=.001)
    dump(base.with_suffix('.json'),manifest)
    print(manifest, np.percentile(grid,[0,50,100]))
if __name__=='__main__':
    if 'bourg' in sys.argv:build('bourg',(-242,-392,535,186),61)
    elif 'lac' in sys.argv:build('lac',(825,-610,1040,-440),40)
    else:build()
