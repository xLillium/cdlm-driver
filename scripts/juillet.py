"""Reconcile both forecourts and the diagonal parking with the OSM road graph.

The public tunnel through the north-west wing keeps its surveyed centre.
A paved pedestrian spine links the school, monument, bandstand and mairie.
"""
from geo import *
import sys
sys.path.append(str(ROOT/'blender_src'))
from juillet_site import J,STANDS,cote

def rect(x0,x1,y0,y1):return Polygon(J.rect(x0,x1,y0,y1))
def poly(points):return Polygon([J.p(*p) for p in points])
def draw(points):return LineString([J.p(*p) for p in points])

def bay(i,t):
    a,b,v,d,w,row=STANDS[i]
    x=a+(b-a)*t/len(row)
    return [(x+q,cote(v,x)+h) for q,h in [(-w/2,-d/2),(w/2,d/2)]]

PARKING=shp.union_all([poly([*bay(i,0),*bay(i,len(row[-1]))[::-1]]) for i,row in enumerate(STANDS)])
COUR=poly([(-81.908,-12.728),(-37.97,-13.303),(-12.62,-13.662),(3.511,-13.871),
  (5.763,-11.238),(7.262,-9.173),(8.542,-6.49),(8.965,-3.596),(8.604,.638),
  (7.619,3.319),(5.807,5.389),(3.015,6.789),(.726,7.043),(-12.,7.498),
  (-79.45,8.874),(-81.739,8.066)])
JARDIN=poly([(-102.613,32.797),(-102.367,27.238),(-94.272,24.665),(-90.902,21.477),
   (-87.944,18.034),(-84.852,16.344),(-80.186,15.389),(-76.848,15.785),
   (-76.132,17.093),(-75.986,26.102),(-76.373,30.191),(-76.938,31.54)])
PALIER=poly([(-105.332,24.453),(-100.934,24.409),(-97.636,22.54),(-94.153,18.624),
             (-92.128,20.689),(-94.979,23.537),(-95.558,25.942),(-103.076,27.611)])
COURS=poly([(-71.141,16.404),(-69.446,15.55),(-22.731,14.822),
 (-17.911,14.784),(-16.914,15.152),(-16.254,16.361),(-16.248,18.194),
 (-17.31,21.503),(-18.929,23.063),(-21.768,24.922),(-69.735,25.859),
 (-71.245,25.165),(-71.709,23.779)])
# Pavement towards the restaurant, and a single protected edge on the
# one-way service lane behind the parking island.
RESTO=poly([(-12.137,15.891),(-11.078,14.746),(7.614,14.349),(1.918,33.261),(-11.43,32.516),
             (-18.663,30.952),(-19.691,29.383),(-16.278,26.445),(-13.713,23.003),
             (-12.385,19.442)])
SUD=poly([(-71.259,30.341),(-18.312,29.782),(-13.353,28.996),(-13.973,32.797),(-71.266,32.789)])
VOIE=poly([(-81.812,8.117),(-64.983,8.779),(-11.639,7.519),(4.014,6.949),
  (6.399,5.161),(7.972,3.181),(9.856,-1.617),(12.189,-.552),(15.995,4.511),
  (15.167,9.811),(12.899,13.441),(10.457,16.042),(5.073,15.012),(-72.239,15.97),(-81.773,15.745)])
SURROUND=shp.union_all([COUR,JARDIN,COURS,RESTO,SUD,VOIE,PALIER])
PAVES=poly([(-101.854,25.976),(-97.052,25.884),(-94.336,28.746),(-90.251,29.889),
  (-90.045,32.491),(-94.703,32.79),(-96.901,29.203),(-101.864,28.476)])
STRIP=poly([(-84.516,18.006),(-74.828,12.489),(-72.218,15.879),(-79.211,20.208),
            (-80.371,23.899),(-81.306,31.688),(-86.969,31.989),(-86.742,25.161)])
JOIN=shp.union_all([STRIP,PALIER,PAVES])
PROTECT=shp.union_all([COUR,COURS,JARDIN,RESTO,SUD])
BOUNDARIES=shp.union_all([g.boundary for g in [COUR,JARDIN,COURS,RESTO,JOIN]])
def geometry(road,walk,path,parking):
    if not WIDE:return road,walk,path,parking
    # Only widen the existing pavement and retain the opening between the
    # buildings. Oblique parking is level with the main carriageway.
    road=road.union(VOIE).difference(PROTECT).difference(PARKING)
    parking=parking.difference(SURROUND).union(PARKING)
    walk=walk.union(PROTECT).difference(road).difference(parking)
    path=path.difference(SURROUND).difference(walk)
    return road,walk,path,parking

def finish(pack,mat,v,ii,xy,col):
    tri=ii.reshape(-1,3)
    x,z=xy[tri].mean(axis=1).T
    chosen=shp.contains_xy(SURROUND,x,z)
    if not chosen.any():return ii
    for area,surface,scale,colour in (
            [(JOIN,'cobbles',3.229,[.972,.926,.878])] if mat in ('road','cobbles') else
            [(PARKING,'road',4.73,[.989,.986,.989])] if mat=='parking' else
            [(JOIN,'cobbles',2.921,[.958,.904,.814]),(JARDIN,'cobbles',2.743,[.917,.855,.739]),
             (COUR,'repair',3.632,[.764,.635,.503]),(COURS,'repair',3.588,[.757,.629,.49]),
             (RESTO,'repair',3.615,[.791,.686,.565])]):
        use=chosen&shp.contains_xy(area,x,z)
        if not use.any():continue
        k,j=np.unique(tri[use],return_inverse=True)
        uv=np.column_stack(J.uv(*xy[k].T))/scale
        pack.add(mat,v[k],j,uv,col[k]*colour)
        pack.headers[-1]['finish']=surface
        chosen[use]=False
    return tri[~shp.contains_xy(SURROUND,x,z)|chosen]

def paint(patch,bar,stone,white,faded):
    if not WIDE:return
    from meshpack import tint
    blue=tint([100,155,194])
    for i,(*_,row) in enumerate(STANDS):
        for j in range(len(row)+1):
            a,b=bay(i,j)
            bar([J.p(*a),J.p(*b)],.081,blue)
    for u in np.arange(-8.989,-5.69,.872):
        patch(poly([(u-.248,8.136),(u+.248,8.136),(u+.26,14.154),(u-.241,14.154)]),white*.889)
    for t in (8.02,14.267):bar([J.p(-9.382,t),J.p(-5.754,t)],.071,faded)
    for s in (-1,1):
        for d in (.692,1.533,2.374):
            u,v=-51.493-s*1.358,12.015+s*d
            patch(poly([(u,v-.286),(u-.932*s,v),(u,v+.286)]),faded)

# The LiDAR sees empty space below the westmost dormer, between the
# 3.06 m lintel and the ground. Keep the mapped building_passage and join
# its existing nodes to the two returns. Residual to OSM is under 3.8 m.
PASSAGE={14054829700:(-86.492,4.81),1256401520:(-87.19,-3.501),
         1826014945:(-87.642,-8.332),3615044178:(-87.814,-12.411),
         3615044180:(-87.589,-21.219),3689275807:(-86.185,-36.116)}
def adjust(data,nodes,shifts,samples,sources):
    if not WIDE:return
    # The return runs parallel to the parking island. The end of the
    # mapped straight was 1.24 m too far south, against the front steps.
    shifts.update({1826041366:J.p(-25.57,27.353),14054856906:J.p(-20.218,26.497)})
    shifts.update({n:J.p(*p) for n,p in PASSAGE.items()})
    for s in data['controls']:
        if s['id'] not in PASSAGE:continue
        pos=[round(t,3) for t in J.p(*PASSAGE[s['id']])]
        for item in data['signs']:
            if item[:2]==[s['x'],s['z']]:item[:2]=pos
        s['x'],s['z']=pos
    for way in data['ways']:
        width={171599806:4.208,356023236:3.214,356023244:3.119,171603659:3.68}.get(way['id'])
        if width:
            way.update(width=width,source='lidar')
            sources[way['id']]='BD ORTHO / LiDAR HD'
    samples[171599806,1256401550]=[J.p(-85.354,10.321),J.p(-86.128,7.931)]
    samples[356023244,3615044180]=[J.p(-87.302,-25.934),J.p(-86.508,-30.651)]
