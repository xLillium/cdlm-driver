"""Direct mesh clearance checks across and beneath the two bridge exports.

Load the final GLB files in a clean background Blender. The road strip and
lower towpaths are supplied by the game. Probe from their modelled profiles
against the actual stone, steel, underdeck and bank geometry at both LODs.
"""
import json,sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import landmarks_approach_site as A
from landmark_bridge import SOUTH,NORTH,P,L,deck
from landmark_lib import QA,DEST

frame=A.Q.Frame(SOUTH[0],SOUTH[1],A.ANGLE)
UP=Vector((0.,0.,1.))


def load_meshes(low):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sfx='_lod' if low else ''
    for asset in ('bridge','approach'):
        old=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_'+asset+sfx+'.glb')))
        if asset=='approach':
            for ob in bpy.data.objects:
                if ob in old or ob.parent:continue
                ob.rotation_mode='XYZ'
                ob.rotation_euler.z=-A.ANGLE
                ob.location=(*frame.uv(*NORTH[:2]),NORTH[2]-SOUTH[2])
    bpy.context.view_layer.update()
    dst=bpy.context.evaluated_depsgraph_get()
    pairs=[]
    for ob in bpy.context.scene.objects:
        if ob.type=='MESH':
            inv=ob.matrix_world.inverted()
            axis=(inv.to_3x3()@UP).normalized()
            pairs.append((BVHTree.FromObject(ob,dst),inv,axis))
    return pairs


def check(level):
    meshes=load_meshes(level)
    def hit(x,y,z,down=False,dist=13.):
        d=1.e6
        for tree,inv,axis in meshes:
            pt=inv@Vector((x,y,z))
            p,_,_,r=tree.ray_cast(pt,-axis if down else axis,dist)
            if p is not None:d=min(d,r)
        return d
    def body(x,y,z):
        m=1.e6
        for tree,inv,axis in meshes:
            pt=inv@Vector((x,y,z))
            for q in (.643,.844,1.095,1.387,1.54):
                p,_,_,r=tree.find_nearest(pt+axis*q,.591)
                if p is not None and (p-pt).dot(axis)>.237:m=min(m,r)
        return m
    # Trace the usable bridge road including both eleven metre bearing aprons.
    # Densify through each shaft, where the circular stone collar intrudes.
    stations=np.unique(np.r_[np.arange(-11.215,L+11.215,.127),
                    np.hstack([np.arange(s-2.,s+2.,.023)for s in P[1:-1]])])
    xroad=(-2.646,-2.14,-1.5,-.83,-.354,0.,.354,.83,1.5,2.14,2.646)
    min_head=1.e6
    min_rim=1.e6
    walk_error=0.
    clearance=1.e6
    failures=[]
    shoulders=[]
    for s in stations:
        z=deck(s)
        for x in xroad:
            u=hit(x,s,z+.025)+.025
            below=hit(x,s,z+.02,True,1.2)-.02
            min_rim=min(min_rim,below)
            min_head=min(min_head,u)
            if u<2.1 or below<.008 or below>1.16:
                failures.append(('lane',x,float(s),u,below))
        for x in (-3.404,3.404):
            gap=hit(x,s,z+.39,True,1.2)
            step=.39-gap
            delta=abs(step-.141)
            walk_error=max(walk_error,delta)
            wall=body(x,s,z+.141)
            clearance=min(clearance,wall)
            if wall<.31 or delta>.028 or hit(x,s,z+.49)<1.50:
                failures.append(('side',x,float(s),wall,step))
    # Confirm the street-side throat remains wide enough for a .62 m body.
    for y in P[1:-1]:
        room=[]
        for side in (-1,1):
            p=Vector((side*3.06,y,deck(y)+1.165))
            m=1.e6
            for tree,inv,axis in meshes:
                q,n,i,d=tree.ray_cast(inv@p,inv.to_3x3()@Vector((side,0.,0.)),1.57)
                if q is not None:m=min(m,d)
            room.append(round(m+3.06,4))
        shoulders.append(room)
    towpaths={}
    for name,q,v,h in [('right',A.N,-5.24,39.61),('left',A.S,-3.63,39.38)]:
        lowest=1.e6
        samples=0
        for u in np.arange(-8.842,8.843,.05):
            x,y=frame.uv(*q.xy(u,v))
            z=h-SOUTH[2]
            room=hit(x,y,z+.415)+.415
            lowest=min(lowest,room)
            wall=body(x,y,z)
            if wall<.31 or room<1.805:
                failures.append(('towpath',name,float(u),wall,room))
            samples+=1
        towpaths[name]={'samples':samples,'minHeadroomMetres':round(lowest,4)}
    result={'stations':len(stations),'stationRange':[-11.215,L+11.215],
        'carriagewayHalfWidthTested':max(xroad),'verticalRoadProbes':len(stations)*len(xroad),
        'minimumRoadClearanceMetres':round(min_head,4),
        'minimumRoadAboveStructureMetres':round(min_rim,4),
        'walkwaysAtOffsets':[-3.404,3.404],'walkwayProbes':2*len(stations),
        'maxWalkwayErrorMetres':round(walk_error,4),'walkwayMinLateralRoom':round(clearance,4),
        'shaftOuterLimitsLeftRight':shoulders,'towpaths':towpaths,
        'failedSamples':len(failures),'examples':failures[:4]}
    print('Bridge',level,result)
    return result


report={key:check(low) for key,low in [('near',False),('distant',True)]}
(QA/'landmark_bridge_clearance.json').write_text(json.dumps(report,indent=2),encoding='utf8')
assert all(v['failedSamples']==0 for v in report.values())
