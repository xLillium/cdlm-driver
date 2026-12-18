"""Bind Baku's final sculpt to the existing vehicle skeleton and pack the runtime GLBs."""
import sys
sys.dont_write_bytecode=True
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from atelier import *
from mathutils.bvhtree import BVHTree
from types import SimpleNamespace
import shutil

def restore(key,walk):
    # Reuse the project's native rig definition rather than duplicating joint data.
    w=Forge('Assembly',driver=True)
    w.kind=0
    style(w,walk)
    rig=Rig(w) if walk else None
    bpy.ops.wm.open_mainfile(filepath=str(OUT/(key+'-sculpt.blend')))
    bpy.context.preferences.filepaths.save_version=0
    w.scene=bpy.context.scene
    names=['Chassis']+(rig.names if walk else ['Suit','Helmet','UpperL','ForeL','GripL','UpperR','ForeR','GripR'])
    w.pivots={k:bpy.data.objects[k] for k in names}
    w.folders={c.name:c for c in bpy.data.collections}
    w.centers={k:o.matrix_world.translation.copy() for k,o in w.pivots.items()}
    w.objects=[o for o in bpy.data.objects if o.type=='MESH']
    for ob in w.objects:
        me=ob.data
        bm=bmesh.new();bm.from_mesh(me)
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges),ob.name
        assert bm.calc_volume(signed=True)>0,(ob.name,bm.calc_volume(signed=True))
        bm.free()
        me.calc_loop_triangles()
        assert min(t.area for t in me.loop_triangles)>5e-11,ob.name
    return w,rig

def pose(w):
    # Exact neutral RIVE solve in Blender vehicle coordinates (x rear, y right, z up).
    for s,side in [(-1,'L'),(1,'R')]:
        grip=w.pivots['Grip'+side]
        col=Matrix.Rotation(-atan(.37),3,'Y')
        grip.location=V((-235.5,-11,291))*.001+col@V((0,s*.159*cos(.012),.159*sin(.012)))
        grip.rotation_mode='QUATERNION'
        grip.rotation_quaternion=(col@Matrix.Rotation(.012*s,3,'X')).to_quaternion()
        shoulder=V((.095,.173*s,.361))
        wrist=grip.location+grip.rotation_quaternion@V((.061,.016*s,-.024))
        d=(wrist-shoulder).length
        direction=(wrist-shoulder).normalized()
        pole=V((.12,.435*s,-1))
        pole=(pole-direction*pole.dot(direction)).normalized()
        a=.234;b=.244
        run=min(a,(d*d+a*a-b*b)/(2*d))
        joint=shoulder+direction*run+pole*sqrt(max(0,a*a-run*run))
        right=pole.cross(direction).normalized()
        for name,p,q,l in [('Upper',shoulder,joint,a),('Fore',joint,wrist,b)]:
            link=w.pivots[name+side];link.location=p
            up=(q-p).normalized()
            link.rotation_mode='QUATERNION'
            link.rotation_quaternion=Matrix((right,up.cross(right),up)).transposed().to_quaternion()
            link.scale.z=(q-p).length/l
    bpy.context.view_layer.update()

def cavity(parts):
    pts=[];tri=[]
    for _,attrs,idx in parts:
        tri.extend((idx.reshape(-1,3).astype(np.int32)+len(pts)).tolist())
        pts.extend(attrs['POSITION'].tolist())
    tree=BVHTree.FromPolygons(pts,tri,all_triangles=True)
    # 128 Fibonacci sphere directions, cosine-weighted toward each outward normal.
    size=128
    directions=[]
    for i in range(size):
        z=2*(i+.5)/size-1;a=i*2.39996323;r=sqrt(1-z*z)
        directions.append(V((r*cos(a),z,r*sin(a))))
    fields=[]
    for _,attrs,_ in parts:
        results=[]
        for point,normal in zip(attrs['POSITION'].tolist(),attrs['NORMAL'].tolist()):
            n=V(normal);p=V(point)+n*.00048
            total=0;hit=0
            for ray in directions:
                facing=ray.dot(n)
                if facing<.025:continue
                total+=facing
                dist=tree.ray_cast(p,ray,.092)[3]
                if dist is not None:hit+=facing*(1-dist/.092)**2
            results.append(1-.785*hit/max(.0001,total))
        fields.append(np.asarray(results,np.float32))
    return fields

def cockpit_ao(w,stem,stats):
    path=OUT/(stem+'.glb')
    src,data=vehicle_tailor.decode(path)
    blob=bytearray(data)
    def get(i):
        desc=src['accessors'][i];view=src['bufferViews'][desc['bufferView']]
        fmt={5123:'<u2',5125:'<u4',5126:'<f4'}[desc['componentType']]
        return np.frombuffer(data,fmt,offset=view['byteOffset'],count=view['byteLength']//np.dtype(fmt).itemsize).reshape(desc['count'],-1)
    groups=[];parts=[]
    for node in src['nodes']:
        if 'mesh' not in node:continue
        mat=w.pivots[node['name']].matrix_world
        for primitive in src['meshes'][node['mesh']]['primitives']:
            a=primitive['attributes']
            pts=get(a['POSITION'])[:,[2,0,1]]
            ns=get(a['NORMAL'])[:,[2,0,1]]
            xyz=pts@np.array(mat.to_3x3()).T+np.array(mat.translation)
            normals=ns@np.linalg.inv(np.array(mat.to_3x3()))
            normals/=np.linalg.norm(normals,axis=1)[:,None]
            parts.append((None,dict(POSITION=xyz,NORMAL=normals),get(primitive['indices'])))
            groups.append((node['name'],a))
    fields=cavity(parts)
    def append(a,kind,normalized):
        i=len(src['accessors'])
        src['accessors'].append(dict(bufferView=len(src['bufferViews']),type='VEC4',count=len(a),componentType=kind,normalized=normalized))
        src['bufferViews'].append(dict(buffer=0,byteOffset=len(blob),byteLength=a.nbytes,target=34962))
        blob.extend(a.tobytes());return i
    for (name,a),ao in zip(groups,fields):
        dye=np.zeros((len(ao),4),np.uint8)
        dye[:,2]=np.rint(ao*255)
        if 'COLOR_0' in a:
            # The cabin merges only position / normal / RGB. Preserve the exact sRGB
            # identity of the two leather and Nomex swatches through this merge.
            c=get(a['COLOR_0'])
            mask=lambda rgb: np.max(np.abs(c-linear(rgb)),axis=1)<1e-6
            hide=mask(0x11181c)|(mask(0x25383c)&name.startswith('Grip'))
            nomex=mask(0x18272c)|mask(0x207980)
            dye[:,1]=np.where(hide,4,np.where(nomex,1,0))
            rgb=c*np.where(hide|nomex,1.,ao)[:,None]
            offset=src['bufferViews'][src['accessors'][a['COLOR_0']]['bufferView']]['byteOffset']
            blob[offset:offset+c.nbytes]=rgb.astype('<f4').tobytes()
        else:
            rgba=np.column_stack([ao,ao,ao,np.ones(len(ao))])
            a['COLOR_0']=append(np.rint(rgba*65535).astype('<u2'),5123,True)
        a['_DYE']=append(dye,5121,False)
    src['buffers'][0]['byteLength']=len(blob)
    header=json.dumps(src,separators=(',',':'),allow_nan=False).encode()
    header+=b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(blob),len(header),b'JSON')+header+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
    stats['size']=path.stat().st_size
    (OUT/(stem+'.json')).write_text(json.dumps(stats,indent=2)+'\n')

def finish(walk,draft):
    key='walker' if walk else 'driver'
    stem='vehicle_'+key
    w,rig=restore(key,walk)
    if not draft:
        stats=w.export(stem,humanoid=rig)
        assert 24000<stats['triangles']<(40000 if walk else 42001)
        assert stats['materials']==(3 if walk else 5)
        assert stats['batches']==(3 if walk else 12)
    if walk:
        if not draft:
            person=SimpleNamespace(kind=0,w=w,skeleton=rig,palette=palette)
            vehicle_tailor.finish(person,stem,stats)
        rig.editable()
    else:
        pose(w)
        if not draft:cockpit_ao(w,stem,stats)
    focus,dist=((0,0,.875),3.42) if walk else ((-.17,0,.227),1.94)
    w.save(stem,focus,(-5,-4,1.3),dist)
    print('Closed surfaces verified:',len(w.objects),flush=True)

if __name__=='__main__':
    draft='--draft' in sys.argv
    vehicle_tools.RUNTIME=vehicle_tools.CHECKS=OUT
    vehicle_tailor.RUNTIME=vehicle_tailor.CHECKS=OUT
    vehicle_tailor.shadow_field=cavity
    if draft:vehicle_tools.EDITABLE=OUT
    for walk in (False,True):finish(walk,draft)
    if not draft:
        for stem in ('vehicle_walker','vehicle_driver'):
            for ext,dest in [('.glb',RUNTIME),('.json',CHECKS)]:
                shutil.copyfile(OUT/(stem+ext),dest/(stem+ext))
