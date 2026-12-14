"""Lay road paint, inset paving and other thin finishes on the exact land mesh."""
from geo import *
from meshpack import MeshPack, Batch, tint
import struct
from collections import defaultdict
def readpack(name):
    data=gzip.decompress((OUT/(name+'.bin.gz')).read_bytes())
    size=struct.unpack_from('<I',data)[0]
    for g in json.loads(data[4:4+size]):
        off=4+size+g['o'];v=g['v']
        p=np.frombuffer(data,'<f4',v*3,off).reshape(-1,3)
        idx=np.frombuffer(data,'<u2' if v<65536 else '<u4',g['i'],off+28*v).reshape(-1,3)
        yield g,p,idx

class Projection:
    def __init__(self,mats=('road',),clip=None,source='land'):
        pieces=[]
        for g,p,idx in readpack(source):
            if g['m'] not in mats:continue
            if clip is not None and not clip.intersects(box(*p[:,::2].min(0),*p[:,::2].max(0))):continue
            pieces.append(p[idx])
        tri=np.concatenate(pieces).astype('f8')
        u=tri[:,1]-tri[:,0];v=tri[:,2]-tri[:,0]
        normal=np.cross(u,v)
        ok=np.abs(normal[:,1])>1e-8
        self.tri=tri=tri[ok]
        self.slopes=-normal[ok][:,[0,2]]/normal[ok,1:2]
        self.poly=shp.polygons(tri[:,:,::2])
        self.index=shp.STRtree(self.poly)
    def height(self,p,preferred=100):
        p=np.asarray(p,dtype=float)
        choice=self.index.query(Point(p),predicate='intersects')
        if not len(choice):return None
        a=self.tri[choice,0];h=a[:,1]+((p-a[:,::2])*self.slopes[choice]).sum(1)
        return float(h[np.argmin(np.abs(preferred-h))])
    def lookup(self,p):
        p=np.asarray(p,dtype=float)
        choice,idx=self.index.query(shp.points(p),predicate='intersects')
        a=self.tri[idx,0]
        y=np.full(len(p),-1e4)
        np.maximum.at(y,choice,a[:,1]+((p[choice]-a[:,::2])*self.slopes[idx]).sum(1))
        return y
    def add(self,mesh,items,mat='stripe',rise=.005,scale=3.0,distance=425,layer='decal'):
        if not items:return
        # Intersect with the TIN in x-z before lifting each vertex to its
        # own supporting plane. This keeps fine paint visible over crests.
        shapes=np.array([item[0] for item in items])
        colors=np.array([item[1] for item in items])
        ref=np.array([item[2] if len(item)>2 else 9999 for item in items])
        owner,face=self.index.query(shapes,predicate='intersects')
        state=np.abs(self.tri[face,0,1]-ref[owner])<1.6
        take=state|(ref[owner]>9998)
        owner=owner[take];face=face[take]
        batches=defaultdict(Batch)
        for start in range(0,len(owner),25000):
            ids=owner[start:start+25000];idx=face[start:start+25000]
            flat=shp.intersection(shapes[ids],self.poly[idx])
            flat,pid=shp.get_parts(flat,return_index=True)
            take=shp.area(flat)>1e-6
            if not np.any(take):continue
            tris,tid=shp.get_parts(shp.constrained_delaunay_triangles(flat[take]),return_index=True)
            j=pid[take][tid]
            pts=shp.get_coordinates(tris).reshape(-1,4,2)[:,:3]
            a=self.tri[idx[j],0]
            y=a[:,1,None]+((pts-a[:,None,::2])*self.slopes[idx[j],None,:]).sum(2)
            v=np.stack([pts[:,:,0],y+rise,pts[:,:,1]],axis=2)
            t=np.floor((pts[:,0,:]+130)/260).astype(int)
            tile=t[:,0]+t[:,1]*100
            for key in np.unique(tile):
                mask=tile==key
                # Shapely triangulates with variable winding. Guarantee upward normals.
                vert=v[mask]
                normal=np.cross(vert[:,1]-vert[:,0],vert[:,2]-vert[:,0])
                rev=normal[:,1]<0
                vert[rev]=vert[rev,::-1]
                col=np.repeat(colors[ids[j[mask]]],3,axis=0)
                batches[int(key)].p.append(vert.reshape(-1,3))
                batches[int(key)].col.append(col)
        for lot in batches.values():
            v=np.concatenate(lot.p)
            mesh.add(mat,v,np.arange(len(v)),v[:,::2]/scale,np.concatenate(lot.col),layer=layer,distance=distance)
