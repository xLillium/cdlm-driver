"""One triangulation per sector. Streets, pavements and verge share exact edges."""
from geo import *
from network import BRIDGE_START, BRIDGE_DIR, BRIDGE_LENGTH, deck_params, profile
from meshpack import MeshPack, Batch, tint
import triangle as tr
import cv2, time
from shapely.ops import substring
import bridges,paving,stream,douve,etang,vistas,mistrais,lotissements,boyer,juillet,martin,voie_thiers as thiers

D=BRIDGE_DIR
R=np.array([-D[1],D[0]])
S=BRIDGE_START
B=BRIDGE_LENGTH
def offset(s,off):
    return S+s*D+off*R
def smooth_union(pieces,rounding=.6):
    g=shp.union_all(pieces,grid_size=.03)
    if rounding:g=g.buffer(rounding,quad_segs=5).buffer(-rounding,quad_segs=5)
    return shp.set_precision(g.simplify(.043,preserve_topology=True),.01)
def shapes(data):
    roads=[];walks=[];paths=[];industrial=[];rings=[];dirt=[]
    for w in data['ways']:
        if w['id'] in bridges.SEPARATE:continue
        p=np.array(w['p'])[:,:2]
        l=LineString(p).simplify(.05)
        if w['id']==23453430:
            # Leave the actual water crossing open under the separately meshed deck.
            # OSM records this way in the north-to-south direction. Read the
            # actual two extremes rather than assuming a direction per bank.
            limits=(p-S)@D
            for a,b in [(float(limits.min())-.18,0),(B,float(limits.max())+.18)]:
                roads.append(LineString([offset(a,0),offset(b,0)]).buffer(3,cap_style='flat'))
            continue
        r=w['width']*.5
        pavement=l.buffer(r,quad_segs=6)
        if w['paved']:roads.append(pavement)
        else:dirt.append(pavement)
        if w['kind'] not in ['primary','service','track'] and -900<l.centroid.y<380 and -880<l.centroid.x<1220:
            width=2.15 if w['name'] in ('Rue Gambetta','Place Pierre de Brosse','Rue Anne de Bretagne','Rue Falloux','Place du 14 Juillet') else 1.55
            if w['id']==109834634:width=1.415
            walks.append(l.buffer(r+width,quad_segs=5))
        elif w['kind'] not in ('service','track') and w['id'] not in (171234697,911444330):
            paths.append(l.buffer(r+.55,quad_segs=4))
        if w['ring'] and l.is_closed:
            ring=Polygon(p).buffer(-r+.15)
            if not ring.is_empty:rings.append(ring)
    for way in data['paths']:
        l=LineString(way['pts'])
        if way['id'] in (27016817,364904252,355807462,171599803):
            paths.append(paving.ramp(way))
            continue
        if way['area'] and l.is_closed:walks.append(Polygon(way['pts']).buffer(0))
        else:
            width={'pedestrian':1.7,'steps':.9,'cycleway':1.24,'footway':.77,'track':1.5}.get(way['type'],.71)
            paths.append(l.buffer(width,quad_segs=3))
    for coords in data['parking']:
        p=Polygon(coords).buffer(0)
        if p.area>30:industrial.append(p)
    for way in data['rail']:
        l=LineString(way['pts'])
        paths.append(l.buffer(2,cap_style='flat'))
    plazas,parking,raised=paving.surfaces(data)
    industrial+=parking
    road=smooth_union(roads,1.18).difference(raised)
    # A precise transverse joint on both bridge ends.
    deck=Polygon([offset(0,-8),offset(0,8),offset(B,8),offset(B,-8)])
    road=road.difference(deck)
    gravel=smooth_union(dirt,.73).difference(road)
    walk=smooth_union(walks+rings+plazas+[raised],.47).difference(road).difference(deck).difference(gravel)
    # Keep the lower towpath under the deck. It has its own surveyed grade.
    path=smooth_union(paths,.20).difference(road).difference(walk).difference(gravel)
    carpark=smooth_union(industrial,.3).difference(road).difference(walk).difference(path).difference(gravel)
    road,walk,path,carpark=mistrais.geometry(road,walk,path,carpark)
    road,walk,path,carpark=lotissements.geometry(road,walk,path,carpark)
    road,walk,path,carpark=boyer.geometry(road,walk,path,carpark)
    road,walk,path,carpark=juillet.geometry(road,walk,path,carpark)
    road,walk,path,carpark=martin.geometry(road,walk,path,carpark)
    road,walk,path,carpark=thiers.geometry(road,walk,path,carpark)
    setts=road.intersection(shp.union_all([Polygon(p).buffer(0) for p in paving.SETTS]))
    road=road.difference(setts)
    return [shp.set_precision(shp.union_all(list(polys(g))) if g.geom_type=='GeometryCollection' else g,.02)
            for g in (road,walk,path,carpark,setts,gravel)]
def poly_edges(g):
    out=[]
    for p in polys(g):
        for r in [p.exterior,*p.interiors]:
            out.append(np.asarray(r.coords))
    return out

def tile_mesh(tile,groups,dist,field,shore=None,banks=None):
    # Planar straight-line graph. Quantise shared boundaries before triangulating.
    x0,z0,x1,z1=map(int,tile.bounds)
    edges=[]
    for g in groups:
        q=shp.intersection(g,tile,grid_size=.02)
        for c in poly_edges(q):
            if len(c)>2:edges.append(LineString(c))
    if WIDE and tile.intersects(lotissements.ASPHALT):
        edges.extend(lines(shp.intersection(lotissements.ASPHALT.boundary,tile,grid_size=.02)))
    if WIDE and tile.intersects(thiers.JOINT):
        edges.extend(lines(shp.intersection(thiers.JOINT.boundary,tile,grid_size=.02)))
    if WIDE and tile.intersects(juillet.SURROUND):
        edges.extend(lines(shp.intersection(juillet.BOUNDARIES,tile,grid_size=.02)))
    if WIDE and tile.intersects(boyer.SURROUND):
        edges.extend(lines(shp.intersection(boyer.BOUNDARIES,tile,grid_size=.02)))
    creek=WIDE and tile.intersects(stream.BEDS)
    if creek:edges.append(stream.BEDS.exterior)
    if banks:
        for g in banks.rails:edges.extend(lines(g.boundary))
    # Seam vertices every 3 m, identical in neighbouring sectors.
    rim=np.asarray(shp.segmentize(tile.exterior,3).coords)
    edges.append(LineString(rim))
    linework=shp.union_all(edges,grid_size=.02)
    linework=shp.segmentize(linework,2.65)
    linework=shp.union_all(shp.get_parts(linework),grid_size=.01)
    xy,ii=shp.get_coordinates(shp.get_parts(linework),return_index=True)
    a=np.rint(np.stack([xy[:-1],xy[1:]],axis=1)[ii[:-1]==ii[1:]].reshape(-1,2)*100).astype('int32')
    # Adaptive samples at road edges, steep slopes and the river bank.
    z,x=np.mgrid[z0+1:z1:2,x0+1:x1:2]
    dz,dx=np.minimum(z-Z0,NZ-2),np.minimum(x-X0,NX-2)
    d=dist[dz,dx]
    elev=field[dz,dx]
    steep=(np.abs(field[dz+1,dx]-field[dz-1,dx])+np.abs(field[dz,dx+1]-field[dz,dx-1]))>.60
    low=(elev>35.38)&(elev<36.4)
    coarse=((x-x0)%10==1)&((z-z0)%10==1)
    medium=((x-x0)%4==1)&((z-z0)%4==1)
    take=coarse|((steep|low|(d<8))&medium)|(d<2)
    if shore is not None:
        # Keep identical vertices on existing seams. Sample low-water
        # margins at 2 m and dry bar interiors at 4 m.
        bed=shore[dz,dx]
        take|=(bed>1)|((bed>0)&medium)
    extra=np.stack([x[take],z[take]],axis=1)*100
    v,inv=np.unique(np.vstack([a,extra]),axis=0,return_inverse=True)
    ed=inv[:len(a)].reshape(-1,2)
    ed=np.unique(np.sort(ed[ed[:,0]!=ed[:,1]],axis=1),axis=0)
    mesh=tr.triangulate({'vertices':v.astype('f8'),'segments':ed},'pQ')
    p=mesh['vertices']*.01;idx=mesh['triangles'][:,[0,2,1]]
    longest=max(np.linalg.norm(p[idx[:,i]]-p[idx[:,i-1]],axis=1).max() for i in range(3))
    assert longest<20, f'Unexpected terrain chord of {longest:.1f} m at {tile.bounds}'
    center=p[idx].mean(axis=1)
    category=np.zeros(len(idx),'u1')
    for n,g in enumerate(groups):
        category[shp.contains_xy(g,*center.T)]=n+1
    if creek:
        dry=~shp.contains_xy(stream.BEDS,*center.T)
        idx=idx[dry];category=category[dry]
    return p,idx,category

def create_water(data,pack,field):
    for w in data['waters']:
        p=Polygon(w['outer'],w['inner'])
        if p.is_empty or not p.is_valid:continue
        tris=shp.get_parts(shp.constrained_delaunay_triangles(p))
        if not len(tris):continue
        arr=shp.get_coordinates(tris).reshape(-1,4,2)[:,:3].reshape(-1,2)
        pts,keys=np.unique(arr,axis=0,return_inverse=True)
        idx=keys.reshape(-1,3)
        v=np.column_stack([pts[:,0],w['h']+w['slope']*pts[:,0],pts[:,1]])
        pack.add('river',v,idx,pts/12,n=np.tile([0,1,0],(len(v),1)),distance=2200)
    b=Batch()
    for c in data['roumer']:
        p=segments(c,2); h=np.minimum(sample(field,*p.T)+.31,sample(raster('terrain-hd'),*p.T)+.12)
        grad=np.gradient(p,axis=0)
        normal=np.stack([-grad[:,1],grad[:,0]],axis=1)/np.maximum(.001,np.linalg.norm(grad,axis=1))[:,None]
        for j in range(len(p)-1):
            q=[(p[i]+normal[i]*w*2.15,h[i]) for i,w in [(j,-1),(j,1),(j+1,1),(j+1,-1)]]
            b.face([(x[0],y,x[1]) for x,y in q],[1.,1.,1.],[(x[0]/10,x[1]/10) for x,y in q])
    b.flush(pack,'river')

def add_deck(pack):
    # TIN cuts are snapped at 2 cm. Carry the upper surface underneath both
    # steel end joints so no tyre can sample the low bank between two grids.
    s=np.r_[-.048,np.linspace(0,B,241),B+.048]
    h=profile(s)
    h[[0,-1]]+=.0012
    xy=np.array([offset(t,w) for t in s for w in [-3.005,-2.8,-1.77,-1.12,-.14,.14,1.12,1.77,2.8,3.005]])
    p=np.column_stack([xy[:,0],np.repeat(h,10),xy[:,1]])
    idx=[]
    for j in range(len(s)-1):
        for i in range(9):
            n=j*10+i
            idx.extend([n,n+1,n+10,n+10,n+1,n+11])
    col=np.repeat(np.tile([.65,.84,.97,.95,1,.99,.97,.95,.84,.65],len(s))[:,None],3,1)
    uv=np.column_stack([(xy-S)@R,(xy-S)@D])/4.2
    pack.add('road',p,idx,uv,col,distance=1250)
    # Thin dark asphalt expansion joints where spans and abutments meet.
    b=Batch()
    for t in [.015,44.893,134.958,224.978,315.068,B-.015]:
        for off in [-.11,0,.11]:
            q=[(offset(t+off+u,v),float(profile(t+off+u))+.007) for u,v in [(-.02,-3),(-.02,3),(.02,3),(.02,-3)]]
            b.face([(p[0],y,p[1]) for p,y in q],tint([53,51,48]))
    b.flush(pack,'paint')
def top_heights(field,p):
    h=sample(field,p[:,0],p[:,1])
    s,o=deck_params(p)
    f=(np.abs(o)<4.2)&(((s>-17)&(s<.1))|((s>B-.1)&(s<B+17)))
    h[f]=profile(s[f]);return h
def curbs(pack,p,idx,cat,field,heights,dist):
    """Extract the actual pavement perimeter, including triangulator splits.

    Stones have a shaded foot and a dressed edge. Orient the top bevel by the
    outgoing triangle, with mitres where the two sides meet. Exclude tile cuts.
    """
    triangles=idx[cat==2]
    if not len(triangles):return
    edges=np.vstack([triangles[:,[j,(j+1)%3]] for j in range(3)])
    _,ids,n=np.unique(np.sort(edges,axis=1),axis=0,return_index=True,return_counts=True)
    a,b=edges[ids[n==1]].T
    q,r=p[a],p[b]
    lengths=np.linalg.norm(r-q,axis=1)
    rim=((q%500==0)&(q==r)).any(axis=1)
    take=~rim&(lengths>.012)
    a,b,q,r,lengths=[v[take] for v in (a,b,q,r,lengths)]
    if not len(a):return
    ground=top_heights(field,p)
    h=ground+heights(p)
    u=(r-q)/lengths[:,None]
    normal=u[:,::-1]*[1,-1]
    off=np.zeros_like(p)
    for k in (a,b):np.add.at(off,k,normal)
    off/=np.maximum(.01,np.linalg.norm(off,axis=1)[:,None])
    factor=np.ones(len(p))
    for k in (a,b):np.minimum.at(factor,k,np.sum(off[k]*normal,axis=1))
    unit=off/np.maximum(.61,factor[:,None])
    # A thin sharp transition from oxidised vertical faces to polished lips.
    # The upper row seats into the adjoining sidewalk on its real gradient.
    P=[];U=[];C=[];I=[]
    def ribbon(s,t,A,B,Y,T,colours,v0,v1):
        size=len(s)
        if not size:return
        xz=np.stack([A[s],A[t],B[t],B[s]],axis=1)
        y=np.stack([Y[s],Y[t],T[t],T[s]],axis=1)
        points=np.stack([xz[:,:,0],y,xz[:,:,1]],axis=2).reshape(-1,3)
        diff=np.linalg.norm(p[t]-p[s],axis=1)/4.
        u=np.mod(np.floor((p[s]@[.252,.34])*4)*.25,4)
        uv=np.stack([np.stack([u,u+diff,u+diff,u],1),np.broadcast_to([v0,v0,v1,v1],(size,4))],2)
        I.append((np.arange(size)[:,None]*4+sum(map(len,P))+[0,2,1,0,3,2]).reshape(-1))
        P.append(points);U.append(uv.reshape(-1,2))
        C.append(np.tile(np.array(colours)[:,None]*np.ones((4,3)),(size,1)))
    ribbon(a,b,p,p,ground-.075,h+.002,[.22,.22,.77,.77],.03,.095)
    close=sample(dist,*((q+r)*.5).T)<.84
    s,t=a[close],b[close]
    lip=p+unit*.014
    back=p+unit*.154
    dh=sample(field,*back.T)-sample(field,*p.T)
    ribbon(s,t,p,lip,h+.002,h+.010,[.87,.87,1.,1.],.095,.099)
    ribbon(s,t,lip,back,h+.010,h+np.clip(dh,-.055,.055)+.0065,[1.,1.,.79,.79],.099,.134)
    pack.add('kerb',np.concatenate(P),np.concatenate(I),np.concatenate(U),np.concatenate(C),layer='edge',distance=390)
def main():
    data=json.loads((WORK/'land.json').read_bytes())
    field=np.load(WORK/'terrain.npy')
    dist=np.load(WORK/'road_distance.npy')
    classes=np.load(WORK/'classes.npy')
    ambient=np.load(WORK/'ambient.npy')
    shore=np.load(WORK/'shore.npy',mmap_mode='r') if WIDE and (WORK/'shore.npy').exists() else None
    pack=MeshPack('land')
    start=time.time();groups=shapes(data)
    heights=paving.Curbs(data)
    branch=douve.Banks(groups) if WIDE and data.get('channelLevel') else None
    lake=etang.Lake(data,groups) if WIDE else None
    for g in groups:shp.prepare(g)
    print('surfaces',[(round(g.area),g.is_valid) for g in groups],flush=True)
    (WORK/'surfaces.bin').write_bytes(b'\n'.join(shp.to_wkb(g,hex=True).encode() for g in groups))
    # Palette is authored sRGB, converted once before packing.
    palette=tint([[125,136,77],[163,148,103],[151,146,127],[191,175,139],[78,97,51],[108,103,75]])
    # Keep neighbouring surfaces in the same sector for frustum culling.
    for z0 in range(Z0//500*500,Z1,500):
        for x0 in range(X0//500*500,X1,500):
            area=box(max(x0,X0),max(z0,Z0),min(x0+500,X1),min(z0+500,Z1))
            banks=branch if branch and area.contains(branch.area) else None
            p,idx,category=tile_mesh(area,groups,dist,field,shore,banks)
            waterside=lake and area.intersects(lake.area)
            if waterside:p,idx,category=lake.refine(area,p,idx,category)
            h=top_heights(field,p)
            if waterside:lake.sculpt(p,h)
            first=len(pack.headers)
            curbs(pack,p,idx,category,field,heights,dist)
            centers=p[idx].mean(axis=1)
            kind=(category==2)
            if kind.any():category[kind]=np.where(shp.contains_xy(paving.CENTRE,*centers[kind].T),2,7)
            for code,mat in enumerate(['ground','road','paving','path','parking','cobbles','gravel','sidewalk']):
                tris=idx[category==code]
                if not len(tris):continue
                keys,ii=np.unique(tris,return_inverse=True)
                xy=p[keys]
                x,z=xy.T
                ix=np.clip((x-X0).astype(int),0,NX-1);iz=np.clip((z-Z0).astype(int),0,NZ-1)
                shade=ambient[iz,ix]
                floor=sample(field,x,z) if code==3 else h[keys]
                v=np.column_stack([x,floor+(heights(xy) if code in [2,7] else 0),z])
                if code==0:
                    col=palette[classes[iz,ix]]*shade[:,None]
                    if banks:banks.sculpt(xy,v[:,1],col)
                    uv=xy/5.8
                else:
                    fade=(.98+.065*np.sin(x*.27+z*.41)*np.cos(z*.18))*(.5+.5*shade)
                    if code==1:fade*=np.clip(.93-np.maximum(dist[iz,ix]+.72,0)*.19,.68,1)
                    if code==4:fade*=.91
                    col=fade[:,None]*np.ones((1,3))
                    uv=xy/[6,4.2,2.46,3.8,4.2,2.46,3.8,3.1][code]
                    if code in [2,5]:uv=uv@np.array([[.9903,.1392],[-.1392,.9903]])
                if WIDE and code in (1,2,5,7) and area.intersects(thiers.ZONE):
                    ii=thiers.finish(pack,mat,v,ii,xy,col)
                    if not len(ii):continue
                if WIDE and code in (1,2,4,7) and area.intersects(martin.ZONE):
                    ii=martin.finish(pack,mat,v,ii,xy,col)
                    if not len(ii):continue
                if WIDE and code in (1,2,4,5,7) and area.intersects(juillet.SURROUND):
                    ii=juillet.finish(pack,mat,v,ii,xy,col)
                    if not len(ii):continue
                if WIDE and code in (1,2,4,7) and area.intersects(boyer.SURROUND):
                    ii=boyer.finish(pack,mat,v,ii,xy,col)
                    if not len(ii):continue
                if code in (3,4,7) and WIDE:
                    # Dull asphalt of the plateau walkways. Keep the topological
                    # class and upstand in the contact mesh and GPS data.
                    ii=ii.reshape(-1,3)
                    inside=lotissements.in_estate(xy[ii].mean(axis=1))
                    if inside.any():
                        k,j=np.unique(ii[inside],return_inverse=True)
                        shade={3:1.101,4:.86,7:1.091}[code]
                        pack.add(mat,v[k],j,xy[k]/3.81,col[k]*shade)
                        pack.headers[-1]['finish']='road'
                        if inside.all():continue
                        ii=ii[~inside]
                if code==4 and WIDE:
                    # Keep parking as the collision / TIN / marking surface.
                    # The bus aprons have much paler aggregate than the tar
                    # used at the station. Reuse its cut and repair texture.
                    ii=ii.reshape(-1,3)
                    light=mistrais.apron(xy[ii].mean(axis=1))
                    if light.any():
                        k,j=np.unique(ii[light],return_inverse=True)
                        pack.add(mat,v[k],j,uv[k],col[k]*[.371,.358,.334])
                        pack.headers[-1]['finish']='repair'
                        if light.all():continue
                        k,j=np.unique(ii[~light],return_inverse=True)
                        pack.add(mat,v[k],j,uv[k],col[k])
                        continue
                pack.add(mat,v,ii,uv,col,distance=2000 if code==0 else 1050)
            vistas.rim_lod(pack,first,area.bounds,p,h,idx,shore)
        print('strip',z0,round(time.time()-start,1),flush=True)
    add_deck(pack)
    bridges.build_decks(data,pack)
    create_water(data,pack,field)
    if WIDE:stream.quay(pack,field)
    if WIDE:
        # Keep the pre-excavation datum for façade surveys and repeatable
        # material changes. Only the finished mesh ships to the game.
        pack.name='subgrade'
    pack.save()
    if WIDE:
        from caniveau import build
        build()
if __name__=='__main__':main()
