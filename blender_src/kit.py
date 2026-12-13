"""Shared authoring/export for independent, instanced street props."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from landmark_lib import *
class Kit(Scene):
    def __init__(self,name):
        super().__init__(name)
        self.name=name
        self.origins={}
    def item(self,group,label,origin=(0,0,0)):
        self.section(group,label)
        self.origins[label]=origin
    def write(self,notes=None):
        if self.part:self.part.finish()
        objs=[p.ob for p in self.parts if p.ob]
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objs:
            assert ob.name in self.origins,ob.name
            p=Vector(self.origins[ob.name])
            for v in ob.data.vertices:v.co-=p
            ob.location=p
            ob.select_set(True)
            ob.data.calc_loop_triangles()
            bad=[i for i in ob.data.loop_triangles if i.area<1e-10]
            assert not bad,(ob.name,'degenerate faces',len(bad))
            assert ob.scale==Vector((1,1,1))
        bpy.context.view_layer.objects.active=objs[0]
        for im in bpy.data.images:
            if im.source=='FILE' and not im.packed_file:im.pack()
        for area in bpy.context.screen.areas:
            if area.type=='VIEW_3D':
                r=area.spaces.active.region_3d
                r.view_distance=9;r.view_location=(0,0,1.4)
                area.spaces.active.shading.color_type='VERTEX'
        bpy.context.scene['notes']=notes or ''
        bpy.ops.wm.save_as_mainfile(filepath=str(BUILD/(self.name+'.blend')),compress=True)
        dst=DEST/(self.name+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',use_selection=True,
            export_apply=True,export_materials='EXPORT',export_texcoords=True,
            export_vertex_color='ACTIVE',export_normals=True,export_tangents=False,
            export_image_format='AUTO',export_animations=False,export_yup=True)
        with dst.open('rb') as f:
            size,=struct.unpack_from('<I',f.read(20),12);gltf=json.loads(f.read(size))
        report={'asset':self.name,'triangles':sum(len(o.data.loop_triangles) for o in objs),
                'draws':sum(len(m['primitives']) for m in gltf['meshes']),
                'parts':{o.name:len(o.data.loop_triangles) for o in objs},'bytes':dst.stat().st_size}
        print('KIT',report)
        out=ROOT/'qa/street';out.mkdir(exist_ok=True)
        (out/(self.name+'.json')).write_text(json.dumps(report,indent=2),encoding='utf-8')
        return report
