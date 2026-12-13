"""Verify the sampled path against the actual exported castle and park triangles.

First run landmark_walk.py with the project's .venv. Then run this script in
headless Blender. Imported assets are read only. The generated marker report
counts clearance conflicts and disconnected floors along the survey route.
"""
import json,sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from landmark_lib import QA,DEST
from landmark_chateau import ORIGIN

bpy.ops.wm.read_factory_settings(use_empty=True)
for label in ('chateau','jardins'):
    bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_'+label+'.glb')))
bpy.context.view_layer.update()
dst=bpy.context.evaluated_depsgraph_get()
trees=[(ob.name,BVHTree.FromObject(ob,dst),ob.matrix_world.inverted())
        for ob in bpy.context.scene.objects if ob.type=='MESH']
path=np.load(QA/'landmark_path.npz')
pts=path['samples']-np.asarray(ORIGIN)
distance=path['distances']
walls=[]
missing=[]
peak=0.
offsets=[]
clearance=float('inf')
for i,p in enumerate(pts):
    if i==0:continue
    nearest=1e6
    above=1e6
    wall=1e6
    for name,bvh,inv in trees:
        pt=inv@Vector(p)
        up=(inv.to_3x3()@Vector((0.,0.,1.))).normalized()
        hit,normal,index,d=bvh.ray_cast(pt+up*.364,-up,1.154)
        if hit is not None:nearest=min(nearest,d)
        hit,normal,index,d=bvh.ray_cast(pt+up*.364,up,3.)
        if hit is not None:
            above=min(above,d+.364)
        # Body clearance begins above the permitted step rise. The ankle
        # envelope can overlap the next tread when rising on a smooth ramp.
        for level in (.643,.844,1.095,1.387,1.528):
            hit,normal,index,d=bvh.find_nearest(pt+up*level,.46)
            if hit is not None:
                # The stone tread immediately below the feet is intentional.
                if (hit-pt).dot(up)<.21:continue
                wall=min(wall,d)
    if nearest>.604 and distance[i]>.93:
        missing.append((i,round(distance[i],3),p.tolist(),round(nearest,3)))
    if above<1.787 or wall<.274:
        walls.append((i,round(distance[i],3),p.tolist(),round(above,3),round(wall,3)))
    if nearest<1.:
        peak=max(peak,abs(nearest-.364))
        offsets.append((i,float(distance[i]),.364-nearest))
    clearance=min(clearance,above)


def group(samples):
    result=[]
    prev=-5
    for i,*entry in samples:
        if i-prev>2:result.append([*entry,entry[0]])
        else:result[-1][-1]=entry[0]
        prev=i
    return result


errors=np.array(offsets)
def worst(start,end):
    a=errors[(errors[:,1]>=start)&(errors[:,1]<end)]
    return {'length':round(end-start,3),
            'minMaxZTriangleAbovePlane':np.round([a[:,2].min(),a[:,2].max()],4).tolist(),
            'p95AbsoluteError':round(float(np.quantile(abs(a[:,2]),.95)),4),
            'largestDeviationAtENU':np.round(path['samples'][int(a[abs(a[:,2]).argmax(),0])],4).tolist()}


report={'input':'landmark_chateau.glb, landmark_jardins.glb',
        'samples':len(pts)-1,'length':round(distance[-1],3),
        'maxGroundError':round(peak,3),'lowestCeiling':round(clearance,3),
        'segments':[worst(a,b) for a,b in [(0,15),(15,30),(30,155),(155,198.47)]],
        'missingFloorSegments':group(missing),'contactSegments':group(walls)}
(QA/'landmark_bvh.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print('Baked route',report)
assert not missing and not walls, 'Check castle walk clearance against the latest GLBs'
