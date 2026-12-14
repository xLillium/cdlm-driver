"""Bake visibility and first directional moments for the urban sky probes.

Inputs are the released terrain, building triangles and tree inventory plus
the exact high-detail meshes used by Stage. No imagery is painted onto the
world. A horizon scan is a height-field approximation: thin objects, empty
space under a balcony and the space between leaves are not traced exactly.
"""
from pathlib import Path
import gzip
import hashlib
import json
import math
import struct
import time

import cv2
import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
MAP = ROOT / 'public/map'
OUT = MAP / 'skyfield.bin.gz'
W, H, LEVELS = 1152, 1280, 7
X, Z, SPACING = -959.5, -1407.5, 2.0  # probe centres in the game frame
FIRST, BASE, RATIO = .25, 3.0, 1.55
Y = np.array([FIRST + BASE*(RATIO**i-1) for i in range(LEVELS)], 'f4')
DIRECTIONS = 24


def raw(name):
    return gzip.decompress((MAP / (name+'.gz')).read_bytes())


def surface_triangles(layer, select):
    data = raw(layer+'.bin')
    n, = struct.unpack_from('<I', data)
    for g in json.loads(data[4:4+n]):
        if not select(g):
            continue
        v, i, start = g['v'], g['i'], 4+n+g['o']
        xyz = np.frombuffer(data, '<f4', v*3, start).reshape(-1, 3)
        idx = np.frombuffer(data, '<u2' if v < 65536 else '<u4', i, start+28*v)
        yield xyz[idx].reshape(-1, 3, 3)


def ordinary_roofs():
    yield from surface_triangles('houses',lambda g:g['l']=='house')


def landmark_primitives(site, select):
    name = site['asset']
    data = (ROOT / 'public/assets' / ('landmark_'+name+'.glb')).read_bytes()
    n, = struct.unpack_from('<I', data, 12)
    header = json.loads(data[20:20+n])
    assert len(header['nodes']) == 1, name
    assert not {'translation','rotation','scale','matrix'}.intersection(header['nodes'][0]), name
    yaw = site.get('yaw', 0)
    c, s = math.cos(yaw), math.sin(yaw)
    rotation = np.float32([[c,0,-s],[0,1,0],[s,0,c]])

    def read(index):
        a = header['accessors'][index]
        view = header['bufferViews'][a['bufferView']]
        fmt = {5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']]
        size = 1 if a['type']=='SCALAR' else 3
        start = 28+n+view.get('byteOffset',0)+a.get('byteOffset',0)
        return np.frombuffer(data, fmt, a['count']*size, start)

    for prim in header['meshes'][0]['primitives']:
        material = header['materials'][prim['material']]
        if not select(material):
            continue
        xyz = read(prim['attributes']['POSITION']).reshape(-1,3) @ rotation
        xyz += np.float32(site['position'])
        idx = read(prim['indices'])
        yield material,xyz,idx


def landmark_roofs(site):
    def solid(m):
        return m.get("alphaMode","OPAQUE")=="OPAQUE"
    for _,xyz,idx in landmark_primitives(site,solid):
        yield xyz[idx].reshape(-1,3,3)


def rasterize(field, triangles):
    """Top down z-buffer. Use barycentric heights on each actual roof slope."""
    for k in range(0,len(triangles),8192):
        tri = triangles[k:k+8192]
        x = (tri[:,:,0]-X)/SPACING
        z = (tri[:,:,2]-Z)/SPACING
        x0, x1 = np.ceil(x.min(1)).astype('i4').clip(0), np.floor(x.max(1)).astype('i4').clip(max=W-1)
        z0, z1 = np.ceil(z.min(1)).astype('i4').clip(0), np.floor(z.max(1)).astype('i4').clip(max=H-1)
        u, v = x[:,1]-x[:,0], z[:,1]-z[:,0]
        a, b = x[:,2]-x[:,0], z[:,2]-z[:,0]
        det = u*b-v*a
        width = x1-x0+1
        counts = np.where((width>0) & (z1>=z0) & (abs(det)>.0001),width*(z1-z0+1),0)
        if not counts.any():
            continue
        repeats = np.repeat(np.arange(len(tri)),counts)
        j = np.arange(len(repeats))-(np.cumsum(counts)-counts)[repeats]
        px = x0[repeats]+j%width[repeats]
        pz = z0[repeats]+j//width[repeats]
        dx, dz = px-x[repeats,0], pz-z[repeats,0]
        s = (b[repeats]*dx-a[repeats]*dz)/det[repeats]
        t = (u[repeats]*dz-v[repeats]*dx)/det[repeats]
        hit = (s>=-1e-6)&(t>=-1e-6)&(s+t<=1.000001)
        y = tri[repeats,:,1]
        height = y[:,0]*(1-s-t)+y[:,1]*s+y[:,2]*t
        np.maximum.at(field,(pz[hit],px[hit]),height[hit])


def extent(world):
    west,north,east,south=world['extent']
    w,h = (east-west)//2,(south-north)//2
    terrain = np.frombuffer(raw('ground.bin'),'<i2',w*h).reshape(h,w)
    iz,ix=int((Z-north-.5)/2),int((X-west-.5)/2)
    ground = terrain[iz:iz+H,ix:ix+W].astype('f4')*.01
    assert ground.shape==(H,W) and np.all(ground>0)
    return ground


def scene(world):
    ground=extent(world)
    roof=ground.copy()
    for tri in ordinary_roofs():
        rasterize(roof,tri)
    fixed=json.loads((ROOT/'src/landmarks.json').read_text(encoding='utf8'))
    for site in fixed+world.get('quarters',[]):
        if site.get('requires') and not world.get(site['requires']):
            continue
        for tri in landmark_roofs(site):
            rasterize(roof,tri)
    leaves=ground.copy()
    for x,z,y,h,r,_ in sorted(world['trees'],key=lambda t:t[2]+t[3]):
        col, row = round((x-X)/SPACING), round((z-Z)/SPACING)
        if -4<col<W+4 and -4<row<H+4:
            cv2.circle(leaves,(col,row),max(0,round(r*.68/SPACING)),y+h*.87,-1)
    return ground,roof,leaves


def directions():
    for k in range(DIRECTIONS):
        theta=2*np.pi*k/DIRECTIONS
        x,z=math.cos(theta),math.sin(theta)
        steps=[]
        for r in [1,2,3,4,5,6,7,8,9,10,12,14,17,20,24,29,35,42,51,62]:
            dx,dz=round(x*r),round(z*r)
            if steps and steps[-1][:2]==(dx,dz):
                continue
            steps.append((dx,dz,1/(SPACING*math.hypot(dx,dz))))
        yield x,z,steps


def bake(ground,roof,leaves):
    # The cosine-weighted fraction below a skyline of elevation a is
    # sin(a)^2 = slope^2/(1+slope^2). Only half of leaf cover blocks the
    # hemisphere. Keep its share separate for green reflected light.
    planes=np.empty((LEVELS,H,W,4),'f4')
    margin=64
    surfaces=np.pad(np.stack([roof,leaves]),((0,0),(margin,margin),(margin,margin)),mode='edge')
    directions_list=list(directions())
    for y0 in range(0,H,64):
        y1=min(H,y0+64)
        points=ground[y0:y1][None]+Y[:,None,None]
        total=np.zeros_like(points)
        bx,bz,green=(np.zeros_like(points) for _ in range(3))
        slopes=np.zeros((2,*points.shape),'f4')
        scratch=np.empty_like(slopes)
        for x,z,steps in directions_list:
            slopes.fill(0)
            for dx,dz,inv in steps:
                local=surfaces[:,None,margin+y0+dz:margin+y1+dz,margin+dx:margin+W+dx]
                np.subtract(local,points,out=scratch)
                scratch*=np.float32(inv)
                np.maximum(slopes,scratch,out=slopes)
            slopes*=slopes
            slopes/=1+slopes
            solid,plant=slopes
            canopy=np.maximum(plant-solid,0)*.54
            blocked=solid+canopy
            total+=blocked
            bx-=np.float32(x)*blocked
            bz-=np.float32(z)*blocked
            green+=canopy
        plane=planes[:,y0:y1]
        plane[...,0]=1-total/DIRECTIONS
        plane[...,1]=.5+bx/DIRECTIONS*1.28
        plane[...,2]=.5+bz/DIRECTIONS*1.28
        plane[...,3]=green/DIRECTIONS/.54
        if y0%320==0:
            print('Horizon scan',round(100*y1/H),'%',flush=True)
    for i,dy in enumerate(Y):
        # Extrapolate the nearest outdoor probe across solid interiors. This
        # keeps a filtered tap from the far side of the wall out of a window.
        inside=roof>ground+dy+.28
        j,k=ndimage.distance_transform_edt(inside,return_distances=False,return_indices=True)
        layer=planes[i]
        layer[inside]=layer[j[inside],k[inside]]
        planes[i]=cv2.GaussianBlur(layer,(3,3),.54)
    return planes


def register(world, manifest):
    # Include the exact input revision with the published map digest.
    inputs = [MAP/(n+'.gz') for n in ('ground.bin','world.json','houses.bin')]
    anchors = ROOT/'src/landmarks.json'
    fixed = json.loads(anchors.read_text(encoding='utf8'))
    inputs.append(anchors)
    inputs.extend(ROOT/'public/assets'/('landmark_'+q['asset']+'.glb')
                  for q in fixed+world.get('quarters',[]) if not q.get('requires') or world.get(q['requires']))
    digest=hashlib.sha256()
    for path in inputs:
        digest.update(path.read_bytes())
    manifest[OUT.name]={'sha256':hashlib.sha256(OUT.read_bytes()).hexdigest(),
        'bytes':OUT.stat().st_size,'inputs':digest.hexdigest(),'probes':W*H*LEVELS}


def main(manifest=None):
    before=time.perf_counter()
    cv2.setNumThreads(2)
    world=json.loads(raw('world.json'))
    ground,roof,leaves=scene(world)
    print('Survey',ground.shape,int((roof>ground+3).sum()),'elevated cells',flush=True)
    field=bake(ground,roof,leaves)
    # A gentle border blend reaches unobstructed sky at the edge of the
    # volume. Outlying roads keep the global light at any distance.
    iz,ix=np.indices((H,W),dtype='f4')
    blend=(np.minimum(np.minimum(iz,H-1-iz),np.minimum(ix,W-1-ix))/36).clip(0,1)
    empty=np.float32([1,.5,.5,0])
    field[:]=empty+(field-empty)*blend[None,:,:,None]
    data=np.rint(field.clip(0,1)*255).astype('u1')
    header=struct.pack('<4sIII6f',b'LPR1',W,H,LEVELS,X,Z,SPACING,FIRST,BASE,RATIO)
    payload=gzip.compress(header+data.tobytes(),compresslevel=5,mtime=0)
    temp=OUT.with_suffix('.publishing')
    temp.write_bytes(payload)
    temp.replace(OUT)
    if manifest is not None:
        register(world,manifest)
    else:
        path=ROOT/'artifacts/map-release.json'
        current=json.loads(path.read_text(encoding='utf8')) if path.exists() else {}
        register(world,current)
        path.write_text(json.dumps(current,indent=2)+'\n',encoding='utf8')
    print('Probes',W*H*LEVELS,'bytes',len(payload),'seconds',round(time.perf_counter()-before,1))
    print('Street visibility',np.percentile(field[0,:,:,0],[0,10,50,90,100]))

if __name__=='__main__':
    main()
