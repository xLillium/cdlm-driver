"""Lay the central Gambetta finishes on the released terrain, in metres.

The source is the untouched land triangulation. Coordinates are Lambert-93
relative to the project origin, east and south. Wall names use the existing
Gambetta survey. The cellar well and castle bank both need a break in grade.
Run after surfaces.py or separately against the saved subgrade.bin.gz.
"""
from pathlib import Path
import math
import gzip
import struct
import json
import numpy as np
import shapely as shp
from shapely.geometry import LineString,Polygon,box
from geo import ROOT,WORK,OUT,NX,NZ,X0,Z0,zipdata
from meshpack import MeshPack

WALLS=json.loads((ROOT/'blender_src/gambetta_site.json').read_bytes())['facades']
def frame(f):
    r=WALLS[f]
    c,s=math.cos(r['angle']),math.sin(r['angle'])
    return np.array([r['origin'][0],-r['origin'][1]]),np.array([c,-s]),np.array([s,c])

def wall(f,points):
    o,u,v=frame(f)
    return o+np.array(points)@np.stack([u,v])

def apron(f,d,extra=.16):
    l=WALLS[f]['length']
    return Polygon(wall(f,[(-extra,-.34),(l+extra,-.34),(l+extra,d),(-extra,d)]))

# The square has a wider footway than the usual 2.15 m offset. Extend it
# up to the exact measured shopfronts and tuck the last 34 cm inside them.
MISSING=shp.union_all([apron('cave',3.3,.21),apron('vert',2.92),
    apron('fromagerie',2.76,.27),apron('tourelle',3.49,.18),
    apron('rabelais',1.45),apron('patisserie',2.04),apron('pignon',1.67),
    Polygon([(60.8,-40.49),(61.51,-40.51),(61.61,-38.74),(61.05,-37.4)])])
# Along the wall, then out into the street. Reference opening width 1.124 m.
# The well is a little wider than both mouldings. Its depth and rise are
# estimates. The door already extends down to -579 mm in the Blender model.
LEFT,RIGHT,BACK,LIP=3.429,4.891,-.058,1.116
SLOT=Polygon(wall('cave',[(LEFT,BACK),(RIGHT,BACK),(RIGHT,LIP),(LEFT,LIP)]))
FRAME=MISSING.buffer(.05)
TRIM=box(34,-62,148,-12)
NEAR=shp.union_all([MISSING.buffer(.43),Polygon([(46,-38.48),(56,-39.47),
    (123,-48.18),(137.27,-49.42),(138.66,-39.96),(116,-36.86),(103,-33.16),
    (83,-32.72),(71,-30.41),(54,-25.34),(48.25,-22.77)])])
EDGES=[LineString(wall(f,[(0,0),(r['length'],0)]))for f,r in WALLS.items() if f not in ('retour','passage','pavillonrue','concierge')]
BASE=shp.union_all(EDGES+[LineString(wall('cave',[(.166,0),(.166,1.467),
     (1.38,1.467),(1.38,0)])),SLOT.exterior])
for geometry in (MISSING,FRAME,SLOT,TRIM,NEAR,BASE):
    assert geometry.is_valid
    shp.prepare(geometry)

def lower(a,b,t):
    t=np.clip((t-a)/(b-a),0,1)
    return t*t*(3.-2.*t)

def unpack(src):
    offset=struct.unpack_from('<I',src)[0]+4
    headers=json.loads(src[4:offset])
    for h,k in zip(headers,headers[1:]+[dict(o=len(src)-offset)]):
        yield h,memoryview(src)[offset+h['o']:offset+k['o']]

def arrays(g,block):
    size=g['v']
    xyz=np.frombuffer(block,'<f4',size*3).reshape(-1,3)
    uv=np.frombuffer(block,'<f4',size*2,size*12).reshape(-1,2)
    normal=np.frombuffer(block,'i1',size*4,size*20).reshape(-1,4)[:,:3]
    tint=np.frombuffer(block,'u1',size*4,size*24).reshape(-1,4)[:,:3]
    i=np.frombuffer(block,'<u2' if size<65536 else '<u4',g['i'],size*28).reshape(-1,3)
    return xyz,uv,normal,tint,i

def move(pack,h,raw):
    pack.headers.append({**h,'o':pack.stream.tell()})
    pack.stream.write(raw)

def crop(pack,g,block,tri):
    """Retain the exact source position, tint, UV and normal on every
    unmodified triangle. The vertices at the join are the same float32s."""
    if not len(tri):return
    xyz,uv,n,t,_=arrays(g,block)
    keys,idx=np.unique(tri,return_inverse=True)
    pack.add(g['m'],xyz[keys],idx,uv[keys],t[keys]/255,n[keys]/127,
             layer=g['l'],distance=g['d'])

def surface_parts(tris,poly,subtract=False):
    """Clip in 2D and lift to the plane of the individual source triangle."""
    xy=tris[:,:,::2]
    faces=shp.polygons(xy)
    flat=(shp.difference if subtract else shp.intersection)(faces,poly)
    piece,owner=shp.get_parts(flat,return_index=True)
    have=shp.area(piece)>1e-8
    split,index=shp.get_parts(shp.constrained_delaunay_triangles(piece[have]),return_index=True)
    pts=shp.get_coordinates(split).reshape(-1,4,2)[:,:3]
    parent=owner[have][index]
    o=tris[parent,0]
    n=np.cross(tris[parent,1]-o,tris[parent,2]-o)
    rel=pts-o[:,None,::2]
    y=o[:,1,None]-np.einsum('ijk,ik->ij',rel,n[:,::2])/n[:,1,None]
    out=np.stack([pts[:,:,0],y,pts[:,:,1]],axis=2)
    up=np.cross(out[:,1]-out[:,0],out[:,2]-out[:,0])[:,1]
    out[up<0]=out[up<0,::-1]
    return out[abs(up)>1.e-9],parent[abs(up)>1.e-9]

def spacing(tri,size):
    # Bisect the longest edge in the plane of the existing support.
    # This gives the colour field enough samples to reach the wall corners
    # without changing the grade. Never split the central tyre surface.
    keep=[]
    while len(tri):
        d2=np.sum((tri-np.roll(tri,-1,axis=1))**2,axis=2)
        long=d2.max(axis=1)>size*size
        keep.append(tri[~long])
        i=d2[long].argmax(axis=1)
        p=tri[long][np.arange(len(i))[:,None],(i[:,None]+np.arange(3))%3]
        mid=(p[:,0]+p[:,1])*.5
        tri=np.concatenate([np.stack([p[:,0],mid,p[:,2]],axis=1),np.stack([mid,p[:,1],p[:,2]],axis=1)])
    return np.concatenate(keep)

def indexed(t):
    xyz=np.ascontiguousarray(t,dtype='f4').reshape(-1,3)
    return np.unique(xyz,axis=0,return_inverse=True)

def add(pack,material,finish,p,idx,uv,tint,layer='base',distance=1050,kind=None,n=None):
    idx=idx.reshape(-1,3)
    # Reject fragments which have collapsed at export precision.
    q=np.float32(p)[idx]
    ok=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1.e-9
    idx=idx[ok]
    if not len(idx):return
    pack.add(material,p,idx,uv,tint,n=n,layer=layer,distance=distance)
    g=pack.headers[-1]
    if finish!=material:g['finish']=finish
    g['gambetta']=kind or finish

class Course:
    def __init__(self,data):
        r=np.vstack([np.asarray(w['p'])[:,:2]for w in data['ways']
                     if w['name']=='Rue Gambetta' and w['id'] in (109508029,1297372558)])
        r=r[np.unique(r[:,0],return_index=True)[1]]
        self.east,self.south=r.T
        self.arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(r,axis=0),axis=1))]
        assert self.east[0]<46 and self.east[-1]>170
    def centre(self,x):return np.interp(x,self.east,self.south)
    def axes(self,p):
        x,z=p.T
        k=np.clip(np.searchsorted(self.east,x)-1,0,len(self.east)-2)
        u=self.east[k+1]-self.east[k];v=self.south[k+1]-self.south[k]
        a=x-self.east[k];b=z-self.south[k]
        m=np.hypot(u,v)
        return self.arc[k]+(a*u+b*v)/m,(b*u-a*v)/m
    def lane(self,pack,tri,normal):
        p,idx=indexed(tri)
        s,t=self.axes(p[:,::2]);x=p[:,0]
        # Use the mapped half width. The outermost 32 cm on either side
        # of the tarmac is the flush granite water course in the reference.
        uv=np.column_stack([s/15.36,.5+np.clip(t,-1.834,1.834)/3.84])
        strip=np.clip(1.-.142*abs(t)+.041*np.sin(s*.42+1.6*t),.69,1.)
        w=strip[:,None]*[.983,.985,1.]
        add(pack,'road','ruban',p,idx,uv,w,n=normal)
    def paving(self,pack,key,tri):
        p,idx=indexed(spacing(tri,.434))
        s,t=self.axes(p[:,::2]);x,z=p[:,0],p[:,2]
        path=key=='cobbles'
        # Bend the courses as they meet the castle and the bend leading
        # into Les Halles. The south junction has a tighter fan.
        wave=np.exp(-((s-6.1)*.142)**2)+.8*np.exp(-((s-57.9)*.206)**2)
        fan=wave*np.minimum(28,t*t)
        u=s+.083*fan+.019*np.sin(t*.8+s*.18)
        v=t-.282*wave*np.tanh(t*.72)
        uv=np.column_stack([u,v])/(2.61 if path else 3.168)
        q=shp.points(p[:,::2])
        wall=shp.distance(q,BASE)
        # Occlusion and rain marks, brightest at the doors and at fresh
        # white replacement setts, cooler and quieter at the kerb.
        wear=.93+.053*np.sin(1.761*s+.48*t)*np.cos(t*2.39)+.051*np.sin(s*.71-1.42*t)
        dirt=np.exp(-wall*4.23)*(.68+.25*np.sin(3.2*s)+.07*np.cos(1.7*z))
        wear*=1.-.61*dirt
        wear*=1.-.115*np.exp(-((abs(t)-1.86)*7.2)**2)
        if path:
            wheel=np.exp(-((abs(t)-.77)*2.83)**2)
            wear*=.905-.14*wheel
        else:
            wear*=.875+.114*lower(1.82,3.8,abs(t))
            wear+=.115*np.exp(-((x-58.74)*.42)**2)*lower(3.5,5.,abs(t))
        col=wear[:,None]*[1.,.992,1.]
        col[:,1]*=1.-.061*dirt
        col[:,2]*=1.-.134*dirt
        add(pack,key,'calade',p,idx,uv,col)

def portico(pack,well):
    """Cut faces are filled down to the actual position of the recessed
    door sill. Both stone cheeks meet the clipped TIN at its exact height."""
    origin=WALLS['cave']['origin'][2]
    base=origin-.558
    def where(x,y,h):
        p=wall('cave',[[x,y]])[0]
        return [p[0],h,p[1]]
    def slab(x,y,h,a,b,k,c,d,l,e,f,m,tone):
        # Flatten the stone in local surface coordinates, not in plan.
        q=np.array([where(x,y,h),where(a,b,k),where(c,d,l),where(e,f,m)])
        uv=np.array([[0,0],[0,1],[1,1],[1,0]])
        vert.extend(q)
        tex.extend(((uv*416+16)/448+[0 if h==k else 2,2])/3)
        color.extend(np.broadcast_to(np.array(tone)[:,None]*[.967,.951,.928],(4,3)))
    vert=[];tex=[];color=[]
    # Rise from the lower landing towards the roadway.
    profile=[(BACK,.462,base),(.462,.789,base+.172),(.789,LIP,base+.344)]
    for i,(a,b,h) in enumerate(profile):
        slab(LEFT,a,h,LEFT,b,h,RIGHT,b,h,RIGHT,a,h,[.51,.716,.726,.548] if i==0 else [.713,.921,.876,.662])
        if i<2:
            rise=profile[i+1][2]
            slab(LEFT,b,h,LEFT,b,rise,RIGHT,b,rise,RIGHT,b,h,[.33,.68,.67,.29])
    # Follow the outer edge, including the slight crossfall of the street.
    # Do not let a low triangle of the old pavement cover any tread.
    o,u,v=frame('cave')
    rim=np.concatenate(well).reshape(-1,3)
    x,y=(rim[:,::2]-o)@u,(rim[:,::2]-o)@v
    for side in [LEFT,RIGHT,LIP]:
        if side==LIP:along,delta,lo,hi=x,abs(y-LIP),LEFT,RIGHT
        else:along,delta,lo,hi=y,abs(x-side),BACK,LIP
        close=(delta<.0002)&(along>=lo-.0002)&(along<=hi+.0002)
        assert close.any(),side
        ids=np.where(close)[0];ids=ids[np.argsort(along[ids])]
        pts=np.unique(np.clip(np.r_[lo,along[ids],hi],lo,hi))
        for a,b in zip(pts,pts[1:]):
            if b-a<.0001:continue
            h,k=np.interp([a,b],along[ids],rim[ids,1])
            if side==LIP:
                floor=profile[-1][2]
                slab(a,LIP,floor,a,LIP,h,b,LIP,k,b,LIP,floor,[.276,.61,.62,.268])
            elif side==LEFT:
                slab(LEFT,a,base,LEFT,a,h,LEFT,b,k,LEFT,b,base,[.22,.741,.74,.285])
            else:
                slab(RIGHT,b,base,RIGHT,b,k,RIGHT,a,h,RIGHT,a,base,[.28,.702,.68,.26])
    v=np.array(vert)
    i=np.arange(0,len(v),4)[:,None]+[0,1,2,0,2,3]
    add(pack,'paving','fonte',v,i,np.asarray(tex),np.asarray(color),kind='cellar')
    print('Cellar landing',round(base,3),len(v)//4,'tread and return panels')

COURT_ORIGIN=np.array([23.6,28.895])
COURT_AXES=np.array([[3.1,-4.6],[-4.6,-3.1]])/math.hypot(3.1,4.6)


def castle_datum():
    """Lower the matching 2 m fallback samples used by the damp-course
    shader and skyfield. Include one interpolation cell below the walls.
    Keep the water and surface classes unchanged. This cut is idempotent.
    """
    filename=OUT/'ground.bin.gz'
    data=bytearray(gzip.decompress(filename.read_bytes()))
    grid=np.frombuffer(data,'<i2',NX*NZ//4).reshape(NZ//2,NX//2)
    iz,ix=np.mgrid[-Z0//2:(40-Z0)//2,-X0//2:(44-X0)//2]
    points=np.stack([ix*2+X0+.5,iz*2+Z0+.5],-1)
    x,y=np.moveaxis((points-COURT_ORIGIN)@COURT_AXES,-1,0)
    near=(x>2.8)&(x<25.5)&(y>1.3)&(y<12.5-.246*x)
    limit=np.rint(4173-.8*x[near]).astype('<i2')
    cells=iz[near],ix[near]
    if np.any(grid[cells]>limit):
        grid[cells]=np.minimum(grid[cells],limit)
        zipdata(filename,bytes(data))


def castle_bank(pack,h,chunk):
    """Break the coarse castle slope just behind the cellar wall.
    Both sides use the same clipping plane. Keep the existing road and
    kerbs, the tile perimeter and the grass UVs at the join untouched.
    Frame and wall positions match the Hermine survey in anne.py.
    """
    origin,axes=COURT_ORIGIN,COURT_AXES
    yard=Polygon(origin+np.array([[4.72,1.08],[23.53,1.08],[23.53,4.81],[4.72,9.45]])@axes)
    p,uv,n,t,idx=arrays(h,chunk)
    tri=p[idx].astype('f8')
    inside=shp.intersects(yard,shp.polygons(tri[:,:,::2]))
    if not inside.any():return False
    # Insert the same rim vertices on the plateau and on the bank.
    parts=[surface_parts(tri[inside],yard,subtract) for subtract in (False,True)]
    pieces=np.concatenate([q for q,_ in parts])
    face=idx[inside][np.concatenate([i for _,i in parts])]
    def matrix(xyz):
        return np.concatenate([xyz[:,:,::2],np.ones((*xyz.shape[:2],1))],axis=2)
    weights=matrix(pieces)@np.linalg.inv(matrix(p[face]))
    def interpolate(channel):
        return (weights@channel[face]).reshape(-1,channel.shape[1])
    points=pieces.reshape(-1,3)
    x,y=((points[:,::2]-origin)@axes).T
    # At the foot of the wall the LiDAR yard is roughly 41.6 NGF.
    # Feather to the untouched toe and keep the bank high behind the cap.
    on=shp.contains_xy(yard.buffer(.00001),*points[:,::2].T)
    blend=on*lower(1.08,3.21,y)
    points[:,1]+=blend*np.minimum(0,41.73-.008*x-points[:,1])
    normal=interpolate(n/127)
    normal+=blend[:,None]*([0,1,0]-normal)
    ids,inv=np.unique(idx[~inside],return_inverse=True)
    pack.add('ground',np.r_[p[ids],points],np.r_[inv.reshape(-1),len(ids)+np.arange(len(points))],
             np.r_[uv[ids],interpolate(uv)],np.r_[t[ids]/255,interpolate(t/255)],
             np.r_[n[ids]/127,normal],layer=h['l'],distance=h['d'])
    if 'tile' in h:pack.headers[-1]['tile']=h['tile']
    return True


def pave(pack,course,h,chunk,well):
    """Perform the locality test on the existing batches. Reject the
    distant tiles first to avoid changing their normal and vertex streams."""
    m=h['m']
    if m=='ground' and h.get('tile')==[0,0,500,500] and castle_bank(pack,h,chunk):return
    if (m not in ('paving','road','cobbles','kerb','ground') or h.get('finish')
        or h['c'][0]-h['r']>151 or h['c'][0]+h['r']<31
        or h['c'][2]-h['r']>-11 or h['c'][2]+h['r']<-62):
        return move(pack,h,chunk)
    p,uv,n,t,idx=arrays(h,chunk)
    if p[:,0].min()>148 or p[:,0].max()<34 or p[:,2].min()>-12 or p[:,2].max()<-62:
        return move(pack,h,chunk)
    tri=p[idx].astype('f8')
    center=tri[:,:,::2].mean(1)
    if m=='kerb':
        inside=shp.contains_xy(FRAME,*center.T)
        if not inside.any():return move(pack,h,chunk)
        return crop(pack,h,chunk,idx[~inside])
    if m=='ground':
        # Only the small unpaved holes between the walls and the existing
        # footway. Preserve the grass on both sides of the built-up area.
        area=shp.polygons(tri[:,:,::2])
        inside=shp.intersects(MISSING,area)
        if not inside.any():return move(pack,h,chunk)
        outer,owners=surface_parts(tri[inside],MISSING,True)
        # Interpolate source channels at new vertices on cut edges. These
        # triangles remain the original terrain material and ground class.
        if len(outer):
            f=idx[inside][owners]
            points=p[f][:,:,::2].astype('f8')
            A=np.concatenate([points,np.ones((*points.shape[:2],1))],axis=2)
            X=np.concatenate([outer[:,:,::2],np.ones((*outer.shape[:2],1))],axis=2)
            weights=X@np.linalg.inv(A)
            shade=(weights@(t[f]/255)).reshape(-1,3)
            normals=(weights@(n[f]/127)).reshape(-1,3)
            mapped=(weights@uv[f]).reshape(-1,2)
            # Retain exact native vertices of all untouched faces in this batch.
            extra=outer.reshape(-1,3)
            orig=idx[~inside]
            ids,inv=np.unique(orig,return_inverse=True)
            out=np.r_[p[ids],extra]
            ii=np.r_[inv.reshape(-1),np.arange(len(extra))+len(ids)]
            pack.add(m,out,ii,np.r_[uv[ids],mapped],np.r_[t[ids]/255,shade],
                     np.r_[n[ids]/127,normals],layer=h['l'],distance=h['d'])
        else:crop(pack,h,chunk,idx[~inside])
        q,_=surface_parts(tri[inside],MISSING)
        q[:,:,1]+=.028
        print('Paved infill before the cut',round(shp.area(shp.polygons(q[:,:,::2])).sum(),3),'square metres')
        m='paving'
    else:
        x,z=center.T
        _,across=course.axes(center)
        if m=='road':inside=(x>59.9)&(x<133.95)&(abs(across)<1.89)
        elif m=='cobbles':inside=(x>39.6)&(x<138.4)&(abs(across)<4.2)
        else:inside=shp.contains_xy(NEAR,x,z)
        if not inside.any():return move(pack,h,chunk)
        crop(pack,h,chunk,idx[~inside])
        q=tri[inside]
        if m=='road':
            # No change at all to the original triangles under car tyres.
            ids=np.unique(idx[inside])
            for_lex=np.lexsort(p[ids].T[::-1])
            assert np.array_equal(np.unique(q.reshape(-1,3),axis=0),p[ids[for_lex]])
            return course.lane(pack,q,n[ids[for_lex]]/127)
    if m=='paving':
        touch=shp.intersects(SLOT,shp.polygons(q[:,:,::2]))
        if touch.any():
            replacement,_=surface_parts(q[touch],SLOT,True)
            well.append(replacement)
            q=np.r_[q[~touch],replacement]
    if len(q):course.paving(pack,m,q)

def covers(pack,course):
    # Ironwork visible in the June sequence. Offsets and diameters estimated
    # from the adjacent paver courses. Clip each piece to its own support.
    shapes=[]
    for f,x,y,k,w,d in [('cave',-.016,1.32,4,.37,.37),('cave',2.52,.88,2,.29,.221),
        ('cave',5.31,.72,2,.516,.38),('assurances',3.09,.57,0,.36,.36),
        ('assurances',3.49,.47,3,.32,.31),('banque',7.45,.42,4,.345,.345),
        ('onze',.41,.63,0,.36,.36),('onze',1.14,.86,4,.38,.38),
        ('onze',2.71,.66,2,.51,.34),('halles',.34,.4,0,.384,.384),
        ('halles',1.58,.81,2,.631,.422),('boucher',3.81,.61,4,.327,.327)]:
        shapes.append((wall(f,[[x,y]])[0],frame(f)[1],k,w,d))
    for x,z,d in [(55.96,.14,.66),(83.91,-1.02,.57),(130.82,1.,.51),(131.11,-.971,.512)]:
        shapes.append((np.array([x,course.centre(x)+z]),np.array([1.,0.]),1,d,d))
    faces=[]
    raw=pack.stream.getvalue()
    for g in pack.headers:
        if g.get('gambetta') not in ('calade','ruban'):continue
        p,*_,idx=arrays(g,memoryview(raw)[g['o']:])
        faces.append(p[idx])
    tri=np.concatenate(faces).astype('f8')
    tree=shp.STRtree(shp.polygons(tri[:,:,::2]))
    pos=[];tex=[]
    for p,u,k,w,d in shapes:
        theta=np.arange(40)*math.pi/20
        points=(np.stack([np.cos(theta),np.sin(theta)],1) if k in (0,1,4) else
                np.array([[1,1],[-1,1],[-1,-1],[1,-1]]))
        axes=np.stack([u*w,[-u[1]*d,u[0]*d]])
        face=Polygon(p+points@axes*.5)
        ids=tree.query(face,predicate='intersects')
        if not len(ids):continue
        q,_=surface_parts(tri[ids],face)
        xyz=q.reshape(-1,3)
        xy=(xyz[:,::2]-p)@np.linalg.inv(axes)+.5
        xyz[:,1]+=.004
        pos.extend(xyz)
        tex.extend(((xy*416+16)/448+[k%3,k//3])/3)
    add(pack,'fonte','fonte',np.array(pos),np.arange(len(pos)),np.array(tex),.946,layer='decal',distance=123,kind='covers')

def build():
    source=OUT/'subgrade.bin.gz'
    pack=MeshPack('land')
    course=Course(json.loads((WORK/'land.json').read_bytes()))
    before=gzip.decompress(source.read_bytes())
    well=[]
    for h,block in unpack(before):
        assert 'gambetta' not in h,'Point at the original terrain, not an already dressed mesh'
        pave(pack,course,h,block,well)
    portico(pack,well)
    covers(pack,course)
    for h in pack.headers:
        if 'gambetta' in h:print(h['m'],h['gambetta'],h['v'],h['i']//3)
    pack.save()
    castle_datum()

if __name__=='__main__':build()
