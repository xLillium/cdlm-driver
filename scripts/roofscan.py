"""Fit local roof facets and breaklines to classified IGN LiDAR HD points.

The raw planes use local east/south axes and NGF altitude. Candidate planes
come from small 3D neighbourhoods. Refit against all their supporting points,
then partition each IGN footprint at adjacent ridge/valley intersections or
a measured step. Validate the result against points unused in fitting.
"""
from geo import *
from cloud_cache import crop
from scipy.spatial import cKDTree
from collections import Counter
import os,sys,time

def readpoints(poly,base):
    rect=poly.bounds
    p=crop(rect,[6])[:,:3].astype('f8')
    mask=shp.contains_xy(poly,p[:,0],p[:,1])&(p[:,2]>base+1.18)&(p[:,2]<base+42)
    return p[mask]
def candidates(cloud):
    # Fit by the minimum-variance direction, rejecting roof edges, masonry,
    # foliage and other small clusters where the local slope is ambiguous.
    N=len(cloud)
    if N<22:return np.empty((0,3))
    probe=cloud[::max(1,N//1900)]
    src=cloud[cKDTree(cloud).query(probe,k=min(15,N))[1]]
    means=src.mean(axis=1)
    centered=src-means[:,None,:]
    cov=np.einsum('ijk,ijl->ikl',centered,centered)/src.shape[1]
    vals,axes=np.linalg.eigh(cov)
    normal=axes[:,:,0]
    ok=(abs(normal[:,2])>.40)&(vals[:,0]<.0064)&(vals[:,1]>.0055)
    b=-normal[ok,:2]/normal[ok,2:]
    c=means[ok,2]-(means[ok,:2]*b).sum(1)
    return np.column_stack([b,c])
def fit_planes(cloud,area):
    limit=16 if area>285 else 10
    # Stable deterministic subsampling, even for large industrial roofs.
    step=max(1,len(cloud)//3300)
    pts=cloud[::step]
    xyz=np.c_[pts[:,:2],np.ones(len(pts))]
    origin=xyz[:,:2].mean(0)
    offset=np.r_[origin,0]
    xyz[:,:2]-=origin
    ys=pts[:,2]
    tol=.129
    planes=[]
    keep=np.ones(len(pts),bool)
    threshold=min(94,max(27,round(len(pts)*.025)))
    for i in range(limit):
        if keep.sum()<threshold:break
        sub=pts[keep]-offset
        cand=candidates(sub)
        if len(cand)<4:break
        # Find reliable local models, by quantising the gradient before voting.
        # Overlapping neighbouring slopes often have little support in the 3D
        # cluster near their intersection. Global consensus resolves that tie.
        ix=np.rint(cand/[.093,.093,.33]).astype('int32')
        cells,k,count=np.unique(ix,axis=0,return_counts=True,return_inverse=True)
        priority=np.argsort(-count)[:36]
        test=np.array([cand[k==q].mean(0) for q in priority])
        pred=np.einsum('ik,jk->ij',xyz[keep],test)
        err=abs(ys[keep,None]-pred)
        score=np.maximum(0,1-(err/.18)**2).sum(0)
        coef=test[np.argmax(score)]
        for band in [.225,.148,.113,.112]:
            mask=keep&(abs(xyz@coef-ys)<band)
            if np.count_nonzero(mask)<max(16,threshold*.67):break
            coef=np.linalg.lstsq(xyz[mask],ys[mask],rcond=None)[0]
        if mask.sum()<threshold or np.linalg.norm(coef[:2])>2.27:break
        if np.linalg.norm(coef[:2])<.013 and np.ptp(xyz[mask,:2],axis=0).max()<25:
            coef=np.array([0,0,np.median(ys[mask])])
        # Prevent a sliver of an already represented plane appearing twice.
        residual=abs(xyz@coef-ys)
        ok=keep&(residual<tol)
        ydiff=np.array([np.median(abs(xyz[ok]@(prev-coef))) for prev in planes])
        if ok.sum()>=threshold and not (ydiff<.21).any():
            planes.append(coef)
        if not ok.any():break
        keep&=residual>=.164
    if not planes:return None
    planes=np.asarray(planes)
    planes[:,2]-=planes[:,:2]@origin
    return planes
def classification(p,planes):
    z=np.einsum('ij,kj->ik',p[:,:2],planes[:,:2])+planes[:,2]
    err=abs(z-p[:,2,None])
    mark=np.argmin(err,axis=1)
    mask=err.min(1)<.168
    # Remove isolated fragments and short returns near the edge of a dormer.
    if len(planes)>1:
        points=p[mask,:2];group=mark[mask]
        ids=cKDTree(points).query(points,k=min(10,len(points)))[1]
        local=group[ids]
        same=(local==group[:,None]).sum(1)
        mask[np.flatnonzero(mask)[same<4]]=False
    return mask,mark,z

def breaks(poly,planes,obs,groups):
    if len(planes)==1:return []
    _,idx=cKDTree(obs).query(obs,k=min(13,len(obs)),distance_upper_bound=1.38)
    src,nei=np.where(idx<len(obs))
    target=idx[src,nei]
    ok=groups[src]<groups[target]
    a=src[ok];b=target[ok]
    pair=groups[a]*64+groups[b]
    extent=max(np.ptp(obs[:,0]),np.ptp(obs[:,1]))*1.6+7.5
    lines=[]
    centers=np.array([np.median(obs[groups==i],0) for i in range(len(planes))])
    cov=np.array(poly.minimum_rotated_rectangle.exterior.coords)[:3]
    axes=np.diff(cov,axis=0);axes/=np.linalg.norm(axes,axis=1)[:,None]
    for code in np.unique(pair):
        select=pair==code
        if select.sum()<4:continue
        i,j=divmod(code,64)
        points=(obs[a[select]]+obs[b[select]])*.5
        mid=np.median(points,axis=0)
        n=planes[i]-planes[j]
        slope=np.linalg.norm(n[:2])
        err=(points@n[:2]+n[2])/max(.001,slope)
        if slope>.095 and np.quantile(abs(err),.70)<.85:
            norm=n[:2]/slope
            mid-=norm*((mid@n[:2]+n[2])/slope)
            length=np.ptp(points@np.array([-norm[1],norm[0]]))
            kind='joint'
        else:
            # Roof steps, including adjacent rows with a higher eaves line.
            centered=points-mid
            _,vec=np.linalg.eigh(centered.T@centered)
            norm=vec[:,0]
            align=axes@norm
            if np.max(abs(align))>.964:norm=axes[np.argmax(abs(align))]
            length=np.ptp(points@np.array([-norm[1],norm[0]]))
            if length<.56 or np.median(abs(centered@norm))>.69:continue
            if (centers[i]-mid)@norm*((centers[j]-mid)@norm)>0:continue
            kind='step'
        if length<.38:continue
        if any(abs(norm@a)>.997 and abs((mid-b)@a)<.29 for a,b,*_ in lines):continue
        lines.append((norm,mid,length,kind))
    out=[]
    for normal,mid,length,kind in sorted(lines,key=lambda g:-g[2])[:18]:
        v=np.array([-normal[1],normal[0]])*extent
        out.append(LineString([mid-v,mid+v]))
    return out
def divide(poly,planes,obs,groups,base):
    if len(planes)==1:return [(0,poly)]
    ls=breaks(poly,planes,obs,groups)
    edges=[*ls,poly.exterior,*poly.interiors]
    segs=shp.union_all(edges)
    pieces=[g for g in shp.get_parts(shp.polygonize(shp.get_parts(segs))) if g.area>.000001 and poly.contains(g.representative_point())]
    if not pieces:return []
    # Extra constraints at offsets ensure stable labels for narrow slivers.
    index=cKDTree(obs)
    points=shp.points(obs)
    lookup=shp.STRtree(points)
    gaps=planes[:,:2];bias=planes[:,2]
    vote=np.zeros((len(pieces),len(planes)))
    at,hit=lookup.query(pieces,predicate='contains')
    np.add.at(vote,(at,groups[hit]),1)
    rep=shp.get_coordinates(shp.point_on_surface(pieces))
    d,k=index.query(rep,k=min(18,len(points)))
    for j in np.flatnonzero(vote.sum(1)<13):
        vote[j]+=np.bincount(groups[k[j]],weights=1/(.37+d[j]),minlength=len(planes))*.52
    roofs=[]
    for j,g in enumerate(pieces):
        xz=shp.get_coordinates(g)
        h=xz@gaps.T+bias
        c=np.min(h,axis=0)<base+1.24
        choice=(vote[j]+.0001)
        choice[c]*=.15
        roofs.append(int(np.argmax(choice)))
    result=[]
    for k in sorted(set(roofs)):
        out=shp.union_all([g for g,r in zip(pieces,roofs) if r==k])
        for q in polys(out):
            if q.area>.000001:result.append((k,q.simplify(.0001)))
    return result
def predict(geom,planes,pts):
    xy=pts[:,:2]
    values=np.full(len(pts),np.nan)
    for k,poly in geom:
        sel=shp.intersects_xy(poly,xy[:,0],xy[:,1])
        values[sel]=xy[sel]@planes[k,:2]+planes[k,2]
    return values

def acquire(b,poly):
    # Select a hold-out using a stable permutation independent of scan order.
    base=b['base'];p=readpoints(poly,base)
    if len(p)<38:return None
    rng=np.random.default_rng(int(b['id'].split('.')[-1]))
    p=p[rng.permutation(len(p))]
    count=min(1600,len(p)//7)
    train=p[count:];test=p[:count]
    planes=fit_planes(train,poly.area)
    if planes is None:return
    mask,group,z=classification(train,planes)
    if mask.sum()<25 or mask.mean()<.48:return
    valid=np.bincount(group[mask],minlength=len(planes))>max(16,mask.sum()*.019)
    if not valid.any():return
    if not valid.all():
        planes=planes[valid]
        mask,group,z=classification(train,planes)
    obs=train[mask,:2];groups=group[mask]
    step=max(1,len(obs)//8000)
    geom=divide(poly,planes,obs[::step],groups[::step],base)
    if not geom or abs(sum(g.area for _,g in geom)-poly.area)>.001: return
    prediction=predict(geom,planes,test)
    error=abs(prediction-test[:,2]);err=error[np.isfinite(error)]
    if not len(err):return
    rate=np.mean(err<.24)
    if rate<.437 or np.median(err)>.46:return
    upper=np.percentile(p[:,2],99.41)+.44
    lower=max(base+1.35,np.percentile(p[:,2],6)-2.46)
    lo=min((shp.get_coordinates(g)@planes[k,:2]+planes[k,2]).min() for k,g in geom)
    hi=max((shp.get_coordinates(g)@planes[k,:2]+planes[k,2]).max() for k,g in geom)
    if hi>upper+4.8 or lo<lower-4.8:return
    entries=[dict(plane=np.round(planes[k],7).tolist(),ring=np.round(g.exterior.coords,5).tolist(),
                  holes=[np.round(h.coords,5).tolist() for h in g.interiors]) for k,g in geom]
    return dict(id=b['id'],facets=entries,n=len(p),coverage=round(float(rate),4),
        median=round(float(np.median(err)),3),matched=int((err<.24).sum()),tested=len(err),
        span=[round(float(lower),3),round(float(upper),3)])

def scan(sample=None):
    data=json.loads((WORK/'land.json').read_bytes())
    all_b=[]
    for b in data['buildings']:
        g=shp.orient_polygons(Polygon(b['pts'],b['holes']).simplify(0 if 'portal' in b else .12))
        if not g.is_valid or g.area<3:continue
        all_b.append((b,g))
    all_b.sort(key=lambda q:(math.hypot(*q[1].centroid.coords[0])//130,q[1].centroid.x))
    start=time.time()
    out={};lost=[]
    prior=ROOT/'data/work/roofs.json'
    cached=json.loads(prior.read_bytes()) if WIDE and prior.exists() else {}
    for i,(b,g) in enumerate(all_b):
        if sample and i>=sample:break
        # Reuse an existing fit only where the entire footprint is contained
        # and both projects used exactly the same laser returns.
        row=cached.get(b['id']) if box(-1495,-1495,1495,1495).contains(g) else None
        if row is None:row=acquire(b,g)
        if row:out[b['id']]=row
        else:lost.append(b['id'])
        if i%150==0:print(i,len(out),'secs',round(time.time()-start,1),flush=True)
    stats=dict(footprints=len(out)+len(lost),fitted=len(out),fallbacks=len(lost),
        facets=sum(len(r['facets']) for r in out.values()),returns=sum(r['n'] for r in out.values()),
        median_of_medians=round(float(np.median([r['median'] for r in out.values()])),4),
        validation_returns=sum(r['tested'] for r in out.values()),
        fraction_within_24cm=round(sum(r['matched'] for r in out.values())/sum(r['tested'] for r in out.values()),5))
    print(stats)
    prefix='roofstudy' if sample else 'roofs'
    dump(WORK/(prefix+'.json'),out)
    if not sample:dump(ROOT/'artifacts/roof-survey.json',dict(**stats,estimated=lost))
if __name__=='__main__':scan(int(sys.argv[1]) if len(sys.argv)>1 else None)
