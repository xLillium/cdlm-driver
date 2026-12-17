"""Waterline of the Plan d’eau (BD TOPO surface_hydrographique.538746).

A DTM interpolates through water where the laser returns are missing.
Some of those triangles pierce the lake. Fit the *bed* to the existing
survey polygon and level. The plan view, water mesh, road graph, heights
of hard surfaces and coarse hydrology mask all stay unchanged.
"""
from geo import Polygon, Point, LineString, shp, np, ROOT
import sys
import triangle as tr
sys.path.append(str(ROOT/'blender_src'))
from residence_site import Grid

POOL=Grid(892.9,-526.405,30.85)
PARK=Grid(992.95,-514,-60.9)


class Lake:
    def __init__(self,data,groups):
        target=Point(800,-400)
        for w in data['waters']:
            lake=Polygon(w['outer'],w['inner'])
            if lake.contains(target):break
        else:raise ValueError('Missing Plan d’eau')
        assert 36700<lake.area<36900 and w['slope']==0
        self.level=w['h']
        # The pool deck and the path at the toe are 2.4 m apart in
        # height. Break the smoothed DTM at the measured retaining wall.
        self.wall=LineString([POOL.p(x,v) for x,v in [(-33.05,29.72),(.72,29.72),
                                                       (.72,24.57),(39.2,24.57)]])
        self.area=lake.union(self.wall).envelope.buffer(2)
        hard=shp.union_all([g.intersection(self.area) for g in groups])
        # Preserve the path around the lake, including its narrow overlap
        # with the water polygon near the pool. Leave a dry shoulder there.
        self.bed=lake.difference(hard.buffer(.46,quad_segs=3))
        self.rails=[shp.set_precision(self.bed.buffer(d,quad_segs=3),.02).boundary
                    for d in (0,-.64,-2.36)]
        self.rails.append(self.wall)

    def refine(self,tile,p,idx,category):
        # A new point in the sector-wide Delaunay can flip diagonals on
        # unrelated roads. Replace only soil triangles touching the lake.
        area=self.bed.buffer(.17).union(self.wall.buffer(.35))
        patch=(category==0)&shp.intersects(area,shp.polygons(p[idx]))
        if not patch.any():return p,idx,category
        region=shp.coverage_union_all(shp.polygons(p[idx[patch]]))
        lines=[region.boundary]
        for g in self.rails:
            lines.append(shp.segmentize(shp.intersection(g,tile,grid_size=.02),2.65))
        # Keep every old boundary vertex and split the two sides of the
        # sector seam at exactly the same centimetre coordinates.
        edges=shp.union_all(lines,grid_size=.01)
        xy,parts=shp.get_coordinates(shp.get_parts(edges),return_index=True)
        link=np.flatnonzero(parts[1:]==parts[:-1])
        old=np.unique(idx[patch])
        v,ind=np.unique(np.rint(np.vstack([xy,p[old]])*100).astype('int32'),axis=0,return_inverse=True)
        seg=np.column_stack([ind[link],ind[link+1]])
        mesh=tr.triangulate({'vertices':v.astype('f8'),'segments':seg},'pQ')
        assert len(mesh['vertices'])==len(v)
        xyz=v*.01
        faces=mesh['triangles'][:,[0,2,1]]
        centres=xyz[faces].mean(axis=1)
        faces=faces[shp.contains_xy(region,*centres.T)]
        remap=np.full(len(v),-1)
        remap[ind[len(xy):]]=old
        add=remap<0
        remap[add]=len(p)+np.arange(add.sum())
        assert abs(shp.area(shp.polygons(xyz[faces])).sum()-region.area)<1.e-5
        return (np.vstack([p,xyz[add]]),np.vstack([idx[~patch],remap[faces]]),
                np.r_[category[~patch],np.zeros(len(faces),dtype=category.dtype)])

    def sculpt(self,xy,elevation):
        west,north,east,south=self.area.bounds
        x,z=xy.T
        k=np.flatnonzero((x>west)&(x<east)&(z>north)&(z<south))
        pts=shp.points(xy[k])
        foot=shp.distance(pts,self.wall)
        # Median ground returns immediately below each basin run from
        # 39.05 to 39.20 m NGF. Stop before the edge of the public path.
        grade=39.12+.043*np.cos(.26*x[k])-.051*foot
        elevation[k]+=np.clip((1.44-foot)/1.20,0,1)*(grade-elevation[k])
        k=k[shp.covers(self.bed.buffer(.018),shp.points(xy[k]))]
        d=shp.distance(shp.points(xy[k]),self.bed.boundary)
        # Keep a little freeboard on the rim. Underwater relief and
        # shoreline irregularities are estimates, not bathymetry.
        ripple=np.sin(x[k]*1.24+z[k]*.39)*np.cos(z[k]*.73-x[k]*.46)
        elevation[k]=self.level+np.interp(d,[0,.64,2.36,5],[.103,-.183,-.47,-.61])+.066*ripple
