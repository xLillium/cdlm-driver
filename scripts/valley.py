"""Broad view beyond the playable town, plus dense grass clusters along verges."""
from geo import *
from meshpack import MeshPack,tint
from scipy.ndimage import gaussian_filter
from network import BRIDGE_START,deck_params
import cv2

def main():
    pack=MeshPack('valley')
    a=np.fromfile(GIS/'valley.bil',dtype='f4').reshape(1500,1500)
    field=np.load(WORK/'terrain.npy')
    def bands(a,b):
        return list(range(a-3000,a,1000))+list(range(a,b,1000))+list(range(b,b+3001,1000))
    xs,zs=bands(X0,X1),bands(Z0,Z1)
    for ix,ex in zip(xs,xs[1:]):
        for iz,ez in zip(zs,zs[1:]):
            if X0<=ix<X1 and Z0<=iz<Z1:continue
            z,x=np.mgrid[0:41,0:41]
            X=ix+x*(ex-ix)/40; Z=iz+z*(ez-iz)/40
            h=map_coordinates(a,[Z*.1+749.5,X*.1+749.5],order=1,mode='nearest')
            rim=(X>=X0)&(X<=X1)&(Z>=Z0)&(Z<=Z1)
            h[rim]=sample(field,X[rim],Z[rim])-.36
            p=np.stack([X.ravel(),h.ravel(),Z.ravel()],axis=1)
            k=np.arange(41**2).reshape(41,41)[:-1,:-1].ravel()
            ids=np.stack([k,k+41,k+1,k+1,k+41,k+42],axis=1)
            col=tint([103,119,76])[None,:]*(1+np.sin(X.ravel()*.009+Z.ravel()*.021)[:,None]*.16)
            pack.add('ground',p,ids,p[:,[0,2]]/9,col,distance=3500)
    pack.save()
    vegetation(field)
def vegetation(field):
    data=json.loads((WORK/'land.json').read_bytes())
    rd=np.load(WORK/'road_distance.npy')
    kind=np.load(WORK/'classes.npy')
    mask=np.load(WORK/'water.npy')
    # Grass grows from the actual bank, not the bridge or pavement.
    ok=((kind==0)|(kind==1)|(kind==4))&(mask==0)&(rd>1.92)&(rd<10)
    excluded=np.load(WORK/'exclude.npy')
    for way in data['rail']+data['paths']:
        cv2.polylines(excluded,[raster_pts(way['pts'])],False,1,6 if 'main' in way else 3)
    for b in data['buildings']:cv2.fillPoly(excluded,[raster_pts(b['pts'])],1)
    ok&=excluded==0
    z,x=np.where(ok)
    r=np.random.default_rng(42)
    sel=(r.random(len(z))<np.where((z+Z0>380)&(z+Z0<1100),.97,.51))
    x,z=x[sel].astype('f4')-MID[0],z[sel].astype('f4')-MID[1]
    x+=r.uniform(-.45,.45,len(x));z+=r.uniform(-.45,.45,len(x))
    for row in (WORK/'surfaces.bin').read_text().splitlines():
        g=shp.from_wkb(row)
        if g.geom_type=='GeometryCollection':g=shp.union_all(list(polys(g)))
        shp.prepare(g)
        keep=~shp.contains_xy(g,x,z)
        x=x[keep];z=z[keep]
    h=sample(field,x,z)
    grass=np.column_stack([x,h-.04,z,r.uniform(.36,1.05,len(x)),r.integers(0,4,len(x))])
    print('grass clusters',len(grass))
    zipdata(OUT/'grass.bin.gz',grass.astype('<f4').tobytes())
if __name__=='__main__':main()
