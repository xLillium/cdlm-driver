"""Tie observed frontages to the same BD TOPO polygons and roof cuts as town.

The panorama sequence is a visual survey, never a texture source. Each key
names the building and one exterior segment after town's 12 cm simplification.
Bay proportions are estimates. Heights and gradients come from the game TIN
and IGN LiDAR. X is viewer's right, depth is inward, height is NGF relative.
"""
from geo import *
from meshpack import Batch
from roofmesh import SurveyRoof
from collections import defaultdict
from transfer import Projection
import sys
import inscriptions
from gambetta_roofs import corrected, HIPS

FRONTS={
 (327507,5):'patisserie',(327522,1):'rabelais',(327522,0):'pignon',
 (327507,0):'cave',(327505,3):'vert',(327508,1):'assurances',
 (327509,3):'apostrophe',(327510,1):'banque',(327511,8):'balcon',
 (327512,0):'galerie',(327513,0):'robes',(327515,0):'divine',
 (327517,1):'boucher',(327517,0):'porche',(327523,0):'cafe',
 (327781,3):'fromagerie',(327781,2):'tourelle',(327783,0):'vins',
 (327786,1):'beaute',(327786,0):'beauterive',(327790,0):'onze',
 (327792,0):'halles',(327792,1):'passage',(327797,0):'pause',
 (327797,8):'retour',(327799,0):'boulanger',(327798,4):'coiffure',
 (327798,5):'roumer',(327722,4):'pavillon',(327722,0):'concierge',
 (327722,2):'pavillonrue'
}
SIDES={(f'batiment.{n}',j) for n,j in FRONTS}
def site(hips_only=False):
    data=json.loads((WORK/'land.json').read_bytes())
    roofs=json.loads((WORK/'roofs.json').read_bytes())
    field=np.load(WORK/'terrain.npy')
    survey={b['id']:b for b in data['buildings']}
    # Establish the datum before excavation. Sampling the finished steps
    # here would sink the wall a second time on each rebuild.
    from geo import OUT
    source='subgrade' if (OUT/'subgrade.bin.gz').exists() else 'land'
    street=Projection(('paving','sidewalk','road','cobbles','parking','path','ground'),clip=box(0,-100,200,40),source=source)
    faces={}
    for (n,j),label in FRONTS.items():
        key=f'batiment.{n}'
        b=survey[key]
        poly=shp.orient_polygons(Polygon(b['pts'],b['holes']).simplify(.12))
        roof=SurveyRoof(corrected(roofs[key],poly),poly,defaultdict(Batch),'slate',[1,1,1],True)
        a,q=np.array(poly.exterior.coords)[j:j+2]
        cuts=roof.outline(q,a)
        L=math.dist(q,a);dr=(a-q)/L;normal=np.array([-dr[1],dr[0]])
        ls=np.linspace(.05,L-.05,24)
        points=q+ls[:,None]*dr+normal*.29
        y=street.lookup(points)
        raw=sample(field,*points.T)
        y=np.where(np.abs(y-raw)<.63,y,raw+.068)
        base=round(float(np.median(y)),3)
        profile=[[l,r,h-base,k-base] for l,r,h,k,_ in cuts]
        faces[label]=dict(building=key,edge=j,origin=pack([q[0],-q[1],base]),angle=math.atan2(-dr[1],dr[0]),
                          length=L,outline=pack(profile),ground=pack(y-base))
        print(f'{label:14s}',n,j,*pack(q),*pack(a),f'w={L:.2f} g={base} {y[0]-base:+.2f}/{y[-1]-base:+.2f} e={np.array(profile)[:,2:].min():.2f}')
    extra={}
    for b in data['buildings']:
        p=Polygon(b['pts'])
        if p.distance(Point(145,-47))<29:extra[b['id']]=b['pts']
    dst=ROOT/'blender_src/gambetta_site.json'
    if hips_only:
        # An eave fix must leave every mapped sill, street level and
        # existing survey frame intact, including millimetre rounding.
        original=json.loads(dst.read_bytes())
        for name,f in faces.items():
            if f['building'] not in HIPS:continue
            old=original['facades'][name]
            assert all(old[k]==f[k] for k in ('building','edge','origin','angle','length'))
            old['outline']=f['outline']
        dump(dst,original)
        return
    dump(dst,{'origin':[100,40,41],'facades':faces,'nearby':extra})
    inscriptions.build()
if __name__=='__main__':site('--hips' in sys.argv)
