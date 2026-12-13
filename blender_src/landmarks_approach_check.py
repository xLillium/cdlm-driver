"""Numerically test the lower Loire towpath, N stair and switchback.

This reconstructs the game's one-metre terrain stamps using only a local crop
of the road grade raster. Existing maps are read-only. Uses the project venv.
"""
import json
from pathlib import Path
import cv2,numpy as np,shapely
from scipy.ndimage import map_coordinates
import landmarks_approach_site as A
from landmarks_approach_site import Q,STAIR,FIRST,LAST,HI,LO,Y0,Y1,S,N

QA=Q.ROOT/'qa'/'landmarks'
CENTRE=np.array([1499.5,1499.5])
SHIFT=np.array([1160,1745])
P=A.assemble()
ROUTES={
 'rive droite':[N.xy(-19.1,-3.57),N.xy(-5.4,-4.31),N.xy(15.91,-5.509)],
 'rive gauche':[S.xy(-14.,-3.59),S.xy(15.9,-3.656)],
 'escalier':[N.xy(23.59,50.681),STAIR.xy(-4.,-.644),STAIR.xy(LAST,-.644),
             STAIR.xy(10.429,-.644),N.xy(14.707,66.647),N.xy(13.461,72.192),N.xy(13.598,75.016)],
 'lacets':[N.xy(a,b)for a,b,h in A.CYCLE]}


def raster():
    dem=np.load(Q.ROOT/'data'/'work'/'grade.npy',mmap_mode='r')
    fp=dem[SHIFT[1]:SHIFT[1]+603,SHIFT[0]:SHIFT[0]+484].copy()
    for rec in P.data['stamps']:
        ring=np.asarray(rec['ring'])*[1,-1]+CENTRE-SHIFT
        mask=np.zeros(fp.shape,dtype='uint8')
        cv2.fillPoly(mask,[np.int32(np.round(ring))],1)
        w=np.clip(1-cv2.distanceTransform(1-mask,cv2.DIST_L2,5)/rec['feather'],0,1)
        v,u=np.where(w>0)
        h=Q.height(rec['plane'],u+SHIFT[0]-CENTRE[0],CENTRE[1]-v-SHIFT[1])
        fp[v,u]+=(h-fp[v,u])*w[v,u]
    return fp


def sample(dem,xy):
    e,n=np.asarray(xy).T
    return map_coordinates(dem,[CENTRE[1]-SHIFT[1]-n,e+CENTRE[0]-SHIFT[0]],order=1)


def inspect(label,path,dem):
    points=np.asarray(path)
    line=shapely.LineString(path)
    d=np.arange(0.,line.length,.05)
    body=shapely.line_interpolate_point(line,d)
    xy=shapely.get_coordinates(body)
    e,n=xy.T
    z=sample(dem,xy)
    ground=z.copy()
    for row in P.data['floors']:
        m=shapely.intersects_xy(shapely.Polygon(row['ring']),e,n)
        z[m]=np.maximum(z[m],Q.height(row['plane'],e[m],n[m]))
    contacts=[]
    for row in P.data['solids']:
        r=shapely.Polygon(row['ring'])
        gap=shapely.distance(body,r)
        m=(z<row['top']-.18)&(z+1.79>row['base'])&(gap<.31)
        if not m.any():continue
        first=np.where(m)[0][0]
        contacts.append((row['name'],round(float(d[first]),3),np.round(xy[first],3).tolist()))
    info={'length':round(line.length,3),'points':len(xy),'contacts':contacts,'maxDelta':round(float(abs(np.diff(z)).max()),3),
          'low':round(float(z.min()),3),'high':round(float(z.max()),3)}
    if label=='escalier':
        u,v=STAIR.uv(e,n)
        stair=(u>FIRST+.018)&(u<LAST-.03)
        difference=ground[stair]-Q.height(A.STAIR_PLANE,u[stair],v[stair])
        info['maxTerrainAboveStair']=round(float(max(0.,difference.max())),3)
        info['width']=round(Y1-Y0,3)
    print(label,info)
    return info


if __name__=='__main__':
    for key in P.data:
        for record in P.data[key]:
            polygon=shapely.Polygon(record['ring'])
            assert polygon.is_valid and polygon.exterior.is_ccw,(key,record)
    source=raster()
    np.savez_compressed(QA/'landmark_banks.npz',shift=SHIFT,
                        ngf_cm=np.uint16(np.round(source*100)))
    tests={n:inspect(n,path,source)for n,path in ROUTES.items()}
    (QA/'landmark_approach_walk.json').write_text(json.dumps(tests,ensure_ascii=False,indent=2),encoding='utf8')
    assert all(not q['contacts'] and q['maxDelta']<.236 for q in tests.values())
