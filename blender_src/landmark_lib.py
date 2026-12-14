"""Metric mesh tools shared by the Langeais landmarks.

Author in metres, Blender Z up. Collections and components stay separate
in the .blend file. The runtime export has one primitive per material.
"""
import bpy
import bmesh
import math
import sys
import json
import struct
from math import sin, cos, pi, tau, sqrt
from mathutils import Vector
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT/'blender_out'
DEST = ROOT/'public'/'assets'
QA = ROOT/'qa'/'landmarks'
for target in (BUILD, DEST, QA):
    target.mkdir(exist_ok=True, parents=True)

# Material, nominal UV tile size, representative sRGB of the baked tile for LODs.
MATS = {
    'stone': ('tuffeau', 8, 0xCDC3AD, .76, .00),
    'damp': ('soubassement', 5.83, 0xA09686, .71, .00),
    'mineral': ('mineral', 3, 0xC3B9AA, .79, .00),
    'slate': ('ardoise', 4, 0x3E4654, .52, .03),
    'oak': ('chene', 2, 0x8B6B4A, .66, .00),
    'terra': ('tuile', 4, 0x8F593D, .73, .00),
    'leaded': ('plomb', 1.25, 0x3D4856, .25, .02),
    'brick': ('brique', 3.5, 0xA3684B, .76, .00),
    'rubble': ('moellon', 5.44, 0xA2937F, .83, .00),
    'wash': ('enduit', 5.17, 0xBCAF9D, .83, .00),
    'meadow': ('prairie', 5.5, 0x697D3B, .86, .00),
    'hedge': ('buis', 1.81, 0x485F2B, .77, .00),
    'leaf': ('rameaux', 1., 0x657A3D, .73, .00),
    'wire': ('mailles', .96, 0xD6D9D5, .61, .00),
    'sand': ('falun', 3.9, 0xCDB994, .86, .00),
    'panel': ('parement', 4.8, 0xDAD6CB, .74, .00),
    'tray': ('bacacier', 3.72, 0xABB4BE, .52, .05),
    'sport': ('enrobe', 6., 0x797875, .84, .00),
    'cell': ('cellules', 3.36, 0x283144, .31, .06),
    'paint': (None, 1, 0xFFFFFF, .56, .28),
    'iron': (None, 1, 0xFFFFFF, .43, .69),
    'glass': (None, 1, 0xFFFFFF, .21, .29),
    'matte': (None, 1, 0xFFFFFF, .85, .00),
    'bronze': (None, 1, 0xFFFFFF, .37, .82),
}


@lru_cache(maxsize=256)
def color(hexcode):
    """Convert sRGB packed literals to scene-linear vertex factors."""
    def lin(c):
        x = c/255
        return x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4
    return tuple(lin((hexcode >> shift)&255) for shift in (16,8,0))


def tint(c):
    if isinstance(c,int):
        return color(c)
    if isinstance(c, float):
        return (c,c,c)
    return c


def mod(c, amount):
    r,g,b = tint(c)
    if isinstance(amount, (tuple,list)):
        return (r*amount[0],g*amount[1],b*amount[2])
    return (r*amount, g*amount, b*amount)


def mix(c, d, t):
    return tuple(a*(1-t)+b*t for a,b in zip(tint(c),tint(d)))


def lin(a,b,t):
    return a+(b-a)*t


def span(a,b,n,closed=True):
    return [lin(a,b,i/n) for i in range(n+int(closed))]


class Scene:
    def __init__(self, label, low=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system='METRIC'
        bpy.context.scene.unit_settings.scale_length=1.0
        bpy.context.preferences.filepaths.save_version = 0
        self.low = low
        self.name = 'landmark_' + label + ('_lod' if low else '')
        self.parts=[]
        self.mats={}
        self.collections={}
        self.X=self.Y=self.Z=self.angle=0.
        self.c=1.
        self.s=0.
        self.part=None

    def section(self, collection, label):
        if self.part:
            self.part.finish()
        self.part = Piece(self, collection, label)
        self.parts.append(self.part)

    @contextmanager
    def local(self, x=0.,y=0.,z=0.,ang=0.):
        old = self.X,self.Y,self.Z,self.angle,self.c,self.s
        self.X,self.Y,self.Z=self.world(x,y,z)
        self.angle+=ang
        self.c, self.s=cos(self.angle),sin(self.angle)
        try:
            yield
        finally:
            self.X,self.Y,self.Z,self.angle,self.c,self.s=old

    def world(self,x,y,z):
        return (self.X + self.c*x - self.s*y, self.Y + self.s*x + self.c*y, self.Z + z)

    def mat(self,key):
        if key in self.mats:
            return self.mats[key]
        tile,pitch,avg,rough,metal=MATS[key]
        mat=bpy.data.materials.new(name='Val de Loire | '+(tile or key).title())
        nt=mat.node_tree
        nodes=nt.nodes
        link=nt.links.new
        shader=nodes.get('Principled BSDF')
        shader.inputs['Roughness'].default_value=rough
        shader.inputs['Metallic'].default_value=metal
        shader.location=(420,220)
        nodes.get('Material Output').location=(740,220)
        v=nodes.new('ShaderNodeVertexColor')
        v.layer_name='Patine'
        v.location=(-260,650)

        def image(name,x,y):
            tex=nodes.new('ShaderNodeTexImage')
            tex.location=(x,y)
            extension='.png' if key in ('leaf','wire') and name=='color' else '.jpg'
            path=str(BUILD/'landmark_textures'/(tile+'-'+name+extension))
            tex.image=bpy.data.images.load(path, check_existing=True)
            if name!='color': tex.image.colorspace_settings.name='Non-Color'
            tex.label='Baked '+name
            return tex.outputs[0]
        if tile and not self.low:
            mixnode=nodes.new('ShaderNodeMixRGB')
            mixnode.blend_type='MULTIPLY'
            mixnode.inputs[0].default_value=1.
            mixnode.location=(90,400)
            base=image('color',-370,370)
            link(base,mixnode.inputs[1])
            link(v.outputs[0],mixnode.inputs[2])
            link(mixnode.outputs[0],shader.inputs['Base Color'])
            sep=nodes.new('ShaderNodeSeparateColor')
            sep.location=(0,30)
            link(image('orm',-370,10),sep.inputs[0])
            link(sep.outputs[1],shader.inputs['Roughness'])
            link(sep.outputs[2],shader.inputs['Metallic'])
            norm=nodes.new('ShaderNodeNormalMap')
            norm.location=(0,-300)
            norm.inputs[0].default_value=.84
            link(image('normal',-370,-350),norm.inputs[1])
            link(norm.outputs[0],shader.inputs['Normal'])
            if key in ('leaf','wire'):
                # The glTF exporter recognises ROUND(alpha) as MASK at .5.
                clip=nodes.new('ShaderNodeMath')
                clip.operation='ROUND'
                clip.location=(75,641)
                link(base.node.outputs['Alpha'],clip.inputs[0])
                link(clip.outputs[0],shader.inputs['Alpha'])
        else:
            link(v.outputs[0],shader.inputs['Base Color'])
        mat.use_backface_culling=key not in ('leaf','wire')
        self.mats[key]=mat
        return mat

    def write(self, metadata=None):
        if self.part: self.part.finish()
        obs=[p.ob for p in self.parts if p.ob]
        assert obs
        for ob in obs:
            assert tuple(ob.scale)==(1,1,1)
            assert tuple(ob.location)==(0,0,0)
        bpy.ops.object.select_all(action='DESELECT')
        for ob in obs: ob.select_set(True)
        bpy.context.view_layer.objects.active=obs[0]
        if not self.low:
            for img in bpy.data.images:
                # Headless loading is lazy. Pack from disk before Blender has
                # requested any pixels for viewport shading or glTF export.
                if img.source=='FILE' and not img.packed_file:
                    img.pack()
                    assert img.packed_file, ('Missing local texture',img.filepath)
            # Keep edit sections named and separate in the source.
            bpy.context.scene['construction']=json.dumps(metadata or {},ensure_ascii=False)
            for area in bpy.context.screen.areas:
                if area.type=='VIEW_3D':
                    extent=176 if self.name.endswith('stade') else (130 if self.name.endswith(('college','gymnase')) else 54)
                    area.spaces.active.region_3d.view_distance = 100 if self.name.endswith('bridge') else extent
                    area.spaces.active.region_3d.view_location = (0,162,6) if self.name.endswith('bridge') else (0,0,10)
                    area.spaces.active.shading.color_type='VERTEX'
                    area.spaces.active.clip_end=4000
            bpy.ops.wm.save_as_mainfile(filepath=str(BUILD/(self.name+'.blend')),compress=True)
        if len(obs)>1:
            bpy.ops.object.join()
        ob=bpy.context.active_object
        ob.name=self.name
        mesh=ob.data
        mesh.calc_loop_triangles()
        assert len(mesh.color_attributes['Patine'].data)==len(mesh.vertices)
        info={'asset':self.name,'triangles':len(mesh.loop_triangles),'vertices':len(mesh.vertices),
            'minXYZ':list(map(float,ob.bound_box[0])),'maxXYZ':list(map(float,ob.bound_box[6])),
            'materials':[m.name for m in mesh.materials], 'parts':len(obs)}
        assert info['triangles']<350000, info
        # Reject stray vertices or misplaced subassemblies before export.
        limit={'bridge':380.,'chateau':110.,'eglise':60.,'gare':32.,'jardins':295.,
               'college':140.,'gymnase':148.,'sports':62.,'stade':201.}
        label=self.name.removeprefix('landmark_').removesuffix('_lod')
        assert max(map(abs,info['minXYZ']+info['maxXYZ'])) < limit.get(label,400.), info
        ids=[t for t in mesh.loop_triangles if t.area < 1e-10]
        info['zeroAreaTriangles']=len(ids)
        assert not ids, ('Collapsed faces', len(ids), [list(t.vertices) for t in ids[:3]])
        out=DEST/(self.name+'.glb')
        bpy.ops.export_scene.gltf(
            filepath=str(out), export_format='GLB', use_selection=True,
            export_apply=True, export_materials='EXPORT', export_texcoords=not self.low,
            export_vertex_color='ACTIVE', export_normals=True, export_tangents=False,
            export_image_format='AUTO', export_animations=False, export_yup=True)
        with out.open('rb') as f:
            size,=struct.unpack_from('<I',f.read(20),12)
            gltf=json.loads(f.read(size))
        info['bytes']=out.stat().st_size
        info['draws']=sum(len(me['primitives']) for me in gltf['meshes'])
        info['embeddedMaps']=len(gltf.get('images',[]))
        assert info['embeddedMaps'] or self.low
        for me in gltf['meshes']:
            for p in me['primitives']:
                assert 'COLOR_0' in p['attributes']
        print('LANDMARK',info,flush=True)
        (QA/(self.name+'.json')).write_text(json.dumps({**info,**(metadata or {})},ensure_ascii=False,indent=2),encoding='utf8')
        return info

    def put(self, verts, faces, mat, col, uvs=None, smooth=(), vary=None):
        self.part.add(verts,faces,mat,col,uvs,smooth,vary)

    def prism(self, shape, low, high, mat, col=1., axis=2, skew=0., vary=None):
        """Solid with a polygonal cross section perpendicular to axis.

        axis=2 extrudes XY through Z; axis=1 extrudes XZ through Y.
        axis=0 extrudes YZ through X. Shape must be simple.
        """
        n=len(shape)
        assert high>low and n>2, (low,high,n)
        verts=[]
        for d in (low,high):
            if axis==2:
                verts.extend((x,y,d+skew*y) for x,y in shape)
            elif axis==1:
                verts.extend((x,d,y+skew*d) for x,y in shape)
            else:
                verts.extend((d,x,y+skew*x) for x,y in shape)
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
        for a in range(n):
            b=(a+1)%n
            faces.append((a,b,b+n,a+n))
        self.put(verts,faces,mat,col,vary=vary)

    def block(self,x,y,z,dx,dy,dz,mat,col=1.,ch=0.,axis=2,skew=0.,vary=None):
        """A re-usable section with optional real edge chamfer and longitudinal grade."""
        assert min(dx,dy,dz)>0,(dx,dy,dz)
        dim=(dx,dy,dz); mid=(x,y,z)
        a,b=[i for i in range(3) if i!=axis]
        A,B=dim[a]/2,dim[b]/2
        x0,x1=mid[a]-A,mid[a]+A
        y0,y1=mid[b]-B,mid[b]+B
        if ch>0 and not self.low:
            d=min(A*.9,B*.9,ch)
            shape=((x0+d,y0),(x1-d,y0),(x1,y0+d),(x1,y1-d),(x1-d,y1),(x0+d,y1),(x0,y1-d),(x0,y0+d))
        else:
            shape=((x0,y0),(x1,y0),(x1,y1),(x0,y1))
        self.prism(shape,mid[axis]-dim[axis]/2,mid[axis]+dim[axis]/2,mat,col,axis,skew,vary)

    def lathe(self,x,y,profile,mat,col=1.,n=32,phase=0.,aspect=1.,soft=True,vary=None):
        """Turn a radial profile (z, radius, optional patina) around vertical."""
        if self.low: n=max(6,n//2)
        ring=[(cos(a),sin(a)) for a in span(phase,tau+phase,n,False)]
        verts=[]
        shades=[]
        faces=[]
        tex=[]
        smooth=[]
        tile=MATS[mat][1]
        family=mat in ('slate','terra')
        scale=max(r[1] for r in profile)
        slant=[0.]
        for a,b in zip(profile,profile[1:]):
            slant.append(slant[-1]+math.hypot(a[1]-b[1],a[0]-b[0]))
        for k,r in enumerate(profile):
            z,rad=r[:2]
            assert rad>.00005,(rad,mat)
            for c,s in ring:
                verts.append((x+c*rad,y+s*rad*aspect,z))
                shades.append(mod(col,r[2] if len(r)>2 else 1.))
            if k:
                j=(k-1)*n
                za=profile[k-1][0]
                for a in range(n):
                    b=(a+1)%n
                    faces.append((j+a,j+b,j+b+n,j+a+n))
                    if soft and abs(za-z)>0.001: smooth.append(len(faces)-1)
                    # Preserve unwrapped courses at the seam.
                    u=tau*scale*a/n
                    u2=tau*scale*(a+1)/n
                    t0,t1=(slant[k-1],slant[k]) if family else (za,z)
                    tex.append(((u/tile,t0/tile),(u2/tile,t0/tile),(u2/tile,t1/tile),(u/tile,t1/tile)))
        top=(len(profile)-1)*n
        faces.extend([tuple(range(n-1,-1,-1)),tuple(range(top,top+n))])
        tex.extend([None,None])
        if vary: shades=[mod(c,vary(*p)) for p,c in zip(verts,shades)]
        self.put(verts,faces,mat,shades,tex,smooth)

    def beam(self,a,b,width,mat,col,depth=None,sides=4,caps=True,ref=None,vary=None):
        """Rectangular beam or turned tube. For tubes width is the diameter."""
        p,q=Vector(a),Vector(b)
        d=q-p
        length=d.length
        assert length>1e-5,(a,b)
        d.normalize()
        if ref is None:
            ref=(0,0,1) if abs(d.z)<.94 else (0,1,0)
        u=d.cross(Vector(ref)).normalized()
        v=d.cross(u)
        assert u.length>.9
        sides=4 if self.low else sides
        if sides==4:
            ring=[(-1,-1),(1,-1),(1,1),(-1,1)]
        else:
            ring=[(cos(t),sin(t)) for t in span(0,tau,sides,False)]
        u*=.5*width
        v*=.5*(depth or width)
        verts=[tuple(t+u*x+v*y) for t in (p,q) for x,y in ring]
        faces=[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
        tex=None
        if mat=='oak' and not self.low:
            tex=[]
            for i in range(sides):
                w=(width if i%2==0 else (depth or width))*.5
                h=length*.5
                ox=(a[0]+a[2]*.217)%1
                oy=(a[1]+a[0]*.373)%1
                tex.append(((ox,oy),(ox+w,oy),(ox+w,oy+h),(ox,oy+h)))
            if caps: tex.extend([None,None])
        if caps:
            faces.extend((tuple(range(sides-1,-1,-1)),tuple(range(sides,sides*2))))
        self.put(verts,faces,mat,col,tex,range(sides) if sides>4 else (),vary=vary)


class Piece:
    def __init__(self,S,collection,name):
        self.S=S
        self.collection=collection
        self.name=name
        self.ob=None
        self.vertices=[]; self.faces=[]; self.colors=[]; self.materials=[]; self.uv=[]
        self.indices=[]; self.smooth=[]

    def add(self, verts, faces, mat, col, uvs=None, smooth=(), vary=None):
        S=self.S
        start=len(self.vertices)
        count=len(verts)
        # A silhouette LOD has a single opaque batch. Keep the representative
        # colour of each original tile, including the dark slate and lead.
        runtime='matte' if S.low else mat
        if runtime not in self.materials:
            self.materials.append(runtime)
        idx=self.materials.index(runtime)
        tile,pitch,avg,*_=MATS[mat]
        self.indices.extend([idx]*len(faces))
        self.smooth.extend((len(self.faces)+j for j in smooth))
        self.vertices.extend([S.world(*v) for v in verts])
        if isinstance(col,list): cols=col
        else: cols=[tint(col)]*count
        if vary:
            cols=[mod(c,vary(*p)) for c,p in zip(cols,verts)]
        if S.low and tile:
            cols=[mod(c,color(avg)) for c in cols]
        self.colors.extend(cols)
        for i, face in enumerate(faces):
            self.faces.append(tuple(k+start for k in face))
            if S.low: continue
            if uvs and uvs[i] is not None:
                self.uv.extend(uvs[i])
            elif tile is None:
                self.uv.extend([(0.,0.)]*len(face))
            else:
                p0,p1,p2=(Vector(verts[j]) for j in face[:3])
                n=(p1-p0).cross(p2-p0)
                k=max(range(3),key=lambda j:abs(n[j]))
                a,b=[j for j in range(3) if j!=k]
                self.uv.extend([(verts[j][a]/pitch,verts[j][b]/pitch) for j in face])

    def finish(self,preserve_winding=False):
        if len(self.vertices)==0 or self.ob: return
        S=self.S
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices,[],self.faces)
        assert len(mesh.vertices)==len(self.colors)
        for name in self.materials: mesh.materials.append(S.mat(name))
        mesh.polygons.foreach_set('material_index',np.asarray(self.indices,dtype=np.int32))
        if self.smooth:
            data=np.zeros(len(self.faces),dtype=bool)
            data[self.smooth]=True
            mesh.polygons.foreach_set('use_smooth',data)
        if not S.low:
            layer=mesh.uv_layers.new(name='MetricUV',do_init=False)
            assert len(layer.data)==len(self.uv)
            layer.data.foreach_set('uv',np.asarray(self.uv,dtype=np.float32).ravel())
        layer=mesh.color_attributes.new(name='Patine',type='BYTE_COLOR',domain='POINT')
        rgba=np.ones((len(self.colors),4),dtype=np.float32)
        rgba[:,:3]=np.clip(self.colors,0.,1.)
        layer.data.foreach_set('color',rgba.ravel())
        mesh.color_attributes.active_color_index=0
        assert not mesh.validate(),self.name
        bm=bmesh.new()
        bm.from_mesh(mesh)
        if not preserve_winding:
            bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob=bpy.data.objects.new(self.name,mesh)
        if self.collection not in S.collections:
            col=bpy.data.collections.new(self.collection)
            bpy.context.scene.collection.children.link(col)
            S.collections[self.collection]=col
        S.collections[self.collection].objects.link(ob)
        self.ob=ob
        self.vertices=[]; self.faces=[]; self.colors=[]; self.uv=[]; self.indices=[]; self.smooth=[]


def lancet(radius, rise, steps=12):
    """Return left jamb to tip to right jamb using true circular arcs."""
    # Each half-circle originates on the opposite side of the spring.
    c=(rise*rise-radius*radius)/(2*radius)
    R=radius+c
    ang=math.atan2(rise,c)
    sign=[(-1,a) for a in span(0,ang,steps)]+[(1,a) for a in span(ang,0,steps)[1:]]
    return [(s*(R*cos(a)-c),R*sin(a)) for s,a in sign]


def pointed_wall(S, x, y, z, width, opening, spring, tip, height, depth, mat, col, steps=12, vary=None):
    """A pierced wall in XZ, with real reveals at both faces."""
    assert 0<opening<width and 0<=spring<tip<height,(width,opening,spring,tip,height)
    if S.low: steps=max(3,steps//2)
    path=[(x-width/2,z), (x-opening/2,z)]
    arch=lancet(opening/2,tip-spring,steps)
    path.extend((x+a,z+spring+b) for a,b in (arch if spring>.00001 else arch[1:-1]))
    path.extend([(x+opening/2,z),(x+width/2,z),(x+width/2,z+height),(x-width/2,z+height)])
    S.prism(path,y-depth/2,y+depth/2,mat,col,1,vary=vary)


def archivolt(S,x,y,spring,opening,rise,breadth,depth,mat,col,steps=12,gap=0.):
    """Voussoirs with a tapered, keyed top. Pointed when rise > opening/2."""
    count=max(3,steps//2) if S.low else steps
    inner=lancet(opening/2,rise,count)
    outer=lancet(opening/2+breadth,rise+breadth,count)
    for i in range(count*2):
        ia,ib=inner[i:i+2]; oa,ob=outer[i:i+2]
        d=(gap/max(.0001,math.dist(ia,ib)))*.5
        def point(a,b):
            return (x+lin(a[0],b[0],d),spring+lin(a[1],b[1],d))
        S.prism([point(ia,ib),point(ib,ia),point(ob,oa),point(oa,ob)],y-depth/2,y+depth/2,
                mat,mod(col,1-.092*(.5+.5*math.sin(13.23*i+53.35*spring))),1)
