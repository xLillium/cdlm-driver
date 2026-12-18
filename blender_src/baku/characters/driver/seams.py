"""Audit garment contact distances on the neutral assembled meshes."""
import sys
sys.dont_write_bytecode=True
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from atelier import *
from mathutils.bvhtree import BVHTree
for key in ('driver','walker'):
    bpy.ops.wm.open_mainfile(filepath=str((OUT if '--draft' in sys.argv else EDITABLE)/('vehicle_'+key+'.blend')))
    all_parts=[]
    for o in bpy.data.objects:
        if o.type!='MESH':continue
        vs=[o.matrix_world@v.co for v in o.data.vertices]
        tri=[t.vertices[:] for t in o.data.loop_triangles]
        all_parts.append((o.name,vs,np.array(vs).min(axis=0),np.array(vs).max(axis=0),BVHTree.FromPolygons(vs,tri,all_triangles=True)))
    fail=[]
    for name,vs,lo,hi,tree in all_parts:
        near=.02;other=None
        for label,_,l,h,bvh in all_parts:
            if name==label or (lo-h>near).any() or (l-hi>near).any():continue
            if tree.overlap(bvh):
                near=0;break
            for v in vs:
                dist=bvh.find_nearest(v,near)[3]
                if dist is not None and dist<near:near=dist;other=label
        if near>.0001:fail.append([name,round(near*1000,2),other])
    print(key,len(fail),json.dumps(fail),flush=True)
    (OUT/(key+'-seams.json')).write_text(json.dumps(fail,indent=2))
