"""Trace stationary practical lights into sparse directional irradiance bricks.

Bulbs and lit panes come from the full-size GLBs. Landmark washes are a
lighting design estimate in the survey frames, not a municipal light census.
Tracing uses the opaque street and landmark triangles offline. Moving people
and cars sample the result but do not occlude stationary lights in the bake.
"""
import gzip
import hashlib
import json
import math
import struct
import sys
import time
from dataclasses import dataclass

import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components

from skyfield import ROOT, MAP, raw, landmark_primitives, ordinary_roofs, surface_triangles
sys.path.insert(0,str(ROOT/'blender_src'))
from landmark_site import Frame, C, M, B, TOWN, R

OUT = MAP / 'lamplight.bin.gz'
# All axes are in the same east, up, south frame as the GLBs.
SIDE = 12
PITCH = 1.
BRICK = SIDE+2
ORIGIN = np.float32([-1080,24,-1548])
# The former east limit at x=1512 cut through La Fourchine. Keep the
# original cells registered and extend the sparse lookup to x=1608 so
# the last shop lights, reflected patches and filter borders all fit.
COUNTS = np.int32([224,9,240])
LIMIT = 16.

@dataclass
class Source:
    source: str
    origin: tuple
    peak: float
    reach: float
    aim: tuple = None
    aperture: float = 180.
    housing: float = .49


def frame_point(frame, u, v, height):
    x,n = frame.xy(u,v)
    return (x,height,-n)


def floodlights(bridge):
    # Estimate the throw and colour of grazing floodlights on the measured
    # turrets and wall planes. All heights here are absolute metres NGF.
    def beam(site, frame, start, end, peak, angle, reach):
        return Source(site,frame_point(frame,*start),peak,reach,
                      frame_point(frame,*end),angle,.15)
    for x,y,r in ((-19.198,1.070,4.117),(11.275,-1.205,4.159),(28.757,-4.088,5.447)):
        tower=C.local(x,y)
        for t in (-.68,.64):
            face=tower.local(angle=t)
            yield beam('chateau',face,(0,-r-3.85,43.04),(0,-r,55.25),770,33,26)
    for x in (-9.8,-1.5,5.2):
        yield beam('chateau',M,(x,-3.95,43.51),(x,0,56.31),516,31,25)
    for x in (-2.35,3.8):
        yield beam('chateau',B,(x,-5.24,46.6),(x,0,53.79),288,32,19)
    for side in (-1,1):
        yield Source('mairie',frame_point(TOWN,side*3.037,-7.0135,46.86),46,13)
        yield beam('mairie',TOWN,(side*5.82,-9.6,42.88),(side*5.82,-6.25,49.34),158,32,15)
    for x in (-11.,-2.95,2.95,11.):
        # Place Joseph Martin is north of the building, the track canopy
        # and platform are on the opposite face.
        yield beam('gare',R,(x,10.65,44.35),(x,4.35,49.05),146,42,16)
    cinema=Frame(189.5,263.55,math.radians(12.58))
    for x in (-7.81,-2.16,2.16,7.81):
        yield beam('anglade',cinema,(x,-15.86,45.21),(x,-10.65,53.35),166,32,18)
    tower=Frame(13.,167.,math.atan2(4.,8.5)).local(-18.454,1.074)
    for d in (0, math.pi*.5, math.pi, math.pi*1.5):
        face=tower.local(angle=d)
        yield beam('eglise',face,(1.2,-9.15,45.28),(.5,-3.7,62.15),1030,25,36)
        yield beam('eglise',face,(0,-3.99,72.51),(0,-1.83,82.4),387,23,29)
    for v in (-10.,10.):
        church=Frame(13.,167.,math.atan2(4.,8.5))
        yield beam('eglise',church,(4,v*1.48,44.38),(4,v*.57,53.05),391,38,19)
    origin=bridge['position']
    along=Frame(origin[0],-origin[2],bridge['yaw'])
    for s in (44.893,134.958,224.978,315.068):
        t=s/359.961
        deck=origin[1]+2.6722*t-2.6387*t*t
        for sign in (-1,1):
            for face in (-1,1):
                yield beam('bridge',along,(sign*4.04,s+face*3.97,deck+.48),
                           (sign*5.26,s,deck+8.9),272,30,18)


def centers(xyz, radius):
    tree=cKDTree(xyz)
    graph=tree.sparse_distance_matrix(tree, radius, output_type='coo_matrix')
    n,ids=connected_components(graph,directed=False)
    for i in range(n):
        points=xyz[ids==i]
        yield (points.max(0)+points.min(0))*.5,np.ptp(points,axis=0)

def name(m):
    return m['name'].split(" | ")[-1]


def lanterns(asset,xyz):
    # Welding by proximity collects the split normals and UV seams on a
    # single bulb. Two stacked sections of a lantern share one light.
    for p,s in centers(xyz,.57):
        size=max(s)
        if asset=='boyer':  # multi-arm lamps in the cinema car park
            yield Source(asset,p,127,20,housing=1.22)
        elif asset=='avenue':
            yield Source(asset,p,208,27,housing=.57)
        elif size>.29 and (asset not in ('gambetta','thiers') or s[1]>.206):
            yield Source(asset,p,59,15,housing=.64)
        elif size>.245:
            yield Source(asset,p,10,8)
        else:
            yield Source(asset,p,3.8,6)


def street(sites):
    scene=EmbreeScene()
    # Group triangles into large blocks for a single shared acceleration
    # structure. Leaf cards are excluded from this static occlusion test.
    chunks=[]
    count=0
    def add(tri):
        nonlocal count
        if not len(tri):
            return
        chunks.append(tri)
        count+=len(tri)
        if count>=350000:
            flush()
    def flush():
        nonlocal count
        if chunks:
            TriangleMesh(scene,np.ascontiguousarray(np.concatenate(chunks),dtype='f4'))
            chunks.clear()
            count=0
    for tri in ordinary_roofs():
        add(tri)
    for tri in surface_triangles('land',lambda g:g['l'] in ('base','street','edge')):
        add(tri)
    bulbs=[]
    for site in sites:
        asset=site['asset']
        for lamp in site.get('luminaires',[]):
            bulbs.append(Source(asset,np.float32(lamp['position']),lamp['peak'],lamp['range'],
                                housing=max(.32,lamp['radius']*1.35)))
        for m,xyz,indices in landmark_primitives(site,lambda m:True):
            label=name(m)
            if label=='Lampes':
                if 'luminaires' not in site:bulbs.extend(lanterns(asset,xyz))
            elif label in ('Nuit','Veille'):
                for p,s in centers(xyz,1.52):
                    if s.max()>.58:
                        bulbs.append(Source('windows',p,2.38,5,housing=.54))
            elif label not in ('Glass','Logis','Vitrine','Type','Buis','Rameaux','Prairie') and m.get('alphaMode','OPAQUE')=='OPAQUE':
                add(xyz[indices].reshape(-1,3,3))
    flush()
    lights=bulbs+list(floodlights(next(q for q in sites if q['asset']=='bridge')))
    print(len(bulbs),'practicals and panes,',len(lights)-len(bulbs),'architectural lights')
    return scene,lights


def kernel(source,ray):
    if source.aim is None:
        # A shade directs most flux down but some escapes through the sides.
        return .14+.86*np.clip((.37-ray[:,1])*1.44,0,1)
    direction=np.float32(source.aim)-np.float32(source.origin)
    direction/=np.linalg.norm(direction)
    a=math.cos(math.radians(source.aperture))
    s=np.clip(((direction*ray).sum(1)-a)/(.86*(1-a)),0,1)
    return s*s*(3.-2.*s)


def sphere(n):
    k=np.arange(n,dtype='f4')
    z=1-(2*k+1)/n
    r=np.sqrt(1-z*z)
    phi=k*(math.pi*(3-math.sqrt(5)))
    return np.stack((r*np.cos(phi),z,r*np.sin(phi)),axis=1)


def secondary(scene,lamp,directions):
    """Integrate reflected flux on 2 m surface patches, redistributing
    it as short-range, cosine-weighted emitters facing into the street.
    Material reflectance is a neutral estimate for the tuffeau and road.
    """
    if lamp.peak<8:
        return
    p=np.float32(lamp.origin)
    power=kernel(lamp,directions)*lamp.peak*(4/len(directions))
    rays=directions[power>.0001]
    result=scene.run(p+rays*lamp.housing,rays,output=1)
    distances=result['tfar']+lamp.housing
    hits=(distances<lamp.reach*.92)&(distances>lamp.housing+.072)
    if not hits.any():
        return
    distance=distances[hits]
    q=p+rays[hits]*distance[:,None]
    normal=result['Ng'][hits]
    normal*=(-np.sign((normal*rays[hits]).sum(1))/np.maximum(np.linalg.norm(normal,axis=1),1e-8))[:,None]
    flux=power[power>.0001][hits]*np.clip(1.-(distance/lamp.reach)**4,0.,1.)**2
    flux*=np.where(normal[:,1]>.6,.13,.42)
    # The normal bin keeps two opposing walls from generating a spurious
    # source half-way between them.
    bin_id=np.column_stack((np.floor(q*.5),np.rint(normal)))
    _,index=np.unique(bin_id,axis=0,return_inverse=True)
    total=np.bincount(index,flux)
    for k in np.argsort(-total,kind='stable')[:14]:
        if total[k]<.18:
            break
        use=index==k
        patch=np.average(q[use],axis=0,weights=flux[use])
        n=np.average(normal[use],axis=0,weights=flux[use])
        n/=max(np.linalg.norm(n),1e-5)
        yield Source('bounce',patch+n*.28,min(total[k]*.78,29.),
                     min(9.,3.+2.48*math.sqrt(total[k])),patch+n,89.9,.18)


def illuminate(scene,lamp):
    """Trace finite-sized sources to grid points. Be conservative at
    contact. A sub-voxel shift on sampling moves probes out of the wall.
    """
    p=np.asarray(lamp.origin,dtype='f4')
    low=np.maximum(0,np.ceil((p-ORIGIN-lamp.reach)/PITCH-.5).astype('i4'))
    high=np.minimum(COUNTS*SIDE,np.ceil((p-ORIGIN+lamp.reach)/PITCH-.5).astype('i4'))
    if np.any(high<=low):
        raise ValueError(f'{lamp.source} at {p} outside lamplight grid. Extend ORIGIN or COUNTS.')
    xyz=np.indices(high-low,dtype='i4').reshape(3,-1).T+low
    delta=ORIGIN+(xyz.astype('f4')+.5)*PITCH-p
    dd=(delta*delta).sum(1)
    ray=delta/np.sqrt(np.maximum(dd[:,None],1e-5))
    angular=kernel(lamp,ray)
    fall=np.maximum(1.-(dd/lamp.reach**2)**2,0.)**2
    power=angular*fall*lamp.peak/(dd+(2.6 if lamp.source=='bounce' else 1.52))
    keep=power>.00075
    if not keep.any():
        return
    xyz,ray,power,delta=xyz[keep],ray[keep],power[keep],delta[keep]
    shade=np.zeros_like(power)
    taps=1 if lamp.source=='bounce' or lamp.peak<8 else 4
    for s in OFFSETS[taps]:
        diff=delta-s
        norm=np.maximum(np.linalg.norm(diff,axis=1),1e-5)
        direction=diff/norm[:,None]
        origins=p+s+direction*lamp.housing
        remaining=scene.run(origins,direction,query='DISTANCE')+lamp.housing-norm
        shade+=np.clip(remaining*2.9+1.,0.,1.)
    power*=shade/taps
    live=power>.00065
    if not live.any():
        return
    v=power[live,None]
    return xyz[live],np.concatenate((v,-ray[live]*v),axis=1)


OFFSETS={1:np.zeros((1,3),'f4'),4:sphere(4)*.17}


def accumulate(scene,lights):
    directions=sphere(2048)
    refs,energy=[],[]
    bounce_count=0
    shape=COUNTS*SIDE
    for i,light in enumerate(lights):
        if i%70==0:
            print('Tracing',i,'/',len(lights),flush=True)
        for emitter in (light,*secondary(scene,light,directions)):
            part=illuminate(scene,emitter)
            if part is None:
                continue
            if emitter is not light:
                bounce_count+=1
            q,n=part
            refs.append(np.ravel_multi_index(q.T,shape))
            energy.append(n)
    print(bounce_count,'reflected patches')
    ids,slot=np.unique(np.concatenate(refs),return_inverse=True)
    total=np.zeros((len(ids),4),'f4')
    np.add.at(total,slot,np.concatenate(energy))
    coords=np.stack(np.unravel_index(ids,shape),axis=-1).astype('i4')
    return coords,total,bounce_count


def pack(q,radiance):
    # Store magnitude in sqrt space for the tails. The other channels
    # preserve the first directional moment, including cancelling lights.
    payload=np.empty_like(radiance,dtype='u1')
    payload[:,0]=np.rint(np.sqrt(np.minimum(radiance[:,0]/LIMIT,1))*255)
    payload[:,1:]=np.rint(128+127*np.clip(radiance[:,1:]/radiance[:,0:1],-1,1))
    # Duplicate boundary samples in neighbouring cells so hardware trilinear
    # filtering can cross pages without picking up a different building.
    cell=q//SIDE
    local=q%SIDE
    border=(local==SIDE-1).astype('i4')-(local==0).astype('i4')
    use=np.zeros(COUNTS,'bool')
    blocks=[]
    for mask in range(8):
        axes=np.asarray([mask&1,(mask>>1)&1,mask>>2],dtype=bool)
        selected=np.all(border[:,axes]!=0,axis=1)
        neighbour=cell[selected]+border[selected]*axes
        assert np.all(neighbour>=0) and np.all(neighbour<COUNTS)
        use[tuple(neighbour.T)]=True
        blocks.append((selected,neighbour))
    count=1+int(use.sum())
    stride=math.ceil(count**(1/3))
    shape=np.int32([stride,stride,math.ceil(count/(stride*stride))])
    atlas=np.empty((*list(shape*BRICK),4),'u1')
    atlas[:]=[0,128,128,128]
    lookup=np.zeros((*list(COUNTS),4),'u1')
    lookup[use,:3]=np.stack(np.unravel_index(np.arange(1,count),shape),axis=-1)
    lookup[use,3]=255
    for selected,neighbour in blocks:
        page=lookup[tuple(neighbour.T)][:,:3].astype('i4')
        index=page*BRICK+1+q[selected]-neighbour*SIDE
        atlas[tuple(index.T)]=payload[selected]
    header=struct.pack('<4s7I5f',b'LLM1',*COUNTS,*atlas.shape[:3],SIDE,*ORIGIN,PITCH,LIMIT)
    raw_data=header+lookup.transpose(2,1,0,3).tobytes()+atlas.transpose(2,1,0,3).tobytes()
    print('Active cells',count-1,'atlas',atlas.shape,'raw MB',len(raw_data)/1e6)
    return gzip.compress(raw_data,compresslevel=5,mtime=0),count-1


def main(manifest=None):
    before=time.perf_counter()
    world=json.loads(raw('world.json'))
    sites=json.loads((ROOT/'src/landmarks.json').read_text(encoding='utf8'))
    sites=[q for q in sites+world['quarters'] if not q.get('requires') or world.get(q['requires'])]
    scene,lights=street(sites)
    q,radiance,secondary_count=accumulate(scene,lights)
    print(len(q),'probes, percentiles',np.percentile(radiance[:,0],(5,25,50,75,97,100)))
    data,count=pack(q,radiance)
    temp=OUT.with_suffix('.publishing')
    temp.write_bytes(data)
    temp.replace(OUT)
    registry=ROOT/'artifacts/map-release.json'
    current=manifest if manifest is not None else json.loads(registry.read_text('utf8'))
    current[OUT.name]={
        'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),
        'inputs':current['skyfield.bin.gz']['inputs'],
        'land':hashlib.sha256((MAP/'land.bin.gz').read_bytes()).hexdigest(),
        'cells':count,'lights':len(lights),'patches':secondary_count,
    }
    if manifest is None:
        registry.write_text(json.dumps(current,indent=2)+'\n',encoding='utf8')
    print(OUT.name,len(data),'bytes, seconds',round(time.perf_counter()-before,1))


if __name__=='__main__':
    main()
