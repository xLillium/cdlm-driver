"""Compare the packed road and footsteps with the source terrain.
Usage: python qa/caniveau-alignment.py [current-file] [previous-file]
By default compare the new build artefact with the tagged v0.6.3 mesh.
"""
import json,gzip,sys,subprocess
from pathlib import Path
import numpy as np
import shapely as shp
from shapely.geometry import box
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from caniveau import unpack,arrays,frame,wall,SLOT,LEFT,RIGHT,LIP,WALLS
from transfer import Projection

# Restrict the index to the Gambetta approach. Use 32-bit exported
# coordinates for both sides of the comparison. No resampling of the road.
class Surface(Projection):
    def __init__(self,src,labels):
        parts=[]
        self.marked=[]
        for h,block in unpack(gzip.decompress(src)):
            if h['m'] not in labels:continue
            p,*_,idx=arrays(h,block)
            if p[:,0].min()>166 or p[:,0].max()<30 or p[:,2].min()>-10 or p[:,2].max()<-66:continue
            xyz=p[idx]
            x,y,z=xyz.mean(1).T
            select=(x>30)&(x<166)&(z>-66)&(z<-10)
            parts.append(xyz[select])
            if h.get('gambetta'):
                self.marked.append({k:h[k]for k in ('m','gambetta','v','i')})
        a=np.concatenate(parts).astype('f8')
        n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
        ok=abs(n[:,1])>1.e-9
        self.tri=a[ok]
        self.slopes=-n[ok][:,::2]/n[ok,1:2]
        self.poly=shp.polygons(self.tri[:,:,::2])
        self.index=shp.STRtree(self.poly)
    def inside(self,xz):
        q,i=self.index.query(shp.points(xz),predicate='intersects')
        mask=np.zeros(len(xz),dtype=bool)
        mask[q]=True
        return mask

def check(new,old):
    old_tarmac=Surface(old,['road'])
    new_tarmac=Surface(new,['road'])
    def keys(q):
        return sorted(np.float32(r).tobytes() for r in q.tri)
    assert keys(old_tarmac)==keys(new_tarmac)
    labels=['road','cobbles']
    a,b=Surface(old,labels),Surface(new,labels)
    # 5 cm grid on the lane, including the two transitions into the squares.
    z,x=np.mgrid[-52:-24:.05,40:144:.05]
    pts=np.column_stack([x.ravel(),z.ravel()])
    take=a.inside(pts)|b.inside(pts)
    p=pts[take]
    ya,yb=a.lookup(p),b.lookup(p)
    # At a single-precision edge the two triangles on one side may
    # differ by a few microns from its neighbour after subdivision.
    exact=(ya>0)&(yb>0)
    miss=p[~exact]
    print('changed edge samples',len(miss),miss[:3].tolist(),file=sys.stderr)
    assert len(miss)<20
    err=abs(ya[exact]-yb[exact])
    assert err.max()<.0001,err.max()
    walk=['paving','sidewalk']
    u,v=Surface(old,walk),Surface(new,walk)
    step_check={}
    for key in ['cave','fromagerie','tourelle','patisserie','pignon','rabelais','vert']:
        size=WALLS[key]['length']
        d,y=np.mgrid[.01:size-.01:.02,.04:1.55:.02]
        xz=wall(key,np.column_stack([d.ravel(),y.ravel()]))
        before=u.inside(xz)
        after=v.inside(xz)
        missing=xz[~after]
        step_check[key]=dict(points=len(xz),beforeOpen=int((~before).sum()),nowOpen=len(missing))
        if len(missing):print('missing',key,missing[:2].tolist(),file=sys.stderr)
        assert not len(missing),(key,len(missing))
    xz=wall('cave',[[4.16,y] for y in np.arange(.04,1.42,.005)])
    steps=v.lookup(xz)
    assert (steps>35).all()
    rises=np.diff(steps)
    changes=rises[rises>.04]
    assert len(changes)==3 and max(changes)<.205,changes
    assert min(rises)>-.001,min(rises)
    return dict(asphaltTrianglesUnchanged=len(new_tarmac.tri),triangleCheckBounds=[30,-66,166,-10],
      contactGridSpacing=.05,matchedRoadSamples=len(err),boundarySamplesOutsideOneSide=len(miss),
      maxRoadDriftMm=float(err.max())*1e3,streetFronts=step_check,
      stairRisesMm=[round(float(t)*1000,3)for t in changes],thresholdNGF=float(steps[0]),
      taggedBatches=b.marked+v.marked)

if __name__=='__main__':
    newfile=Path(sys.argv[1])if len(sys.argv)>1 else ROOT/'data/wide/release/land.bin.gz'
    old=Path(sys.argv[2]).read_bytes() if len(sys.argv)>2 else subprocess.check_output(
        ['git','show','v0.6.3:public/map/land.bin.gz'],cwd=ROOT)
    print(json.dumps(check(newfile.read_bytes(),old),indent=2))
