"""Langeais riparian and village tree nursery. Blender 5.3 CLI.
Construct a continuous branching scaffold and folded leaf sprays at two LODs.
Planted by the renderer with the IGN-measured canopy positions and heights.
"""
from pathlib import Path
import math,random,sys
import bpy
from mathutils import Vector
from math import sin,cos,pi

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets'
R=random.Random(1376)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
def material(name,file,alpha=False):
    m=bpy.data.materials.new(name)
    if not m.node_tree:m.use_nodes=True
    n=m.node_tree.nodes;links=m.node_tree.links
    bs=n.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=.88
    t=n.new('ShaderNodeTexImage');t.location=(-520,160)
    t.image=bpy.data.images.load(str(ROOT/'public/textures'/file));t.image.pack()
    links.new(t.outputs['Color'],bs.inputs['Base Color'])
    if alpha:
        links.new(t.outputs['Alpha'],bs.inputs['Alpha'])
        m.surface_render_method='DITHERED'
    return m
bark=material('Bark','bark.webp')
spray=material('Foliage','sprays.png',True)
class Geo:
    def __init__(self):
        self.p=[];self.uv=[];self.c=[];self.faces=[];self.norm=[]
        self.joints=[]
        self.attach()
    def attach(self,root=None,flex=0.,fork=None,secondary=0.):
        # Custom glTF attributes do not get Blender's Z-up conversion.
        # Use the same coordinates as POSITION, including its handedness.
        def joint(p):return (p.x,p.z,-p.y) if p is not None else (0.,0.,0.)
        self.paint=(joint(root),joint(fork if fork is not None else root),(flex,secondary))
    def vert(self,pos,uv,color,normal):
        self.p.append(tuple(pos));self.uv.append(uv);self.c.append((*color,1.));self.norm.append(tuple(normal.normalized()))
        self.joints.append(self.paint)
        return len(self.p)-1
    def output(self,name,mat,parent):
        me=bpy.data.meshes.new(name)
        me.from_pydata(self.p,[],self.faces);me.update()
        uv=me.uv_layers.new(name='Surface')
        uv.data.foreach_set('uv',[v for l in me.loops for v in self.uv[l.vertex_index]])
        col=me.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
        col.data.foreach_set('color',[v for p in self.c for v in p])
        if not name.startswith('Brush'):
            for i,key in enumerate(('_PIVOT','_FORK','_FLEX')):
                attr=me.attributes.new(key,'FLOAT2' if i==2 else 'FLOAT_VECTOR','POINT')
                attr.data.foreach_set('vector',[v for pair in self.joints for v in pair[i]])
        for f in me.polygons:f.use_smooth=True
        me.normals_split_custom_set_from_vertices(self.norm)
        me.materials.append(mat)
        o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);o.parent=parent
        assert min(f.area for f in me.polygons)>1.e-10
        assert all(abs(q-1)<.0001 for q in o.scale)
        return o
def v(a,l,z):return Vector((cos(a)*l,sin(a)*l,z))
Z=Vector((0,0,1))
def limb(g,pts,radii,steps):
    ring=[]
    pts=list(pts);radii=list(radii)
    # Nearly coincident forks turn their tubes inside out. Collapse backwards
    # spans and fit the fillet to the shorter of the adjoining branch lengths.
    j=1
    while j<len(pts)-1:
        a,b=pts[j]-pts[j-1],pts[j+1]-pts[j]
        if min(a.length,b.length)<.028 or a.normalized().dot(b.normalized())<-.32:
            pts.pop(j);radii.pop(j)
        else:j+=1
    if (pts[-1]-pts[0]).length<.032:return
    tangent=(pts[1]-pts[0]).normalized()
    basis=Vector((1,0,0)) if abs(tangent.x)<.72 else Vector((0,1,0))
    u=tangent.cross(basis).normalized()
    h=0.
    rot=R.random()*5
    for j,(p,rad) in enumerate(zip(pts,radii)):
        if j:h+=(p-pts[j-1]).length
        a=(p-pts[max(0,j-1)]);d=(pts[min(j+1,len(pts)-1)]-p)
        t=(a.normalized()+d.normalized()).normalized()
        u=tangent.rotation_difference(t)@u
        b=t.cross(u).normalized();u=b.cross(t).normalized();tangent=t
        rad=min(rad,.54*min(seg.length for seg in (a,d) if seg.length>.001))
        ring2=[]
        for i in range(steps+1):
            a=2*pi*i/steps+rot
            n=cos(a)*u+sin(a)*b
            k=1+.096*sin(3*a+1.9*j)
            fac=max(.42,min(1,.63+.05*p.z))
            ring2.append(g.vert(p+rad*k*n,(i/steps,h*.49),[fac]*3,n))
        if ring:
            for i in range(steps):g.faces.append((ring[i],ring[i+1],ring2[i+1],ring2[i]))
        ring=ring2
def leaves(g,p,size,style,n,axis,high):
    center=Vector((0,0,6.32))
    for j in range(n):
        a=axis+j*2.39+R.uniform(-.45,.45)
        u=v(a,1,0)
        ang=R.uniform(-.69,.55) if style!=2 else R.uniform(-.26,.26)
        w=v(a+pi*.5,sin(ang),cos(ang))
        loc=p+v(a,1,.4)*R.uniform(-.36,.36)*size
        dv=size*R.uniform(.84,1.13)
        du=size*R.uniform(.93,1.34)
        if style==2:dv*=1.33
        idx=(style if R.random()>.15 else R.randrange(4))
        x0=idx%2*.5;y0=(1-idx//2)*.5
        tint=R.uniform(.70,1.13)*(.53+.053*loc.z)
        base=(loc-center).normalized()
        points=[]
        outline=[(0,0),(1,0),(1,1),(0,1)]
        if high:outline.append((.5,.5))
        for x,y in outline:
            at=loc+u*((x-.5)*du)+w*((y-.5)*dv)
            if x==.5:at+=u.cross(w)*(.159*du)
            normal=base*.84+(at-loc)*.51+Z*.38
            c=max(.19,min(1,tint*(.61+.47*y)))
            points.append(g.vert(at,(x0+.004+x*.492,y0+.004+y*.492),[c,c,.91*c],normal))
        if high:
            for k in range(4):g.faces.append((points[k],points[(k+1)%4],points[4]))
        else:g.faces.append(tuple(points))
def collar(trunk,z):
    for a,b in zip(trunk,trunk[1:]):
        if b.z>=z:return a.lerp(b,(z-a.z)/(b.z-a.z))
    return trunk[-1]

def generate(style,high):
    g=Geo();f=Geo()
    factor=[1.0,.62,1.08,.93][style]
    count=20 if high else 10
    trunk=[Vector((0,0,-.17)),Vector((0,0,.33)),Vector((.12,.025,1.63)),Vector((.02,.08,2.77)),Vector((.016,-.11,4.53)),Vector((.15,-.004,6.75)),Vector((.011,.23,8.9))]
    limb(g,trunk,[.322,.237,.17,.162,.126,.069,.024],10 if high else 5)
    if high:
        for i in range(6):
            a=i*pi/3
            limb(g,[trunk[1],v(a,.28,.058),v(a,.67,-.072)],[.18,.096,.017],6)
    for i in range(count):
        a=i*2.399+R.uniform(-.25,.25)
        t=(i+R.random())/count
        width=math.sqrt(max(.08,1.-(t*1.76-.80)**2))*factor
        if style==1:width*=1.12-.56*t
        p=collar(trunk,1.86+5.73*t)
        flex=.44+.35*t
        g.attach(p,flex)
        tip=v(a,R.uniform(1.47,2.48)*width,3.54+t*5.53+R.uniform(-.24,.24))
        mid1=p.lerp(tip,.43)+v(a+.35,.19,.38)
        mid2=p.lerp(tip,.8)+v(a-.33,.14,-.12)
        if high:limb(g,[p,mid1,mid2,tip],[.104-.052*t,.071-.037*t,.034,.012],6)
        elif i%2==0:limb(g,[p,mid1,tip],[.10,.057,.013],4)
        for j in range(4 if high else 1):
            phi=a+(j-1.6)*1.59
            branch=tip+v(phi,R.uniform(.31,1.02)*factor,R.uniform(-.40,.63))
            fork=mid1 if j<2 else mid2
            g.attach(p,flex,fork,.64)
            f.attach(p,flex,fork if high else mid1,.64)
            if high:
                limb(g,[fork,branch.lerp(tip,.44)+v(phi,.12,.19),branch],[.035,.021,.005],4)
                leaves(f,branch,R.uniform(1.10,1.76),style,4,phi,True)
            else:leaves(f,tip,R.uniform(3.60,4.27)*math.sqrt(factor),style,4,phi,False)
        f.attach(p,flex,mid1,.32)
        if i%2==0:leaves(f,mid2,R.uniform(1.54,2.14) if high else 3.21,style,4,a,high)
    f.attach(trunk[-1],.35)
    leaves(f,trunk[-1],1.66 if high else 2.98,style,5,.88,high)
    name=('Tree' if high else 'Grove')+str(style)
    parent=bpy.data.objects.new(name,None);sc.collection.objects.link(parent)
    parent.location=(style*9,0 if high else 10,0)
    for part,obj,mat in [('Bole',g,bark),('Crown',f,spray)]:obj.output(name+part,mat,parent)
    print(name,sum(len(r)-2 for r in g.faces+f.faces),'triangles')
for i in range(4):
    generate(i,True);generate(i,False)
sys.path.insert(0,str(ROOT/'blender_src'))
from sousbois import grow
grow(Geo,limb,spray,bark,sc,collar)
for obj in sc.objects:
    if obj.type!='MESH':continue
    mesh=obj.data
    mesh.calc_loop_triangles()
    assert all(t.area>1e-10 for t in mesh.loop_triangles)
    mesh.update()
    assert len(mesh.corner_normals)==len(mesh.loops)
    import numpy as np
    vec=np.empty(len(mesh.loops)*3,dtype=np.float32)
    mesh.corner_normals.foreach_get("vector",vec)
    length=np.linalg.norm(vec.reshape(-1,3),axis=1)
    if not np.all((length>.99)&(length<1.01)):
        bad=np.flatnonzero(length<.99)
        for k in bad[:2]:
            loop=mesh.loops[int(k)]
            print('normal',obj.name,len(bad),len(length),int(k), mesh.vertices[loop.vertex_index].co[:], loop.normal[:],mesh.vertices[loop.vertex_index].normal[:],vec[int(k)*3:int(k)*3+3])
    assert np.all((length>.99)&(length<1.01)),(obj.name,np.min(length))
    if obj.name.endswith('Bole'):
        assert min(v.co.z for v in mesh.vertices)<.001
sc['Notes']='Measured tree height and crown span are applied in the game. Scaffolds, folded branch sprays, local conifers and brambles remain editable.'
sc.view_settings.view_transform='AgX'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender_out/woodland.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'woodland.glb'),export_format='GLB',export_apply=True,export_yup=True,
    export_normals=True,export_texcoords=True,export_vertex_color='ACTIVE',export_attributes=True,export_image_format='AUTO')
