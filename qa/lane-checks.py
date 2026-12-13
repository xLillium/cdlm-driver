"""Check lateral offset to the measured walls, public surveys and laser samples."""
from survey import *
import sys
from shapely.ops import nearest_points
from points import around
from collections import Counter
import network
D,nodes=network.read_roads();O={e['id']:e['tags'] for e in osm() if 'tags' in e}
issues=json.loads((ROOT/'artifacts/streets.json').read_bytes())['problems']
b={i:(g,p) for i,g,p in approved_buildings()}
cnt=Counter(n for w in D['ways'] for n in w['ns'])
for j,it in enumerate(issues):
 if len(sys.argv)>1 and str(j) not in sys.argv[1:]:continue
 w=next(w for w in D['ways'] if w['id']==it['id']); x,z=it['issue']['pos']
 coords=np.array([nodes[n] for n in w['ns']]);l=LineString(coords)
 print(j,it['name'],w['id'],w['width'],w['source'])
 print([(n,*np.round(nodes[n],2).tolist(),cnt[n],round(l.project(Point(nodes[n])),1)) for n in w['ns'] if np.linalg.norm(nodes[n]-[x,z])<46])
 near=Point(x,z).buffer(40)
 g=shp.union_all([g for g,v in b.values() if near.intersects(g)])
 ig=shp.union_all([g for key,g,v in roads() if near.intersects(g) and (key==w['source'] or key!=w['source'] and v.get('largeur_de_chaussee') and g.distance(Point(x,z))<9 and v['nature'] not in ['Sentier','Escalier','Piste cyclable'])])
 p=around(x,z,24)
 s0=l.project(Point(x,z))
 def fmt(x):return str(round(float(x),1)) if abs(x)<8 else ' '
 for s in np.arange(max(0,s0-12),min(l.length,s0+12)+.0001,3.0):
  a,t=linepos(coords,s)
  u=np.array([-t[1],t[0]])
  pr=Point(a)
  ray=lambda f:LineString((a,a+f*u*9))
  h=nearest_points(pr,ig)[1] if not ig.is_empty else pr
  sig=lambda z:z if z<=9 else 9
  dn,dp=sig(g.intersection(ray(-1)).distance(pr)),sig(g.intersection(ray(1)).distance(pr))
  sub=p[(np.abs((p[:,:2]-a)@t)<.9)&(p[:,3]==2)]
  px=(sub[:,:2]-a)@u
  ret=''.join('X' if g.contains(Point(a+u*q)) else '*' if np.any(np.abs(px-q)<.13) else '-' for q in np.arange(-3,3.01,.25))
  print(f'{s:5.1f} {a[0]:7.2f} {a[1]:7.2f} {u[0]:5.2f} {u[1]:5.2f}  {fmt(-dn):>4} |{ret[:12]}|{ret[12:]}| {fmt(dp):>4}   IGN {fmt((np.array(h.coords[0])-a)@u):>4}     to {h.x:.2f} {h.y:.2f}')
