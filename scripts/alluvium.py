"""Restore summer gravel bars and the shallow braids under the Pont suspendu.

BD TOPO's wetted envelope is deliberately kept for the water mesh. Surveyed
relief protrudes through it. The airborne survey and BD ORTHO were flown at
different river levels, so the waterline and interpolated sand are estimates.
Ground contact and render vertices share this field.
"""
from geo import *
from habitat import grid
from materials import TEX
from PIL import Image
import cv2

def unit(v):
    return np.clip(v,0,1)

def blur(x,s):
    return cv2.GaussianBlur(x.astype('f4'),(0,0),s)

def sand(water):
    result=np.zeros_like(water,np.uint8)
    ox,oz=photo_origin(X0,Z0)
    for z in range(oz,Z1,1000):
        for x in range(ox,X1,1000):
            i,j=max(x,X0),max(z,Z0);u,v=min(x+1000,X1),min(z+1000,Z1)
            a=np.s_[j-Z0:v-Z0,i-X0:u-X0];b=np.s_[j-z:v-z,i-x:u-x]
            if not np.any(water[a]):continue
            ortho=cv2.imread(str(photo_tile(x,z)))
            hsv=cv2.cvtColor(cv2.resize(ortho,(1000,1000),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2HSV)
            h,s,l=cv2.split(hsv)
            # Pale mineral bed. Only retain the classification, never pixels.
            mineral=((h>=5)&(h<=33)&(s<91)&(l>121))|((s<52)&(l>=159))
            result[a]=mineral[b]
    return result>0

def shore():
    assert WIDE
    field=np.load(WORK/'terrain.npy')
    classes=np.load(WORK/'classes.npy')
    water=np.load(WORK/'water.npy')
    # Preserve the hydrological envelope for repeatable edits to this stage.
    source=WORK/'basin.npy'
    if not source.exists():np.save(source,water==1)
    basin=np.load(source)
    raw=raster('terrain-hd')
    air=sand(basin)
    top=slice(-100-Z0,None)
    assert not np.any(basin[:-100-Z0])
    x=np.arange(X0,X1,dtype='f4')+.5
    plane=35.59+.00035*x
    dy=raw[top]-plane
    data=basin[top]
    ret=grid('ground')[top]
    power=grid('power')[top]
    foliage=grid('leaves')[top]
    wood=blur((foliage>2),1.25)
    wet=blur(((ret>=3)&(power>34))|(foliage>1),1.23)
    dry=blur(air[top],1.53)
    # The road crossing is never evidence of sand. Require elevation and
    # returns for inferred ground under both of the mapped bridge decks.
    cover=np.zeros_like(data,np.uint8)
    a=json.loads((WORK/'land.json').read_bytes())
    for line in a['ways']:
        if line.get('bridge') or line['id']==23453430:
            xy=raster_pts(np.array(line['p'])[:,:2])-[0,-100-Z0]
            cv2.polylines(cover,[xy.astype('i4')],False,1,round(line['width']+5))
    for line in a.get('motorway',[]):
        xy=raster_pts(np.array(line['pts'])[:,:2])-[0,-100-Z0]
        cv2.polylines(cover,[xy.astype('i4')],False,1,19)
    measured=(wet>.34)&(dy>.136)
    photo=(dry>.55)&(cover==0)&(dy>-.357)
    valid=(measured|photo|((dy>.535)&(wet>.13)))&data
    # Suppress single-cell returns from craft or wakes. Preserve narrow necks.
    kernel=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))
    valid=cv2.morphologyEx(valid.astype('u1'),cv2.MORPH_CLOSE,kernel)
    n,ids,stats,_=cv2.connectedComponentsWithStats(valid,8)
    keep=stats[:,4]>=19;keep[0]=False
    valid=keep[ids]&data
    # Ground points immediately beside the masonry cutwaters can be
    # returns from the foundations. No standalone islets at the two
    # northern piers are visible on the summer orthophoto.
    from network import deck_params
    row,col=np.where(valid)
    chain,side=deck_params(np.column_stack([col+.5+X0,row+.5-100]))
    clear=((abs(chain-224.978)<10.3)|(abs(chain-315.068)<10.3))&(abs(side)<14.6)
    valid[row[clear],col[clear]]=False
    distance=lambda m:cv2.distanceTransform(m.astype('u1'),cv2.DIST_L2,5)
    inside=distance(valid|~data)
    outside=distance(~valid&data)
    profile=unit((inside+.5)/8.5)*.49+.025
    # Where bar position changed between surveys, follow the aerial outline
    # and taper the estimated rise instead of extruding a vertical shore.
    fill=valid&photo&~measured
    surface=np.where(fill,profile,np.maximum(.047,dy))
    surface=np.where(valid,surface,-.05-.33*unit(outside/4.15))
    sm=blur(surface,1.08)
    surface=np.where(valid&measured,sm*.27+surface*.73,sm)
    surface=np.where(valid,surface,np.minimum(surface,-.037))
    patch=field[top]
    patch[data]=(plane+surface)[data]
    exposed=data&(surface>.015)
    wetmask=water[top]
    wetmask[data]=1;wetmask[exposed]=0
    cl=classes[top];cl[data]=5;cl[exposed]=3
    cl[exposed&(wood>.16)]=4
    # Material for the bars, adjacent banks and silty shallows.
    shallow=unit(1-outside/27)**2
    sediment=blur(exposed.astype('f4')*.74+(air[top]&data)*.47,1.62)
    sediment=unit((sediment+unit(1-distance(exposed==0)/5.5)*.53)*(1-wood))
    shoal=unit((dy+.245)*1.46)*wet*data
    salt=np.stack([shallow,sediment,blur(shoal,3.54)],-1)
    tmp=TEX/'greves.publishing'
    Image.fromarray(np.uint8(unit(salt)*255)).save(tmp,format='WEBP',quality=95,method=4)
    tmp.replace(TEX/'greves.webp')
    refine=np.zeros_like(water)
    refine[top]=np.where((outside<7)&data,1,0)+np.where((outside<2.1)&(inside<3)&data,1,0)
    np.save(WORK/'shore.npy',refine)
    np.save(WORK/'terrain.npy',field)
    np.save(WORK/'classes.npy',classes)
    np.save(WORK/'water.npy',water)
    # Retain the full river envelope in the collision raster. The simulator
    # tests the triangle against water height within the envelope.
    fluid=water.copy()
    fluid[top][data]=1
    if WIDE:
        import douve
        douve.mark(fluid[::2,::2])
    geom=np.rint(field[::2,::2]*100).astype('<i2')
    zipdata(OUT/'ground.bin.gz',geom.tobytes()+fluid[::2,::2].tobytes()+classes[::2,::2].tobytes())
    summary=dict(planeAtOrigin=35.59,eastGradient=.00035,hydroM2=int(data.sum()),
        dryM2=int(exposed.sum()),dryMeasuredM2=int((exposed&measured).sum()),
        aerialInfillM2=int((exposed&fill).sum()),
        nearBridgeM2=int(exposed[485:900,-520-X0:120-X0].sum()),
        comment='IGN elevation and ground returns combined with mineral-cover classification. Estimated summer water level. Sandbanks shift seasonally.')
    (ROOT/'artifacts/loire.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
    print(summary)
if __name__=='__main__':shore()
