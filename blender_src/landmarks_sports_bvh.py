"""Check the playing surfaces and stand access in the actual sports GLBs.

Run in background Blender after landmarks_sports_check.py. This second check
is independent of the contact prisms used by the game. It looks for false
openings or overhangs inside a 1.8 m walking volume, and graded surfaces that
disagree with the meshes.
"""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from landmark_lib import QA,DEST
from landmarks_sports_site import ANCHORS
from landmarks_school_site import ANCHORS as SCHOOL

samples=np.load(QA/'landmark_sports_path.npz')
report={}
for key,anchor in {**SCHOOL,**ANCHORS}.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_'+key+'.glb')))
    bpy.context.view_layer.update()
    dst=bpy.context.evaluated_depsgraph_get()
    trees=[(BVHTree.FromObject(ob,dst),ob.matrix_world.inverted())
        for ob in bpy.context.scene.objects if ob.type=='MESH']
    assert trees
    numeric=[]
    for label in samples.files:
        if not label.startswith(key+'_'):continue
        row=samples[label].astype(float)
        points=row[:,:3]-np.array(anchor)
        on_floor=row[:,3]>.5
        errors=[];offsets=[]
        for i,p in enumerate(points):
            ceiling,height,wall=1.e6,1.e6,1.e6
            for bvh,inv in trees:
                pt=inv@Vector(p)
                up=(inv.to_3x3()@Vector((0.,0.,1.))).normalized()
                hit,normal,index,d=bvh.ray_cast(pt+up*.48,-up,1.121)
                if hit is not None:height=min(height,d)
                hit,normal,index,d=bvh.ray_cast(pt+up*.48,up,3.)
                if hit is not None:ceiling=min(ceiling,d+.48)
                for level in (.663,.905,1.148,1.418,1.548):
                    hit,normal,index,d=bvh.find_nearest(pt+up*level,.441)
                    if hit is not None and (hit-pt).dot(up)>.26:
                        wall=min(wall,d)
            if on_floor[i] and height<1.:
                offsets.append(.48-height)
            failures=[]
            if on_floor[i] and height>.737:failures.append('floor')
            if wall<.274:failures.append('body')
            if ceiling<1.795:failures.append('ceiling')
            if failures:
                errors.append([i,'+'.join(failures),np.round(row[i,:3],3).tolist()])
        summary={'samples':len(points),'samplesInsideFloorMasks':int(on_floor.sum()),
                 'maxRampMeshDifference':round(max([0.]+list(map(abs,offsets))),4),
                 'errors':len(errors),'examples':errors[:3]}
        print(label,summary)
        report[label]=summary
(QA/'landmark_sports_bvh.json').write_text(json.dumps(report,indent=2),encoding='utf8')
assert all(p['errors']==0 and p['maxRampMeshDifference']<.236 for p in report.values())
