"""Plot boundaries and low vegetation in the IGN laser survey.

No fence is assumed merely because a land parcel ends. Look for actual vertical
returns, estimate a cross section in short intervals, and omit plot edges that
are empty, intersect the public pavement, or touch a building or a station.
Heights here are approximate because the survey is airborne and leaf-off.
"""
from geo import *
from cloud_cache import crop
from scipy.spatial import cKDTree
from scipy.ndimage import maximum_filter1d,minimum_filter1d,gaussian_filter1d,median_filter,uniform_filter1d
from collections import Counter
import cv2,time,sys
GO=WORK/'parcel-fit'
GO.mkdir(exist_ok=True,parents=True)
S=.41
@lru_cache
def parcels():
    path=WORK/'parcels.json'
    if not path.exists():
        a=[]
        for key,g,props in ign('parcels'):
            for poly in polys(g):
                a.append(dict(id=props['idu'],p=pack(poly.exterior.coords)))
        dump(path,a)
    return json.loads(path.read_bytes())
def strips():
    # Deduplicate common boundaries before the survey. Keep the precise
    # azimuth of the parcel, including northings away from the Lambert origin.
    lines=[]
    use=GUARD.buffer(-2)
    for row in parcels():
        line=LineString(row['p'])
        if line.length<5 or line.length>2500:continue
        lines.append(line)
    joint=shp.line_merge(shp.node(shp.multilinestrings(lines))).intersection(use)
    segments=[]
    for line in parts(joint,LineString):
        if line.length<.69:continue
        p=np.array(line.simplify(.083,preserve_topology=False).coords)
        d=np.diff(p,axis=0)
        pieces=np.c_[p[:-1],d]
        segments.extend(pieces)
    seg=np.asarray(segments)
    length=np.linalg.norm(seg[:,2:],axis=1)
    seg=seg[length>.686];length=length[length>.686]
    return np.c_[seg,length]
def points(segments):
    count=np.ceil(segments[:,4]/S).astype('i4')
    start=np.r_[0,np.cumsum(count)]
    idx=np.repeat(np.arange(len(count)),count)
    v=segments[idx]
    t=(np.arange(len(idx))-start[idx]+.5)/count[idx]
    p=v[:,:2]+v[:,2:4]*t[:,None]
    return p,start,idx
def exclude(data,p):
    # Sampling both the parcel itself and its offset in the finished road
    # mesh prevents inferred piers obstructing a driveable or walkable route.
    rd=np.load(WORK/'road_distance.npy')
    dist=cv2.distanceTransform((rd>1.).astype('u1'),cv2.DIST_L2,5)
    near=sample(dist,*p.T)<58.
    near&=sample(rd,*p.T)>.279
    forbidden=np.load(WORK/'exclude.npy')
    for route in data['rail']:
        cv2.polylines(forbidden,[raster_pts(route['pts'])],False,1,7)
    for g in [box(40,-60,178,-26),box(98,-43,180,-14),box(-214,389,-171,434)]:
        cv2.fillPoly(forbidden,[raster_pts(g.exterior.coords)],1)
    near&=sample(forbidden,*p.T)==0
    near&=sample(np.load(WORK/'water.npy'),*p.T)==0
    shapes=[Polygon(b['pts']) for b in data['buildings']]+[Polygon(v['ring']) for v in data['grounds']['solids']]
    shapes=[shp.buffer(g,.214,quad_segs=2) for g in shapes]
    for row in (WORK/'surfaces.bin').read_text().splitlines():
        # Prepared polygon queries avoid repeating the full road network
        # intersection calculation for each of the 2.4 million test points.
        fit=shp.buffer(shp.from_wkb(row),.154,quad_segs=2)
        shp.prepare(fit)
        ix=np.flatnonzero(near)
        off=shp.contains_xy(fit,*p[ix].T)
        near[ix[off]]=False
        print('layer',len(ix),sum(off),flush=True)
    shapes=shp.get_parts(shapes)
    world=shp.STRtree(shapes)
    for k in range(0,len(p),45000):
        ix=np.flatnonzero(near[k:k+45000])+k
        if not len(ix):continue
        q,_=world.query(shp.points(p[ix]),predicate='intersects')
        near[ix[q]]=False
    return near
def profiles():
    start=time.time()
    data=json.loads((WORK/'land.json').read_bytes())
    field=raster('terrain-hd')
    seg=strips()
    p,beg,idx=points(seg)
    print('parcel axes',len(seg),'samples',len(p),flush=True)
    near=exclude(data,p)
    print('exposed',sum(near),'elapsed',round(time.time()-start,1),flush=True)
    good=np.flatnonzero(near)
    out=np.zeros((len(p),13),'f4')
    cells=np.floor(p[good]/100).astype(int)@[1,1000]
    order=np.argsort(cells)
    ranges=np.r_[0,1+np.flatnonzero(np.diff(cells[order])),len(order)]
    for k,(a,b) in enumerate(zip(ranges,ranges[1:])):
        q=good[order[a:b]];o=(p[q[0]]//100)*100
        cloud=crop((*o-1.6,*o+101.6),[1,3,4,5])
        if len(cloud)<3:continue
        h=cloud[:,2]-sample(field,*cloud[:,:2].T)
        goodray=(h>.143)&(h<5.24)
        if not goodray.any():continue
        cloud=cloud[goodray];h=h[goodray]
        pairs=cKDTree(p[q]).sparse_distance_matrix(cKDTree(cloud[:,:2]),1.384,output_type='ndarray')
        if not len(pairs):continue
        u,v=pairs['i'],pairs['j']
        x=cloud[v,0]-p[q[u],0];z=cloud[v,1]-p[q[u],1]
        d=seg[idx[q[u]]];ax=d[:,2]/d[:,4];az=d[:,3]/d[:,4]
        s=x*ax+z*az
        ok=np.abs(s)<.326
        side=(z*ax-x*az)[ok]
        u,v=u[ok],v[ok]
        t=np.abs(side);hy=h[v]
        prof=np.zeros((len(q),13),'f4')
        def sumcol(mask,j,w=None):
            weights=w[mask] if w is not None else None
            prof[:,j]=np.bincount(u[mask],weights,minlength=len(q))
        # Count, cap, first and second cross moments, low intensity count,
        # vegetation, tall, very low, and narrow core terms. A vertical rail
        # and a wide hedge respond very differently to these tests.
        central=t<.473
        sumcol(central,0)
        np.maximum.at(prof[:,1],u[central],hy[central])
        mid=(t<1.084)&(hy<3.86)
        sumcol(mid,2)
        sumcol(mid,3,side)
        sumcol(mid,4,side**2)
        sumcol(mid&(cloud[v,4]<715),5)
        sumcol(mid&(cloud[v,3]>1),6)
        sumcol(mid&(hy>1.91),7)
        sumcol(mid&(hy<.43),8)
        sumcol(mid&(hy>.42)&(t<.184),9)
        np.maximum.at(prof[:,10],u[mid],hy[mid])
        sumcol(mid,11,hy)
        sumcol(mid,12,hy**2)
        out[q]=prof
        if k%100==0:print('cell',k,len(ranges)-1,'elapsed',round(time.time()-start,1),flush=True)
    np.savez(GO/'observations.npz',segments=seg,points=p,begin=beg,clear=near,profile=out)
    print('done',round(time.time()-start,1),flush=True)
if __name__=='__main__':profiles()
