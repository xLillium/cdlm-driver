"""Two open watercourses in the gardens beside Allée de la Douve.

The ways are unnamed, unlike the nearby Roumer. IGN BD TOPO confirms the
permanent channel (notably troncon_hydrographique.954404). Offsets and half
widths are estimates from bank cross-sections in IGN LiDAR HD and BD ORTHO.
The water line is an estimated summer level in metres NGF. The driveable
crossings keep their surveyed height and pavement geometry.
"""
from geo import *

WAYS = (184420952, 314444998)
LEVEL = 41.04
# Chainage, shift from the OSM centreline towards its local right, half width.
PROFILES = (
    [(0,0,.91),(18,-.34,.88),(34,-.42,.97),(57,-.15,1.08),(74,-.08,.97),
     (87,-.57,.96),(107,-.76,1.16),(121,-.36,1.02),(135,-.73,1.12),
     (144,-.52,1.05),(161,-.64,1.15),(180,-.64,1.18),(191,0,1.08),
     (207,-.92,1.48),(225,-.87,1.47),(237,-.36,1.07),(252,-.58,1.39),
     (275,-.71,1.32),(290,-.42,1.48),(299,0,1.5)],
    [(0,0,1.06),(10,-.31,.86),(29,0,.94),(44,.42,.99),(61,.22,1.02),
     (72,-.16,.94),(81,.38,.98),(90,-.23,1.07),(97,0,.94)]
)


@lru_cache
def reach():
    src={r['id']:r for r in json.loads((GIS/'osm.json').read_bytes())['elements']
         if r['type']=='way' and r['id'] in WAYS}
    axes=[];strips=[]
    for key,profile in zip(WAYS,PROFILES):
        way=src[key]
        assert way['tags'].get('waterway')=='stream' and 'tunnel' not in way['tags']
        line=LineString([xz(q) for q in way['geometry']])
        u,d,width=np.asarray(profile).T
        ss=np.unique(np.r_[np.cumsum(np.linalg.norm(np.diff(line.coords,axis=0),axis=1)),
                           np.arange(0,line.length,3),u[u<line.length],line.length])
        stations=shp.get_coordinates(shp.line_interpolate_point(line,ss))
        direction=shp.get_coordinates(shp.line_interpolate_point(line,ss+.65))-shp.get_coordinates(
            shp.line_interpolate_point(line,np.maximum(0,ss-.65)))
        normal=direction[:,::-1]*[-1,1]/np.linalg.norm(direction,axis=1)[:,None]
        axis=stations+normal*np.interp(ss,u,d)[:,None]
        axes.append(pack(LineString(axis).simplify(.03).coords))
        nodes=shp.buffer(shp.points(axis),np.interp(ss,u,width),quad_segs=5)
        strips.extend(a.union(b).convex_hull for a,b in zip(nodes,nodes[1:]))
    bed=shp.set_precision(shp.union_all(strips).simplify(.065),.02)
    assert bed.is_valid and bed.geom_type=='Polygon' and not bed.interiors
    return bed,axes


def survey(data):
    bed,axes=reach()
    # Hide the water-plane edge just inside the banks. This single outline
    # supplies the cartography, visibility test and rendered surface.
    rim=bed.buffer(.10,join_style='mitre').simplify(.045)
    data['waters']=[q for q in data['waters'] if q.get('osm')!=list(WAYS)]
    data['waters'].append(dict(outer=pack(rim.exterior.coords),inner=[],h=LEVEL,slope=0,
        name='',osm=list(WAYS),openChannel=axes,estimated=['banks','level']))
    data['channelLevel']=LEVEL


def mark(mask):
    # This is a conservative broad phase only. Code 4 resolves wetness at
    # runtime using the same sloped bank triangles as the wheels and feet.
    bed,_=reach()
    step=NX//mask.shape[1]
    z,x=np.mgrid[(-98-Z0)//step:(-27-Z0)//step,(-301-X0)//step:(-8-X0)//step]
    inside=shp.contains_xy(bed.buffer(1.6),X0+.5+x*step,Z0+.5+z*step)
    empty=inside&(mask[z,x]==0)
    mask[z[empty],x[empty]]=4


class Banks:
    """Extra breaklines only in the sector containing these gardens."""
    def __init__(self,groups):
        bed,_=reach()
        self.area=bed.envelope.buffer(2)
        hard=shp.union_all([g.intersection(self.area) for g in groups])
        # Do not let topographic triangles slope into the drivable bridge
        # decks. Both OSM stone crossings are integral to the road TIN.
        forbidden=hard.buffer(.43,quad_segs=3)
        self.bed=bed.difference(forbidden.buffer(.095))
        self.rails=[shp.set_precision(self.bed.buffer(d,quad_segs=3).difference(forbidden),.02)
                    for d in (-.38,0,.31,1.18)]
        self.hard=hard

    def sculpt(self,xy,y,col):
        lo,top,hi,bottom=self.area.bounds
        x,z=xy.T
        k=np.flatnonzero((lo<x)&(x<hi)&(top<z)&(z<bottom))
        if not len(k):return
        pts=shp.points(xy[k])
        dist=shp.distance(pts,self.bed)
        edge=shp.distance(pts,self.bed.boundary)
        dist=np.where(dist==0,-edge,dist)
        road=np.clip((shp.distance(pts,self.hard)-.419)/.09,0,1)
        weight=np.clip((1.18-dist)/.89,0,1)*road
        height=LEVEL+np.interp(dist,[-.38,0,.31],[-.33,-.046,.151])
        y[k]+=weight*(height-y[k])
        # Reserve the upper blue range of the soil control attribute for
        # damp silt. All regular soil palette entries are below .28.
        col[k,2]+=weight*(1.-col[k,2])


def refresh():
    """Update an already assembled wide survey, preserving the alluvial mask."""
    assert WIDE
    for path in [WORK/'land.json',OUT/'world.json.gz']:
        raw=path.read_bytes()
        data=json.loads(gzip.decompress(raw) if path.suffix=='.gz' else raw)
        survey(data)
        (zipdata if path.suffix=='.gz' else dump)(path,data)
    path=OUT/'ground.bin.gz'
    raw=bytearray(gzip.decompress(path.read_bytes()))
    mask=np.frombuffer(raw,'u1',offset=NX*NZ//2,count=NX*NZ//4).reshape(NZ//2,NX//2)
    mark(mask)
    zipdata(path,bytes(raw))
    bed,axes=reach()
    print('Open streams', [round(LineString(a).length,2) for a in axes], 'm,', round(bed.area,1), 'm²')


if __name__=='__main__':refresh()
