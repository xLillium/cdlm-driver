"""Visual ground-cover classes for the Loire, the plateau and the upper gardens.

The near-infrared intensity of ground returns separates dry grasses from paving
with similar visible colour. The masks control procedural materials. The brush
and tufts are excluded from the actual TIN of all streets, paths and buildings.
"""
from canopy import *
from materials import TEX
from PIL import Image

def subsoil():
    # Dark gaps under a tree in the orthophoto should not become asphalt. Use
    # a weighted ground-return mean to recover those gaps, then add a prior
    # from BD TOPO woody cover. Preserve the mineral surfaces of village yards.
    occ=grid('masked')
    zone=grid('zone')
    hint=grid('hint')
    count=band(grid('ground').astype('f4')/7.2)
    power=grid('power').astype('f4')
    p=blur(power*count,.781)/np.maximum(.05,blur(count,.781))
    high=blur(band(grid('leaves').astype('f4')*.61),1.9)
    low=blur(band(grid('scrub').astype('f4')*.26),1.05)
    field=grid('vegetal').astype('f4')/255
    lawn=band((p-83)*.019)
    green=band(.26+.6*(hint==2)+.32*(hint==3)-.14*(hint==1)+.08*(zone>0)+.62*high+.194*low)
    green=blur(green,1.08)
    grass=band(.26*field+.68*lawn+.17*low+.24*high+.06*(zone>0))
    grass=np.maximum(np.where(zone>0,.53*high+.16,0).astype('f4'),grass)
    tall=blur((grid('discs')>0).astype('f4'),1.64)
    wall=blur((occ==2).astype('f4'),1.8)
    shade=band(.47*tall+.365*high+.36*low+.94*wall)
    # Mean density on a larger disk bounds and softens patch-level shade.
    shade=band(.84*shade+.214*blur(shade,4.7))
    water=np.load(WORK/'water.npy')
    dist=cv2.distanceTransform((water==0).astype('u1'),cv2.DIST_L2,5)
    sand=band((8.5-dist)*.155)*band(1.02-high*2.)*band(1.-low*2.)
    sand[water>0]=1
    green=band(green-.24*sand)
    grass=band(blur(1.14*grass,.61)-.39*sand)
    # Lidar can see tree tops above roofs. Fade greenery to courtyards
    # and keep canopy penetration along the path edge.
    grass=grass*(1-.57*blur((occ==2).astype('f4'),.54))
    if WIDE:
        # Managed turf occupies the strips between paved surfaces at the
        # five apartment blocks. Old drive and parking scars in the imagery
        # must not bleed onto a narrow lawn after kerbs are realigned.
        from lotissements import PERIMETER
        x0,z0=np.asarray([-73,-739])+MID
        x0,z0=int(x0),int(z0)
        s=np.s_[z0:z0+178,x0:x0+179]
        bank=np.zeros(occ[s].shape,'u1')
        cv2.fillPoly(bank,[raster_pts(PERIMETER)-np.int32([x0,z0])],1)
        inside=(bank>0)&(occ[s]!=2)
        grass[s][inside]=np.maximum(grass[s][inside],.829)
        green[s][inside]=np.maximum(green[s][inside],.427)
    np.save(CACHE/'grassy',np.uint8(band(grass)*255))
    np.save(CACHE/'fresh',np.uint8(green*255))
    np.save(CACHE/'occluded',np.uint8(shade*255))
    mask=np.stack([grass,shade,green],axis=2)
    # Three scalar control fields, indexed by Lambert metres.
    path=TEX/'landcover.webp'
    tmp=path.with_suffix('.publishing')
    Image.fromarray(np.uint8(band(mask)*255)).save(tmp,format='WEBP',quality=91,method=4)
    tmp.replace(path)
    print('cover field',path.stat().st_size/1e6,'MB')

def low_cover():
    rng=np.random.default_rng(43386)
    occ=grid('masked')
    zone=grid('zone')
    damp=grid('fresh')
    shade=grid('occluded')
    lawn=grid('grassy')
    top=grid('top').astype('f4')*.025
    cover=grid('scrub').astype('f4')
    blocked=(occ>0).astype('u1')
    import quartiers
    quartiers.restrict([blocked])
    # Exclude trimmed hedges, walls, and hard edges.
    for x,z,u,v,r,*_ in enclosure_mask():
        cv2.polylines(blocked,[raster_pts([(x,z),(u,v)])],False,1,1 if r<.17 else 2)
    for obj in json.loads((WORK/'land.json').read_bytes())['grounds']['solids']:
        cv2.fillPoly(blocked,[raster_pts(obj['ring'])],1)
    rd=np.load(WORK/'road_distance.npy')
    water=np.load(WORK/'water.npy')
    bank=cv2.distanceTransform((water==0).astype('u1'),cv2.DIST_L2,5)
    # Bright alluvial sand has a strong infrared return, like grass.
    # Require a vertical vegetation signal there. Keep pier masonry clear.
    bare=np.load(WORK/'classes.npy',mmap_mode='r')==3
    basin=np.load(WORK/'basin.npy',mmap_mode='r')
    blocked[bare&(cover<3)]=1
    for way in json.loads((WORK/'land.json').read_bytes())['ways']:
        if way['id']==23453430:
            cv2.polylines(blocked,[raster_pts(np.array(way['p'])[:,:2])],False,1,21)
    hard=(occ>2)|(rd<.30)
    walk=cv2.distanceTransform((~hard).astype('u1'),cv2.DIST_L2,5)
    # Only export low planting where a driver or pedestrian can see it.
    edge=(walk<64)|(bank<21)
    f=(blocked==0)&edge&(rd>.43)&(water==0)
    candidate=band(cover*.39)
    h0=blur(top*candidate,.715)/np.maximum(.302,blur(candidate,.715))
    h=.44*top+.56*h0
    mass=blur(candidate,1.12)
    enough=(mass>.358)&(h>.541)&(cover>=2)
    # Remove stray rails, automobiles, lone roof overhangs and utility poles.
    grove=(mass>.705)|(zone>0)|((lawn>136)&(mass>.4))
    ok=enough&f&grove&(walk>1.169)
    reach=cv2.distanceTransform((mass>.411).astype('u1'),cv2.DIST_L2,5)
    score=h*band(mass+.26)
    peak=cv2.dilate(np.where(ok,score,0),np.ones((3,3),'u1'))
    c,r=np.where(ok&((score==peak)|(reach>=1.48)))
    sort=np.argsort(-score[c,r],kind='stable')
    sparse=np.zeros_like(blocked)
    selected=[]
    for j in sort:
        x=int(r[j]);z=int(c[j])
        if sparse[z,x]:continue
        size=min(2.76,.49+.57*h[z,x],.93*walk[z,x]-.03,.812+reach[z,x])
        if size<.535:continue
        cv2.circle(sparse,(x,z),round(size*.99),1,-1)
        selected.append((x,z,float(size)))
    # Stems fit the rendered surface, even on steep slopes and the train cut.
    a,b,w=np.asarray(selected).T;i=a.astype(int);j=b.astype(int)
    height=h[j,i]
    x=a+.5+X0;z=b+.5+Z0
    k=rng.integers(0,3,len(x))
    k=np.where((zone[j,i]>0)&(k==2),1,k)
    k=np.where((damp[j,i]<102)&(k==1)&(shade[j,i]<115),2,k)
    tint=np.clip(1.-shade[j,i]*.0017+rng.uniform(-.135,.19,len(x)),.4,1.18)
    footprint=Projection(('ground',))
    y=footprint.lookup(np.stack([x,z],axis=1))
    rows=np.column_stack([x,y,z,height,w,k,tint])
    rows=rows[y>0]
    # Store cm vertical placement and 0.1 m spatial offsets, reducing transfer.
    def encode(name,rows):
        sort=np.argsort(np.floor(rows[:,0]/40)+np.floor(rows[:,2]/40)*512,kind='stable')
        if WIDE:
            from riparian import banks
            banks().roots_at(rows,(0,2,1))
            if name=='meadow':
                extra=banks().sedges()
                sort=np.r_[sort,len(rows)+np.arange(len(extra))]
                rows=np.vstack([rows,extra])
        X,Y,Z,H,R,K,B=rows.T
        data=np.column_stack([(X-X0)*10,Y*100,(Z-Z0)*10,H*100,R*100,K*256+np.rint(B*196)])
        assert np.isfinite(data).all() and data.min()>=0 and data.max()<65535
        zipdata(OUT/(name+'.bin.gz'),np.rint(data[sort]).astype('<u2').tobytes())
        print(name,len(rows),'encoded',round((OUT/(name+'.bin.gz')).stat().st_size/1e6,2),'MB')
        return rows
    encode('coppice',rows)
    # Place contiguous low tufts rather than isolated towering grass cards.
    # This layer can be considerably denser along the bank than by a mown yard.
    side=((walk<9.5)|(bank<7.5))&(lawn>90)&(shade<207)&f&(sparse==0)&(~basin|(cover>0))
    c,r=np.where(side)
    # Mown shoulders and village gardens are much shorter than the rough
    # tufts on a steep cutting. Bright dry grass alone is not evidence that
    # an entire block is uncut. Prefer a low-return cluster or a river bank.
    field=np.load(WORK/'terrain.npy',mmap_mode='r')
    i=np.clip(r,2,NX-3);j=np.clip(c,2,NZ-3)
    slope=np.hypot(field[j,i+2]-field[j,i-2],field[j+2,i]-field[j-2,i])*.25
    long=((zone[c,r]>0)|(bank[c,r]<8.5)|(slope>.31)|(mass[c,r]>.12))
    long&=walk[c,r]>1.24
    keep=rng.random(len(c))<np.where(long,.95,.62)
    c,r,long=c[keep],r[keep],long[keep]
    x=r+X0+.5+rng.uniform(-.415,.415,len(r));z=c+Z0+.5+rng.uniform(-.415,.415,len(r))
    x=np.rint(x*10)*.1;z=np.rint(z*10)*.1
    y=footprint.lookup(np.column_stack([x,z]))
    # The dry summer survey is mixed with greener tufts and fine flowers.
    dry=band(.92-damp[c,r].astype('f4')*.0042)*np.where(long,.98,.69)
    k=np.where(rng.random(len(c))<dry,1,0)
    k=np.where((bank[c,r]<6.)&(shade[c,r]>63),3,k)
    k=np.where((k==0)&(rng.random(len(x))<.137),2,k)
    H=np.where(long,rng.uniform(.195,.575,len(x)),rng.uniform(.046,.174,len(x)))
    H*=np.where(walk[c,r]<1.35,.67,1.)
    H*=np.where(k==3,1.73,np.where(k==2,1.29,1.))
    R=rng.uniform(.74,1.37,len(x))*np.clip(walk[c,r]*.59,.48,1.)
    B=np.clip(1.05+rng.uniform(-.176,.192,len(x))-shade[c,r]*.00168,.413,1.2)
    tuft=np.column_stack([x,y,z,H,R,k,B])[y>0]
    tuft=encode('meadow',tuft)
    (ROOT/'artifacts/undergrowth.json').write_text(json.dumps(dict(brush=len(rows),grasses=len(tuft),
        brushClasses=np.bincount(rows[:,5].astype(int)).tolist(),tuftClasses=np.bincount(tuft[:,5].astype(int)).tolist(),
        ground='Exact terrain triangles, x/z decimetres and y centimetres',
        notes='Classes and radius estimated from IGN LiDAR HD, BD TOPO and orthophoto land cover. Annual growth and species are illustrative.'),indent=2)+'\n',encoding='utf8')
if __name__=='__main__':
    if len(sys.argv)==1 or 'soil' in sys.argv:subsoil()
    if len(sys.argv)==1 or 'scatter' in sys.argv:low_cover()
