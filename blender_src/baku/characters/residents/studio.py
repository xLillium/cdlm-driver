"""Light the actual GLB streams, including their packed AO and portrait palette."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[2]))
from vehicle_tools import *
import vehicle_tailor as baker
TMP=PROJECT/'qa/tmp/baku-chars/residents'
mode=sys.argv[-1]
baker.RUNTIME=TMP if mode=='draft' else RUNTIME
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=16
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=2
scene.cycles.use_denoising=True
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.043
scene.render.resolution_percentage=100
scene.render.film_transparent=False
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-.79
world=bpy.data.worlds.new('Loire')
scene.world=world

world.node_tree.nodes.get('Background').inputs[0].default_value=(.17,.22,.33,1)
world.node_tree.nodes.get('Background').inputs[1].default_value=.39
def surface(name,rough,metal,noise,bump,sheen=0,skin=0):
    m=bpy.data.materials.new(name)
    nt=m.node_tree
    bs=nt.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Sheen Weight'].default_value=sheen
    if skin:
        bs.inputs['Subsurface Weight'].default_value=skin
        bs.inputs['Subsurface Scale'].default_value=.003
    vc=nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name='Pigment'
    nt.links.new(vc.outputs[0],bs.inputs['Base Color'])
    if noise:
        tex=nt.nodes.new('ShaderNodeTexNoise')
        tc=nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(tc.outputs['Object'],tex.inputs['Vector'])
        tex.inputs['Scale'].default_value=noise
        tex.inputs['Detail'].default_value=2
        height=nt.nodes.new('ShaderNodeBump')
        height.inputs['Strength'].default_value=.34
        height.inputs['Distance'].default_value=bump
        nt.links.new(tex.outputs['Fac'],height.inputs['Height'])
        nt.links.new(height.outputs[0],bs.inputs['Normal'])
    return m
mats=[surface('Trim',.38,.29,0,0),surface('Tweed',.71,0,460,.00053,.18),
      surface('Denim',.73,0,640,.00038,.13),surface('Palm',.57,0,710,.00011,0,.065),
      surface('Calfskin',.409,.04,318,.00029),surface('Rose',.555,0,985,.000108,0,.072),
      surface('Bronze',.574,0,881,.000138,0,.049),surface('Coiffure',.535,.02,687,.00056,.09),
      surface('Eyes',.398,.02,0,0)]
def resident(i,letter,pose='bind'):
    src,_,batches=baker.dissect('vehicle_local_'+letter)
    if pose=='street':
        # The second draw reuses the portrait joints and has no UV stream.
        src,blob=baker.decode(baker.RUNTIME/('vehicle_local_'+letter+'.glb'))
        prim=src['meshes'][1]['primitives'][0]
        def attr(i):
            desc=src['accessors'][i]
            view=src['bufferViews'][desc['bufferView']]
            fmt={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[desc['componentType']]
            return np.frombuffer(blob,fmt,offset=view['byteOffset'],
                 count=view['byteLength']//np.dtype(fmt).itemsize).reshape((desc['count'],-1)).copy()
        idx=attr(prim['indices'])
        a={key:attr(j) for key,j in prim['attributes'].items()}
    else:
        _,a,idx=batches[0]
    idx=idx.reshape(-1,3)
    xyz=a['POSITION'][:,[0,2,1]]*[-1,1,1]
    nor=a['NORMAL'][:,[0,2,1]]*[-1,1,1]
    c=a['COLOR_0'].astype('f')/65535.
    band=a['_DYE'][:,1].copy()
    eye=(band==0)&(xyz[:,2]>1.595)&(xyz[:,2]<1.607)&(xyz[:,1]<-.069)
    band[eye]=8
    if pose not in ('bind','street'):
        posed=np.fromfile(TMP/(pose+'-'+letter+'.bin'),dtype='<f4').reshape(-1,6)
        assert len(posed)==len(xyz)
        xyz=posed[:,[0,2,1]]*[-1,1,1]
        nor=posed[:,[3,5,4]]*[-1,1,1]
    if pose=='street':band[:]=1
    mesh=bpy.data.meshes.new(letter)
    mesh.from_pydata(xyz.tolist(),[],idx.tolist())
    mesh.update()
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices(nor.tolist())
    for m in mats:mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',np.ascontiguousarray(band[idx[:,0]],dtype='i'))
    color=mesh.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
    color.data.foreach_set('color',c.ravel())
    ob=bpy.data.objects.new(pose+'_'+letter,mesh)
    ob.hide_render=pose!='bind'
    ob.location.x=(i-2.5)*.636
    scene.collection.objects.link(ob)
    return ob
people=[resident(i,c,pose) for pose in (['bind'] if mode=='draft' else ['bind','idle','seated','stride','street']) for i,c in enumerate('abcdef')]
def aim(o,t):
    o.rotation_euler=(V(t)-o.location).to_track_quat('-Z','Y').to_euler()
def lamp(name,location,energy,tint,size,target):
    data=bpy.data.lights.new(name,'AREA')
    o=bpy.data.objects.new(name,data)
    scene.collection.objects.link(o)
    o.location=location
    aim(o,target)
    data.energy=energy
    data.shape='DISK'
    data.size=size
    data.color=tint
lamp('Silk',(-2.87,-3,3.98),522,(1,.85,.67),2.71,(0,0,1.08))
lamp('Northern window',(3.67,-2.62,2.88),232,(.72,.87,1),2.39,(.75,0,1.31))
lamp('Ceiling',(.48,1.62,3.8),344,(1,.91,.77),2.57,(0,0,1.35))
lamp('Rim',(-2.7,1.38,2.57),347,(.62,.78,1),2.4,(-.76,0,1.21))
lamp('Eyes',(.35,-4.32,1.91),112,(1,.93,.87),2.02,(0,0,1.494))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.00185))
ground=bpy.context.object
ground.name='Floor'
stone=bpy.data.materials.new('Slate')
stone.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.044,.062,.088,1)
stone.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.72
ground.data.materials.append(stone)
# Seamless surround for portrait and reverse-camera angles.
bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=6.5,depth=9,location=(0,0,2.5))
bpy.context.object.data.materials.append(stone)
bpy.context.object.name='Surround'
for name,y in [('Front',-10),('Back',10)]:
    cam=bpy.data.cameras.new(name)
    ob=bpy.data.objects.new(name,cam)
    scene.collection.objects.link(ob)
    ob.location=(0,y*.5,1.04)
    aim(ob,(0,0,.887))
    cam.type='ORTHO'
    cam.ortho_scale=3.967
    if name=='Front':scene.camera=ob
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(TMP/'studio.blend'),compress=True)
