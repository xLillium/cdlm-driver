"""Compact indexed static mesh batches shared by the engine and Blender importer.

Positions and UVs are stored as 32-bit metres. Normals and linear vertex tint take
four bytes each. Each entry is individually cullable by its bounding sphere.
"""
from pathlib import Path
import numpy as np
from collections import defaultdict
import io,struct,json,gzip
from geo import OUT,WORK

def normals(p,idx):
    tri=p[idx]
    per=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    n=np.zeros_like(p,dtype='f4')
    for i in range(3):np.add.at(n,idx[:,i],per)
    return n/np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-8)
def tint(rgb):
    return np.power(np.clip(np.array(rgb)/255.,0,1),2.2)
class MeshPack:
    def __init__(self,name):
        self.name=name
        self.stream=io.BytesIO()
        self.headers=[]
    def add(self,material,p,idx,uv=None,col=None,n=None,layer='base',distance=1050):
        p=np.ascontiguousarray(p,dtype='f4')
        if not len(p) or not len(idx):return
        idx=np.ascontiguousarray(idx,dtype='u4').reshape(-1,3)
        if uv is None:uv=p[:,[0,2]]
        if col is None:col=np.ones((len(p),3))
        if n is None:n=normals(p,idx)
        if np.isscalar(col) or len(np.shape(col))==1:col=np.broadcast_to(col,(len(p),3))
        assert np.isfinite(p).all() and np.isfinite(uv).all() and np.max(idx)<len(p)
        assert np.shape(uv)==(len(p),2) and np.shape(col)==(len(p),3)
        start=self.stream.tell()
        def write(a):self.stream.write(np.ascontiguousarray(a).tobytes())
        write(p);write(np.asarray(uv,dtype='f4'))
        a=np.zeros((len(p),4),dtype='i1');a[:,:3]=np.rint(np.clip(n,-1,1)*127);write(a)
        a=np.full((len(p),4),255,dtype='u1');a[:,:3]=np.rint(np.clip(col,0,1)*255);write(a)
        small=len(p)<65536
        write(idx.astype('u2' if small else 'u4',copy=False))
        if self.stream.tell()%4:self.stream.write(b'\0\0')
        c=(p.min(0)+p.max(0))*.5
        r=np.linalg.norm(p-c,axis=1).max()
        self.headers.append(dict(m=material,l=layer,o=start,v=len(p),i=idx.size,c=c.round(2).tolist(),r=round(float(r),2),d=distance))
    def save(self):
        manifest=json.dumps(self.headers,separators=(',',':')).encode()
        manifest+=b' '*(-len(manifest)%4)
        src=struct.pack('<I',len(manifest))+manifest+self.stream.getvalue()
        dst=OUT/(self.name+'.bin.gz')
        dst.write_bytes(gzip.compress(src,compresslevel=5,mtime=0))
        print(self.name,'batches',len(self.headers),'triangles',sum(m['i'] for m in self.headers)//3,'MB',round(len(src)/1e6,2),'gzip',round(dst.stat().st_size/1e6,2),flush=True)

class Batch:
    """Small batches of quads or triangles with flat shading."""
    def __init__(self):
        self.p=[];self.uv=[];self.col=[];self.idx=[]
    def face(self,points,color,uv=None,flip=False):
        k=len(self.p)
        self.p.extend(points)
        if uv is None:
            uv=[(0,0),(1,0),(1,1),(0,1)][:len(points)]
        self.uv.extend(uv)
        if isinstance(color[0],(np.ndarray,tuple,list)):self.col.extend(color)
        else:self.col.extend([color]*len(points))
        for i in range(1,len(points)-1):
            self.idx.extend([k,k+i+1,k+i] if flip else [k,k+i,k+i+1])
    def flush(self,pack,mat,layer='base',distance=950):
        if self.p:pack.add(mat,self.p,self.idx,self.uv,self.col,layer=layer,distance=distance)
