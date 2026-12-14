"""Two short roof hips visible from Rue Gambetta.

At these two fronts the dominant planes from the sides of each house
extrapolated across a narrow hip and made a false masonry gable. Preserve
each roof survey away from the street edge. Both the façade cuts and
town mesh must use the same local repair. All heights are metres NGF.
"""
import numpy as np
import shapely as shp
from shapely.geometry import Polygon

# Building, measured exterior segment, representative cornice elevation,
# estimated maximum rise and fall into the roof in metres per metre.
# Compare the returns at the actual eave using qa/roof-alignment.py.
HIPS = {
    'batiment.327505': (3,49.15,1.50,.90),
    'batiment.327508': (1,49.19,1.30,.18),
}


def frame(poly, edge):
    a,b = np.array(poly.exterior.coords)[edge:edge+2]
    dx,dz = (b-a)/np.linalg.norm(b-a)
    return a, np.array([-dz,dx])


def _half(plane, origin):
    """Polygon spanning the positive half of an affine height difference."""
    ab=plane[:2]
    n=ab/np.linalg.norm(ab)
    base=origin-n*((origin@ab+plane[2])/np.linalg.norm(ab))
    tangent=np.array([-n[1],n[0]])*128
    return Polygon([base-tangent,base+tangent,base+tangent+n*256,base-tangent+n*256])


def _polygons(geom):
    for g in shp.get_parts(geom):
        if g.geom_type=='Polygon' and g.area>1e-7:
            yield g


def street_hip(row, poly):
    edge,eaves,rise,fall=HIPS[row['id']]
    q,d=frame(poly,edge)
    def plane(m):
        return np.array([m*d[0],m*d[1],eaves-m*(q@d)])
    upper,lower=plane(rise),plane(-fall)
    fragments=[]
    for f in row['facets']:
        p=Polygon(f['ring'],f['holes'])
        k=np.asarray(f['plane'])
        # Only the tips at the street edge can cross these planes. Bounds
        # on rear annexes stay those of the original automatic survey.
        if np.min((shp.get_coordinates(p)-q)@d)>3.2:
            fragments.append((p,k))
            continue
        for equation,replacement in ((k-upper,upper),(lower-k,lower)):
            if p.is_empty:break
            heights=shp.get_coordinates(p)@equation[:2]+equation[2]
            if np.max(heights)<1.e-6:continue
            if np.min(heights)>-1.e-6:
                fragments.append((p,replacement))
                p=Polygon()
                break
            half=_half(equation,q)
            fragments.extend((g,replacement) for g in _polygons(p.intersection(half)))
            p=p.difference(half)
        fragments.extend((g,k) for g in _polygons(p))

    # Insert both sides' breakpoints along a shared edge when one of the
    # measured planes ends in a vertical step. This also keeps flashings
    # continuous on the first slope that reaches the adjacent house.
    borders=shp.union_all([g.boundary for g,k in fragments],grid_size=.000001)
    interiors=shp.polygonize(shp.get_parts(borders))
    facets=[]
    for g in _polygons(interiors):
        test=g.representative_point()
        match=next((k for p,k in fragments if p.covers(test)),None)
        if match is None:continue
        facets.append(dict(plane=match.tolist(),ring=list(g.exterior.coords),
                           holes=[list(h.coords) for h in g.interiors]))
    footprint=shp.union_all([Polygon(f['ring'],f['holes']) for f in facets])
    assert footprint.symmetric_difference(poly).area<.001, row['id']
    return {**row,'facets':facets}


def corrected(row,poly):
    if row and row['id'] in HIPS:
        return street_hip(row,poly)
    return row

# The LiDAR prop classifier also fits dormers to some chimney stacks and
# to the same street openings modelled in Blender. The rear wing of the
# butcher's house retains its separate dormer. Coordinates identify only
# those clusters checked against the panorama, in the local east/south grid.
HAND_FINISHED={
    'batiment.327505': ((61.43,-40.51),),
    'batiment.327512': ((97.85,-44.15),),
    'batiment.327513': ((104.925,-46.785),),
    'batiment.327517': ((122.62,-47.155),),
    'batiment.327523': ((128.835,-48.13),(125.29,-49.51)),
}


def unmodelled(key, props):
    anchors=HAND_FINISHED.get(key)
    if not anchors:return props
    return [p for p in props if not (p[0]=='lucarne' and
        any((p[1]-x)**2+(p[2]-y)**2<.36**2 for x,y in anchors))]
