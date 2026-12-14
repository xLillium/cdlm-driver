"""Calibrate arboreal cover to the IGN classified returns.

The original canopy peak detection is retained as a seed. In closed woods it
missed the lower trees between neighbouring maxima, especially when seen from
the opposite levee. Estimate the missing crowns against occupied one-metre cells
and record the residual. All trunk positions are outside playable road meshes.
"""
from habitat import *
from transfer import Projection

def blur(a,r):
    return cv2.GaussianBlur(np.asarray(a,dtype='f4'),(0,0),r,r)
def band(v):
    return np.clip(v,0.,1.)
def occupied():
    # A single isolated high return might be a stray cable or misclassification.
    raw=grid('cover').astype('f4')*.125
    density=grid('leaves')
    high=blur(band(density*.57),.88)
    sm=blur(raw,.69)
    tight=np.maximum(raw*.55+sm*.45,sm)
    covered=(high>.47)&(tight>3.32)
    return raw,density,cv2.morphologyEx(covered.astype('u1'),cv2.MORPH_CLOSE,np.ones((5,5),'u1'))>0

def canopy():
    t=time.monotonic()
    data=json.loads((WORK/'land.json').read_bytes())
    rng=np.random.default_rng(12817)
    raw,density,evidence=occupied()
    zone=grid('zone')
    dist=np.load(WORK/'road_distance.npy')
    ground=np.load(WORK/'terrain.npy')
    wet=np.load(WORK/'water.npy')
    blocked=grid('masked')
    radius=cv2.distanceTransform(evidence.astype('u1'),cv2.DIST_L2,5)
    # The upper envelope estimates tree height. Suppress isolated peaks by
    # comparing against a weighted local estimate before growing each disc.
    weight=blur(band(density*.45),1.2)
    height=blur(raw*band(density*.45),1.2)/np.maximum(.17,weight)
    measured=np.minimum(raw,height+4.25)
    upper=cv2.dilate(measured,np.ones((3,3),'u1'))
    limit=height*.36+upper*.64
    score=blur(height,1.02)+.52*np.minimum(6,radius)+.26*raw
    allowed=evidence&(blocked==0)&(wet==0)&(dist>1.21)&(limit>4.26)
    # Big infrastructure, overpasses, heritage forecourts and market
    # terraces have separate geometry outside the single-valued ground mesh.
    forbid=np.zeros_like(wet)
    for way in data['ways']:
        if way['bridge'] or way['id']==23453430:
            # At the four masonry portals some high returns are classified
            # as foliage. Protect the full stone and cable envelope.
            clear=22 if way['id']==23453430 else round(way['width']+3)
            cv2.polylines(forbid,[raster_pts(np.array(way['p'])[:,:2])],False,1,clear)
    for obj in data['grounds']['solids']:
        cv2.fillPoly(forbid,[raster_pts(obj['ring'])],1)
    for x,z,u,v,r,*_ in enclosure_mask():
        cv2.polylines(forbid,[raster_pts([(x,z),(u,v)])],False,1,1)
    allowed[forbid!=0]=False
    old=np.array(data['trees'])
    j,i=(old[:,:2].astype('f8')+SHIFT).astype(int).T
    # Preserve small trees where the ground model already marked them even
    # when leaf-off returns fall just below the high vegetation threshold.
    score[i,j]*=1.46
    allowed[i,j]|=(blocked[i,j]==0)&(wet[i,j]==0)&(dist[i,j]>1.21)&(forbid[i,j]==0)&(raw[i,j]>4)
    np.maximum.at(limit,(i,j),np.minimum(old[:,3],raw[i,j]+1.5))
    # Detection at two scales. The second pass is restricted to holes in
    # measured cover. Overlap is needed for connected broadleaf tree lines.
    fit=np.zeros_like(blocked);used=np.zeros_like(blocked)
    table=[]
    mask=np.zeros_like(blocked)
    mask[i,j]=1
    for coarse in (True,False):
        if coarse:
            peak=(score==cv2.dilate(score,np.ones((7,7),'u1')))|(mask>0)
            take=allowed&peak
        else:
            # Thin candidates to the highest return in each 3 by 3 metre
            # patch before ranking. This is cheaper than sorting the forest.
            padded=np.pad(np.where(allowed&(fit==0),score,0),[(0,-NZ%3),(0,-NX%3)])
            a=padded.reshape(len(padded)//3,3,padded.shape[1]//3,3)
            take=allowed&(fit==0)&(padded[:NZ,:NX]==a.max(axis=(1,3)).repeat(3,0).repeat(3,1)[:NZ,:NX])
        y,x=np.nonzero(take)
        order=np.argsort(-score[y,x],kind='stable')
        f=np.maximum(3.1,np.minimum(limit[y,x],33.2))
        edge=radius[y,x]
        r=np.minimum(np.clip(f*.36+.79,1.52,8.95),np.maximum(1.49,edge*1.06+.55))
        z=zone[y,x]
        r=np.where((z==8)|(z==6),r*.84,r)*rng.uniform(.91,1.078,len(y))
        k=np.where(z==8,4,np.where(z==6,1,np.where((z==5)&(rng.random(len(z))<.32),4,0)))
        river=((y+Z0>310)&(y+Z0<1170))&(x+X0>-1850)&(x+X0<1580)
        k=np.where((k==0)&river&(rng.random(len(z))<.42),2,k)
        k=np.where((k==0)&(rng.random(len(z))<.46),3,k)
        k=np.where((z==0)&(f>10)&(r/f<.203),1,k)
        k=np.where((z==0)&(f>9)&(r/f<.33)&(rng.random(len(z))<.13),4,k)
        # Keep low branches out of traffic lanes and cycleways even if the
        # aerial crown slightly overlaps the road. Taller canopies may overhang.
        r=np.minimum(r,np.maximum(1.37,dist[y,x]*.92+.19+np.maximum(0,(f-8.8)*.45)))
        for n in order:
            u=int(x[n]);v=int(y[n])
            if used[v,u] or (not coarse and fit[v,u]):continue
            R=float(r[n]);H=float(f[n])
            if R<1.6 and edge[n]<1.4 and not coarse:continue
            cv2.circle(used,(u,v),max(2,round(R*.83)),1,-1)
            cv2.circle(fit,(u,v),max(1,round(R*.946)),1,-1)
            table.append([u+.5+X0,v+.5+Z0,ground[v,u],H,R,int(k[n])])
        print('Tall canopy',len(table),round(time.monotonic()-t,1),flush=True)
    table=np.asarray(table,dtype='f4')
    # Match the actual game triangles, including the river bank, steep
    # cuttings, and the large triangles used in distant fields.
    projection=Projection(('ground',))
    y=projection.lookup(table[:,:2])
    keep=y>0
    table=table[keep];table[:,2]=y[keep]
    a=np.floor(table[:,0]/64);b=np.floor(table[:,1]/64)
    table=table[np.argsort(a+512*b,kind='stable')]
    if WIDE:
        from riparian import banks
        banks().roots_at(table,(0,1,2))
    rows=[[round(x,1),round(z,1),round(y,2),round(h,2),round(r,2),int(k)] for x,z,y,h,r,k in table.tolist()]
    dump(WORK/'wood.json',rows)
    # Keep a geometric score for representative sightlines. A circular crown
    # footprint is a proxy for coverage, not an exact measurement of foliage.
    def disc(a,scale):
        m=np.zeros_like(wet)
        for x,z,y,h,r,k in a.tolist():
            cv2.circle(m,(int(x-X0),int(z-Z0)),max(1,int(round(r*scale))),1,-1)
        return m
    oldmask=disc(old,.79);newmask=disc(table,.948)
    summary=dict(earlier=len(old),current=len(table),onGround=int(keep.sum()),rejected=int((~keep).sum()),
        formCounts=np.bincount(table[:,5].astype(int)).tolist(),probes={})
    np.save(CACHE/'discs',newmask)
    places=[('bank',70,952,245),('champ',163,-718,353),('roundabout',-153,343,280),('ridge',-524,-96,384),
            ('rabelais',330,-625,184),('square',119,-42,195),('bois',-583,-462,243)]
    for name,x,z,w in places:
        a=x-w//2;b=z-w//2;s=np.s_[b-Z0:b-Z0+w,a-X0:a-X0+w]
        hi=(raw[s]>=4.5)&(density[s]>1)
        def percent(k):return round(float(np.mean(k))*100,2)
        stats=dict(box=[a,b,w],lidar=percent(hi),prior=percent(oldmask[s]),now=percent(newmask[s]),
                   overlap=percent(newmask[s][hi]),outside=percent(1-hi[newmask[s]!=0].astype(int)))
        summary['probes'][name]=stats
        print(name,stats)
    assert np.isfinite(table).all()
    (ROOT/'artifacts/woodland.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
    print('Finished',round(time.monotonic()-t,2),'s')
if __name__=='__main__':canopy()
