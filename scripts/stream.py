"""Small open mill branch alongside Rue Gambetta and the Halles.

IGN troncon_hydrographique.2580296 calls the branch la Roumer. OSM's actual
limit of open channel is way 416555281. Only the exposed reach is cut. Bed
and coping use measured breaks of slope, not the 2.5 m precision stream axis.
"""
from geo import *
from meshpack import Batch,tint
RIVE_OUEST=[[136.89,-40.104],[138.51,-35.85],[139.02,-31.97],[138.09,-28.08],
        [135.32,-24.12],[133.81,-21.63],[131.17,-17.29],[129.37,-13.21],[130.15,-11.84]]
RIVE_EST=[[139.35,-40.395],[140.95,-36.409],[141.70,-31.947],[141.68,-27.099],
        [140.64,-23.505],[139.68,-20.603],[137.08,-16.555],[134.39,-12.97],[132.62,-10.65]]
BEDS=Polygon(RIVE_OUEST+RIVE_EST[::-1])
assert BEDS.is_valid
AXIS=(np.array(RIVE_OUEST)+RIVE_EST)/2
def survey(mask,data,field):
    import cv2
    cv2.fillPoly(mask,[raster_pts(BEDS.exterior.coords)],3)
    # Restore the level upper banks after cutting the open section, including
    # the first metre of the culvert at each end. The rendered mesh is pierced.
    z,x=np.mgrid[-44:-8,126:146]
    ring=shp.distance(shp.points(x+.5,z+.5),BEDS)
    edge=ring<.98
    h=40.66-(z[edge]+40)*.006
    xx=x[edge]-X0;zz=z[edge]-Z0
    field[zz,xx]=np.maximum(field[zz,xx],h)
    data['millstream']={'lines':[pack(AXIS)],'channel':pack(BEDS.exterior.coords),'level':39.64}
    data['waters'].append(dict(outer=pack(BEDS.buffer(.07,join_style='mitre').exterior.coords),
                                inner=[],h=39.64,slope=0,name='La Roumer'))
def quay(mesh,field):
    b=Batch()
    xy=np.asarray(shp.segmentize(BEDS.exterior,1.10).coords)
    y=sample(field,*xy.T)
    for i,(p,q) in enumerate(zip(xy,xy[1:])):
        l=math.dist(p,q)
        top0=max(y[i]+.011,40.46);top1=max(y[i+1]+.011,40.46)
        for z0,z1,col in [(39.04,39.762,0x646451),(39.762,40.12,0x979277),(40.12,None,0xbaaf94)]:
            k=top0 if z1 is None else z1;m=top1 if z1 is None else z1
            verts=[(p[0],z0,p[1]),(q[0],z0,q[1]),(q[0],m,q[1]),(p[0],k,p[1])]
            b.face(verts,tint([col>>16,(col>>8)&255,col&255]),[(0,z0/3.15),(l/3.8,z0/3.15),(l/3.8,m/3.15),(0,k/3.15)])
    b.flush(mesh,'gables','street',320)
