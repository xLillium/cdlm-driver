"""Clip street-level surveys to BD TOPO parcel walls for the handbuilt town.

Each survey picks its starting edge in Lambert-93. On that edge only, set
the wall back from the cadastral line to the measured LiDAR wall returns.
Positive x goes right as seen from the road, depth into the property. Roof
sections in this frame use heights above the local NGF datum. Party steps
and additions on the garden side retain their actual footprint.
"""
from geo import *

def side(poly, no, depth, extra):
    p=np.asarray(poly.exterior.coords)[:-1]
    p=np.roll(p[::-1],no+2,axis=0)
    x=p[1]-p[0];w=np.linalg.norm(x);x=x/w
    v=np.array([x[1],-x[0]])
    # Survey wall offsets may differ at each end of an edge.
    if isinstance(depth,(tuple,list)):
        p[0]+=v*depth[0];p[1]+=v*depth[1]
        x=p[1]-p[0];w=np.linalg.norm(x);x=x/w
        v=np.array([x[1],-x[0]])
        depth=0.
    origin=p[0]+v*depth
    axes=np.stack((x,v))
    ring=(p-origin)@axes.T
    ring[0]=[0.,0.];ring[1]=[w,0.]
    if extra.get('corners'):
        for i,k in extra['corners'].items():ring[i]=k
    shape=Polygon(ring)
    assert shape.is_valid and shape.area>1
    return shape,origin,axes,w

def pieces(poly,conditions):
    # Intersect a straight line in plan with a parcel, including its returns.
    for a,b,c in conditions:
        if math.hypot(a,b)<.00001:continue
        n=np.array([a,b])
        q=n*(-c/(n@n));d=np.array([-b,a])*2000./np.linalg.norm(n)
        if poly.is_empty:break
        poly=poly.intersection(Polygon([q-d,q+d,q+d-2000*n,q-d-2000*n]))
    return poly

def point(p):return np.round(p,5).tolist()

def facets(poly,w,folds,hip):
    parts=[]
    if isinstance(folds[0],str):
        a,b,run=folds[1:]
        pitchL=(b-a)/run
        pitchR=(b-a)/(w-run)
        planes=[[pitchL,0,a],[-pitchR,0,a+w*pitchR]]
        if hip:planes.append([0,(b-a)/hip,a])
        for eq in planes:
            g=pieces(poly,[np.subtract(eq,j) for j in planes if j!=eq])
            if not g.is_empty:parts.append((g,eq))
    else:
        for i,((p,h),(q,k)) in enumerate(zip(folds,folds[1:])):
            m=(k-h)/(q-p)
            g=poly.intersection(box(-130,p if i else -130,130,q if i<len(folds)-2 else 130))
            planes=[[0,m,h-m*p]]
            if hip:
                left,right=hip
                slope=(max(r[1] for r in folds)-folds[0][1])
                if left:planes.append([slope/left,0,folds[0][1]])
                if right:planes.append([-slope/right,0,folds[0][1]+w*slope/right])
            for eq in planes:
                part=pieces(g,[np.subtract(eq,j) for j in planes if j!=eq])
                if not part.is_empty and part.area>.00001:parts.append((part,eq))
    return parts

def mesh(poly,parts):
    tris=[];joints={};seams=[];outline=[]
    assert abs(sum(g.area for g,t in parts)-poly.area)<.002
    for i,(piece,plane) in enumerate(parts):
        def height(a,b):return plane[0]*a+plane[1]*b+plane[2]
        for tri in shp.get_parts(shp.constrained_delaunay_triangles(piece)):
            if tri.area<.000005:continue
            pts=np.asarray(shp.orient_polygons(tri).exterior.coords)[:-1]
            tris.append([point([*p,height(*p)]) for p in pts])
        for g in shp.get_parts(piece):
            if g.area<.00001:continue
            rim=np.asarray(g.exterior.coords)
            for u,v in zip(rim,rim[1:]):
                if math.dist(u,v)<.002:continue
                a=point([*u,height(*u)]);b=point([*v,height(*v)])
                key=tuple(sorted([tuple(np.round(t,4)) for t in (u,v)]))
                if key in joints:
                    if math.dist(u,v)>.18:seams.append([a,b])
                joints[key]=[a,b]
    # Cut the party and garden walls where the roof really changes slope.
    rim=np.asarray(poly.exterior.coords)
    for a,b in zip(rim,rim[1:]):
        l=math.dist(a,b)
        direction=(b-a)/l
        breaks=[0.,l]
        for row in joints.values():
            for x,y,z in row:
                d=np.array([x,y])-a
                if abs(d[0]*direction[1]-d[1]*direction[0])<.0008:
                    t=d@direction
                    if .002<t<l-.002:breaks.append(t)
        path=[]
        for t in sorted(set(breaks)):
            u=a+direction*t
            if path and math.dist(u,path[-1][:2])<.001:continue
            _,plane=min(parts,key=lambda row:row[0].distance(Point(u)))
            z=np.dot(plane,[*u,1])
            path.append(point([*u,z]))
        outline.append(path)
    return dict(triangles=tris,seams=seams,walls=outline)

@lru_cache
def roof_data():
    rows=json.loads((WORK/'roofs.json').read_bytes())
    return rows if isinstance(rows,dict) else {row['id']:row for row in rows}

def survey(source,n,datum,spec):
    edge,offset,folds,*params=spec
    opt=params[0] if params else {}
    row=source['batiment.'+str(n)]
    poly=shp.orient_polygons(Polygon(row['pts'],row['holes']).simplify(.12))
    assert not poly.interiors
    shell,o,axes,w=side(poly,edge,offset,opt)
    if isinstance(folds,dict):
        from terrace_roofs import compound
        rear=(opt['rear'],roof_data()[row['id']],o,axes,datum) if 'rear' in opt else None
        result=compound(shell,w,folds['sections'],rear)
    else:
        parts=facets(shell,w,folds,opt.get('hip'))
        result=mesh(shell,parts)
    result.update(origin=point([*o,datum]),width=round(float(w),6),
                  rotation=round(math.degrees(math.atan2(-axes[0][1],axes[0][0])),7),
                  ring=point(np.asarray(shell.exterior.coords)[:-1]))
    return result

def capture(data,name,datum,specs):
    result={str(k):survey(data,k,datum,v) for k,v in specs.items()}
    dst=ROOT/'blender_src'/('releve_'+name+'.json')
    dst.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print(name,len(result),'parcelles')
    for n,r in result.items():
        w=r['width'];corners=r['ring']
        print(n,round(w,2),np.round(corners[2:],1).ravel(),np.round(np.array(r['walls'][0])[:,2],2))

def build():
    from releve_boyer import BOYER
    from releve_juillet import JUILLET
    from releve_thiers import THIERS
    rows={b['id']:b for b in json.loads((WORK/'land.json').read_bytes())['buildings']}
    capture(rows,'boyer',45.,BOYER)
    capture(rows,'juillet',41.8,JUILLET)
    capture(rows,'thiers',41.45,THIERS)

if __name__=='__main__':build()
