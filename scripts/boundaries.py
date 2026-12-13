"""Identify the caps of walls, shrubs and narrow fences in the parcel section.
Physics uses the same fitted baselines as the street meshes.
"""
from curtilage import *
def read():
    f=np.load(GO/'observations.npz')
    return (f[k] for k in ['segments','points','begin','clear','profile'])
def limits(d):
    return np.flatnonzero(np.diff(np.r_[False,d,False])).reshape(-1,2)

def measures(q):
    n=q[:,2].sum()+.01
    tight=q[:,0].sum()
    center=q[:,3].sum()/n
    spread=math.sqrt(max(0,q[:,4].sum()/n-center**2))
    vegetation=q[:,6].sum()/n
    shadow=q[:,5].sum()/n
    low=q[:,8].sum()/n
    avg=q[:,11].sum()/n
    vert=math.sqrt(max(0,q[:,12].sum()/n-avg*avg))
    return n/len(q),tight/len(q),center,spread,vegetation,shadow,low,avg,vert
def fit(seg,beg,clear,obs,rd):
    output=[]
    hit=obs[:,1]
    core=(hit>.238)&(obs[:,0]>.4)
    broad=(obs[:,10]>.575)&(obs[:,2]>4)&(obs[:,6]>1)
    # Resolve separate gates and stone plinths before estimating a run's
    # height. Class 4 by itself also describes short fences, so distinguish
    # them by the cross section, opacity and spread of the measured returns.
    n=np.maximum(1,obs[:,2])
    variance=np.maximum(0,obs[:,4]/n-(obs[:,3]/n)**2)
    spread=np.sqrt(variance)
    forest=(hit>3.218)&(spread>.347)
    raw=(core|broad)&clear&~forest
    label=np.full(len(n),3,dtype='u1')
    narrow=(spread<.178)&(hit<2.39)&(obs[:,0]>0)
    label[narrow]=2
    gate=(obs[:,6]/n<.538)|(obs[:,5]/n>.736)
    label[narrow&gate&(hit>.783)]=1
    # Majority of local support, removing short alternating hits.
    label=median_filter(label,3,mode='nearest')
    label=median_filter(label,3,mode='nearest')
    filled=(minimum_filter1d(maximum_filter1d(raw,size=3),size=3)&clear)
    # A single isolated end post must not imply a full fence. Retain the
    # origin and direction of the surveyed boundary between supported ends.
    for i,(start,end) in enumerate(zip(beg,beg[1:])):
        if end-start<3 or np.count_nonzero(raw[start:end])<2:continue
        row=seg[i]
        pitch=row[4]/(end-start)
        for a,b in limits(filled[start:end]):
            a+=start;b+=start
            if b-a<3:continue
            if not raw[a]:a+=1
            if not raw[b-1]:b-=1
            if (b-a)*pitch<.979:continue
            # Split very long strips for height changes and frustum culling.
            cuts=[a]
            if np.median(rd[a:b])<11.1:
                candidates=np.flatnonzero(label[a+1:b]!=label[a:b-1])+a+1
                for c in candidates:
                    if c-cuts[-1]>=3 and b-c>=3:cuts.append(c)
            cuts.append(b)
            split=[a]
            for u,v in zip(cuts,cuts[1:]):
                nn=max(1,int(np.ceil((v-u)*pitch/12.)))
                split.extend(np.linspace(u,v,nn+1).round().astype(int)[1:])
            for u,v in zip(split,split[1:]):
                q=obs[u:v]
                n,t,center,spread,veg,shade,low,y,jitter=measures(q)
                if n<.743 or t<.343 or low>.862:continue
                l=(v-u)*pitch
                hi=q[:,1]
                hi=np.where(hi>.212,hi,q[:,10]*.87)
                hs=hi[hi>.184]
                if not len(hs):continue
                # A hedge is generally broad with a diffuse height distribution.
                # A narrow, recurrent cap and the same mean height on either
                # side generally correspond to masonry or a fence.
                cap=float(np.percentile(hs,64))
                variation=float(np.std(np.clip(hs,0,3.)))
                consistency=(np.count_nonzero(q[:,0])/(v-u))
                if cap<.299:continue
                hedge=(spread>.231 and veg>.38 and n>3.64 and
                        (variation>.21 or cap>1.41 or shade>.28 or spread>.354))
                edge=float(np.median(rd[u:v]))
                group=int(np.median(label[u:v]))
                if cap>3.11 or (cap>2.66 and not hedge and variation>.71):continue
                if cap>2.59 and spread>.462 and variation>.466:continue
                if group==1 and edge<8.329 and .72<cap<2.446 and 1.12<l<6.56 and consistency>.61:
                    kind='gate';width=.094;h=np.clip(cap,.724,2.38)
                elif group==2 and edge<10.15 and consistency>.8 and t>2.02 and spread<.329:
                    kind='wall';width=.239 if cap<1.17 else .277;h=np.clip(cap,.333,2.288)
                elif hedge:
                    kind='hedge'
                    width=np.clip(3.017*spread,.53,1.628)
                    h=np.clip(cap*.966,.514,2.964)
                    if edge<1.447:width=min(width,.717)
                elif consistency>.77 and t>=1.56 and variation<.391 and spread<.29:
                    kind='wall'
                    width=.303 if cap>.83 else .225
                    h=np.clip(cap,.31,2.79)
                elif shade>.267 and veg>.64 and spread>.14 and n>2.2:
                    kind='hedge'
                    width=np.clip(2.48*spread,.53,1.392)
                    h=np.clip(cap*.934,.484,2.77)
                elif (consistency>.48 or n>2.34) and l>1.48:
                    kind='fence' if cap>.725 else 'wall'
                    width=.092 if kind=='fence' else .23
                    h=np.clip(cap,.387,1.982)
                else:continue
                axis=row[2:4]/row[4]
                offset=0.
                if kind=='hedge':
                    if edge>=8.5 and variation>.711:continue
                    offset=np.clip(center,-.515,.515)
                    if edge<1.:offset*=.16
                elif spread<.198:offset=np.clip(center,-.17,.17)
                origin=row[:2]+axis*((u-start)*pitch)+axis[::-1]*[-offset,offset]
                finish=origin+axis*l
                output.append(dict(type=kind,a=pack(origin),b=pack(finish),w=round(float(width),3),h=round(float(h),3),
                    side=round(float(edge),3),density=round(float(n),2),coverage=round(float(consistency),2)))
    return output
def validate(rows):
    # Clip any tips of fitted hedges that would enter a lane. Keep footways
    # free, with additional room for the character's shoulder radius.
    ground=(WORK/'surfaces.bin').read_text().splitlines()
    shapes=[shp.buffer(shp.from_wkb(s),.283 if k==0 else .069,quad_segs=2) for k,s in enumerate(ground)]
    shapes.extend(shp.buffer(Polygon(b['pts']),.012) for b in json.loads((WORK/'land.json').read_bytes())['buildings'])
    # Partition large highway polygons into edge segments. STRtree distance
    # to an unpartitioned city-wide multipolygon would scan tens of thousands
    # of coordinates per parcel.
    lines=shp.linestrings([[o['a'],o['b']] for o in rows])
    radii=np.array([max(.152,o['w']*.49) for o in rows])
    safe=np.ones(len(lines))*9.
    for g in shapes[:len(ground)]:
        shp.prepare(g)
        safe[shp.intersects(g,lines)]=0
    pieces=shp.get_parts(shapes[:len(ground)])
    coords,idx=shp.get_coordinates(shp.get_rings(pieces),return_index=True)
    mask=idx[:-1]==idx[1:]
    edges=shp.linestrings(np.stack([coords[:-1][mask],coords[1:][mask]],axis=1))
    shapes=np.concatenate((edges,np.asarray(shapes[len(ground):])))
    idx,owners=shp.STRtree(shapes).query(lines,predicate='dwithin',distance=radii)
    np.minimum.at(safe,idx,shp.distance(lines[idx],shapes[owners]))
    good=[]
    for i,o in enumerate(rows):
        if safe[i]<.103:continue
        if safe[i]<radii[i]:
            if o['type']=='hedge' and safe[i]<.221:continue
            o['w']=min(o['w'],round(safe[i]*1.806,3))
        good.append(o)
    print('trimmed',len(rows)-len(good),'limited',len(set(idx)))
    return good
def main():
    s=time.time()
    seg,p,beg,clear,obs=read()
    rd=sample(np.load(WORK/'road_distance.npy'),*p.T)
    rows=validate(fit(seg,beg,clear,obs,rd))
    totals=Counter()
    for r in rows:totals[r['type']]+=round(math.dist(r['a'],r['b']),2)
    print('sections',len(rows),Counter(r['type'] for r in rows),totals,'time',round(time.time()-s,1))
    dump(GO/'boundaries.json',rows)
if __name__=='__main__':main()
