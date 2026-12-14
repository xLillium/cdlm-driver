"""Rue Thiers. Continuous footways tied to the existing road and entrances."""
from geo import *
from residence_site import Grid
T=Grid(172,-51.8,60.89)

def poly(vertices):
    return Polygon([T.p(x,y) for x,y in vertices])

# The long west footway continues into the courtyard. The island in
# front of the Hôtel Errard stays planted. BD ORTHO and street estimates.
OUEST=poly([(-14.11,-19.102),(-6.574,-25.883),(4.442,-19.921),(13.37,-12.882),
   (31.77,-9.924),(56.4,-7.824),(93.639,-6.61),(99.325,-6.721),(103.499,-6.31),
   (119.435,-15.08),(121.028,-11.383),(117.212,-2.323),(95.332,-1.882),
   (61.432,-3.101),(20.761,-3.894),(14.141,-3.012),(-2.741,-1.375)])
JARDIN=poly([(-4.938,-12.98),(-3.64,-13.471),(9.624,-9.039),(13.93,-7.336),
  (13.558,-6.831),(7.719,-5.27),(4.51,-4.885),(1.739,-5.367),(-.397,-6.743),
  (-3.918,-10.141)]).buffer(-.27).buffer(.27)
EST=poly([(3.927,12.531),(8.96,.795),(32.671,-1.182),(51.949,-1.03),(91.237,1.173),
   (116.711,2.025),(132.939,12.592),(129.103,16.911),(117.523,9.852),(99.908,6.972),
   (89.093,4.918),(54.484,3.664),(22.289,2.148),(20.829,3.118),(15.629,3.491),
   (10.487,5.536),(7.956,9.831),(7.392,13.434)])
PARVIS=poly([(20.308,2.06),(23.887,.78),(23.641,15.749),(20.47,15.827)])
JOINT=poly([(20.282,-7.863),(23.651,-7.868),(23.651,2.193),(20.282,2.111)])
PAVES=shp.union_all([OUEST,EST,PARVIS])
ZONE=PAVES.union(JOINT)
def geometry(road,walk,path,parking):
    if not WIDE:return road,walk,path,parking
    walk=walk.union(PAVES).difference(road).difference(JARDIN).difference(parking)
    return road,walk,path.difference(ZONE).difference(JARDIN),parking

def finish(pack,mat,v,ii,xy,col):
    t=ii.reshape(-1,3)
    x,z=xy[t].mean(axis=1).T
    lane=mat in ('road','cobbles')
    use=shp.contains_xy(JOINT if lane else PAVES,x,z)
    if not use.any():return ii
    k,j=np.unique(t[use],return_inverse=True)
    pack.add(mat,v[k],j,np.column_stack(T.uv(*xy[k].T))/(2.83 if lane else 2.46),
             col[k]*[.962,.913,.823])
    pack.headers[-1]['finish']='cobbles'
    return t[~use]
