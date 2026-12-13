"""One-pass indexing of the offline IGN point clouds for metric mesh fitting.

100 m cells, lossless centimetre offset at the input precision. Every row is
x, z, y, class, intensity, return number and signed scan angle.
"""
from geo import *
from points import sheets,laspy
import time,os,sys
CELL=100
ROOT_C=WORK/'cloud'
FIELDS=np.dtype([('x','<i2'),('z','<i2'),('y','<i2'),('kind','u1'),('energy','<u2'),('number','u1'),('scan','<i2')])
def cells(x0,z0,x1,z1):
    for j in range(math.floor(z0/CELL),math.floor(z1/CELL)+1):
        for i in range(math.floor(x0/CELL),math.floor(x1/CELL)+1):
            yield i,j
@lru_cache(maxsize=32)
def load(i,j):
    file=ROOT_C/f'{i}_{j}.bin'
    if not file.exists():return None
    d=np.fromfile(file,dtype=FIELDS)
    a=np.empty((len(d),7),'f4')
    a[:,0]=i*CELL+d['x']*.01
    a[:,1]=j*CELL+d['z']*.01
    a[:,2]=d['y']*.01
    a[:,3]=d['kind']
    a[:,4]=d['energy']
    a[:,5]=d['number']
    a[:,6]=d['scan']*.006
    return a
def crop(rect,classes=None):
    x,z,u,v=rect
    rows=[]
    for i,j in cells(x,z,u,v):
        a=load(i,j)
        if a is None:continue
        row=a[(a[:,0]>=x)&(a[:,0]<u)&(a[:,1]>=z)&(a[:,1]<v)]
        if classes is not None:row=row[np.isin(row[:,3],classes)]
        if len(row):rows.append(row)
    return np.concatenate(rows) if len(rows) else np.empty((0,7),'f4')

def verify(stats=None):
    water=np.load(WORK/'water.npy') if (WORK/'water.npy').exists() else None
    if water is not None and water.shape!=(NZ,NX):water=None
    if stats is None:
        stats=np.zeros(256,'i8')
        for f in ROOT_C.glob('*.bin'):
            stats+=np.bincount(np.fromfile(f,dtype=FIELDS)['kind'],minlength=len(stats))
    empty=[]
    for i,j in cells(X0,Z0,X1-.001,Z1-.001):
        if (ROOT_C/f'{i}_{j}.bin').exists():continue
        # Water absorbs the laser. A whole 100 m cell in the Loire or a lake
        # can legitimately have no classified returns.
        if water is not None:
            x=i*CELL-X0;z=j*CELL-Z0
            wet=water[z:z+CELL,x:x+CELL]
            assert np.mean(wet>0)>.91,(i,j,'unexpected gap in LiDAR')
        empty.append([i,j])
    totals={str(i):int(stats[i]) for i in np.flatnonzero(stats)}
    print(totals,'empty water cells',empty)
    dump(ROOT_C/'distribution.json',totals)
    dump(ROOT/'artifacts/point-survey.json',dict(returns=int(stats.sum()),classes=totals,emptyWater=empty))

def main():
    ROOT_C.mkdir(exist_ok=True)
    stats=np.zeros(256,'i8')
    times=time.perf_counter()
    files=list(sheets(X0,Z0,X1-.001,Z1-.001))
    empty=set()
    margin=WIDE and '--margins' in sys.argv
    if margin:
        # Only the cells absent from the existing 6x4 km cache. Core cells
        # are immutable in this mode. Full rebuild is the default.
        stats_file=ROOT_C/'prior.json'
        if not stats_file.exists():stats_file.write_bytes((ROOT_C/'distribution.json').read_bytes())
        for k,v in json.loads(stats_file.read_bytes()).items():stats[int(k)]=v
        files=[p for p in files if p.stem.startswith('0506-') or p.stem.endswith(('-6694','-6698'))]
    for path in sorted(files,key=lambda p:0 if ('0504-6695' in p.name or '0503-6695' in p.name) else 1):
        with laspy.open(path) as h:
            n=0
            for batch in h.chunk_iterator(1000000):
                # Convert to integer centimetres before choosing cells so
                # points on a tile edge never straddle neighbouring cells.
                x=np.rint((np.asarray(batch.x)-ORIGIN[0])*100).astype('i4')
                z=np.rint((ORIGIN[1]-np.asarray(batch.y))*100).astype('i4')
                keep=(x>=X0*100)&(x<X1*100)&(z>=Z0*100)&(z<Z1*100)
                if margin:
                    a,b,c,d=SURVEY
                    keep&=(x<a*100)|(x>=c*100)|(z<b*100)|(z>=d*100)
                if not keep.any():continue
                x=x[keep];z=z[keep]
                size=len(x);n+=size
                cols=NX//100
                key=(x//10000-X0//100)+cols*(z//10000-Z0//100)
                a=np.empty(size,FIELDS)
                a['x']=x%10000;a['z']=z%10000
                a['y']=np.rint(np.asarray(batch.z)[keep]*100).astype('i2')
                a['kind']=batch.classification[keep]
                a['energy']=batch.intensity[keep];a['number']=batch.return_number[keep];a['scan']=batch.scan_angle[keep]
                stats+=np.bincount(a['kind'],minlength=len(stats))
                ids=np.argsort(key,kind='stable')
                sorted_key=key[ids]
                bounds=np.r_[0,np.flatnonzero(np.diff(sorted_key))+1,size]
                for start,end in zip(bounds,bounds[1:]):
                    k=sorted_key[start]
                    filename=ROOT_C/f'{k%cols+X0//100}_{k//cols+Z0//100}.bin'
                    with filename.open('ab' if k in empty else 'wb') as f:a[ids[start:end]].tofile(f)
                    empty.add(k)
        print(path.name,n,'total',int(stats.sum()),'secs',round(time.perf_counter()-times,1),flush=True)
    verify(stats)
if __name__=='__main__':main()
