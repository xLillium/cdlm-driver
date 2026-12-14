"""Clip several ridge lines to one cadastral building with shared walls."""
import math
import numpy as np
import shapely as shp
from shapely.geometry import Point,box
from bourg_scan import facets, mesh, point, pieces

def profile(g,axis,knots):
    # Slopes along x (gable) or y (ridge parallel to the street).
    result=[]
    for (a,h),(b,k) in zip(knots,knots[1:]):
        assert b>a
        m=(k-h)/(b-a)
        slab=box(a,-150,b,150) if axis==0 else box(-150,a,150,b)
        plane=[0.,0.,h-m*a]
        plane[axis]=m
        for p in shp.get_parts(g.intersection(slab)):
            if p.area>1e-6:result.append((p,plane))
    return result

def transept(g,xknots,yknots):
    """Intersection of two gables. Keep the upper of the paired planes."""
    out=[]
    for p,a in profile(g,0,xknots):
        for r,b in profile(p,1,yknots):
            for eq,other in [(a,b),(b,a)]:
                q=pieces(r,[np.subtract(other,eq)])
                if q.area>.000001:out.append((q,eq))
    return out

def steps(parts):
    # Paired intersections handle multiple short edges meeting a long one.
    out=[]
    for i,(p,a) in enumerate(parts):
        for q,b in parts[:i]:
            if p.distance(q)>.0001:continue
            for line in shp.get_parts(shp.set_precision(p,.00001).boundary.intersection(
                    shp.set_precision(q,.00001).boundary)):
                if line.length<.003:continue
                for m,n in zip(line.coords,list(line.coords)[1:]):
                    if math.dist(m,n)<.002:continue
                    def dz(r):return float(np.subtract(a,b)@[*r,1])
                    if max(abs(dz(m)),abs(dz(n)))<.003:continue
                    t=[m,n]
                    if dz(m)*dz(n)<-.000001:
                        t.insert(1,np.asarray(m)+(np.subtract(n,m))*dz(m)/(dz(m)-dz(n)))
                    for s,e in zip(t,t[1:]):
                        def pair(r):
                            lo,hi=sorted(np.array([a,b])@[*r,1])
                            return point([*r,lo]),point([*r,hi])
                        l,h=pair(s);r,k=pair(e)
                        if math.dist(l,r)<.002:continue
                        if h[2]-l[2]>.001:out.append([l,r,h])
                        if k[2]-r[2]>.001:out.append([h,r,k])
    return out

def survey_back(p,row,o,axes,datum):
    """Reuse the actual LiDAR planes for irregular rear wings."""
    from shapely.geometry import Polygon
    from shapely.affinity import affine_transform
    lo,hi=np.subtract(row['span'],datum)
    left=p
    out=[]
    transform=[*axes[0],*axes[1],*(-axes@o)]
    for face in row['facets']:
        xy=Polygon(face['ring'],face['holes'])
        q=affine_transform(xy,transform)
        if not q.is_valid:q=shp.make_valid(q)
        piece=q.intersection(left)
        if piece.area<.00001:continue
        slope=np.array(face['plane'][:2])
        eq=np.array([*(axes@slope),o@slope+face['plane'][2]-datum])
        # A shallow shed slope can put a theoretical clip boundary
        # kilometres away. Only cut if the surface crosses the plane.
        z=shp.get_coordinates(piece)@eq[:2]+eq[2]
        slope=np.linalg.norm(eq[:2])
        core=piece
        if z.max()<=lo:out.append((core,[0.,0.,lo]))
        elif z.min()>=hi:out.append((core,[0.,0.,hi]))
        else:
            for k,sign in ((lo,1),(hi,-1)):
                if z.min()<k<z.max():
                    clip=sign*(eq-[0,0,k])/slope
                    out.append((pieces(core,[clip]),[0.,0.,k]))
                    core=pieces(core,[-clip])
            out.append((core,eq))
        left=left.difference(q)
        if left.area<.00001:break
    for extra in shp.get_parts(left):
        if extra.area<.00001:continue
        _,eq=min(out,key=lambda v:v[0].distance(extra.representative_point()) if not v[0].is_empty else math.inf)
        out.append((extra,eq))
    return out

def compound(g,w,sections,rear=None):
    parts=[]
    if rear:
        y,row,o,axes,datum=rear
        parts+=survey_back(g.intersection(box(-150,y,150,150)),row,o,axes,datum)
        footprint=g
        g=g.intersection(box(-150,-150,150,y))
    for lo,hi,kind,*spec in sections:
        p=g.intersection(box(lo,-150,hi,150))
        if kind=='cross':
            parts+=transept(p,*spec)
        elif kind=='x':
            parts+=profile(p,0,spec[0])
        else:
            assert kind=='y',kind
            parts+=facets(p,w,spec[0],spec[1] if len(spec)>1 else None)
    if rear:g=footprint
    parts=[(poly,plane) for p,plane in parts for poly in shp.get_parts(p) if poly.area>1e-6]
    data=mesh(g,parts)
    data['steps']=steps(parts)
    # A vertex on an eave discontinuity must have both heights. The
    # midpoint of each small segment disambiguates which roof is above it.
    for i,path in enumerate(data['walls']):
        edge=[]
        for a,b in zip(path,path[1:]):
            middle=Point(np.mean([a[:2],b[:2]],axis=0))
            _,eq=min(parts,key=lambda row:row[0].distance(middle))
            for q in (a,b):
                u=point([*q[:2],np.dot(eq,[*q[:2],1])])
                if not edge or math.dist(u,edge[-1])>.001:edge.append(u)
        data['walls'][i]=edge
    return data
