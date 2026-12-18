import sys
sys.dont_write_bytecode=True
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from atelier import *

def studio(w,walk):
    sc=w.scene
    sc.render.engine='CYCLES'
    sc.view_settings.exposure=-.55
    sc.cycles.samples=12
    sc.cycles.use_denoising=True
    sc.cycles.max_bounces=4
    sc.cycles.use_adaptive_sampling=True
    sc.cycles.adaptive_threshold=.055
    sc.render.resolution_percentage=100
    sc.render.resolution_x=1440; sc.render.resolution_y=1440
    sc.world=bpy.data.worlds.new("Graphite")
    sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.105,.132,.155,1)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value=.59
    def box(name,p,aim,energy,col,size,height):
        key=bpy.data.lights.new(name,'AREA')
        key.shape='RECTANGLE';key.size=size;key.size_y=height;key.energy=energy;key.color=col
        ob=bpy.data.objects.new(name,key);sc.collection.objects.link(ob)
        ob.location=p
        ob.rotation_euler=(V(aim)-V(p)).to_track_quat('-Z','Y').to_euler()
    aim=(0,0,1.05 if walk else .29)
    offset=Z*aim[2]
    box('Silk',offset+V((-1.4,-1.5,1.65)),aim,108,(1,.89,.75),1.4,1.9)
    box('Fill',offset+V((-.9,1.3,.52)),aim,53,(.70,.86,1),.68,1.68)
    box('Edge',offset+V((1,.52,1.25)),aim,138,(1,.81,.56),.48,1.55)
    box('Strip',offset+V((1,-.98,.42)),aim,68,(.52,.83,1),.34,1.74)
    box('Reflection',offset+V((-1.45,.04,.57)),aim,12,(.95,1,1),1.5,.075)
    cam=bpy.data.cameras.new('Studio');cam.lens=65
    sc.camera=bpy.data.objects.new('Studio',cam);sc.collection.objects.link(sc.camera)
    sc.camera.location=offset+V((-3,-2,.55))*(1.12 if walk else .68)
    sc.camera.rotation_euler=(V(aim)-sc.camera.location).to_track_quat('-Z','Y').to_euler()

def make(walk,only):
    key='walker' if walk else 'driver'
    w=Forge('Touraine | '+key,driver=True);w.kind=0;w.recipes={}
    style(w,walk)
    if walk:Rig(w)
    else:
        w.pivot('Suit',(0,0,0))
        w.pivot('Helmet',(.077,0,.544),'Suit')
        for side in ['L','R']:
            for name in ['Upper','Fore','Grip']:w.pivot(name+side,(0,0,0))
    w.bind('01 | Touraine composite','Head' if walk else 'Helmet')
    shell(w,(-19,0,1637) if walk else (77,0,544))
    if not only:
        tailoring(w,walk)
    studio(w,walk)
    totals=defaultdict(int)
    for o in w.objects:
        totals[o.users_collection[0].name]+=sum(len(p.vertices)-2 for p in o.data.polygons)
    print(key,dict(totals),sum(totals.values()),len(w.objects),flush=True)
    (OUT/(key+'.json')).write_text(json.dumps(w.recipes))
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(key+'-pattern.blend')),compress=True)
if __name__=='__main__':
    make(False,'--helmet' in sys.argv)
    if '--helmet' not in sys.argv:make(True,False)
