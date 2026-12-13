"""Short, headless studio checks for the editable vehicle and driver models."""
import sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from vehicle_tools import *


def aim(obj,location,target):
    obj.location = location
    obj.rotation_euler = (V(target)-V(location)).to_track_quat('-Z','Y').to_euler()

def render(model,view):
    bpy.ops.wm.open_mainfile(filepath=str(EDITABLE/('vehicle_'+model+'.blend')))
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 32
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 5
    sc.cycles.transparent_max_bounces = 5
    sc.cycles.transmission_bounces = 4
    sc.cycles.sample_clamp_indirect = 4
    devices = bpy.context.preferences.addons['cycles'].preferences
    devices.compute_device_type = 'OPTIX'
    devices.get_devices()
    for dev in devices.devices:
        dev.use = dev.type=='OPTIX'
    sc.cycles.device = 'GPU' if any(d.use for d in devices.devices) else 'CPU'
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 720
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.world = bpy.data.worlds.new('Studio sky')
    sky = sc.world.node_tree.nodes.get('Background')
    sky.inputs[0].default_value = (.58,.7,.87,1)
    sky.inputs[1].default_value = .46
    driver = model=='driver'
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.243 if driver else -.001))
    floor = bpy.data.materials.new('Slate backdrop')
    p = floor.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (.082,.095,.123,1)
    p.inputs['Roughness'].default_value = .42
    bpy.context.object.data.materials.append(floor)
    def light(loc,power,color,size,height):
        area = bpy.data.lights.new('Bounce','AREA')
        area.energy = power
        area.shape = 'RECTANGLE'
        area.color = color
        area.size = size
        area.size_y = height
        obj = bpy.data.objects.new('Softbox',area)
        sc.collection.objects.link(obj)
        aim(obj,loc,(0,0,.7))
    light((-2,1.3,5.5),780,(.99,.968,.894),5,2)
    light((2,-4,3.8),440,(.757,.844,1),6,.75)
    light((-4,-3,1.9),200,(1,.85,.77),2,3)
    light((3,4,3.9),710,(1,.94,.86),5,1.4)
    data = bpy.data.cameras.new('Studio')
    data.lens = 60
    cam = bpy.data.objects.new('Studio',data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    if driver:
        aim(cam,(-1.95,-2.49,1.181),(-.184,0,.233))
    else:
        target = (0,0,.71 if model=='hatch' else .565)
        loc = {'front':(-6.3,-5.7,2.38),'rear':(6.6,-5.8,2.69),
               'side':(-.48,-8.42,1.49),'top':(-4.37,-3.83,6.69)}[view]
        aim(cam,loc,target)
    sc.render.filepath = str(CHECKS/(model+'_'+view+'.png'))
    bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    for item in args[:3]:
        render(*item.split('_'))
