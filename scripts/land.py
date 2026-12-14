"""Water, wooded areas, play area collisions, vegetation and surface classification.
Orthophotos are only used to infer terrain classes. No aerial pixels are rendered.
"""
from geo import *
from network import BRIDGE_START,BRIDGE_DIR,BRIDGE_LENGTH,deck_params,profile
from scipy.ndimage import maximum_filter, gaussian_filter
import cv2
import collections,alignment,trackway,stream

def draw(mask,poly,val=1):
    for p in polys(poly):
        cv2.fillPoly(mask,[raster_pts(r.coords) for r in [p.exterior,*p.interiors]],val)
def water(data,field):
    # Preserve the braided shoreline and islands. Lower the bed within the IGN
    # polygons, making the shoreline geometry meet an analytically sloped surface.
    mask=np.zeros((NZ,NX),'u1')
    rivers=[];lakes=[]
    for key,g,p in ign('surface_hydrographique'):
        for poly in polys(g.intersection(GUARD)):
            if poly.area<70:continue
            if key=='surface_hydrographique.923839' or (p['nature']=='Ecoulement naturel' and poly.area>11000 and poly.centroid.y>200):
                rivers.append(poly)
            elif p['nature'] in ('Retenue','Mare') and poly.area>450:lakes.append(poly)
    loire=shp.union_all(rivers).simplify(.32,preserve_topology=True)
    draw(mask,loire,1)
    # Use the measured water plane next to the surveyed bridge.
    ys,xs=np.where(mask==1)
    alt=35.59+.00035*(xs+X0)
    field[ys,xs]=np.minimum(field[ys,xs],alt-.40)
    waterfaces=[]
    def addpoly(p,h,slope,label):
        waterfaces.append(dict(outer=pack(p.exterior.coords),inner=[pack(r.coords) for r in p.interiors],h=float(h),slope=slope,name=label))
    for poly in polys(loire):addpoly(poly,35.59,.00035,'La Loire')
    for poly in lakes:
        o=np.asarray(poly.exterior.coords)
        h=float(np.percentile(sample(field,*o.T),16))
        draw(mask,poly,2)
        addpoly(poly,h,0,'Plan d’eau')
    # The Roumer is narrow, includes culverts, and climbs the valley.
    # Channel widths follow the BD TOPO polygons where available.
    for coords in data['roumer']:
        l=LineString(coords)
        g=l.buffer(2.2,cap_style='square')
        draw(mask,g,3)
    y,x=np.where(mask==3)
    # Where the river passes under the historic centre, keep the road deck.
    clear=np.load(WORK/'road_distance.npy')[y,x]>1.45
    field[y[clear],x[clear]]-=.64
    data['waters']=waterfaces
    if WIDE:stream.survey(mask,data,field)
    return mask
def infer_land():
    classes=np.zeros((NZ,NX),'u1')
    ox,oz=photo_origin(X0,Z0)
    for u,v in [(x,z) for z in range(oz,Z1,1000) for x in range(ox,X1,1000)]:
        pic=cv2.imread(str(photo_tile(u,v)))
        patch=cv2.resize(pic,(1000,1000),interpolation=cv2.INTER_AREA)
        hsv=cv2.cvtColor(patch,cv2.COLOR_BGR2HSV)
        h,s,value=np.moveaxis(hsv,-1,0)
        code=np.zeros_like(h)
        code[(h>10)&(h<29)&(s>32)]=1 # straw and dry fields
        code[(s<32)|(h>78)]=2 # paving and compacted earth
        code[(value>163)&(s<64)]=3 # sand / pale gravel
        code[(h>30)&(h<77)&(value<125)]=4 # woodland floor
        a=max(X0,u);b=max(Z0,v);c=min(X1,u+1000);d=min(Z1,v+1000)
        classes[b-Z0:d-Z0,a-X0:c-X0]=cv2.medianBlur(code,5)[b-v:d-v,a-u:c-u]
    return classes

def lower_banks(field):
    # Remove the DEM's bridge crown at footpath level. The upper roadway has
    # a separate mesh. Preserve its first 12 metres of pavement on both banks.
    for pos,u,height in [(BRIDGE_START,0,39.38),(BRIDGE_START+BRIDGE_DIR*BRIDGE_LENGTH,1,39.56)]:
        ix,iz=np.floor(pos+SHIFT).astype(int)
        z,x=np.mgrid[iz-22:iz+22,ix-22:ix+22]
        x=x.ravel();z=z.ravel();s,w=deck_params(np.c_[x,z]-MID)
        d=BRIDGE_LENGTH-s if u else s
        upper=(d< -1.60)&(d>-12)&(abs(w)<3.93)
        bank=(d>=0)&(d<13)&(abs(w)<10)
        frac=np.clip((10-abs(w[bank]))*.54,0,1)*np.clip((13-d[bank])*.57,0,1)
        native=raster('terrain-hd')[z[bank],x[bank]]
        level=np.clip((7.3-d[bank])*.59,0,1)
        target=native+level*(height-native)
        field[z[bank],x[bank]]+=frac*(target-field[z[bank],x[bank]])
        field[z[upper],x[upper]]=profile(s[upper])

def generate():
    data=json.loads((WORK/'network.json').read_bytes())
    field=np.load(WORK/'grade.npy')
    grounds=json.loads((ROOT/'blender_src/landmarks_grounds.json').read_bytes())
    school=ROOT/'blender_src/landmarks_school_grounds.json'
    sports=ROOT/'blender_src/landmarks_sports_grounds.json'
    for path in [school,ROOT/'blender_src/landmarks_approach_grounds.json',sports]:
        if path.exists():
            for key,rows in json.loads(path.read_bytes()).items():grounds.setdefault(key,[]).extend(rows)
    # The landmark authoring axes are east, north, elevation. Flip north on
    # import, including its term in each planar height function.
    for collection in grounds.values():
        for obj in collection:
            obj['ring']=[[x,-n] for x,n in obj['ring']]
            if 'plane' in obj:obj['plane'][1]*=-1
    data['grounds']=grounds
    for obj in grounds['stamps']:
        plane=obj['plane'];poly=Polygon(obj['ring'])
        edge=max(.01,obj.get('feather',1))
        lo=np.maximum(0,np.floor(np.asarray(poly.bounds[:2])+SHIFT-edge-2)).astype(int)
        hi=np.minimum([NX,NZ],np.ceil(np.asarray(poly.bounds[2:])+SHIFT+edge+2)).astype(int)
        if np.any(hi<=lo):continue
        mask=np.zeros(tuple((hi-lo)[::-1]),dtype='uint8')
        cv2.fillPoly(mask,[np.int32(raster_pts(poly.exterior.coords)-lo)],1)
        weight=np.clip(1-cv2.distanceTransform(1-mask,cv2.DIST_L2,5)/edge,0,1)
        z,x=np.where(weight>0)
        f=weight[z,x];x+=lo[0];z+=lo[1]
        y=plane[0]*(x-MID[0])+plane[1]*(z-MID[1])+plane[2]
        field[z,x]+=(y-field[z,x])*f
    dist=np.load(WORK/'road_distance.npy')
    lower_banks(field)
    can=np.maximum(0,raster('canopy'))
    classes=infer_land()
    mask=water(data,field)
    trackway.Line().ground(data,field,dist)
    built=np.zeros_like(classes)
    buildings=[]
    for key,poly,p in approved_buildings():
        draw(built,poly,1)
        h=p['hauteur']
        base=p['altitude_minimale_sol']
        center=poly.representative_point()
        if not h or h<.3:
            h=np.clip(float(sample(can,center.x,center.y))*.78,2.4,19.)
            source='estimate'
        else:source='ign'
        outer=pack(poly.exterior.coords);inner=[pack(r.coords) for r in poly.interiors]
        rim=np.array(outer);ys=sample(field,*rim.T)
        if base is None or abs(base-np.median(ys))>5:base=float(np.min(ys))
        buildings.append(dict(id=key,pts=outer,holes=inner,h=round(float(h),2),base=round(float(base),2),src=source,
            use=p['usage_1'],floors=p['nombre_d_etages'],roof=p['materiaux_de_la_toiture'],wall=p['materiaux_des_murs'],light=p['construction_legere']))
        if key==alignment.PASSAGE:
            cut,beam=alignment.passage(data)
            buildings[-1]['portal']=dict(cut=pack(cut.exterior.coords),ceiling=beam)
            buildings[-1]['walls']=[pack(part.exterior.coords) for part in polys(poly.difference(cut))]
        elif key=='batiment.11231798' and sports.exists():
            buildings[-1]['walls']=[]
        elif key=='batiment.20062938' and school.exists():
            buildings[-1]['walls']=[]
    data['buildings']=buildings
    if WIDE:data['highwayScene']=True
    # A segmented crown is placed at a local maximum of the IGN height model.
    # Excluding built areas also removes roof ridges, rails and the bridge itself.
    border=cv2.dilate(built,np.ones((5,5),'u1'))
    ok=(border==0)&(mask==0)&(dist>1.3)&(can>2.6)
    y,x=np.where(ok)
    s,o=deck_params(np.stack([x,y],axis=-1)-MID)
    ok[y[(s>-22)&(s<385)&(abs(o)<9)],x[(s>-22)&(s<385)&(abs(o)<9)]]=False
    canopy=gaussian_filter(can,1.14)*ok
    close=(dist<9)&(canopy>2.3)
    locmax=(maximum_filter(canopy,size=9)==canopy)&(canopy>3)
    locmax|=close&(maximum_filter(canopy,size=6)==canopy)
    y,x=np.where(locmax)
    H=np.clip(can[y,x],3,33)
    valid=(dist[y,x]>np.minimum(3.2,H*.13))&(H>3)
    y,x,H=y[valid],x[valid],H[valid]
    seed=np.random.default_rng(37130)
    trees=np.stack([x-MID[0],y-MID[1],field[y,x],H,np.minimum(H*.34*seed.uniform(.70,1.18,len(x)),7),seed.integers(0,6,len(x))],axis=1)
    # No vegetation trunks in mapped paths or on the rail bed.
    avoid=np.zeros_like(classes)
    for area in grounds['clear']:
        draw(avoid,Polygon(area['ring']),1)
    for w in data.get('motorway',[]):
        cv2.polylines(avoid,[raster_pts(w['pts'])],False,1,13)
    np.save(WORK/'exclude.npy',avoid)
    for way in data['rail']+data['paths']:
        cv2.polylines(avoid,[raster_pts(way['pts'])],False,1,6 if 'main' in way else 2)
    trees=trees[avoid[y,x]==0]
    data['trees']=pack(trees)
    print('trees',len(trees),'buildings',len(buildings),'estimates',sum(b['src']=='estimate' for b in buildings),'water',int(np.count_nonzero(mask)),flush=True)
    classes[mask>0]=5
    classes[(built>0)&(mask==0)]=2
    # Ambient occlusion texture used as a vertex tint for the terrain.
    density=gaussian_filter(np.clip(can*.125,0,1),2.6)
    density*=.42
    density+=gaussian_filter(built.astype('f4'),1.8)*.46
    if WIDE:
        import douve
        douve.survey(data)
    np.save(WORK/'terrain.npy',field)
    np.save(WORK/'classes.npy',classes)
    np.save(WORK/'water.npy',mask)
    if WIDE:np.save(WORK/'basin.npy',mask==1)
    np.save(WORK/'ambient.npy',1-np.minimum(.75,density))
    dump(WORK/'land.json',data)
    # 2 m physics raster with centimetre vertical precision, stored row-major.
    geom=np.rint(field[::2,::2]*100).astype('<i2')
    fluid=mask[::2,::2].copy()
    if WIDE:douve.mark(fluid)
    zipdata(OUT/'ground.bin.gz',geom.tobytes()+fluid.tobytes()+classes[::2,::2].tobytes())
    world={k:v for k,v in data.items() if k not in ('parking',)}
    world['buildings']=[{key:b[key] for key in ('id','pts','h','base','walls') if key in b} for b in buildings]
    import addressing
    world['addresses']=addressing.locate(data)
    dump(WORK/'addresses.json',world['addresses'])
    from decor import extend
    extend(world)
    zipdata(OUT/'world.json.gz',world)
if __name__=='__main__':generate()
