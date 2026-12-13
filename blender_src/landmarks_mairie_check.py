"""Trace both mairie flights and the barred centre, then probe the exported mesh.

Run once with project Python to record the approach from Place du 14 Juillet.
Run the same script in Blender to check a pedestrian against the triangles.
"""
import json
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
QA=ROOT/'qa'/'landmarks'
TRACE=QA/'landmark_mairie_path.npz'
OUTPUT=QA/'landmark_mairie_walk.json'


def terrain_check():
    import landmarks_sports_check as C
    terrain,nearby=C.context(ROOT/'data'/'wide')
    C.SITE=C.Q.assemble()
    points={}
    report={}
    for name,x in [('left',-.94),('right',.94),('divider',0.)]:
        stats,row=C.trace(C.Q.TOWN,[(x,-12.226),(x,-6.826)],terrain)
        stats['neighbours']=nearby(row[:,:2])
        stats['localX']=x
        assert not any(stats['neighbours'].values()) and stats['maxDelta']<.236
        names=[a[0] for a in stats['contacts']]
        assert names==(['Mairie · mains courantes centrales'] if name=='divider' else [])
        report[name]=stats
        points[name]=row
    np.savez_compressed(TRACE,**points)
    OUTPUT.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')


def mesh_check():
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    report=json.loads(OUTPUT.read_text(encoding='utf8'))
    path=np.load(TRACE)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'public'/'assets'/'landmark_mairie.glb'))
    bpy.context.view_layer.update()
    world=bpy.context.evaluated_depsgraph_get()
    trees=[(BVHTree.FromObject(ob,world),ob.matrix_world.inverted())
           for ob in bpy.context.scene.objects if ob.type=='MESH']
    assert trees
    for name,stats in report.items():
        row=path[name]
        blocked=0
        differences=[]
        for e,n,z,skin in row:
            point=Vector((e-188.2,n-.5,z-40.7))
            nearest,step=1.e6,1.e6
            for bvh,inv in trees:
                p=inv@point
                up=(inv.to_3x3()@Vector((0.,0.,1.))).normalized()
                if skin and name!='divider':
                    hit,_,_,d=bvh.ray_cast(p+up*.48,-up,1.121)
                    if hit is not None:step=min(step,d)
                for level in (.64,.83,1.02,1.21,1.4,1.59):
                    hit,_,_,d=bvh.find_nearest(p+up*level,.31)
                    if hit is not None:nearest=min(nearest,d)
            blocked+=int(nearest<.31)
            if skin and name!='divider':differences.append(abs(.48-step))
        stats.update(meshContacts=blocked,meshFloorSamples=len(differences),
                     maxRampMeshDifference=round(max(differences,default=0.),4))
        print(name,stats)
        assert bool(blocked)==(name=='divider')
        assert stats['maxRampMeshDifference']<.236
    OUTPUT.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')


if __name__=='__main__':
    try:import bpy
    except ImportError:terrain_check()
    else:mesh_check()
