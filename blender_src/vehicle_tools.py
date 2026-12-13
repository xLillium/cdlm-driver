"""Editable hard surface tools and small, material-batched glTF exporter.

Coordinates in the workshop match the RIVE master. X runs towards the rear,
Y to the driver's right and Z upwards. Distances are in metres.
"""
import bpy, bmesh, json, struct
from math import cos, sin, tau, pi, sqrt, copysign
from mathutils import Vector as V, Euler, Matrix
from collections import defaultdict
from pathlib import Path
import numpy as np

PROJECT = Path(__file__).resolve().parents[1]
RUNTIME = PROJECT / 'public' / 'assets'
EDITABLE = PROJECT / 'blender_out'
CHECKS = PROJECT / 'qa' / 'vehicle'
for directory in (RUNTIME, EDITABLE, CHECKS):
    directory.mkdir(exist_ok=True, parents=True)

def clamp(x, low=0, high=1):
    return max(low, min(x, high))

def ease(t):
    t = clamp(t)
    return t*t*(3-2*t)

def mix(x, y, t):
    return (1-t)*x + t*y

def steps(n, a=0, b=1):
    return [mix(a, b, j/n) for j in range(n+1)]

def angles(n):
    return [tau*i/n for i in range(n)]

def power(x, exponent):
    return copysign(abs(x)**exponent, x)

def oval(n, w, h, exponent=1.):
    return [(w*power(cos(t), exponent), h*power(sin(t), exponent)) for t in angles(n)]

def curve(points, count=3, closed=False):
    """Uniform cubic splines through the design points."""
    ps = [V(p) for p in points]
    take = lambda j: ps[j % len(ps) if closed else clamp(j, 0, len(ps)-1)]
    result = []
    for j in range(len(ps) - int(not closed)):
        a, b, c, d = [take(j+k) for k in (-1, 0, 1, 2)]
        for i in range(count):
            t = i/count
            result.append(b + .5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*b-3*c+d-a))))
    if not closed:
        result.append(ps[-1])
    return result

def basis(direction):
    d = V(direction).normalized()
    a = V((0,1,0)) if abs(d.y)<.8 else V((1,0,0))
    a = (a - d*a.dot(d)).normalized()
    return a, d.cross(a), d

def linear(rgb):
    def convert(v):
        x = v/255
        return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    return tuple(convert((rgb >> q) & 255) for q in (16,8,0))

class Forge:
    def __init__(self, label, low=False, driver=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.scene.name = label
        self.scene.unit_settings.system = 'METRIC'
        self.scene.view_settings.view_transform = 'AgX'
        self.scene.view_settings.look = 'AgX - Medium High Contrast'
        bpy.context.preferences.filepaths.save_version = 0
        self.low = low
        self.driver = driver
        self.cap_tubes = False
        self.materials = {}
        self.coats = {}
        self.pivots = {}
        self.centers = {}
        self.folders = {}
        self.objects = []
        self.lodmat = {}
        self.bind('Rig')
        self.pivot('Chassis', (0.,0.,0.), None)

    def bind(self, section, part='Chassis'):
        self.part = part
        if section not in self.folders:
            c = bpy.data.collections.new(section)
            self.scene.collection.children.link(c)
            self.folders[section] = c
        self.folder = self.folders[section]

    def pivot(self, name, center, parent='Chassis'):
        o = bpy.data.objects.new(name, None)
        self.folders['Rig'].objects.link(o)
        o.empty_display_type = 'PLAIN_AXES'
        o.empty_display_size = .08
        if parent:
            o.parent = self.pivots[parent]
        self.centers[name] = V(center)
        o.location = V(center) - (self.centers[parent] if parent else V())
        self.pivots[name] = o
        return o

    def paint(self, name, rgb, metal=0, rough=.42, coat=0, emit=0, compact=None):
        color = linear(rgb)
        mat = bpy.data.materials.new(name)
        mat.diffuse_color = (*color, 1)
        mat.metallic = metal
        mat.roughness = rough
        node = mat.node_tree.nodes.get('Principled BSDF')
        for param, value in {
            'Base Color': (*color,1), 'Metallic': metal, 'Roughness':rough,
            'Coat Weight': coat, 'Coat Roughness': .105,
            'Emission Color': (*color, 1), 'Emission Strength': emit,
        }.items():
            node.inputs[param].default_value = value
        if name == 'Glass':
            node.inputs['Transmission Weight'].default_value = .95 if not self.low else 0
            node.inputs['IOR'].default_value = 1.33
        self.materials[name] = mat
        self.coats[name] = (color, metal, rough, coat, emit)
        self.lodmat[name] = compact if compact and (self.low or self.driver) else name

    def mesh(self, name, pts, faces, mat, *, closed=False, smooth=True, invert=False):
        geom = bpy.data.meshes.new(name)
        if invert:
            faces = [f[::-1] for f in faces]
        center = self.centers[self.part]
        geom.from_pydata([V(p)-center for p in pts], [], faces)
        geom.update()
        if closed:
            bm = bmesh.new()
            bm.from_mesh(geom)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bm.to_mesh(geom)
            bm.free()
        geom.materials.append(self.materials[mat])
        geom.polygons.foreach_set('use_smooth', np.full(len(geom.polygons),smooth,dtype=bool))
        obj = bpy.data.objects.new(name, geom)
        obj.parent = self.pivots[self.part]
        self.folder.objects.link(obj)
        self.objects.append(obj)
        return obj

    def grid(self, name, ribs, mat, around=False, loop=False, **opts):
        n = len(ribs)
        k = len(ribs[0])
        assert all(len(r)==k for r in ribs), name
        faces = []
        for j in range(n-1+int(loop)):
            a, b = j*k, ((j+1)%n)*k
            for i in range(k-1+int(around)):
                q = (i+1)%k
                faces.append((a+i,b+i,b+q,a+q))
        return self.mesh(name,[p for r in ribs for p in r],faces,mat,**opts)

    def bevel(self, obj, r=.003, seg=2):
        if r and not self.low:
            bevel = obj.modifiers.new('Edge radius', 'BEVEL')
            bevel.segments = seg
            bevel.width = r
            bevel.limit_method = 'ANGLE'
            bevel.angle_limit = .36
            bevel.harden_normals = True
            weight = obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
            weight.keep_sharp = True
        return obj

    def prism(self, name, outline, delta, mat, r=.003, seg=2):
        n = len(outline)
        faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
        for i in range(n):
            j = (i+1)%n
            faces.append((i,j,n+j,n+i))
        pts = list(outline) + [V(p)+V(delta) for p in outline]
        o = self.mesh(name,pts,faces,mat,closed=True,smooth=bool(r) and not self.low)
        return self.bevel(o,r,seg)

    def box(self,name,at,size,mat,r=.005,rot=(0,0,0),seg=2):
        a,b,c = [q*.5 for q in size]
        m = Euler(rot).to_matrix()
        pts = [V(at)+m@V((i*a,j*b,-c)) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        return self.prism(name,pts,m@V((0,0,2*c)),mat,r,seg)

    def pipe(self,name,points,r,mat,n=6,loop=False):
        pts = [V(p) for p in points]
        if self.low:
            n = min(n,4)
        ribs = []
        u = None
        for i,p in enumerate(pts):
            before = pts[i-1] if i or loop else p
            after = pts[(i+1)%len(pts)] if loop or i+1<len(pts) else p
            d = (after-before).normalized()
            if u is None or abs(u.dot(d))>.97:
                u = basis(d)[0]
            else:
                u = (u-d*u.dot(d)).normalized()
            v = d.cross(u)
            radius = r[i] if isinstance(r,(list,tuple)) else r
            ribs.append([p+radius*(u*cos(a)+v*sin(a)) for a in angles(n)])
        if self.cap_tubes and not loop and max(r if isinstance(r,(list,tuple)) else (r,))>=.009:
            self.mesh(name+' ends',ribs[0]+ribs[-1],
                      [tuple(reversed(range(n))),tuple(range(n,2*n))],mat,smooth=False)
        return self.grid(name,ribs,mat,True,loop,invert=True)

    def disc(self,name,center,normal,r,h,mat,n=24,fillet=.001):
        a,b,d = basis(normal)
        pos = V(center)-d*(.5*h)
        return self.prism(name,[pos+r*(a*cos(t)+b*sin(t)) for t in angles(n)],d*h,mat,fillet,1)

    def spin(self,name,center,normal,profile,mat,n=42):
        a,b,d = basis(normal)
        p = V(center)
        pts = [[p+d*z+r*(a*cos(t)+b*sin(t)) for t in angles(n)] for r,z in profile]
        return self.grid(name,pts,mat,True,True,closed=True)

    def ring(self,name,center,normal,r,thick,mat,n=40,sides=5):
        return self.spin(name,center,normal,[(r+thick*cos(t),thick*sin(t)) for t in angles(sides)],mat,n)

    def egg(self,name,center,radii,mat,n=18,m=9,rot=(0,0,0),exponent=1):
        a,b,c = radii
        basis_ = Euler(rot).to_matrix()
        p = V(center)
        return self.grid(name,[[p+basis_@V((a*power(cos(t)*cos(h),exponent),
            b*power(sin(t)*cos(h),exponent), c*power(sin(h),exponent))) for t in angles(n)]
            for h in steps(m,-pi*.4999,pi*.4999)],mat,True,invert=True)

    def patch(self,name,outline,mat,center=None,invert=False):
        n = len(outline)
        if center is None:
            center = sum((V(x) for x in outline),V())/n
        return self.mesh(name,list(outline)+[center],[(n,i,(i+1)%n) for i in range(n)],mat,invert=invert)

    def save(self,stem,focus=(0,0,.7),view=(-5,-6,3),distance=6):
        bpy.context.view_layer.update()
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type != 'VIEW_3D':
                    continue
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.type = 'SOLID'
                space.shading.color_type = 'MATERIAL'
                space.shading.light = 'STUDIO'
                space.shading.studio_light = 'paint.sl'
                space.shading.show_cavity = True
                space.shading.cavity_type = 'WORLD'
                rv = space.region_3d
                rv.view_distance, rv.view_location = distance, focus
                rv.view_rotation = (-V(view)).to_track_quat('-Z','Y')
                space.lens = 55
        bpy.ops.object.select_all(action='DESELECT')
        bpy.ops.wm.save_as_mainfile(filepath=str(EDITABLE/(stem+'.blend')),compress=True)

    def export(self,stem,skin_wheels=False,humanoid=None):
        """Batch static sections by pivot and surface, preserving bevel normals."""
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        assemble = defaultdict(lambda: defaultdict(list))
        minima = {}
        size = []
        use_paint = self.low or self.driver
        # Native car axes retain RIVE's local wheel rotation contract. The
        # poseable driver goes straight into the canonical Three.js car frame.
        conv = np.array(((0,1,0),(0,0,1),(1,0,0)) if self.driver else
                        ((1,0,0),(0,0,1),(0,-1,0)),np.float32)
        assert np.linalg.det(conv)>.999
        for obj in self.objects:
            assert (obj.scale-V((1,1,1))).length < .00001
            part = obj.parent.name
            material = obj.data.materials[0].name
            batch = self.lodmat[material]
            evaluated = obj.evaluated_get(deps)
            mesh = evaluated.to_mesh()
            mesh.calc_loop_triangles()
            n = len(mesh.loop_triangles)
            if n==0:
                evaluated.to_mesh_clear()
                continue
            xyz = np.empty((len(mesh.vertices),3),np.float32)
            normals = np.empty((len(mesh.loops),3),np.float32)
            ids = np.empty((n,3),np.int32)
            corners = np.empty_like(ids)
            mesh.vertices.foreach_get('co',xyz.ravel())
            mesh.corner_normals.foreach_get('vector',normals.ravel())
            mesh.loop_triangles.foreach_get('vertices',ids.ravel())
            mesh.loop_triangles.foreach_get('loops',corners.ravel())
            assert np.isfinite(xyz).all() and np.isfinite(normals).all()
            positions = xyz + np.array(self.centers[part])
            size.append((positions.min(axis=0),positions.max(axis=0)))
            if part.startswith('Wheel_'):
                minima[part] = min(minima.get(part,1.),float(positions[:,2].min()))
            p,q,r = [xyz[ids[:,j]] for j in range(3)]
            valid = np.linalg.norm(np.cross(q-p,r-p),axis=1)>1.e-10
            points = xyz[ids[valid].ravel()] @ conv.T
            vertex_normals = normals[corners[valid].ravel()] @ conv.T
            if len(points):
                attributes = [points,vertex_normals]
                if use_paint and batch.startswith('Vertex'):
                    c = np.array(self.coats[material][0],np.float32)
                    attributes.append(np.broadcast_to(c,(len(points),3)))
                assemble[part][batch].append(np.column_stack(attributes))
            evaluated.to_mesh_clear()
        bounds = np.array(size)
        box = [bounds[:,0].min(axis=0).tolist(),bounds[:,1].max(axis=0).tolist()]
        if not self.driver:
            assert len(minima)==4 and max(abs(m) for m in minima.values())<.005, minima
            assert box[0][2]>-.01, box
        if humanoid:
            # Humans share a palette material and receive two weighted joint
            # influences at each articulated seam. Bake the same skin that is
            # written onto the editable Blender armature by vehicle_people.
            bones = list(humanoid.names)
            bind = np.tile(np.identity(4,dtype=np.float32),(len(bones),1,1))
            self.pivot('HumanSurface',(0,0,0))
            for idx,key in enumerate(bones):
                origin = conv@np.array(self.centers[key],np.float32)
                bind[idx,3,:3] = -origin
                groups = assemble.pop(key,{})
                for mat,blocks in groups.items():
                    for block in blocks:
                        assert block.shape[1]==9, (mat,block.shape)
                        block[:,:3]+=origin
                        joints=humanoid.weights(key,block[:,1],block[:,0])
                        assemble['HumanSurface'][mat].append(np.column_stack([block,joints]))
        elif skin_wheels:
            # Rigid weights allow all four independent rolling meshes to share
            # a single draw with the static trim on dense traffic models.
            self.pivot('BodyAnchor',(0,0,0))
            self.pivot('TrafficBatch',(0,0,0))
            bones = ['BodyAnchor','Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR']
            bind = np.tile(np.identity(4,dtype=np.float32),(len(bones),1,1))
            for idx,bone in enumerate(bones):
                key = 'Chassis' if idx==0 else bone
                origin = conv@np.array(self.centers[key],np.float32)
                bind[idx,3,:3] = -origin
                for block in assemble[key].pop('VertexCoach'):
                    block[:,:3] += origin
                    weights = np.full((len(block),1),idx,np.float32)
                    assemble['TrafficBatch']['VertexCoach'].append(np.column_stack([block,weights]))
        root = {
            'asset':{'version':'2.0','generator':'Atelier Langeais | Blender '+bpy.app.version_string},
            'scene':0, 'scenes':[{'nodes':[0]}], 'nodes':[], 'meshes':[], 'materials':[],
            'buffers':[], 'bufferViews':[], 'accessors':[],
        }
        data = bytearray()
        def append(arr,fmt,typ,shape,target,limits=False):
            arr = np.ascontiguousarray(arr,dtype=fmt)
            i = len(root['bufferViews'])
            view = dict(buffer=0,byteOffset=len(data),byteLength=arr.nbytes)
            if target:
                view['target'] = target
            root['bufferViews'].append(view)
            data.extend(arr.tobytes())
            data.extend(b'\0'*(-len(data)%4))
            a = dict(bufferView=i,componentType=typ,count=len(arr),type=shape)
            if limits:
                a.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
            root['accessors'].append(a)
            return i
        material_ids = {}
        def surface(name):
            if name not in material_ids:
                color,metal,rough,coat,emit = self.coats[name]
                pbr = dict(baseColorFactor=[*color,1.],metallicFactor=metal,roughnessFactor=rough)
                row = dict(name=name,pbrMetallicRoughness=pbr,doubleSided=True)
                if coat and not self.low:
                    row['extensions'] = {'KHR_materials_clearcoat': {'clearcoatFactor':coat,'clearcoatRoughnessFactor':.105}}
                    root['extensionsUsed'] = ['KHR_materials_clearcoat']
                if emit:
                    row['emissiveFactor'] = [min(1,x*emit) for x in color]
                material_ids[name] = len(root['materials'])
                root['materials'].append(row)
            return material_ids[name]
        controls = list(self.pivots)
        if skin_wheels or humanoid:
            root['skins'] = [dict(name='Skeleton' if humanoid else 'RunningGear',joints=[controls.index(n) for n in bones],
                                 inverseBindMatrices=append(bind,'<f4',5126,'MAT4',None))]
        tris = {}
        for name,obj in self.pivots.items():
            row = dict(name=name,translation=(conv@np.array(obj.location)).tolist())
            if name in ('TrafficBatch','HumanSurface'):
                row['skin'] = 0
            kids = [controls.index(p.name) for p in self.pivots.values() if p.parent==obj]
            if kids:
                row['children'] = kids
            primitives = []
            tris[name] = 0
            for mat, groups in assemble[name].items():
                # Split vertices only at seams between distinct normals or colours.
                arr = np.concatenate(groups)
                arr[:,3:6] = np.round(arr[:,3:6],5)
                lib,index = np.unique(arr,axis=0,return_inverse=True)
                index = index.reshape(-1)
                attr = {'POSITION':append(lib[:,:3],'<f4',5126,'VEC3',34962,True),
                        'NORMAL':append(lib[:,3:6],'<f4',5126,'VEC3',34962)}
                if lib.shape[1]>=9:
                    attr['COLOR_0'] = append(lib[:,6:9],'<f4',5126,'VEC3',34962)
                if lib.shape[1] in (10,12):
                    joints = np.zeros((len(lib),4),np.uint8)
                    joints[:,0] = lib[:,9]
                    weights = np.zeros((len(lib),4),np.float32)
                    weights[:,0] = 1.
                    if lib.shape[1]==12:
                        joints[:,1] = lib[:,10]
                        weights[:,1] = lib[:,11]
                        weights[:,0] -= weights[:,1]
                    attr['JOINTS_0'] = append(joints,'u1',5121,'VEC4',34962)
                    attr['WEIGHTS_0'] = append(weights,'<f4',5126,'VEC4',34962)
                idx = append(index,'<u2' if len(lib)<65535 else '<u4',
                             5123 if len(lib)<65535 else 5125,'SCALAR',34963)
                primitives.append(dict(indices=idx,material=surface(mat),attributes=attr))
                tris[name] += len(index)//3
            if primitives:
                row['mesh'] = len(root['meshes'])
                root['meshes'].append(dict(name=name+'_Skin',primitives=primitives))
            root['nodes'].append(row)
        root['buffers'] = [{'byteLength':len(data)}]
        header = json.dumps(root,separators=(',',':'),allow_nan=False).encode()
        header += b' '*(-len(header)%4)
        path = RUNTIME/(stem+'.glb')
        path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(data),len(header),b'JSON')
                         +header+struct.pack('<I4s',len(data),b'BIN\0')+data)
        summary = dict(file=path.name,triangles=sum(tris.values()),parts=tris,baseBounds=box,
                       contact=minima,size=path.stat().st_size,materials=len(material_ids),
                       batches=sum(len(m['primitives']) for m in root['meshes']))
        (CHECKS/(stem+'.json')).write_text(json.dumps(summary,indent=2)+'\n')
        print('EXPORTED',summary,flush=True)
        return summary
