"""One metre indicators from the classified IGN survey and vegetation polygons.

These are measurements and classifications, never colour pixels from imagery.
All bands share the Lambert-93 origin in geo.py. Retain the intermediate bands
locally so changes to the graphics kit don't need another 679 M return pass.
"""
from geo import *
from street_scan import tile as scan_tile
import cv2, time, sys

CACHE=WORK/'habitat'
CACHE.mkdir(exist_ok=True,parents=True)
GROVE={'Haie':1,'Bois':2,'Forêt fermée de feuillus':3,'Forêt ouverte':4,
       'Forêt fermée mixte':5,'Peupleraie':6,'Lande ligneuse':7,
       'Forêt fermée de conifères':8,'Verger':9,'Vigne':10}

def grid(name,mode='r'):
    return np.load(CACHE/(name+'.npy'),mmap_mode=mode)

def enclosure_mask():
    mask=WORK/'enclosure-mask.json'
    if not mask.is_file():mask=WORK/'enclosures.json'
    return json.loads(mask.read_bytes())['segments']

def masks():
    from land import draw
    zones=np.zeros((NZ,NX),np.uint8)
    for _,g,p in sorted(ign('zone_de_vegetation'),key=lambda f:-f[1].area):
        draw(zones,g,GROVE.get(p['nature'],0))
    np.save(CACHE/'zone',zones)
    # Roads, rail, yards, paths and building walls are tested independently.
    void=np.load(WORK/'exclude.npy')
    data=json.loads((WORK/'land.json').read_bytes())
    for b in data['buildings']:
        draw(void,Polygon(b['pts'],b['holes']).buffer(.43),2)
    for way in data['rail']:
        cv2.polylines(void,[raster_pts(way['pts'])],False,3,7 if way.get('main') else 4)
    for kind,layer in enumerate((WORK/'surfaces.bin').read_text().splitlines()):
        g=shp.from_wkb(layer)
        draw(void,g,4+kind)
    for s in data['grounds']['clear']:
        draw(void,Polygon(s['ring']),1)
    np.save(CACHE/'masked',void)
    print('Habitat classes',np.bincount(zones.ravel()),'clearances',np.bincount(void.ravel()))

def aggregate():
    bands={k:np.zeros((NZ,NX),'u1') for k in ('ground','power','scrub','top','leaves','cover','elevated')}
    start=time.monotonic()
    miss=0
    for z in range(Z0,Z1,100):
        for x in range(X0,X1,100):
            path=scan_tile(x//100,z//100)
            if not path.exists():
                miss+=1
                continue
            tex=np.load(path)
            s=np.s_[z-Z0:z-Z0+100,x-X0:x-X0+100]
            def group(k):return tex[:,:,k].reshape(100,3,100,3)
            def count(k):return group(k).sum((1,3),dtype='u2')
            def top(k):return group(k).max((1,3))
            den=count(0)
            bands['ground'][s]=np.minimum(255,den)
            v=(group(0).astype('u2')*group(1)).sum((1,3),dtype='u4')
            bands['power'][s]=np.rint(v/np.maximum(den,1))
            bands['scrub'][s]=np.minimum(255,count(2))
            bands['top'][s]=top(4)
            bands['leaves'][s]=(group(8)>0).sum((1,3))
            bands['cover'][s]=top(8)
            bands['elevated'][s]=np.minimum(255,count(5))
        if (z-Z0)%700==0:
            print('Band',z,round(time.monotonic()-start,1),'s',flush=True)
    for key,v in bands.items():np.save(CACHE/key,v)
    assert miss<=16,('Missing street_scan.py tiles',miss)
    print('Survey bands',time.monotonic()-start,'s, empty water tiles',miss)

def classify():
    # Pixel colours are discarded at source. Select a discrete cover type by
    # local hue / saturation thresholds at the native twenty centimetre scale.
    # Brown, drought-affected lawns often look like mineral surfaces from above.
    # LiDAR intensity and neighbourhood votes disambiguate them in the next pass.
    hint=np.zeros((NZ,NX),'u1')
    strength=np.zeros_like(hint)
    ox,oz=photo_origin(X0,Z0)
    for z in range(oz,Z1,1000):
        for x in range(ox,X1,1000):
            patch=cv2.imread(str(photo_tile(x,z)))
            hsv=cv2.cvtColor(patch,cv2.COLOR_BGR2HSV)
            hue,s,value=cv2.split(hsv)
            garden=(hue>=28)&(hue<=81)&(s>21)
            meadow=(hue>=13)&(hue<28)&(s>=39)&(value>=68)
            built=((s<27)|(hue>82))&(value>=76)
            dark=(value<72)&~garden
            planted=(garden|meadow).astype('u1')
            cover=cv2.resize(planted*255,(1000,1000),interpolation=cv2.INTER_AREA)
            votes=np.stack([cv2.resize(g.astype('u1')*255,(1000,1000),interpolation=cv2.INTER_AREA)
                     for g in [built,meadow,garden,dark]],axis=-1)
            codes=np.argmax(votes,axis=2).astype('u1')
            i,j=max(x,X0),max(z,Z0);u,v=min(x+1000,X1),min(z+1000,Z1)
            a=np.s_[j-Z0:v-Z0,i-X0:u-X0];b=np.s_[j-z:v-z,i-x:u-x]
            hint[a]=codes[b];strength[a]=cover[b]
        print('Cover types',z,flush=True)
    np.save(CACHE/'hint',hint)
    np.save(CACHE/'vegetal',strength)

if __name__=='__main__':
    if 'lidar' in sys.argv or len(sys.argv)==1:aggregate()
    if 'masks' in sys.argv or len(sys.argv)==1:masks()
    if 'land' in sys.argv or len(sys.argv)==1:classify()
