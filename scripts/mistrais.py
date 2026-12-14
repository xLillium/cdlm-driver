"""Frontage of the collège and COSEC on Avenue des Mistrais.

Local axes are those used in landmarks_school_site.A. X follows the principal
front towards Clos Christophe. Positive Y points across the road to the gym.
Control is from IGN LiDAR HD ground heights and return intensity, BD ORTHO,
and parcel edges. Line widths, wear, stop clearances and limits under tree
cover are interpreted. No extra link is inserted in the OSM road graph.
"""
from geo import *
import sys
sys.path.append(str(ROOT/'blender_src'))
from landmarks_school_site import A

AVENUE=403144751
# Positive local Y is north, while Z in game is south.
def point(x,y):
    a,b=A.xy(x,y)
    return a,-b
def local(p):
    p=np.asarray(p)
    return (p[:,:2]-[A.x,-A.y])@np.array([[A.c,-A.s],[-A.s,-A.c]])
def area(pts):return Polygon([point(*p) for p in pts])
def path(pts):return LineString([point(*p) for p in pts])
def lot(x0,y0,x1,y1):return area([(x0,y0),(x1,y0),(x1,y1),(x0,y1)])

# Keep the approach nodes at their original intersections.
CONTROL={
  1033792874:(59.07,19.36),4055238892:(18.954,16.585),
  896233644:(-33.316,15.857),5337233465:(-49.347,15.369),
  1033832177:(-65.466,14.971)}
CROSS={5337233465:(-49.347,15.369,4.676,.0356),4055238892:(18.954,16.585,5.971,.0123)}
SUPPORT={
  4055238895:[(69.23,21.146),(63.874,20.073)],
  1033792874:[(54.146,18.632),(46.149,18.028),(35.473,17.177),(28.552,16.823)],
  4055238892:[(11.423,16.481),(.576,16.399),(-13.366,16.233),(-24.591,16.089)]}

def adjust(data,nodes,shifts,samples,sources):
    if not WIDE or 4055238892 not in nodes:return
    sources[AVENUE]='BD ORTHO / LiDAR HD · avenue des Mistrais'
    shifts.update({n:point(*p) for n,p in CONTROL.items()})
    samples.update({(AVENUE,n):[point(*v) for v in rows] for n,rows in SUPPORT.items()})
    for control in data['controls']:
        if control['id'] in CROSS:
            control['x'],control['z']=np.round(shifts[control['id']],3).tolist()
    for w in data['ways']:
        if w['id']==AVENUE:w.update(width=6.74,source='lidar')

# Median of classified pavement returns in 0.9 m cross strips. Heights in
# centimetres relative to 87 m. The abscissae are 5 m apart. The pedestrian
# platforms are measured separately from the gradual fall towards Racan.
STATIONS=np.arange(-69,72,5)
CENTRE=[14.81,14.94,15.07,15.20,15.36,15.54,15.72,15.86,15.98,16.11,16.19,16.24,16.3,16.36,16.41,
        16.46,16.49,16.52,16.57,16.67,16.77,17.15,17.59,18.04,18.48,19.02,19.92,20.83,21.74]
TOP=[-144,-133,-123,-111,-102,-85,-76,-72,-65,-56,-48,-43,-37,-30,-25,-22,-16,-15,-13,-8,-8,-4,-4,-4,-5,-4,-4,-4,-5]
SOUTH=[-130,-115,-102,-88,-73,-61,-52,-45,-43,-36,-29,-22,-16,-8,-4,1,5,11,9,16,19,20,19,26,15,38,36,29,25]
NORTH=[-127,-134,-122,-105,-94,-83,-75,-66,-58,-50,-43,-36,-34,-27,-20,-13,-8,-6,-9,0,1,2,4,1,1,-1,-2,-11,-7]

def condition(field):
    """Preserve the visible crossfall from the school gate to the carriageway.
    The driving graph will be sampled back from this same surface in network.
    """
    if not WIDE:return
    x0,z0=map(int,np.asarray([54,-842])+MID)
    z,x=np.mgrid[z0:z0+163,x0:x0+184]
    u,v=local(np.c_[x.ravel()-MID[0],z.ravel()-MID[1]]).T
    lateral=v-np.interp(u,STATIONS,CENTRE)
    rise=np.interp(u,STATIONS,TOP)
    shoulder=rise-np.where(lateral<0,5.5,3.55)
    crown=np.minimum(1,np.abs(lateral)/3.18)
    profile=rise*(1-crown)+shoulder*crown
    delta=np.where(lateral<0,-lateral-3.18,lateral-3.18)
    length=np.maximum(.6,np.where(lateral<0,v-lateral-3.18-7.,24.-(v-lateral+3.18)))
    w=np.clip(delta/length,0,1.42)
    outer=np.where(lateral<0,np.interp(u,STATIONS,SOUTH),np.interp(u,STATIONS,NORTH))
    h=87+(profile*(1-w)+outer*w)*.01
    for cx,cy,width,theta in CROSS.values():
        u0=u-cx+(v-cy)*theta
        h+=.071*np.clip((width*.5+1.262-abs(u0))/1.246,0,1)*np.clip(4.09-abs(lateral),0,1)
    f=np.clip(np.minimum((u+73)/10,(69-u)/14),0,1)*np.clip(np.minimum((v-4.763)/2.158,(27-v)/2.386),0,1)
    g=field[z0:z0+163,x0:x0+184]
    g+=((h-g.ravel())*f).reshape(g.shape)

# The traffic lanes are continuous at the entrance and exit of both bus
# bays. Only the thin upstand between the bay and running lane is raised.
COLLEGE=[(-61.207,7.143),(-57.75,6.724),(-25.73,6.69),(17.431,6.863),
         (31.46,6.974),(31.443,13.268),(26.767,15.74),(-63.463,14.881),(-67.985,12.741)]
SPORT=[(-67.873,17.221),(18.112,17.611),(25.861,18.78),(24.395,20.56),
       (22.268,20.777),(21.54,21.04),(20.595,21.877),(20.391,22.443),(20.525,23.017),
       (16.553,24.872),(-15.251,24.723),(-35.42,24.124),(-55.167,26.35),(-64.983,30.791)]
DIVIDERS=[
 [(-43.764,12.21),(-29.302,12.503),(-13.502,12.781),(11.271,13.009)],
 [(-45.15,18.979),(-34.628,19.398),(-9.577,19.872),(12.339,19.984)]]
SQUARE=[(-67.491,5.703),(-40.003,5.315),(-15.504,5.549),(17.928,5.514),(44.62,5.693),
        (50.627,6.231),(60.216,7.658),(71.522,10.447),(77.126,12.577),
        (75.461,22.083),(-67.594,13.39)]
NORTH_SIDE=[(-62.491,18.877),(21.613,18.564),(29.234,19.792),(47.53,21.633),
            (63.374,23.374),(72.262,25.721),(72.071,29.338),(53.748,27.775),(27.329,26.925),
            (-8.654,26.714),(-33.853,26.849),(-42.11,27.887),(-57.613,29.632),(-62.127,31.247)]
BAYS=[
 [(28.242,7.122),(44.583,7.314),(44.504,15.722),(31.468,15.689),(28.311,13.231)],
 [(44.03,7.104),(50.234,7.335),(50.158,15.64),(44.254,15.212)],
 [(50.105,7.194),(65.713,9.713),(74.146,12.419),(73.548,19.913),(50.178,16.413)],
 [(23.914,18.841),(44.516,18.976),(68.74,21.163),(67.983,27.232),(60.782,26.924),
  (44.638,26.217),(25.172,25.39),(24.198,24.717),(23.862,23.048)]]
ACCESS=[
 [(45.013,5.82),(49.802,6.054),(49.103,9.732),(44.08,9.543)],
 [(16.686,23.725),(20.528,22.824),(23.547,26.235),(24.037,29.266),(18.57,29.164)],
 [(17.473,29.074),(19.502,28.596),(19.761,29.742),(17.542,29.972)]]
def geometry(road,walk,pathway,parking):
    if not WIDE:return road,walk,pathway,parking
    # Publicly accessible forecourt asphalt, never a shortcut for the router.
    strip=shp.union_all([area(COLLEGE),area(SPORT),*(area(k) for k in BAYS+ACCESS[:2])])
    foot=shp.union_all([area(SQUARE),area(NORTH_SIDE)])
    strip=strip.buffer(-.271,quad_segs=4).buffer(.271,quad_segs=4)
    parking=parking.union(strip).difference(road)
    walk=walk.union(foot).difference(strip).difference(road)
    # Two step-up long kerbs, never painted as a second through lane.
    lips=shp.union_all([path(seq).buffer(.151,quad_segs=3) for seq in DIVIDERS])
    walk=walk.union(lips)
    road=road.difference(lips)
    parking=parking.difference(walk)
    path_clear=pathway.difference(foot).difference(strip)
    return road,walk,path_clear,parking
def apron(p):
    """Distinguish the old exposed aggregate from dark, repaired bitumen."""
    u,v=local(p).T
    return (u>-63.1)&(u<72)&(v>5.868)&(v<27.151)

def heights(points,results):
    if not WIDE:return
    use=(points[:,0]>62)&(points[:,0]<223)&(points[:,1]<-719)&(points[:,1]>-850)
    if not np.any(use):return
    u,v=local(points[use]).T
    south=abs(v-np.interp(u,[-44,-29,-13,11],[12.21,12.503,12.781,13.009]))
    north=abs(v-np.interp(u,[-45,-34,-9.6,12.34],[18.979,19.398,19.872,19.984]))
    target=np.minimum(south,north)
    small=np.where((u>-46.35)&(u<13.66)&(target<.58),.068,.108)
    results[use]=np.minimum(results[use],small)

def paint(patch,stripe,white,faded,yellow):
    if not WIDE:return
    def mark(coords,thick=.104,ink=faded):
        stripe([point(*p) for p in coords],thick,ink)
    def fill(local_ring,ink):
        patch(area(local_ring),ink)
    # Five paint bars on each raised platform. The visible lengths differ by
    # more than a metre in the ground-class intensity image. Small white teeth
    # indicate each approach ramp.
    for i,(cx,cy,width,theta) in enumerate(CROSS.values()):
        c,s=math.cos(theta),math.sin(theta)
        def loc(u,v):return cx+u*c-v*s,cy+u*s+v*c
        gaps=1.307 if i else 1.335
        for k in range(-2,3):
            y=k*gaps
            fill([loc(x,y+z) for x,z in [(-width/2,-.252),(width/2,-.252),(width/2,.252),(-width/2,.252)]],white*.856)
        for side in (-1,1):
            for j in range(3):
                y=side*(.483+j*.983)
                a=side*(width*.5+.068)
                fill([loc(a,y-.231),loc(a+side*.799,y),loc(a,y+.231)],faded)
    # Separate painted zigzags in the two bus bays, with discontinuities at
    # the pedestrian link opposite the school entrance.
    for left,right,lo,hi,loops,dy in [(-56.035,1.165,7.095,10.197,9,.311),
                                     (-52.732,13.871,21.632,24.191,10,.453)]:
        def slope(u):return dy*(u-left)/(right-left)
        for j in range(loops):
            u,v=np.linspace(left,right,loops+1)[j:j+2]
            t=(u+v)*.5
            edge=lo if lo<12 else hi
            inner=hi if lo<12 else lo
            mark([(u+.108,edge+slope(u)),(t,inner+slope(t)),(v-.079,edge+slope(v))],
                 .106,yellow*.84)
    mark([(-56.046,9.247),(-43.337,9.827),(-24.935,10.234),(.668,10.537),(12.614,12.284)],.096)
    mark([(-53.11,20.177),(-31.93,20.81),(-9.784,21.196),(14.472,21.377),(22.014,19.973)],.103,faded*.858)
    # Pale green limits of the reserved drop-off and taxi queue.
    tint_green=white*np.array([.493,.807,.61])
    mark([(-23.56,9.526),(-6.147,9.509),(16.093,9.534),(18.273,6.968)],.093,tint_green)
    mark([(15.941,9.543),(21.136,9.577),(24.305,6.887)],.094,tint_green)
    for x in (2.736,9.37,26.345):
        mark([(x,9.531),(x+1.451,7.011)],.089,tint_green)
    # A tapered white entry line beside the metal sliding gate.
    mark([(-4.975,10.416),(4.62,10.52),(12.263,10.8),(19.396,12.006),(22.05,12.947)],.083,faded*.805)
    # Reflectance of the old perpendicular bays east of the raised crossing.
    for u in np.arange(30.737,43.91,2.573):
        mark([(u,7.791),(u-.103,12.439+.063*(u-31))],.067,faded*.716)
    for u in np.arange(50.878,70.981,2.62):
        v=.139*(u-51.2)+8.463
        mark([(u,v),(u-1.11,v+4.32)],.076,faded*.624)
    for u in np.arange(26.931,44.175,2.536):
        v=.05*(u-27)+20.647
        mark([(u,v),(u-.22,v+4.411)],.068,faded*.597)
    for u in np.arange(44.683,66.971,2.536):
        v=.106*(u-46)+21.813
        mark([(u,v),(u-.49,v+4.371)],.072,faded*.761)
