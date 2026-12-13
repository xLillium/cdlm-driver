"""QA only. Light a pair of views of the exported geometry in headless Blender.

Run after building the landmarks, for example
  blender -b --factory-startup --python-exit-code 1 --python blender_src/landmark_review.py -- bridge
Use --cpu when a concurrent workload occupies the GPU.
"""
import sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bpy
from mathutils import Vector
from landmark_lib import color,BUILD,QA,DEST,ROOT
from landmark_bridge import L,deck

args=sys.argv[sys.argv.index('--')+1:]
label=args[0]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_'+label+'.glb')))
if label.startswith('jardins'):
    bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_chateau.glb')))
if label.startswith('approach'):
    import landmarks_approach_site as A
    before=list(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(DEST/'landmark_bridge.glb'))
    for obj in bpy.data.objects:
        if obj in before or obj.parent:continue
        obj.rotation_mode='XYZ'
        obj.rotation_euler.z=A.ANGLE
        obj.location=tuple(u-v for u,v in zip(A.SOUTH,A.NORTH))
scene=bpy.context.scene
scene.render.engine='CYCLES'
if '--cpu' not in args:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.get_devices()
    for d in prefs.devices: d.use=d.type=='OPTIX'
    scene.cycles.device='GPU' if any(d.use for d in prefs.devices) else 'CPU'
scene.cycles.samples=12 if '--draft' in args else 32
scene.cycles.use_adaptive_sampling=True
scene.cycles.use_denoising=True
scene.cycles.denoiser='OPENIMAGEDENOISE'
scene.cycles.max_bounces=4
scene.render.resolution_x=1280
scene.render.resolution_y=720
scene.render.resolution_percentage=75 if '--draft' in args else 100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('Touraine')
world=scene.world.node_tree
sky=world.nodes.new('ShaderNodeTexSky')
sky.sky_type='MULTIPLE_SCATTERING'
sky.sun_elevation=math.radians(31)
sky.sun_rotation=math.radians(-38)
sky.sun_intensity=1.
sky.altitude=120
sky.air_density=1.1
if hasattr(sky,'aerosol_density'): sky.aerosol_density=1.6
world.links.new(sky.outputs[0],world.nodes.get('Background').inputs[0])
world.nodes.get('Background').inputs[1].default_value=.22
scene.view_settings.exposure=-1.05


def plane(name,verts,faces,col,rough=.86):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    ob=bpy.data.objects.new(name,me)
    bpy.context.scene.collection.objects.link(ob)
    m=bpy.data.materials.new(name)
    sh=m.node_tree.nodes.get('Principled BSDF')
    sh.inputs['Base Color'].default_value=(*color(col),1)
    sh.inputs['Roughness'].default_value=rough
    ob.data.materials.append(m)


def grade(h,col,rough):
    plane('QA grade',[(-900,-900,h),(900,-900,h),(900,900,h),(-900,900,h)],[(0,1,2,3)],col,rough)


def landscape(anchor,col,reach=162,campus=False):
    """Same Lambert terrain as the game, only for the studio review sheet."""
    import numpy as np
    dem=ROOT/'data'/'work'/'terrain.npy'
    if not dem.exists():
        grade(0,col,.87)
        return
    sample=np.load(dem,mmap_mode='r')
    x,y,z=anchor
    fy,fx=np.mgrid[-reach:reach+1,-reach:reach+1]
    e,n=fx+round(x)+.5,fy+round(y)+.5
    h=sample[np.int32(1499.5-n),np.int32(1499.5+e)].astype(float)
    inset=QA/'landmark_banks.npz'
    if label.startswith('approach') and inset.exists():
        q=np.load(inset)
        dx,dz=q['shift']
        u=np.int32(1499.5+e)-dx
        v=np.int32(1499.5-n)-dz
        arr=q['ngf_cm']
        m=(u>=0)&(u<arr.shape[1])&(v>=0)&(v<arr.shape[0])
        h[m]=arr[v[m],u[m]]*.01
    if campus:
        # Also review before a full game map rebuild.
        import landmarks_school_site as D
        import landmarks_sports_site as T
        for area in D.campus().data['stamps']+T.assemble().data['stamps']:
            ring=area['ring']
            if min(x0 for x0,y0 in ring)>x+reach+3. or max(x0 for x0,y0 in ring)<x-reach-3.:continue
            if min(y0 for x0,y0 in ring)>y+reach+3. or max(y0 for x0,y0 in ring)<y-reach-3.:continue
            edge=area.get('feather',1.)
            m=np.zeros(h.shape,dtype=bool)
            dist=np.full(h.shape,edge**2)
            for (u,v),(s,t) in zip(ring,ring[1:]+ring[:1]):
                if abs(t-v)>1e-8:m^=((v>n)!=(t>n))&(e<(s-u)*(n-v)/(t-v)+u)
                k=np.clip(((e-u)*(s-u)+(n-v)*(t-v))/((s-u)**2+(t-v)**2),0.,1.)
                dist=np.minimum(dist,(e-u-k*(s-u))**2+(n-v-k*(t-v))**2)
            w=np.where(m,1.,1.-np.sqrt(dist)/edge)
            a,b,c=area['plane']
            h=h*(1.-w)+w*(a*e+b*n+c)
    pts=np.stack((e-x,n-y,h-z),axis=-1).reshape((-1,3))
    k=np.arange(len(pts)).reshape(h.shape)
    ids=np.stack((k[:-1,:-1],k[:-1,1:],k[1:,1:],k[1:,:-1]),axis=-1).reshape((-1,4))
    plane('QA · RGE ALTI',pts.tolist(),ids.tolist(),col)
    grade(h.min()-z-.01,col,.86)


if label.startswith('bridge'):
    grade(-9.46,0x49746F,.155)
    verts=[(x,float(i),deck(i)) for i in range(-18,376) for x in (-3.03,3.03)]
    faces=[(i,i+1,i+3,i+2) for i in range(0,len(verts)-2,2)]
    plane('QA asphalt',verts,faces,0x656361)
    views=[((.84,8,2.13),(.23,43,7.18),31),((21,196,1.19),(0,224,4.7),30)]
elif label.startswith('approach'):
    def pos(f,x,y,z):
        x,y=f.xy(x,y)
        return (x-A.NORTH[0],y-A.NORTH[1],z-A.NORTH[2])
    def view(a,b,lens=28,f=A.N):
        return (pos(f,*a),pos(f,*b),lens)
    landscape(A.NORTH,0x909056,reach=193)
    # The asphalt is only a studio stand-in for the coincident game mesh.
    verts=[pos(A.S,-x,-i,deck(i)+A.SOUTH[2]) for i in range(-19,375)for x in (-3.03,3.03)]
    faces=[(i,i+1,i+3,i+2)for i in range(0,len(verts)-2,2)]
    plane('QA D57',verts,faces,0x706C6C)
    views=[view((-.761,23.911,47.376),(.0,-29.031,50.737),28),
           view((-20.17,-5.631,41.847),(-2.307,.782,44.501),26),
           view((10.736,-1.799,42.537),(-.773,-.631,43.247),24,A.STAIR),
           view((-4.729,-.629,46.326),(7.932,-.651,40.873),24,A.STAIR),
           view((38.743,6.551,44.22),(95.288,2.423,43.924),32),
           view((-12.226,48.475,46.69),(4.333,60.288,45.05),22)]
elif label.startswith('chateau'):
    bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_jardins.glb')))
    landscape((30.4,17.1,42.4),0xABA391)
    views=[((64,38,2.17),(-1,4,17),28),((22,32,2.1),(-2.2,17,8.5),24),
           ((13.73,23.57,2.27),(7.7,19.7,1.84),25),
           ((7.35,34.48,2.27),(2.66,18.16,4.011),24),
           ((23.27,16.02,2.23),(-1.,15.4,11.331),23)]
elif label.startswith('jardins'):
    from landmark_site import G,B
    def pos(f,x,y,z):
        x,y=f.xy(x,y)
        return (x-30.4,y-17.1,z-42.4)
    def garden(x,y,z):
        return pos(G,x,y,z)
    landscape((30.4,17.1,42.4),0x566D39)
    views=[(garden(39,-7,54.1),garden(-18,1.,58.9),32),
           (garden(-30.8,1.25,62.34),garden(43,0,56.1),32),
           (garden(4.5,-.35,55.29),garden(-33,1.44,62.65),30),
           (garden(-56,-8.71,66.7),garden(-38.3,1.2,66.01),30),
           (garden(32.4,8.2,51.57),garden(61.6,6.17,57.01),26),
           (pos(B,0,-1.,48.75),pos(B,0,6.5,49.05),22),
           (garden(4.102,.22,54.838),garden(5.217,2.01,54.161),30),
           (garden(13.661,-4.022,55.128),garden(15.083,3.407,55.432),25)]
elif label.startswith(('mairie','saint_laurent')):
    import landmark_site as Q
    main=label.startswith('mairie')
    anchor=(188.2,.5,40.7) if main else (-528.,365.,43.4)
    landscape(anchor,0xABA391 if main else 0x7C8457,reach=144)
    def pos(f,x,y,z):
        x,y=f.xy(x,y)
        return (x-anchor[0],y-anchor[1],z-anchor[2])
    def view(a,b,lens=28,f=Q.TOWN):
        return (pos(f,*a),pos(f,*b),lens)
    if main:
        views=[view((16.24,-34.95,43.128),(0.,-1.6,48.33),34),
               view((1.208,-23.74,43.213),(0.,-5.67,48.45),24),
               view((8.217,-18.561,43.341),(19.39,1.083,45.21),33)]
    else:
        views=[view((-19.34,-5.371,47.321),(1.376,.086,49.283),30,Q.LAURENT),
               view((48.782,-25.698,44.927),(25.328,-3.469,48.01),32,Q.LAURENT),
               view((15.816,-3.118,47.65),(1.25,-.68,49.51),20,Q.CULEVEAUX),
               view((8.69,-3.658,48.217),(29.923,-1.868,48.417),21,Q.CULEVEAUX)]
elif label.startswith(('college','gymnase')):
    import landmarks_school_site as D
    from landmarks_school_site import A,F
    anchor=D.ANCHORS[label.split('_')[0]]
    landscape(anchor,0x6C7545,reach=185,campus=True)
    def pos(f,x,y,z):
        x,y=f.xy(x,y)
        return (x-anchor[0],y-anchor[1],z-anchor[2])
    def view(a,b,lens=28,f=F):
        return (pos(f,*a),pos(f,*b),lens)
    if label.startswith('college'):
        views=[view((3.677,12.737,88.684),(4.422,-.27,89.297),38,A),
               view((-23.71,-81.21,88.783),(6.314,-66.43,91.74),31),
               view((-49.,35.,132.),(0.,-37.,89.),26),
               view((-14.55,-17.69,88.69),(-37.,-18.36,88.916),25)]
    else:
        views=[view((12.,25.,88.99),(23.,61.,91.023),29),
               view((-17.,44.,88.19),(21.89,101.,92.07),27),
               view((-91.,12.,157.),(-12.,96.,87.9),25),
               view((-67.,20.5,87.923),(-41.,53.,87.292),25)]
elif label.startswith(('sports','stade')):
    import landmarks_sports_site as D
    anchor=D.ANCHORS[label.split('_')[0]]
    if label.startswith('sports'):
        import landmarks_school_site as school
        for neighbour,base in school.ANCHORS.items():
            before=set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(DEST/('landmark_'+neighbour+'.glb')))
            for other in bpy.data.objects:
                if other not in before and not other.parent:
                    other.location=tuple(a-b for a,b in zip(base,anchor))
    landscape(anchor,0x748049,reach=334 if label.startswith('sports') else 272,campus=True)
    def pos(f,x,y,z):
        x,y=f.xy(x,y)
        return (x-anchor[0],y-anchor[1],z-anchor[2])
    def view(f,a,b,lens=28):
        return (pos(f,*a),pos(f,*b),lens)
    if label.startswith('sports'):
        views=[view(D.H,(24.73,-30.75,90.324),(5.403,-9.376,91.306),30),
               view(D.T,(14.995,-15.413,90.863),(4.469,1.748,89.927),28),
               view(D.T,(35.23,31.716,123.419),(-6.962,-12.37,90.768),33),
               view(D.H,(11.193,-16.046,90.362),(9.061,-10.433,90.999),32),
               view(school.F,(208.487,110.995,271.534),(-4.15,87.466,89.41),23)]
    else:
        views=[view(D.P,(21.519,-11.539,41.218),(-.923,-35.759,41.933),35),
               view(D.P,(-45.15,10.891,41.211),(-52.626,1.541,40.756),29),
               view(D.R,(-23.76,-40.833,40.944),(1.38,-51.87,42.71),32),
               view(D.P,(15.61,-226.361,226.274),(-4.943,4.323,40.42),24),
               view(D.V,(18.29,32.268,43.972),(-1.164,1.69,45.522),34),
               view(D.P,(-11.221,-39.861,42.781),(6.691,-15.134,40.572),25)]
elif label.startswith('gare'):
    grade(0,0xA7A18F,.85)
    views=[((-3,30,2),(.5,0,4.7),28),((19,-21,1.9),(1,0,4.65),29),
           ((-32,-9,1.83),(-21.54,-13.216,1.783),30)]
else:
    grade(0,0xB6AF9A,.81)
    views=[((-71,-51,2.8),(-6,-3,26.8),24),((1,-43,3),(0,0,10.38),28)]
cam=bpy.data.cameras.new('Revue')
ob=bpy.data.objects.new('Revue',cam)
scene.collection.objects.link(ob)
scene.camera=ob
for i,(frm,to,lens) in enumerate(views):
    keep=next((it.split('=')[1] for it in args if it.startswith('--views=')),None)
    if keep and str(i+1) not in keep.split(','):continue
    ob.location=frm
    ob.rotation_euler=(Vector(to)-Vector(frm)).to_track_quat('-Z','Y').to_euler()
    cam.lens=lens
    cam.clip_end=3500
    scene.render.filepath=str(QA/(label+'-'+str(i+1)+'.png'))
    bpy.ops.render.render(write_still=True)
