"""Blender entry point. The stand-alone Baku pass exchanges only positions."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parents[2])]
import vehicle_people as masters
import vehicle_tailor as tailor
import vehicle_tools as tools
from resident_kit import *
from visages import Visage
from couture import Couture, fit_strap
TMP=PROJECT/'qa/tmp/baku-chars/residents'
TMP.mkdir(parents=True,exist_ok=True)
tools.RUNTIME=tailor.RUNTIME=tools.CHECKS=tailor.CHECKS=TMP
masters.shoes=lambda person,s: None

def actor(k):
    person=masters.Person(k,True)
    w=person.w
    w.__class__=Workshop
    w.pattern=False
    w.brushes=defaultdict(list)
    person.skeleton.__class__=TailoredRig
    portrait=Visage(person)
    dress_limbs(person)
    Couture(person)
    portrait.build()
    for ob in w.objects:
        # Legacy eyebrow/iris pigments are disambiguated in colour packing.
        if ob.name.startswith('Lid margin'):
            side='L' if ob.data.vertices[0].co.y<0 else 'R'
            ob.parent=w.pivots['Blink'+side]
            ob.location=w.centers['Head']-w.centers['Blink'+side]
            for v in ob.data.vertices:v.co+=ob.location
            ob.location=(0,0,0)
    bpy.context.view_layer.update()
    return person

def prepare(p,letter):
    w=p.w
    recipe=dict(path=str(TMP/(letter+'.blend')),brushes=w.brushes)
    (TMP/(letter+'.json')).write_text(json.dumps(recipe,separators=(',',':')))
    bpy.ops.wm.save_as_mainfile(filepath=recipe['path'],compress=True)
    total=defaultdict(int)
    for o in w.objects:
        total[o.users_collection[0].name]+=sum(len(t.vertices)-2 for t in o.data.polygons)
    print(letter,sum(total.values()),dict(total),'sculpt',sum(map(len,w.brushes.values())),flush=True)

def fit_relief(p):
    # Re-seat thin features on the final sculpt. The closest front-facing
    # cheek plane is sampled by rays, leaving wet-eye island positions alone.
    from mathutils.bvhtree import BVHTree
    w=p.w
    face=bpy.data.objects['Facial planes']
    center=w.centers['Head']
    if p.kind in (1,2,4,6):
        # Relax the malar and chin planes along the existing ring topology.
        # Avoid the nose, vermilion, orbital rim and the edge under the chin.
        count=92
        raw=np.array([v.co+center for v in face.data.vertices]).reshape(-1,count,3)
        x,y,z=raw.transpose(2,0,1)
        a=np.abs(y)
        def ramp(t):
            t=np.clip(t,0,1)
            return t*t*(3-2*t)
        blend=ramp((1.595-z)/.013)*ramp((z-raw[0,:,2])/.006)
        blend*=np.maximum(ramp((a-.014)/.016),ramp((1.532-z)/.014))
        blend*=ramp((.033-x)/.043)
        for _ in range(6):
            delta=sum(np.roll(raw,d,axis=axis)-raw for d in (-1,1) for axis in (0,1))
            raw+=delta*blend[:,:,None]*.205
        face.data.vertices.foreach_set('co',np.ascontiguousarray(raw.reshape(-1,3)-np.array(center),dtype='f').ravel())
        face.data.update()
    tree=BVHTree.FromPolygons([v.co+center for v in face.data.vertices],
           [list(f.vertices) for f in face.data.polygons])
    for ob in w.objects:
        name=ob.name.split('.')[0]
        if name in ('Eyebrow','Brow hair','Orbital rim','Lid fold','Vermilion','Cupid line','Alar crease','Naris'):
            for i,v in enumerate(ob.data.vertices):
                if p.kind in (1,2,4,6) and name in ('Vermilion','Cupid line'):
                    v.co.z+=.0011 if p.kind in (2,4) else .00055
                pt=v.co+center
                hit=tree.ray_cast(V((-.174,pt.y,pt.z)),V((1,0,0)))[0]
                if hit is None:continue
                if name in ('Eyebrow','Brow hair'):
                    thick=.00054 if name=='Eyebrow' else .00088
                    v.co.x=hit.x-center.x-thick
                    if name=='Eyebrow':
                        v.co.z+=.0009*(i%3-1)*sin(pi*(i//3)/14)
                        v.co.x-=.00057*(i%3==1)
                elif name in ('Orbital rim','Lid fold','Alar crease'):
                    v.co.x=max(v.co.x,hit.x-center.x-.00049)
                elif name=='Naris':v.co.x=hit.x-center.x-.00055
                elif p.kind in (1,2,4,6):
                    fullness=max(0,1-(pt.y/.024)**2)**.78
                    lift=(.00163,.00202,.0021,.00187,.00113,0.)[i%6] if name=='Vermilion' else .00198
                    v.co.x=hit.x-center.x-.00036-lift*fullness
                else:
                    v.co.x=min(v.co.x,hit.x-center.x-.00026)
            ob.data.update()
        origin=w.centers[ob.parent.name]
        if p.kind in (1,3,5) and ob.parent.name=='HandR':
            # Even resident seeds carry the espresso. Arch the palm over
            # the handle crest, tapering to zero at the wrist and fingertips.
            for v in ob.data.vertices:
                pt=v.co+origin
                arch=ease((pt.z-.733)/.039)*ease((.842-pt.z)/.044)*ease((.043-pt.x)/.031)
                # Roll the thumb side away from the porcelain rim.
                v.co.x+=.003*arch
                v.co.y+=.0115*arch*ease((pt.x+.033)/.019)
        if p.short and name in ('Notched lapel','Pick stitch','Lapel roll','Inset pullover'):
            for v in ob.data.vertices:
                pt=v.co+origin
                tuck=ease((pt.z-1.339)/.051)
                v.co.x+=.028*tuck
                v.co.y*=1-.14*tuck
        if p.short and name in ('Stand','Inner stand','Rolled neck binding'):
            for v in ob.data.vertices:v.co.z-=.026
        if name=='Inset pullover' and not p.short:
            for v in ob.data.vertices:
                pt=v.co+origin
                v.co.x+=.016*ease((pt.z-1.439)/.042)
        if name=='Padded shoulder' or name=='Piped leather':
            for v in ob.data.vertices:
                pt=v.co+origin
                v.co.z-=.0055*ease((pt.z-1.426)/.048)
        if name in ('Folded cashmere','Framed selvedge','Cowl return'):
            for v in ob.data.vertices:
                pt=v.co+origin
                z=pt.z
                forward=ease((-pt.x-.005)/.071)
                zt=ease((z-1.325)/.16)
                crest=sin(144*(z+.017*cos(21*pt.y)+.07*pt.y))
                v.co.x-=forward*((.006+.006*crest)*sin(pi*zt)+.003)
                v.co.z+=forward*(.011*zt-.009*(1-zt))
                side=ease((abs(pt.y)-.035)/.053)*ease((-.009-pt.x)/.049)*bell((z-1.423)/.056)
                v.co.x-=.024*side
                v.co.y+=.004*side*(1 if pt.y>0 else -1)
        if name=='Shell | back and fronts' and p.kind in (1,3,5):
            for v in ob.data.vertices:
                pt=v.co+origin
                factor=1-(.12 if p.kind==5 else .22)*ease((pt.z-1.454)/.03)
                v.co.x*=factor
                v.co.y*=factor
                if p.kind==5:
                    # Roll the shell into the rib knit at the neckline.
                    f=max(0,cos(atan2(pt.y,.004-pt.x)))**3
                    v.co.x*=1-.14*f*ease((pt.z-1.433)/.027)
                    v.co.y*=1-.026*f*ease((pt.z-1.433)/.027)
                # A continuous 18 degree trapezius tangent above the armhole.
                span=max(0,abs(v.co.y)-.055)
                v.co.z-=ease((pt.z-1.36)/.086)*((.011 if p.kind==5 else .036)*span)
        ob.data.update()
    # Align piping with the final drape and hide its return at the shoulder.
    if p.short:
        ob=bpy.data.objects['Framed selvedge']
        edge=bpy.data.objects['Folded cashmere']
        for j in range(54):
            vs=[ob.data.vertices[4*j+i] for i in range(4)]
            off=edge.data.vertices[j].co-sum((v.co for v in vs),V())/4
            for v in vs:v.co+=off
        ob.data.update()

def apply_sculpt(p,letter):
    w=p.w
    raw=np.fromfile(TMP/(letter+'.bin'),dtype='<f4')
    offset=0
    for name in w.brushes:
        ob=bpy.data.objects[name]
        count=len(ob.data.vertices)*3
        ob.data.vertices.foreach_set('co',raw[offset:offset+count])
        ob.data.update()
        offset+=count
    assert offset==len(raw)
    fit_relief(p)
    if p.kind in (2,4):fit_strap(w)
    bpy.context.view_layer.update()

if __name__=='__main__':
    phase,letters=sys.argv[sys.argv.index('--')+1:][:2]
    for letter in letters:
        p=actor('abcdef'.index(letter)+1)
        if phase=='prepare':
            prepare(p,letter)
        else:
            from bake import release
            apply_sculpt(p,letter)
            release(p,letter,TMP,phase)
