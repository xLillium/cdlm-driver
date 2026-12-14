"""Place Joseph Martin. IGN cross sections, parking, footways and markings.

The large apron at the Kiosque is paved continuously across the OSM
junction. No new links through the plaza, gardens or railway are added.
"""
from geo import *
import sys
sys.path.append(str(ROOT/'blender_src'))
from martin_site import R,DATUM,RANGS,PARALLELES,OUEST,recul

def rect(x0,x1,y0,y1):return Polygon(R.rect(x0,x1,y0,y1))
def poly(points):return Polygon([R.p(*p) for p in points])

# BD ORTHO and LiDAR station lane midpoints. The two existing service
# ways through the car park form a loop, keeping all its original nodes.
WIDTH={1169365352:5.82,171603657:5.73,1314565706:5.612,109836579:5.616}
NODES={12068702224:(-39.291,-16.962),1256394589:(-26.08,-16.677),
       1826018310:(-17.654,-16.666),1826018331:(3.061,-16.699),1256394584:(10.197,-14.365),
       1949153257:(16.342,-11.598),2317092924:(31.995,-11.419),12068702227:(74.96,-11.631),
       1256394595:(141.413,-12.735),1256394592:(145.001,-17.554),12068702229:(144.939,-28.368),
       12068702228:(74.947,-28.196)}
SAMPLE={
  (171603657,3615050709):[(-43.703,-19.031),(-41.757,-17.88)],
  (171603657,1826018331):[(5.377,-16.409),(7.488,-15.659)],
  (1314565706,1256394584):[(13.915,-12.341)],
  (109836579,12068702227):[(104.411,-11.698),(134.997,-12.082)],
  (109836579,1256394595):[(143.274,-13.794),(144.523,-15.529)],
  (109836579,1256394592):[(145.006,-25.239),(144.608,-27.181)]}
def adjust(data,nodes,shifts,samples,sources):
    if not WIDE:return
    shifts.update({n:R.p(*p) for n,p in NODES.items()})
    samples.update({k:[R.p(*p) for p in path] for k,path in SAMPLE.items()})
    for way in data['ways']:
        width=WIDTH.get(way['id'])
        if width:
            way.update(width=width,source='lidar')
            sources[way['id']]='BD ORTHO / LiDAR HD'
    for s in data['controls']:
        if s['id'] not in NODES:continue
        pos=[round(t,3) for t in R.p(*NODES[s['id']])]
        for item in data['signs']:
            if item[:2]==[s['x'],s['z']]:item[:2]=pos
        s['x'],s['z']=pos

# Centimetres relative to the floor datum. Remove the 11 cm pavement rise
# from the bare-earth returns where the kerb mesh will put it back.
SECTIONS=np.array([
# v  -88 -76 -66 -55 -46 -38 -30 -24 -17 -9 -3 4   9  16 24
 [-26,-164,-150,-148,-144,-133,-122,-114,-107,-100,-91,-84,-79,-85,-82,-81],
 [-22,-143,-130,-137,-130,-128,-115,-105,-94,-86,-74,-65,-59,-64,-54,-54],
 [-20,-128,-121,-130,-123,-121,-112,-107,-98,-87,-71,-68,-57,-60,-48,-57],
 [-18,-119,-110,-123,-118,-112,-107,-101,-94,-82,-71,-68,-55,-57,-50,-59],
 [-16,-107,-100,-114,-110,-107,-100,-94,-87,-76,-66,-60,-50,-53,-59,-60],
 [-14,-100,-89,-103,-103,-98,-91,-84,-78,-69,-59,-51,-44,-46,-53,-59],
 [-12,-94,-80,-86,-89,-84,-79,-71,-66,-57,-48,-41,-34,-40,-46,-53],
 [-10,-87,-73,-73,-79,-73,-68,-61,-57,-46,-39,-32,-27,-30,-41,-50],
 [-8,-82,-64,-61,-66,-62,-59,-52,-46,-36,-30,-23,-21,-23,-39,-48],
 [-6,-78,-53,-50,-55,-50,-46,-42,-36,-27,-21,-11,-4,-18,-25,-38],
 [-3,-69,-49,-38,-19,-6,5,-29,-21,-18,-13,-5,2,-6,-12,-16]])
def condition(field):
    if not WIDE:return
    from scipy.interpolate import RegularGridInterpolator
    col,row=map(int,np.asarray([253,-12])+MID)
    z,x=np.mgrid[row:row+122,col:col+137]
    ground=field[row:row+122,col:col+137]
    u,v=R.uv(x-MID[0],z-MID[1])
    fit=RegularGridInterpolator((SECTIONS[:,0],[-88,-76,-66,-55,-46,-38,-30,-24,-17,-9,-3,4,9,16,24]),
                               SECTIONS[:,1:]*.01,bounds_error=False,fill_value=None)
    k=np.clip(np.minimum.reduce([u+90.4,25.9-u,v+27.1,-2.083-v])/3.43,0,1)
    target=DATUM+fit((v,u))
    ground+=(target-ground)*k*k*(3-2*k)

# South footway, with two levels around the van and a non-rectangular
# corner at the entrance to the eastern car park.
SUD=poly([(-78.36,-12.944),(-44.386,-13.235),(3.932,-13.452),(5.191,-13.262),
          (7.313,-12.537),(13.106,-9.613),(15.838,-8.627),(17.939,-8.393),
          (28.411,-8.444),(29.814,-7.739),(30.024,-6.214),(30.043,-1.411),
          (29.684,.787),(28.131,2.207),(26.87,2.727),(17.81,2.671),(14.937,6.38),
          (-14.916,6.38),(-14.937,-1.166),(-20.017,-1.105),(-23.759,1.574),
          (-30.673,1.502),(-30.976,5.243),(-33.118,5.137),(-33.312,-5.491),
          (-64.121,-5.173),(-64.131,5.514),(-78.071,5.501)])
NORD=poly([(-58.193,-37.954),(-61.202,-36.136),(-62.29,-34.993),(-62.173,-33.936),
           (-61.143,-32.846),(-37.502,-20.408),(-35.007,-19.707),(-33.062,-19.941),
           (-33.075,-22.373),(4.729,-22.373),(4.729,-19.941),(6.988,-19.392),
           (10.286,-17.981),(14.648,-15.726),(16.346,-15.089),(18.611,-14.667),
           (19.842,-14.649),(20.627,-16.378),(18.08,-17.606),(12.611,-19.741),
           (8.453,-21.879),(6.678,-24.149),(-37.561,-23.829),(-59.352,-35.939)])
# Station-side edge of Place du 14 Juillet and bus turning area.
APRON=poly([(-88.226,-32.769),(-81.173,-39.252),(-64.755,-39.603),(-56.184,-32.345),
            (-34.289,-21.934),(5.578,-19.941),(19.331,-14.64),(21.129,-13.989),(21.16,-8.367),
            (17.228,-8.39),(12.247,-9.491),(6.625,-12.091),(3.768,-12.967),
            (-45.446,-12.968),(-78.017,-12.439),(-77.989,4.963),(-90.024,4.963),
            (-91.936,-18.95)])
OUEST_BAIES=[poly([(recul(v)+k,v) for v,k in ((a,0),(a,5.158),(b,5.158),(b,0))]) for a,b,_ in OUEST]
EST=poly([(18.96,-14.626),(21.,-15.486),(58.526,-15.377),(60.482,-14.374),
          (69.917,-14.597),(70.219,-36.871),(132.274,-36.844),(135.853,-35.557),
          (138.195,-32.714),(148.265,-32.457),(148.27,-11.538),(144.012,-10.173),
          (107.033,-8.515),(45.434,-8.032),(30.273,-7.873),(27.534,-8.009),(17.72,-8.332)])
ILOT=poly([(78.331,-25.664),(78.584,-15.409),(103.343,-14.96),(129.656,-15.006),
           (133.781,-15.346),(133.671,-25.751)])
ALL_PARK=shp.union_all([rect(*PARALLELES[:4]),*OUEST_BAIES,*[rect(*r[:4]) for r in RANGS],
                         ILOT,rect(30.397,49.164,-8.101,-3.127)])
# Use one apron footprint where the two road generators meet.
from juillet import PROTECT
ZONE=shp.union_all([APRON,EST,ALL_PARK,SUD,NORD]).difference(PROTECT)
WALK=shp.union_all([SUD,NORD]).intersection(ZONE)
PARK=ALL_PARK.intersection(ZONE).difference(WALK)
CARS=ZONE.difference(PARK).difference(WALK)
def geometry(road,walk,path,parking):
    if not WIDE:return road,walk,path,parking
    return (road.difference(ZONE).union(CARS),walk.difference(ZONE).union(WALK),
            path.difference(ZONE),parking.difference(ZONE).union(PARK))

def finish(pack,mat,v,ii,xy,col):
    tri=ii.reshape(-1,3)
    x,z=xy[tri].mean(axis=1).T
    hit=shp.contains_xy(ZONE,x,z)
    if not hit.any():return ii
    k,j=np.unique(tri[hit],return_inverse=True)
    stones=mat in ('sidewalk','paving')
    uv=np.column_stack(R.uv(*xy[k].T))/(3.031 if stones else 5.225)
    pack.add(mat,v[k],j,uv,col[k]*([.841,.747,.592] if stones else [.981,.987,.966]))
    pack.headers[-1]['finish']='repair' if stones else 'road'
    return tri[~hit]

def paint(patch,bar,stone,white,faded):
    if not WIDE:return
    def mark(a,b,c=faded,w=.087):bar([R.p(*a),R.p(*b)],w,c)
    # Burnished light stone drains run outside the cycle shelter.
    for a,b in [((18.746,-14.351),(59.113,-14.467)),((29.634,-8.029),(60.328,-8.078)),
                ((60.996,-8.074),(107.041,-8.309))]:
        patch(LineString([R.p(*a),R.p(*b)]).buffer(.116,cap_style='flat'),faded*.836,target=stone)
    # Broken Ls, parallel bays outside the station.
    x0,x1,y0,y1,line=PARALLELES
    for i in range(len(line)+1):
        x=lin(x0,x1,i/len(line))
        mark((x,y1),(x,y1-.648),white*.862)
        mark((max(x0,x-.36),y1),(min(x+.36,x1),y1),white*.872)
    for k,(a,b,v,w,line) in enumerate(RANGS):
        for i in range(len(line)+1):
            t=lin(a,b,i/len(line))
            edge=v if k in (1,2,3,4,6) else w
            mark((t,edge),(t,lin(v,w,.585)),faded*.819,.082)
            mark((max(t-.284,a),edge),(min(t+.284,b),edge),faded*.822,.081)
    for a,b,line in OUEST:
        for i in range(len(line)+1):
            t=lin(a,b,i/len(line))
            mark((recul(t)+5.16,t),(recul(t)+3.869,t),faded*.738)
    for i in range(7):
        y=-14.217+i*.907
        patch(poly([(14.756,y-.263),(17.634,y-.263),(17.634,y+.194),(14.756,y+.194)]),white*.827)
    # Accessible space and striped approaches outside the covered bike store.
    for x in (29.991,33.464,38.084):
        mark((x,-8.072),(x,-3.274),white*.809,.108)
    for i in range(4):
        y=-7.731+i*.628
        mark((41.115,y),(42.116,y+.316),white*.871,.335)
        mark((42.116,y+.316),(43.113,y),white*.871,.335)
    x,y=31.723,-7.041
    for (u,v,r) in ((-.287,.217,.111),(.062,.075,.36)):
        s=Point(R.p(x+u,y+v)).buffer(r,quad_segs=8)
        if r>.14:s=s.difference(s.buffer(-.084))
        patch(s,white*.893)
    mark((x-.202,y+.188),(x+.241,y-.202),white*.961,.092)
    mark((x+.227,y-.181),(x+.407,y+.203),white*.961,.087)

def lin(a,b,t):return a+(b-a)*t
