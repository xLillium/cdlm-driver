"""Couple the two OSM rail axes to IGN HD ground and bridge-deck points."""
from geo import *
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d,median_filter
from points import subset
import time

# Openings validated against IGN BD TOPO survey breaklines, LiDAR and imagery.
# Half spans, structural depths and embankment return lengths are estimates.
CROSSINGS=[
    (-1116.9,747.1,2.4,'Prés Bois',None),
    (-601.0,512.8,5.6,'La Roumer',None),
    (-226.2,340.3,2.5,'Piste du pont',40.38),
    (-26.0,249.25,2.22,'Rue du Général Meunier',40.16),
    (24.95,226,5.56,'Rue François Villon',40.04),
    (44.8,216.0,2.22,'Dalot',None),
    (270.4,113.5,4.87,'Traversée hydraulique',37.94),
    (893.35,-198.54,4.25,'Passage de la Loire',38.74),
    (1447.9,-522.2,3.55,'Le Pré',39.35),
]
if WIDE:CROSSINGS.append((-2517.5,1386.65,3.8,'Passage ouest',38.68))
def main_tracks(d):
    rail=shp.line_merge(shp.MultiLineString([LineString(w['pts']) for w in d['rail'] if w['main']]))
    tracks=[]
    for l in lines(rail):
        q=l.intersection(box(X0-90,Z0-90,X1+90,Z1+90))
        if q.coords[0][0]>q.coords[-1][0]:q=q.reverse()
        tracks.append(q)
    tracks.sort(key=lambda q:q.interpolate(q.project(Point(0,0))).y)
    assert len(tracks)==2
    return tracks

def masts(cloud,total,cross):
    poles=[]
    for side in (-1,1):
        tall=cloud[(cloud[:,1]*side>3.32)&(cloud[:,1]*side<7.7)&(cloud[:,2]>50.7)]
        tall=tall[tall[:,0].argsort()]
        a=[(-18.,side*5.15,False)]
        for g in np.split(tall,np.flatnonzero(np.diff(tall[:,0])>4)+1):
            if len(g)<3:continue
            station=float(g[:,0].mean())
            if station-a[-1][0]<24:continue
            a.append((station,float(np.median(g[:,1])),True))
        a.append((total+10,side*5.15,False))
        result=[]
        for (start,v,k),(end,u,l) in zip(a,a[1:]):
            count=max(1,int(round((end-start)/59)))
            for j in range(count):
                s=start+(end-start)*j/count
                if s<=0 or s>=total:continue
                # Leave the D 952 crossing and the D 952a overbridge clear.
                rel=s-cross
                if -10<rel<11:s=cross+14.5
                if 1719<rel<1733:s=cross+1714
                d=v if j==0 else side*(5.8 if 743<rel<1033 else 5.15)
                result.append([round(s,2),round(d,2),int(j==0 and k)])
        poles.append(result)
    return poles

def measure():
    data=json.loads((WORK/'network.json').read_bytes())
    north,south=main_tracks(data)
    lo=max(l.bounds[0] for l in (north,south));hi=min(l.bounds[2] for l in (north,south))
    px=np.arange(lo,hi+.2,1.3)
    pn,ps=[np.interp(px,*np.array(l.coords).T) for l in (north,south)]
    z=gaussian_filter1d((pn+ps)*.5,11,mode='nearest')
    z[:36]=(pn[:36]+ps[:36])*.5;z[-36:]=(pn[-36:]+ps[-36:])*.5
    p=np.column_stack([px,z])
    q=segments(p,1)
    along=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]
    unit=np.gradient(q,axis=0);unit/=np.linalg.norm(unit,axis=1)[:,None]
    right=np.c_[-unit[:,1],unit[:,0]]
    width=(np.interp(q[:,0],px,ps-pn)*right[:,1])
    width=gaussian_filter1d(np.clip(width,3.64,4.13),20)
    # The point count includes rails, sleepers and ballast. Take an upper
    # quantile of ground and structure returns, excluding wires and vehicles.
    tree=cKDTree(q)
    measurements=[]
    points=[]
    for x0 in np.arange(max(X0,math.ceil(lo)),min(X1,math.floor(hi)),180):
        x1=min(X1-.1,x0+180)
        if x1<=x0:continue
        sel=(q[:,0]>=x0)&(q[:,0]<x1)
        if not sel.any() or q[sel,1].min()>Z1+18:continue
        rect=(x0,max(Z0,q[sel,1].min()-19),x1,min(Z1,q[sel,1].max()+19))
        hit=subset(rect,[1,2,17,64,66])
        dist,idx=tree.query(hit[:,:2])
        keep=dist<15
        hit=hit[keep];idx=idx[keep]
        lateral=np.sum((hit[:,:2]-q[idx])*right[idx],axis=1)
        points.append(np.column_stack([along[idx],lateral,hit[:,2:]]).astype('f4'))
        keep=((hit[:,3]==2)|(hit[:,3]==17))&(np.abs(lateral)<3.15)&(hit[:,2]>41.6)&(hit[:,2]<46.75)
        measurements.append(np.c_[along[idx[keep]],hit[keep,2]])
    cloud=np.concatenate(points)
    np.save(WORK/'track_points.npy',cloud)
    vals=np.concatenate(measurements)
    k=vals[:,0].argsort();vals=vals[k]
    s=np.arange(0,along[-1],1.6);raw=np.full(len(s),np.nan)
    lo,hi=np.searchsorted(vals[:,0],[s-2.6,s+2.6])
    for j in np.flatnonzero(hi-lo>10):
        raw[j]=np.percentile(vals[lo[j]:hi[j],1],85)+.055
    ok=np.isfinite(raw)
    y=np.interp(s,s[ok],raw[ok])
    y=gaussian_filter1d(median_filter(y,9),9)
    line=LineString(q)
    # Respect the tarmac height at the D 952 level crossing.
    at=line.project(Point(-360.05,401.72))
    metres=s-at
    y+=np.clip(1-(np.abs(metres)-10.)/26.,0.,1.)*(43.746-y)
    y=np.interp(along,s,y)
    cuts=[]
    for x,v,w,label,h in CROSSINGS:
        c=line.project(Point(x,v));t=int(np.argmin(abs(along-c)))
        if h is None:h=round(float(sample(raster('terrain-hd'),x,v)),3)
        cuts.append(dict(name=label,s=round(c,3),width=w,floor=h,x=x,z=v))
        print(label, round(c,2),np.round(q[t],2),round(y[t],2),'floor',h,'clear',round(y[t]-h-.87,2))
    stop=line.project(Point(406,53))
    crossing=line.project(Point(-360.05,401.72))
    platforms=[]
    for e in osm():
        if e.get('tags',{}).get('railway')!='platform' or 'geometry' not in e:continue
        axis=np.array([xz(q) for q in e['geometry']])
        limits=[line.project(Point(r)) for r in axis]
        n=int(np.argmin(abs(along-limits[0])))
        sign=int(np.sign((axis[0]-q[n])@right[n]))
        platforms.append(dict(id=e['id'],start=round(min(limits),2),end=round(max(limits),2),side=sign))
    out=dict(centre=pack(np.c_[q,y,width]),gaps=cuts,platforms=platforms,stop=round(stop,3),crossing=round(crossing,3),masts=masts(cloud,along[-1],crossing))
    print('stop',stop,platforms,'crossing',crossing,'y',y.min(),y.max())
    dump(WORK/'rail.json',out)
if __name__=='__main__':measure()
