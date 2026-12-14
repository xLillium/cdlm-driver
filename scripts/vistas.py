"""Silhouette levels of detail. Every street, house wall and roof keeps its
survey coordinates. The full detail batches remain the collision source."""
from geo import *
from meshpack import Batch,tint
import triangle as tr
import cv2
from PIL import Image

def rim_lod(pack,first,bounds,p,h,idx,shore):
    if not WIDE:return
    west,north,east,south=map(int,bounds)
    x,z=p.T
    r=np.rint(x).astype('i4');c=np.rint(z).astype('i4')
    # Identical rim positions and heights make adjacent near/far tiles fit.
    rim=(abs(x-west)<.003)|(abs(x-east)<.003)|(abs(z-north)<.003)|(abs(z-south)<.003)
    original=(abs(r-x)<.003)&(abs(c-z)<.003)
    sparse=((r-west)%20==1)&((c-north)%20==1)
    regular=((r-west)%10==1)&((c-north)%10==1)
    near=np.zeros(len(r),bool)
    if shore is not None:
        ledge=shore[np.clip(c-Z0,0,NZ-1),np.clip(r-X0,0,NX-1)]
        near=(ledge>0)&regular
    take=(sparse|near)&original|rim
    # Greedy terrain fit. Evaluate swallowed ridges against the actual high
    # surface. Take only the strongest remaining error in each eight metre cell.
    from scipy.spatial import Delaunay
    for _ in range(2):
        tri=Delaunay(p[take])
        query=np.flatnonzero(~take)
        if not len(query):break
        ref=tri.find_simplex(p[query])
        b=tri.transform[ref]
        a=np.einsum('ijk,ik->ij',b[:,:2],p[query]-b[:,2])
        weights=np.column_stack([a,1-a.sum(1)])
        elev=(weights*h[take][tri.simplices[ref]]).sum(1)
        error=np.abs(elev-h[query])
        use=(error>.57)&(ref>=0)
        if not use.any():break
        picks=query[use][np.argsort(-error[use])]
        keys=(r[picks]-west)//8+128*((c[picks]-north)//8)
        take[picks[np.unique(keys,return_index=True)[1]]]=True
    q=p[take]
    v=np.column_stack([q[:,0],h[take],q[:,1]])
    ix=tr.triangulate({'vertices':q},'Q')['triangles'][:,[0,2,1]]
    uv=(q-[X0,Z1])/[NX,-NZ]
    pack.add('vista',v,ix,uv,layer='vista',distance=2360)
    # A single distance test switches every material in a sector together.
    tag=[west,north,east,south]
    for g in pack.headers[first:]:g['tile']=tag

def albedo():
    """A synthetic colour field for the distant TIN, from discrete classes."""
    from habitat import grid
    from materials import TEX
    arr=np.zeros((NZ//2,NX//2,3),'u1')
    masked=grid('masked')
    sand=np.load(WORK/'classes.npy',mmap_mode='r')
    grass=grid('grassy');fresh=grid('fresh');occlusion=grid('occluded')
    for row in range(0,NZ,400):
        s=np.s_[row:row+400]
        def f(a):return a[s].astype('f4')[:,:,None]/255.
        dry=1-unit(f(fresh)*1.13+.097)
        turf=np.array([72.,96.,48.],'f4')+dry*[57,25,24]
        lawn=unit(f(grass)*1.43-.13)
        col=lawn*turf+(1-lawn)*[140,129,111]
        col[sand[s]==3]=[206,186,154]
        for k,rgb in {3:[88,79,73],4:[97,94,92],5:[155,142,121],6:[149,140,110],
                      7:[82,79,75],8:[155,147,129],9:[131,119,102]}.items():
            col[masked[s]==k]=rgb
        col*=1.-f(occlusion)*.344
        tile=cv2.resize(np.uint8(col),(NX//2,len(col)//2),interpolation=cv2.INTER_AREA)
        arr[row//2:row//2+len(tile)]=tile
    p=TEX/'vallee.webp'
    Image.fromarray(arr).save(p,quality=87)
    print('Far cover',p.stat().st_size)

def unit(a):return np.clip(a,0.,1.)

def roofs(mesh,batch,first,key):
    # The outer roofs and walls are shared with the near mesh. Their colours
    # replace tiled close-up materials in the distance. Omit drainpipes and
    # thin metal flashings. Keep window positions on the low silhouette.
    weights={'render':[221,216,203],'slate':[89,101,110],'gables':[221,216,203],
             'sheet':[134,136,137],'tiles':[156,90,64],'stone':[213,201,181]}
    ps=[];ix=[];cs=[];start=0
    for mat,b in batch.items():
        if mat not in weights or not b.p:continue
        pos=np.asarray(b.p)
        ps.append(pos);ix.append(np.asarray(b.idx)+start)
        cs.append(tint(weights[mat])*np.clip(np.asarray(b.col),0,1))
        start+=len(pos)
    if not ps:return
    v=np.concatenate(ps);t=np.concatenate(ix)
    mesh.add('skyline',v,t,v[:,::2],np.concatenate(cs),layer='vista',distance=1440)
    a,b=np.floor(v[:,::2].min(0)).astype(int)
    c,d=np.ceil(v[:,::2].max(0)).astype(int)
    for g in mesh.headers[first:]:
        if g['m']=='facades':g['d']=392
        elif g['m']=='capping':g['d']=179
        elif g['l']=='moulding':g['d']=135
        else:g['block']=[int(a),int(b),int(c),int(d)]
if __name__=='__main__':albedo()
