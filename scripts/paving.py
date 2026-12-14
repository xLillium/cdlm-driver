"""Hand surveyed squares and street surface transitions in central Langeais."""
from geo import *
from scipy.spatial import cKDTree

# The paved aprons are taken from the contiguous light surface on BD ORTHO
# and Panoramax ground photographs. Limits beneath shadows are estimates.
APRON=[
 [(17,-56),(23,-58),(34,-56),(43,-51),(48,-41),(60,-39),(61,-30),(52,-27),
  (47,-24),(50,-17),(52,-6),(47,5),(39,-1),(34,-11),(34,-24),(37.4,-29),
  (39.5,-30),(38,-37),(31,-43),(26,-48),(20,-49)],
 [(129,-46),(139,-53),(155,-56),(168,-60),(175,-68),(180,-67),(182,-50),
  (206,-21),(214,-18),(218,-11),(213,-5),(207,1),(190,-15),(180,-18),(167,-28),
  (153,-29),(141,-39),(130,-38)],
 [(98,-43),(109,-45),(113,-37),(111,-33),(102,-29),(96,-36)],
 [(16,-179),(29,-169),(28,-150),(22,-135),(12,-133),(-1,-143),(-1,-166)],
 [(29,-52),(36,-57),(45,-48),(53,-36),(48,-30),(43,-32)]]
# Lane surfaces carrying the smaller honey coloured stone setts.
SETTS=[
 [(36.7,-41),(52,-38.7),(59.7,-38.5),(60.7,-29.4),(50,-27),(47.3,-24),
  (40.9,-24),(37.4,-29),(39.5,-34)],
 [(79.1,-40.3),(82.2,-40.9),(83.1,-34),(80.1,-33.5)],
 [(99.4,-44),(104.9,-44),(106.8,-35.8),(101.5,-34.9)],
 [(132.5,-47.6),(137.2,-48.3),(139.2,-39.4),(134.1,-38.6)],
 [(153.5,-54.4),(159.8,-55.2),(161,-43.1),(155.7,-42.3)],
 [(166.7,-43.6),(180,-56.8),(183.9,-51.8),(170.6,-40.4)],
 [(196.2,-17.4),(201.5,-30.7),(208.8,-26.1),(202.2,-9.6)],
 [(203.3,-8.4),(214.8,-17.9),(218.6,-13.1),(207.3,-3.1)],
 [(33.1,-8.1),(49.4,-14.5),(51.8,-9.5),(37.7,-3.7)]
]
# Paved parking strips either side of Place du 14 Juillet and by the halles.
PARKS=[
 [(212.3,-9.4),(218.6,-14),(257.3,36.4),(251.7,40.5)],
 [(207.5,.4),(210,-2.5),(246.6,43),(241.8,46.6),(208.6,5.1)],
 [(98.6,-29.1),(107,-34.6),(127.4,-9.3),(140.2,-29.8),(155.5,-24.3),
  (147.4,-2.3),(127.2,12.7),(117.9,-1.7)],
 [(122.3,22.4),(131.2,12.1),(134.6,12.1),(138.1,18.3),(128.1,24.6)]]
# These are traffic islands on the same road, not new street connections.
ISLANDS=[
 [(-219.85,390.5),(-214.2,388.37),(-212.36,395.82),(-213.55,396.06)],
 [(-209.96,368.94),(-207.55,374.39),(-192.18,368.03),(-191.63,366.97)],
 [(-236.70,383.33),(-233.21,387.34),(-247.06,392.22)],
 [(19.98,286.55),(20.28,279.94),(21.02,279.71),(22.91,286.35),(20.66,287.62)],
 [(26.81,289.12),(61.16,272.20),(60.24,273.86),(28.92,292.15),(26.42,291.73)]
]
CENTRE=shp.union_all([Polygon(p) for p in APRON]+[
 LineString([(169,-51),(136.4,-43.96),(105,-39.87),(44.53,-31.31)]).buffer(6.6),
 LineString([(38,-45),(45,-31),(46,2),(29,27),(-19,91)]).buffer(6.8),
 LineString([(44,-42),(21,-74),(5,-112),(-3,-147)]).buffer(7.2)]).buffer(1.0)
CENTRE=shp.make_valid(CENTRE)
shp.prepare(CENTRE)
def facade_aprons(data):
    # Join both sides of the paved streets to actual walls and thresholds.
    streets=[]
    for w in data['ways']:
        p=np.array(w['p'])[:,:2]
        if w['kind'] not in ['primary','service','track'] and np.min(np.abs(p[:,0]))<470 and p[:,1].min()<285 and p[:,1].max()>-260:
            streets.append((w,LineString(p)))
    pieces=[];index=shp.STRtree([g for _,g in streets])
    for b in data['buildings']:
        if b['id'] in LANDMARKS or b['h']<2.1:continue
        p=np.array(b['pts'])
        if np.min(np.abs(p[:,0]))>453 or p[:,1].min()>255 or p[:,1].max()<-217:continue
        for a,q in zip(p,p[1:]):
            length=np.linalg.norm(q-a)
            if length<.56:continue
            u=(q-a)/length;out=np.array([u[1],-u[0]])
            mid=(a+q)*.5
            ids=index.query(Point(mid),predicate='dwithin',distance=7.65)
            if not len(ids):continue
            for i in ids:
                w,l=streets[i];half=w['width']*.5
                d=Point(mid).distance(l)
                if d>half+3.65:continue
                t=np.array(l.interpolate(l.project(Point(mid))).coords[0])-mid
                if t@out<.73*d:continue
                ext=np.clip(d-half+1.25,1.1,5.1)
                pieces.append(Polygon([a-u*.19-out*.35,q+u*.19-out*.35,q+u*.19+out*ext,a-u*.19+out*ext]))
                break
    return pieces
def surfaces(data):
    aprons=facade_aprons(data)+[Polygon(p).buffer(0) for p in APRON]
    parking=[Polygon(p).buffer(0) for p in PARKS]
    raised=shp.union_all([Polygon(p).buffer(.25,quad_segs=3) for p in ISLANDS])
    for w in data['ways']:
        if not w['one']:continue
        axis=LineString(np.array(w['p'])[:,:2])
        if axis.distance(raised)<2:
            raised=raised.difference(axis.buffer(1.46,quad_segs=3))
    raised=raised.buffer(-.095).buffer(.095)
    return aprons,parking,raised
def ramp(way,finish=False):
    """North bridge approach in plan. Hand measured against IGN BD ORTHO."""
    pts=way['pts'];key=way['id']
    if key==355807462:return LineString(pts).buffer(1.35)
    if key==364904252:
        return LineString(pts[:2]).buffer(1.225).union(LineString(pts[1:]).buffer(1.025))
    if key==171599803:
        if finish:pts=[*pts[:2],[-224.68,343.55]]
        else:return LineString(pts[:3]).buffer(1.325).union(LineString(pts[2:]).buffer(1.24))
    return LineString(pts).buffer(1.325)
class Curbs:
    def __init__(self,data):
        controls=[(s['x'],s['z']) for s in data['controls'] if s['kind']=='crossing']
        controls.extend([(29,256),(16,202)])
        self.gates=cKDTree(controls)
        main=next(w for w in data['ways'] if w['id']==109834634)
        self.allee=LineString(np.asarray(main['p'])[:,:2])
        self.old=shp.union_all([Polygon(p).buffer(0) for p in SETTS])
        self.flush=shp.union_all([Polygon(APRON[0]),Polygon(APRON[1]),
            LineString([(45,-31),(105,-40),(165,-51)]).buffer(6.0)])
    def __call__(self,p):
        p=np.asarray(p)
        out=np.full(len(p),.108)
        # Low rolled kerbs along the continuous row of garage entrances.
        use=(p[:,0]>108)&(p[:,0]<254)&(p[:,1]<-604)&(p[:,1]>-676)
        if use.any():
            dist=shp.distance(shp.points(p[use]),self.allee)
            out[use]=np.minimum(out[use],.046+.062*np.clip((dist-2.711)/1.44,0,1))
        d=self.gates.query(p,workers=1,distance_upper_bound=5.6)[0]
        out=np.minimum(out,.023+.085*np.clip((d-3.52)/2.05,0,1))
        old=(p[:,0]>12)&(p[:,0]<222)&(p[:,1]>-83)&(p[:,1]<7)
        if old.any():
            d=shp.distance(shp.points(p[old]),self.flush)
            out[old]=np.minimum(out[old],.028+.080*np.minimum(1,d/3.3))
        import mistrais
        mistrais.heights(p,out)
        return out
