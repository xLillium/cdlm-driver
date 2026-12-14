"""Espace Jean-Hugues Anglade, place Léon Boyer and rue Rabelais.

Edges follow the calibrated IGN ground return and orthophoto. The cinema's
two stair flights lead onto the raised pavement at v=17.2 m. The three
one-way aisles keep their OSM IDs, entrance, junctions and direction.
"""
from geo import *
import sys
sys.path.append(str(ROOT/'blender_src'))
from boyer_site import F,RANGS,ARBRE,EAST

def outline(vertices):return Polygon([F.p(*p) for p in vertices])
def roadline(vertices):return LineString([F.p(*p) for p in vertices])
def rect(a,b,t,d):return Polygon(F.rect(a,b,t,d))

# Coordinates from the width and intensity breaks. Outside the lot, the
# tie points only change an existing road, never introduce a connection.
NODES={
 469467170:(-25.538,16.743),1949153283:(-19.072,17.549),469467172:(-11.639,22.731),
 9856121355:(.524,22.982),9856121367:(12.833,22.971),469467175:(16.295,22.95),
 1949215507:(-16.963,-6.775),1949215428:(-14.611,-11.008),1949215426:(-10.353,-14.116),
 3204927785:(-5.072,-15.758),1949215430:(15.448,-15.79),
 11360509284:(16.493,14.618),469467192:(16.239,49.521),
 9856121354:(2.129,77.157),9856121366:(1.951,65.595),9856121363:(1.917,50.142),9856121361:(1.915,34.682),
 9856121356:(-22.599,24.487),9856121357:(-23.878,30.816),9856121362:(-23.891,34.682),
 9856121364:(-23.779,50.147),9856121358:(-23.576,62.858),9856121365:(-21.543,65.59),
 9856121359:(-17.246,68.914),9856121360:(-2.297,76.343),9856121353:(11.817,84.112)}
WIDTH={184441416:3.8,1074562934:4.246,1074562935:3.8,1074562936:4.253,
       1074562937:4.195,1074562938:4.112,1074562939:4.331,1474693713:5.86,
       170595015:5.42,109508031:5.097}
SAMPLES={
 (184441416,1949153283):[(-18.117,12.56),(-17.701,6.615),(-17.453,.286)],
 (184441416,1949215507):[(-16.319,-8.697),(-15.666,-9.821)],
 (184441416,1949215428):[(-12.589,-12.792)],
 (184441416,1949215426):[(-8.279,-15.094)],
 (184441416,3204927785):[(-1.65,-15.794),(8.64,-15.702),(12.641,-15.636)],
 (109508031,1949153283):[(-16.983,19.718),(-15.615,21.212),(-13.807,22.284)],
 (1074562935,1949153283):[(-20.548,20.873)],(1074562935,9856121356):[(-23.696,27.788)],
 (1074562935,9856121358):[(-23.008,64.235)],
 (1074562935,9856121359):[(-10.486,72.508)],
 (1074562935,9856121360):[(-.367,76.942)],
 (1074562939,9856121353):[(7.86,82.01),(4.266,79.815)],
 (170595015,469467192):[(16.235,68.788),(16.272,75.436)],
 (1474693713,1949215430):[(15.907,-10.751),(16.308,-3.509)]}

def adjust(data,nodes,shifts,samples,sources):
    if not WIDE:return
    shifts.update({key:F.p(*p) for key,p in NODES.items()})
    sources.update({k:'BD ORTHO / LiDAR HD' for k in WIDTH})
    samples.update({k:[F.p(*p) for p in v] for k,v in SAMPLES.items()})
    for w in data['ways']:
        if w['id'] in WIDTH:w.update(width=WIDTH[w['id']],source='lidar')
    for s in data['controls']:
        if s['id'] not in NODES:continue
        pos=[round(t,3) for t in F.p(*NODES[s['id']])]
        for item in data['signs']:
            if item[:2]==[s['x'],s['z']]:item[:2]=pos
        s['x'],s['z']=pos

# Ground heights relative to 45 NGF. Interpolate between independent
# transverse sections. Remove the kerb height from the pavement controls.
GRADE=np.array([
#   v    -25    -19    -11     -2       7    12.8    16.7    21
 [-16, 1.65, 1.48,  .98,   .682,   .766,  1.09,  1.286,  1.19],
 [-12, 1.45, 1.211, .806,  .617,   .732,   .93,  1.051,   .979],
 [ -8, 1.01,  .885, .607,  .541,   .536,   .68,   .787,   .651],
 [ -4,  .58,  .466, .486,  .423,   .423,   .428,  .557,   .412],
 [  0,  .12,  .106, .284,  .289,   .273,   .209,  .306,   .184],
 [  4, -.18, -.169,-.018,  .097,   .028,  -.043,  .071,  -.148],
 [  8, -.39, -.433,-.246, -.101,  -.223,  -.251, -.178,  -.291],
 [ 12, -.46, -.526,-.37,  -.098,  -.213,  -.446, -.366,  -.448],
 [ 16, -.56, -.594,-.511, -.305,  -.388,  -.635, -.566,  -.659],
 [ 18, -.62, -.653,-.566, -.581,  -.601,  -.69,  -.648,  -.729],
 [ 20, -.659,-.684,-.654, -.648,  -.713,  -.777, -.749,  -.837],
 [ 24, -.82, -.818,-.737, -.697,  -.85,   -.976, -.928, -1.019],
 [ 28, -.997,-.958,-.834, -.786,  -.947, -1.116,-1.135, -1.17],
 [ 32,-1.123,-1.095,-1.034,-.984, -1.123, -1.268,-1.283,-1.392],
 [ 40,-1.315,-1.291,-1.247,-1.201,-1.385, -1.581,-1.608,-1.672],
 [ 48,-1.528,-1.55,-1.502,-1.463, -1.623, -1.848,-1.921,-2.015],
 [ 56,-1.689,-1.741,-1.713,-1.733,-1.939, -2.135,-2.181,-2.312],
 [ 64,-1.846,-1.876,-1.924,-2.049,-2.17,  -2.352,-2.433,-2.57],
 [ 72,-1.884,-1.976,-2.238,-2.366,-2.449, -2.588,-2.617,-2.759],
 [ 80,-2.043,-2.201,-2.487,-2.682,-2.68,  -2.713,-2.749,-2.896]])
def condition(field):
    if not WIDE:return
    from scipy.interpolate import RegularGridInterpolator
    col,row=map(int,np.asarray([142,-297])+MID)
    z,x=np.mgrid[row:row+138,col:col+108]
    ground=field[row:row+138,col:col+108]
    u,v=F.uv(x-MID[0],z-MID[1])
    fit=RegularGridInterpolator((GRADE[:,0],[-25,-19,-11,-2,7,12.8,16.7,21]),GRADE[:,1:],bounds_error=False,fill_value=None)
    w=np.minimum.reduce([u+27.7,23.2-u,v+19.2,84.5-v,(v+88-u*.51)*.65])
    w=np.minimum(w,np.maximum(71.59+.437*(u+17)-v,(u+1)*1.31+2.42))
    w=np.clip(w/3.2,0,1)
    target=45+fit((v,u))
    ground+=(target-ground)*w*w*(3-2*w)

# The two long kerbs are not parallel. The rear lane tapers and turns
# west into a continuous arc. These limits are the measured kerb faces,
# not the (narrower) navigable centreline widths.
CINEMA=outline([(-16.265,14.666),(-15.965,6.463),(-15.561,-.236),
 (-15.117,-5.582),(-14.862,-7.123),(-14.216,-8.686),(-13.321,-10.063),
 (-12.152,-11.288),(-10.705,-12.297),(-8.455,-13.277),(-6.109,-13.922),
 (-3.546,-14.171),(11.797,-14.153),(12.272,-14.015),(12.731,-13.668),
 (13.033,-13.138),(13.265,-12.27),(13.43,15.954),(13.305,16.891),
 (13.016,17.713),(12.565,18.436),(11.834,19.029),(11.02,19.316),
 (10.202,19.453),(-11.47,19.419),(-12.709,19.286),(-13.952,18.814),
 (-14.909,18.098),(-15.643,17.185),(-16.122,16.037)])
PLACE=outline([(-26.02,18.708),(-22.662,18.376),(-21.457,15.816),(-21.26,10.148),
 (-21.283,5.602),(-15.485,5.57),(-6.616,18.93),(13.417,18.674),(13.584,25.137),
 (11.344,25.419),(10.47,25.897),(10.32,26.968),(10.286,74.502),(9.42,75.049),
 (8.873,75.79),(8.277,76.353),(8.343,77.629),(8.781,78.573),(10.337,79.725),
 (14.79,81.934),(15.716,88.578),(10.389,86.224),(-3.248,80.045),(-13.545,75.08),
 (-22.501,70.402),(-24.186,69.184),(-25.003,67.821),(-25.633,65.942),(-26.276,28.164),
 (-26.226,26.191),(-25.41,21.165)])
BAY_FACES=shp.union_all([rect(a,b,t,d) for a,b,t,d,_ in RANGS]+[rect(*EAST,ARBRE[0][0],ARBRE[-1][1])])
# Continuous return around the parking and pedestrian side of the school route.
VOIRIE=outline([(-28.36,13.835),(-21.344,13.49),(-21.282,1.391),(-20.953,-1.23),(-20.025,-2.14),
 (-18.915,-7.782),(-18.377,-9.613),(-17.011,-11.997),(-14.552,-14.317),
 (-10.907,-16.282),(-7.496,-17.214),(-4.937,-17.549),(14.205,-17.545),
 (14.702,-20.71),(17.388,-20.734),(18.839,-13.447),(19.516,-5.438),(19.753,8.542),
 (20.788,11.02),(20.829,17.677),(19.678,19.446),(19.708,25.72),(21.304,27.775),
 (21.302,72.076),(20.433,77.34),(19.96,82.07),(19.429,87.183),(19.144,93.648),(13.737,93.638),(13.762,87.104),
 (13.257,80.985),(13.398,72.084),(13.325,26.943),(13.04,26.04),(12.474,25.509),
 (11.34,25.257),(-22.215,24.803),(-22.535,20.082),(-28.389,19.419)])
CADRE=outline([(-28.483,8.286),(-23.543,7.605),(-21.108,-10.215),(-13.504,-17.847),
 (-5.172,-19.768),(19.563,-20.192),(22.783,8.008),(22.713,85.183),(15.398,90.637),
 (3.667,84.974),(-25.565,71.104),(-28.346,47.525)])
BORDURE=outline([(10.307,26.81),(13.307,26.807),(13.656,79.446),(9.57,79.337),
                  (8.57,78.343),(8.212,77.131),(8.752,75.527),(10.264,74.454)])
ENTREE=rect(-2.187,2.382,18.9,27.661)
EST=rect(19.185,21.278,28.15,71.166)
REPRISE=shp.union_all([PLACE,VOIRIE,rect(-26.468,9.663,22.643,65.759)]).intersection(CADRE)
SURROUND=shp.union_all([CADRE,PLACE,CINEMA])
BOUNDARIES=shp.union_all([PLACE.boundary,BAY_FACES.boundary,BORDURE.boundary,ENTREE.boundary])
def geometry(road,walk,path,parking):
    if not WIDE:return road,walk,path,parking
    # Inset gravel lanes have a continuous surface up to the stall line.
    # No invisible kerb runs across the entrance from Rue Descartes.
    border=shp.union_all([CINEMA,BORDURE]).intersection(CADRE)
    li=REPRISE.difference(border)
    bay=BAY_FACES.union(EST).union(rect(-21.27,-19.623,1.661,7.248)).intersection(li)
    road=road.difference(CADRE).union(li.difference(bay))
    parking=parking.difference(CADRE).union(bay).difference(road)
    walk=walk.difference(CADRE).union(CADRE.difference(li)).union(border).difference(road).difference(parking)
    path=path.difference(CADRE).difference(road).difference(walk).difference(parking)
    return road,walk,path,parking

def finish(pack,mat,v,ii,xy,col):
    # Reuse the game's PBR finishes. The contact mesh and GPS retain the
    # true roadway or parking class. Rotate the sett courses into the square.
    tri=ii.reshape(-1,3)
    centres=xy[tri].mean(axis=1)
    x,z=centres.T
    chosen=shp.contains_xy(SURROUND,x,z)
    if not chosen.any():return ii
    for area,surface,scale,colour in (
          [(ENTREE,'cobbles',2.92,[.792,.749,.654]),(PLACE,'repair',4.01,[.629,.492,.373])] if mat=='road' else
          [(BAY_FACES,'road',4.7,[1.,1.,1.])] if mat=='parking' else
          [(BORDURE,'cobbles',2.191,[.634,.559,.464]),(CINEMA,'repair',3.65,[.716,.609,.481]),
           (CADRE,'sidewalk',3.033,[.891,.797,.682])]):
        use=chosen&shp.contains_xy(area,x,z)
        if not use.any():continue
        k,j=np.unique(tri[use],return_inverse=True)
        uv=np.column_stack(F.uv(*xy[k].T))/scale
        pack.add(mat,v[k],j,uv,col[k]*colour)
        pack.headers[-1]['finish']=surface
        chosen[use]=False
    keep=~shp.contains_xy(SURROUND,x,z)|chosen
    return tri[keep]

def paint(patch,bar,stone,white,faded):
    from meshpack import tint
    # Pale stone edges, blue zones and inset paver divisions are deliberately
    # separate from the white paint of the zebra on Rue Rabelais.
    if not WIDE:return
    def inlay(coords,w=.129,c=(192,169,135)):
        patch(roadline(coords).buffer(w*.5,cap_style='flat',join_style='mitre'),tint(c),target=stone)
    for a,b,t,d,line in RANGS:
        inlay([(a,t),(b,t),(b,d),(a,d),(a,t)],.123)
        for u in np.linspace(a,b,len(line)+1)[1:-1]:
            inlay([(u,t+.061),(u,d-.061)],.116)
    a,b=EAST
    t,d=ARBRE[0][0],ARBRE[-1][1]
    inlay([(a,t),(b,t),(b,d),(a,d),(a,t)],.139)
    for l,r,kinds in ARBRE:
        for i,k in enumerate(kinds):
            y=l+(r-l)*i/len(kinds)
            inlay([(a+.089,y),(b-.089,y)],.116)
    blue=tint([89,139,177])
    for l,r,kinds in ARBRE[::4]:
        # Blue ground field with a wheelchair symbol, so there is only
        # one decal layer at each point even with logarithmic depth.
        mid=(l+r)/2
        def p(x,y):return F.p(6.833+y,mid-x)
        panel=rect(5.735,7.931,mid-1.024,mid+1.024)
        rim=np.linspace(1.71,6.11,25)
        logo=shp.union_all([Point(*p(-.138,.704)).buffer(.121),
            LineString([p(-.069+.46*np.cos(t),-.201+.46*np.sin(t)) for t in rim]).buffer(.057),
            LineString([p(-.129,.532),p(-.012,-.131),p(.404,-.131),p(.612,-.557),p(.772,-.481)]).buffer(.067),
            LineString([p(-.095,.182),p(.316,.182)]).buffer(.061)])
        patch(panel.difference(logo),blue*.804)
        patch(logo,white*.839)
        points=[F.p(u,v) for u,v in [(b,l+.24),(a+.198,l+.24),(a+.198,r-.24),(b,r-.24)]]
        bar(points,.113,blue)
    bar([F.p(a-.027,t),F.p(a-.027,d)],.091,blue)
    for v in (26.77,47.527,62.852):
        bar([F.p(-21.476,v),F.p(-1.585,v)],.063,blue)
    # Interurban coach stopping bay. The zigzag shares the road grade.
    yellow=tint([227,192,103])
    bar([F.p(13.594 if i%2 else 15.794,55.802+1.452*i) for i in range(10)],.117,yellow)
    for v in (55.802,68.87):bar([F.p(13.589,v),F.p(15.756,v)],.1,yellow)
    # The crossing opposite the entrance is a broad strip of pavers.
    for u in (-2.093,2.308):inlay([(u,19.41),(u,26.731)],.143,(153,128,107))
    for v in (19.69,26.484):
        inlay([(-13.31,v),(-2.225,v)],.139)
        inlay([(2.461,v),(11.366,v)],.139)
    for u in np.arange(13.875,20.788,.981):
        patch(rect(u-.241,u+.241,12.598,15.787),white*.944)
    for u,v,angle in [(1.911,72.889,0),(-12.09,49.975,math.pi/2),(-9.618,34.614,math.pi/2),(-23.91,42.1,math.pi)]:
        corners=[(-.058,1.215),(-.058,-.384),(-.33,-.286),(0,-1.23),(.33,-.286),(.058,-.384),(.058,1.215)]
        ca,sa=math.cos(angle),math.sin(angle)
        patch(outline([(u+x*ca+y*sa,v-x*sa+y*ca) for x,y in corners]),faded*.905)
