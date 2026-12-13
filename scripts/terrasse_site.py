"""Millimetre grid for placing the café tables on the final triangulation."""
from geo import *
from transfer import Projection
from stream import RIVE_OUEST,RIVE_EST
import struct
def prep():
    box1=[24,-68,192,-2]
    s=Projection(('paving','sidewalk','road','cobbles','parking','path','ground','gravel'),clip=box(*box1))
    spacing=.174
    z,x=np.mgrid[box1[1]:box1[3]:spacing,box1[0]:box1[2]:spacing]
    h=s.lookup(np.c_[x.ravel(),z.ravel()]).reshape(x.shape)
    h[h<20]=39.64
    stem=ROOT/'blender_src/terrasse'
    stem.with_suffix('.h16').write_bytes(np.rint((h-41.)*1000).astype('<i2').tobytes())
    world=json.loads((WORK/'land.json').read_bytes())
    roads=[]
    for w in world['ways']:
        p=np.array(w['p'])[:,:2]
        if LineString(p).intersects(box(*box1)):roads.append([w['id'],w['width'],pack(p)])
    print('covered',x.shape,len(roads))
    dump(stem.with_suffix('.json'),dict(x0=box1[0],z0=box1[1],step=spacing,shape=x.shape,
        west=RIVE_OUEST,east=RIVE_EST,roads=roads))
if __name__=='__main__':prep()
