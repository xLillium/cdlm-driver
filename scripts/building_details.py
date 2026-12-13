"""Classify roof finish and locate projecting roof furniture from IGN returns.

Output is a material id and geometric measurements. No image pixels leave
the analysis step. A wide, coherent projection on a steep slope is a possible
dormer. Narrow projections are probable flues. Both classes are estimates.
"""
from geo import *
from cloud_cache import crop
from roofscan import predict
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
from scipy.sparse import coo_matrix
from collections import Counter
import cv2,time
@lru_cache(maxsize=3)
def tile(x,z):
    return cv2.imread(str(photo_tile(x,z)))
def material(poly,code):
    p=poly.buffer(-.63,quad_segs=2)
    if p.is_empty:p=poly
    x,z=p.representative_point().coords[0]
    if not(X0<=x<X1 and Z0<=z<Z1):return 'tiles' if code in ('10','12') else 'slate'
    off=np.array(photo_origin(x,z))
    pix=tile(*off)
    origin=np.maximum(0,(np.array(p.bounds[:2])-off)*5).astype(int)
    end=np.minimum(5000,(np.array(p.bounds[2:])-off)*5+1).astype(int)
    m=np.zeros((end[1]-origin[1],end[0]-origin[0]),'u1')
    for g in polys(p):
        coords=[np.int32(np.rint((np.asarray(q.coords)-off)*5-origin-.5)) for q in [g.exterior,*g.interiors]]
        cv2.fillPoly(m,coords,1)
    if not m.any():return 'tiles' if code in ('10','12') else 'slate'
    px=pix[origin[1]:end[1],origin[0]:end[0]][m==1].astype(float)
    b,g,r=px.T
    warm=(r-b>13)&(r-g>6)&(r>62)
    blue=(b-r>4)&(g-r>1)
    if warm.mean()>.36 or warm.mean()>.18 and blue.mean()<.14 and code in ('10','12','19'):
        return 'tiles'
    if np.median(g)>141 and np.median(abs(r-b))<19 and code not in ('20','10','12'):return 'sheet'
    if np.quantile(g,.71)<72:return 'dark'
    return 'slate'
def objects(poly,row):
    if not row or poly.area<20:return []
    facets=row['facets']
    groups=[(i,Polygon(r['ring'],r['holes'])) for i,r in enumerate(facets)]
    walls=poly.boundary
    planes=np.array([r['plane'] for r in facets])
    p=crop(poly.bounds,[1,6]).astype(float)
    if len(p)<75:return []
    roof=predict(groups,planes,p)
    dz=p[:,2]-roof
    ok=(dz>.43)&(dz<3.12)&(p[:,2]<row['span'][1]+2.88)
    if ok.sum()<4:return []
    pts=p[ok];delta=dz[ok]
    n=len(pts)
    tree=cKDTree(pts[:,:2])
    pairs=tree.query_pairs(.438,output_type='ndarray')
    labels=connected_components(coo_matrix((np.ones(len(pairs)),tuple(pairs.T)),shape=(n,n)),directed=False)[1]
    result=[]
    for group in np.flatnonzero(np.bincount(labels)>=5):
        a=pts[labels==group]
        if len(a)>160:continue
        middle=np.median(a[:,:2],axis=0)
        anchor=Point(middle)
        f=min(groups,key=lambda g:g[1].distance(anchor))[0]
        u,v,w=planes[f]
        slope=math.hypot(u,v)
        if slope>.18:t=np.array([-v,u])/slope
        else:t=np.array([1.,0])
        along=(a[:,:2]-middle)@t
        up=(a[:,:2]-middle)@np.array([t[1],-t[0]])
        pwidth,depth=[np.ptp(np.percentile(q,[3,97]))+.115 for q in (along,up)]
        if pwidth>2.66 or depth>2.7 or pwidth<.16 or depth<.13:continue
        cap=np.percentile(a[:,2],91)
        h=cap-u*middle[0]-v*middle[1]-w
        away=walls.distance(anchor)
        if away<.115 or h<.53 or h>2.8:continue
        if pwidth>.84 and depth>.86 and slope>.53 and away>.49:
            kind='lucarne'
        elif pwidth<1.53 and depth<1.22 and h>.56 and len(a)>=5:kind='flue'
        else:continue
        if any(math.hypot(x-middle[0],z-middle[1])<1.72 for _,x,z,*_ in result):continue
        result.append([kind,*pack(middle),round(float(cap),3),round(float(pwidth),3),round(float(depth),3),*pack(t)])
    return result
def main():
    data=json.loads((WORK/'land.json').read_bytes())
    roofs=json.loads((WORK/'roofs.json').read_bytes())
    out={};start=time.time();counts=Counter()
    prior=ROOT/'data/work/rooffinish.json'
    cached=json.loads(prior.read_bytes()) if WIDE and prior.exists() else {}
    for b in sorted(data['buildings'],key=lambda b:[int(b['pts'][0][i]//100) for i in [1,0]]):
        key=b['id'];poly=Polygon(b['pts'],b['holes']).simplify(.12)
        if not poly.is_valid or poly.area<3:continue
        if key in cached and box(-1495,-1495,1495,1495).contains(poly):
            mat=cached[key]['mat'];props=cached[key]['props']
        else:
            mat=material(poly,b['roof'])
            props=objects(poly,roofs.get(key))
        out[key]=dict(mat=mat,props=props)
        counts[mat]+=1;counts.update(x[0] for x in props)
        if len(out)%500==0:print(len(out),round(time.time()-start,1),counts,flush=True)
    print(counts)
    dump(WORK/'rooffinish.json',out)
if __name__=='__main__':main()
