"""Independently reopen each editable asset and verify both deformation stacks."""
from pathlib import Path
import bpy
import json
import bmesh
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector

def bvh(objects):
    vertices=[]
    faces=[]
    graph=bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        evaluated=obj.evaluated_get(graph)
        data=evaluated.data
        start=len(vertices)
        vertices.extend(evaluated.matrix_world @ v.co for v in data.vertices)
        data.calc_loop_triangles()
        faces.extend([start+i for i in f.vertices] for f in data.loop_triangles)
    return BVHTree.FromPolygons(vertices,faces,all_triangles=True)

BASE=Path(__file__).resolve().parents[4]
for letter in 'abcdef':
    stem='vehicle_local_'+letter
    stats=json.loads((BASE/'qa/vehicle'/(stem+'.json')).read_text())
    bpy.ops.wm.open_mainfile(filepath=str(BASE/'blender_out'/(stem+'.blend')),load_ui=False)
    obs=bpy.context.scene.objects
    arm=obs['Skeleton']
    assert arm.type=='ARMATURE' and len(arm.data.bones)==21
    assert set(arm.data.bones.keys())==set(stats['parts'])-{'Chassis','HumanSurface'}
    assert len(obs['StreetLOD'].data.polygons)==stats['lodTriangles']
    assert abs(arm.data.bones['Head'].head_local.z-1.611)<1.e-6
    assert all(o.modifiers.get('Deformation') and o.modifiers['Deformation'].object==arm for o in obs if o.type=='MESH')
    for side,sign in [('L',-1),('R',1)]:
        for name,position in [('Upper',(0,.199*sign,1.416)),('Clavicle',(.008,.037*sign,1.433))]:
            assert (arm.data.bones[name+side].head_local-Vector(position)).length<1e-6
    if letter in 'abdf':
        for name in (['Root and crown','Coiled chignon'] if letter=='b' else ['Root and crown']):
            mesh=obs[name].data
            bm=bmesh.new()
            bm.from_mesh(mesh)
            assert all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True)>0
            assert mesh.uv_layers.get('Comb')
            bm.free()
            print(letter,name,len(mesh.vertices),'closed, volume positive')
            surf=bvh([obs[name]])
            assert not surf.overlap(surf), (letter,name,'self-intersection')
    if letter in 'ace':
        garment=bvh([o for o in obs if o.name.startswith(('Shell |','Sleeve'))])
        for sign in (-1,1):
            ys=np.arange(.065,.2,.01)
            zs=[garment.ray_cast((.002,sign*y,1.56),(0,0,-1),.27)[0].z for y in ys]
            slope=np.degrees(np.arctan(-np.polyfit(ys,zs,1)[0]))
            assert 16<=slope<=20,(letter,sign,slope)
            print(letter,'shoulder angle',round(slope,3))
    if letter in 'bd':
        garment=bvh([o for o in obs if o.name.startswith(('Shell |','Notched lapel','Scarf fall','Folded cashmere','Framed selvedge','Lapel roll','Pick stitch','Waist dart','Princess seam','Yoke','Woven stripe','Twisted fringe','Belt','Slant welt','Welt lip','Cowl return'))])
        for name in ['Cross-body strap','Leather centre']:
            pair=bvh([obs[name]]).overlap(garment)
            assert not pair,(letter,name,'intersects garment',pair[:6])
    print(stem,len(obs),'objects with rig, editable sculpt and street proxy',flush=True)
