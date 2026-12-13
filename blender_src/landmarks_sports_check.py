"""Numerically trace sports entrances, steps, public paths and graded surfaces.

Run with the project virtualenv. No game code or terrain data are modified.
The centre crop uses the same metre grid as the game's terrain stamp pass.
"""
import json,sys
from pathlib import Path
import cv2,numpy as np,shapely
from scipy.ndimage import map_coordinates
import landmarks_sports_site as D
import landmarks_school_site as U
from landmarks_sports_site import Q,P,T,H,R,V

QA=Q.ROOT/'qa'/'landmarks'
SITE=D.assemble()
for key,rows in U.campus().data.items():SITE.data[key].extend(rows)
lap=U.track(24.68,54)
ROUTES={
 'college':{
   'collège · parvis':(U.A,[(0.,8.),(-1.07,5.347),(-3.421,2.77),(-8.031,2.852),(-9.958,1.694)]),
   'collège · préau':(U.N,[(-10.75,.41),(10.75,.41)])},
 'gymnase':{
   'Mistrais · tour de piste':(U.T,lap+[lap[0]]),
   'Mistrais · ligne droite':(U.T,[(29.,-44.45),(29.,9.85)]),
   'Mistrais · plateaux':(U.F,[(-32.8,20.7),(-32.8,38.757),(-58.529,38.757),(-58.453,57.11),
                   (-58.352,60.737),(-48.,65.513),(-39.,67.899),(-38.107,71.5)]),
   'Mistrais · accès COSEC':(U.F,[(5.,20.05),(6.31,23.12),(11.64,32.427),(18.968,44.385),
                   (20.55,48.473),(20.646,63.827)]),
   'Mistrais · arceaux à vélos':(U.F,[(21.36,62.028),(27.144,61.893),(29.2,59.86),(33.72,59.758)])},
 'sports':{
   'La Joyeuse':(H,[(8.809,-19.56),(9.061,-15.903),(9.021,-11.243)]),
   'court ouest':(T,[(4.927,-21.214),(1.975,-19.6),(-1.921,-19.03),(-1.921,-17.35),(-8.27,-12.051),
                    (-9.215,-2.047),(-15.909,-1.34),(-15.919,6.214),(-8.917,11.023)]),
   'court est':(T,[(4.927,-21.214),(1.814,-19.121),(1.814,-17.265),(8.58,-10.922),
                    (8.412,-2.373),(15.884,-1.46),(15.884,5.74),(9.248,11.363)])},
 'stade':{
   'Pichard-Goujon · gauche':(P,[(-16.61,-43.154),(-14.76,-38.92),(-14.319,-34.822),
                    (-12.474,-34.836),(-12.474,-39.919),(-10.74,-39.919),(-1.922,-39.92)]),
   'Pichard-Goujon · droite':(P,[(16.86,-43.214),(13.193,-37.953),(13.174,-34.945),
                    (11.162,-34.945),(11.162,-39.955),(9.987,-39.94),(3.675,-39.941)]),
   'honneur · depuis la tribune':(P,[(-14.32,-34.658),(-3.595,-34.696),(-3.527,-29.66),
                    (4.169,1.93),(52.41,31.758),(54.17,34.859),(54.77,38.126)]),
   'honneur · ouverture nord':(P,[(-12.864,38.219),(-12.836,33.19),(-13.908,22.94),(-18.414,2.4)]),
   'entraînement':(P,[(-86.396,-43.081),(-86.444,-39.72),(-85.615,-37.08),(-83.042,-32.95),
                    (-87.154,-1.37),(-90.615,26.243),(-103.171,36.153),(-115.984,43.762),(-115.922,46.881)]),
   'Rivery Santerre · côté ouest':(R,[(-42.231,-54.343),(-36.457,-54.058),(-27.66,-52.122),
                    (-10.113,-21.788),(-6.486,25.233),(-34.11,47.78),(-42.06,46.682)]),
   'Rivery Santerre · en-but':(R,[(.241,-68.206),(.279,-62.731),(1.42,-52.43),(.68,-30.087),
                    (.193,25.903),(-.74,46.682),(-.798,52.92)]),
   'voie publique au dos de la tribune':(P,[(-145.113,-42.834),(-2.191,-43.112),(50.66,-43.31)]),
   'chemin vers les vestiaires':(V,[(11.697,33.527),(13.266,8.981),(-16.529,9.538),(-15.517,-13.751)])}}


def raster():
    dem=np.load(Q.ROOT/'data'/'work'/'grade.npy',mmap_mode='r')
    middle=np.array(dem.shape[::-1],float)*.5-.5
    stamps=SITE.data['stamps']
    # Preserve the nominal 3000 m local inset independent of the wide map.
    extent=dem.copy()
    for rec in stamps:
        ring=np.asarray(rec['ring'])*[1,-1]+middle
        d=rec['feather']
        lo=np.floor(ring.min(0)-d-2).astype(int)
        hi=np.ceil(ring.max(0)+d+2).astype(int)
        patch=extent[lo[1]:hi[1],lo[0]:hi[0]]
        mask=np.zeros(patch.shape,dtype='uint8')
        cv2.fillPoly(mask,[np.int32(np.round(ring)-lo)],1)
        w=np.clip(1-cv2.distanceTransform(1-mask,cv2.DIST_L2,5)/d,0.,1.)
        v,u=np.where(w>0)
        h=Q.height(rec['plane'],u+lo[0]-middle[0],middle[1]-v-lo[1])
        patch[v,u]+=(h-patch[v,u])*w[v,u]
    return extent,middle


def sample(terrain,e,n):
    dem,mid=terrain
    return map_coordinates(dem,[mid[1]-n,e+mid[0]],order=1)


def trace(frame,route,terrain):
    line=shapely.LineString([frame.xy(x,y) for x,y in route])
    d=np.arange(0.,line.length,.05)
    body=shapely.line_interpolate_point(line,d)
    xy=shapely.get_coordinates(body)
    e,n=xy.T
    z=sample(terrain,e,n)
    skin=np.zeros(e.shape,dtype=bool)
    for row in SITE.data['floors']:
        m=shapely.intersects_xy(shapely.Polygon(row['ring']),e,n)
        z[m]=np.maximum(z[m],Q.height(row['plane'],e[m],n[m]))
        skin|=m
    contacts=[]
    for row in SITE.data['solids']:
        r=shapely.Polygon(row['ring'])
        if line.distance(r)>.331:continue
        gap=shapely.distance(body,r)
        m=(z<row['top']-.18)&(z+1.79>row['base'])&(gap<.31)
        if not m.any():continue
        first=np.where(m)[0][0]
        contacts.append((row['name'],round(float(d[first]),3),np.round(xy[first],3).tolist()))
    info={'length':round(line.length,3),'points':len(xy),'contacts':contacts,'maxDelta':round(float(abs(np.diff(z)).max()),3),
          'low':round(float(z.min()),3),'high':round(float(z.max()),3)}
    return info,np.column_stack([xy,z,skin])


def coverage(terrain):
    evidence={}
    for row in SITE.data['floors']:
        polygon=shapely.Polygon(row['ring'])
        a,b,d,e=polygon.bounds
        north,east=np.mgrid[b:e:.24,a:d:.24]
        mask=shapely.contains_xy(polygon.buffer(-.084),east,north)
        val=sample(terrain,east[mask],north[mask])
        ground=Q.height(row['plane'],east[mask],north[mask])
        delta=val-ground
        evidence[row['name']]={'points':len(val),'terrainAboveSurface':int(np.sum(delta>.003)),
            'maxIntrusion':round(max(0.,float(delta.max())),4)}
    return evidence


def context(folder):
    """Audit the final terrain and nearby supplied building and tree contacts."""
    data=json.loads((folder/'land.json').read_bytes())
    dem=np.load(folder/'terrain.npy',mmap_mode='r')
    mid=-np.array(data['extent'][:2],dtype=float)-.5
    outlines=[];names=[]
    for building in data['buildings']:
        if building['id']=='batiment.327502':continue
        for ring in building.get('walls',[building['pts']]):
            if len(ring)<3:continue
            outlines.append(shapely.LineString(np.array(ring)*[1.,-1.]))
            names.append(building['id'])
    walls=shapely.STRtree(outlines)
    trees=np.array(data['trees'])
    trunks=shapely.points(trees[:,0],-trees[:,1])
    index=shapely.STRtree(trunks)
    radius=np.clip(trees[:,4]*.059,.10,.46)
    def nearby(path):
        line=shapely.LineString(path)
        hit=walls.query(line,predicate='dwithin',distance=.31)
        candidates=index.query(line,predicate='dwithin',distance=.78)
        near=candidates[(shapely.distance(line,trunks[candidates])-radius[candidates])<.31]
        return {'walls':[names[i]for i in hit],'trunks':np.round(trees[near,:2]*[1,-1],3).tolist()}
    return (dem,mid),nearby


if __name__=='__main__':
    wide='--wide'in sys.argv
    if wide:source,nearby=context(Q.ROOT/'data'/'wide')
    else:source=raster()
    tests={'coverage':coverage(source),'traces':{}}
    traces={}
    for label,roads in ROUTES.items():
        for i,(name,(frame,path)) in enumerate(roads.items()):
            summary,points=trace(frame,path,source)
            if wide:summary['neighbours']=nearby(points[:,:2])
            tests['traces'][name]=summary
            traces[label+'_'+str(i)]=points.astype('float32')
            print(name,summary)
    print(tests['coverage'])
    if not wide:np.savez_compressed(QA/'landmark_sports_path.npz',**traces)
    file='landmark_sports_wide.json' if wide else 'landmark_sports_walk.json'
    (QA/file).write_text(json.dumps(tests,ensure_ascii=False,indent=2),encoding='utf8')
    assert all(not q['contacts'] and q['maxDelta']<.236 for q in tests['traces'].values())
    assert all(q['terrainAboveSurface']==0 for q in tests['coverage'].values())
    if wide:assert not any(any(q['neighbours'].values())for q in tests['traces'].values())
