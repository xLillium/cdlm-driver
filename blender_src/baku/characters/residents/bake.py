"""Sculpt-aware LOD generation and deterministic local cavity bake."""
from resident_kit import *
from mathutils.bvhtree import BVHTree
import vehicle_tools as tools
import vehicle_tailor as tailor
import contextlib,io

def occlusion(batches):
    # 160 equal area directions, ~80 per hemisphere. Power falloff keeps
    # broader occlusion soft and narrow crevices visible in direct sunlight.
    _,a,idx=batches[0]
    points=a['POSITION'].tolist()
    tree=BVHTree.FromPolygons(points,idx.reshape(-1,3).tolist(),all_triangles=True)
    directions=[]
    for i in range(160):
        phi=i*2.39996323
        y=(i+.5)/80-1
        radius=sqrt(1-y*y)
        directions.append(V((radius*cos(phi),y,radius*sin(phi))))
    result=[]
    cast=tree.ray_cast
    for p,n in zip(points,a['NORMAL'].tolist()):
        n=V(n)
        origin=V(p)+n*.00072
        occ=0.
        for d in directions:
            a0=d.dot(n)
            if a0<.01:continue
            travel=cast(origin,d,.117)[3]
            if travel is not None:occ+=a0*(1-travel/.117)**2.4
        result.append(max(.206,1-.796*occ/40))
    return [np.array(result,np.float32)]

def label(o):return o.name.split('.')[0]

def street(o):
    n=label(o)
    targets={
       'Straight leg':528,'Ankle':50,'Hem':48,'Sleeve':422,'Cuff':76,
       'Shell | back and fronts':786,'Stand':85,'Harrington rib':64,'Sternomastoid':109,'Inner stand':48,
       'Overlapping front':42,'Inset pullover':48,'Notched lapel':58,'Folded pointed collar':25,
       'Bellows pocket':32,'Pointed pocket flap':19,'Belt':71,'Rib knit waistband':68,
       'Cross-body strap':85,'Saddle flap':42,'Flap return':21,'Canvas body':102,'Outside pocket':54,
       'Padded shoulder':74,'Zip tape':44,'Heel and outsole':35,'Leather welt':55,
       'Tread':25,'Shoe last':232,'Folded cashmere':368,'Scarf fall':132,'Cowl return':65,
       'Metacarpus':89,'Phalanges':21,'Opposable thumb':28,'Facial planes':1024,
       'Under chin':16,'Pinna':63,'Sclera':32,'Iris Iris':27,'Iris Pupil':13,
       'Eyebrow':18,'Vermilion':22,'Eyewire':79,'Temple':16,'Keyhole bridge':10,
       'Root and crown':765 if o.data.uv_layers.get('Comb') else 505,'Coiled chignon':192,'Tapered hairline':64,'Combed lock':20,'Knit ribbon':64,
       'Eight panel tweed':196,'Curved peak':51,'Hatband':42,'Wool button':18,
    }
    return targets.get(n,0)

def polycount(o):
    return sum(len(f.vertices)-2 for f in o.data.polygons)

def reduce(o,ratio):
    m=o.modifiers.new('Silhouette budget','DECIMATE')
    m.ratio=max(.002,min(.9999,ratio))
    m.use_collapse_triangulate=True
    return m

def export(p,stem):
    with contextlib.redirect_stdout(io.StringIO()):
        stats=p.w.export(stem,humanoid=p.skeleton)
    return stats

def proxy(p,stem):
    w=p.w
    source=w.objects
    w.objects=[o for o in source if street(o)]
    total=sum(street(o) for o in w.objects)
    mods=[]
    for o in w.objects:
        n=polycount(o)
        target=street(o)*min(1.13,6880/total)
        if label(o) in ('Tread','Heel and outsole','Leather welt'):continue
        if n>target or o.modifiers:
            if o.modifiers:n=160
            mods.append((o,reduce(o,target/n)))
    stats=export(p,stem)
    for o,m in mods:o.modifiers.remove(m)
    bpy.data.objects.remove(w.pivots.pop('HumanSurface'),do_unlink=True)
    w.objects=source
    result=tailor.dissect(stem)
    # The proxy resolves material IDs directly from the five canonical palettes.
    attrs=result[2][0][1]
    rgb=attrs['COLOR_0']
    for src,dst in [('Hair mid','Hair'),('Hair sun','Hair'),('Hair shade','Hair'),('Undercoat','Hair'),
                ('Sclera','Whites'),('Iris','Eye'),('Pupil','Eye'),('Brow','Hair'),
                ('Lip','Mouth'),('Lip glow','Mouth'),('Heel','Shoe')]:
        mask=np.max(abs(rgb-w.coats[src][0]),axis=1)<1e-5
        rgb[mask]=w.coats[dst][0]
    # Constrain the most aggressive collapses to the crown silhouette and
    # keep the proxy belt above the front placket at the transition distance.
    xyz=attrs['POSITION']
    hair=np.max(abs(rgb-w.coats['Hair'][0]),axis=1)<1e-5
    crest=hair & (xyz[:,1]>1.688)
    if p.kind in (2,4,6):
        boundary=1.744 if p.kind==2 else 1.753
        xyz[crest,1]=np.minimum(xyz[crest,1],boundary-.031*(np.abs(xyz[crest,0])/.088)**2)
    if p.kind in (2,5,6):
        lo,hi={2:(1.014,1.063),5:(.964,1.022),6:(.924,.985)}[p.kind]
        belt=(np.max(abs(rgb-w.coats['Trim'][0]),axis=1)<1e-5)&(xyz[:,1]>lo)&(xyz[:,1]<hi)&(abs(xyz[:,0])<.17)
        xyz[belt,2]*=1.061
        xyz[belt,0]*=1.023
    print('street',stats['triangles'],flush=True)
    return result

def portrait(p,stem):
    w=p.w
    # The source retains its editable rings and islands. Only the evaluated
    # silhouette is reduced. Never collapse a wet-eye island or lid/finger.
    dec=[]
    fixed=0
    for o in w.objects:
        group=o.parent.name
        n=polycount(o)
        if n<50 or o.data.uv_layers.get('Comb') or label(o) in ('Cross-body strap','Leather centre','Tread','Heel and outsole','Leather welt') or group.startswith(('Blink','Hand')) or (group=='Head' and
            label(o) not in ('Facial planes','Root and crown','Pinna','Eight panel tweed','Combed lock')):
            fixed+=n
        else:dec.append((o,n))
    total=sum(n for o,n in dec)
    ratio=min(1.,(57000-fixed)/total)
    for o,n in dec:
        if ratio<.998:
            reduce(o,ratio)
    summary=export(p,stem)
    print('portrait',summary['triangles'],'ratio',round(ratio,3),flush=True)
    assert summary['triangles']<=60000
    return summary

def apply_bands(p,stem,unlit,path):
    # Shared packing handles weight and dye quantisation. Specialise the eight
    # bands for the new leather pieces, tweed, hair highlights and cuticles.
    data=bytearray(path.read_bytes())
    size=struct.unpack_from('<I',data,12)[0]
    src=json.loads(data[20:20+size])
    prim=src['meshes'][0]['primitives'][0]
    def attr(name,fmt):
        a=src['accessors'][prim['attributes'][name]]
        view=src['bufferViews'][a['bufferView']]
        return np.frombuffer(data,dtype=fmt,offset=28+size+view['byteOffset'],
                 count=view['byteLength']//np.dtype(fmt).itemsize).reshape(a['count'],-1)
    dye=attr('_DYE','u1')
    uv=attr('TEXCOORD_0','<u2')
    rgba=attr('COLOR_0','<u2')
    coords=attr('POSITION','<f4')
    rgb=unlit['COLOR_0']
    def match(key):return np.max(abs(rgb-p.w.coats[key][0]),axis=1)<1e-5
    v=uv[:,1].astype(float)/65535*8%1
    for name,val in [('Hair mid',7),('Hair sun',7),('Hair shade',7),('Undercoat',7),('Nail',3),
           ('Bag',4),('Strap',4),('Heel',4),('Cuff',2),('Skin light',3),('Temple',3),('Inside ear',3),('Fold',3)]:
        dye[match(name),1]=val
    mask=dye[:,1]==7
    x,y,z=coords[mask].T
    # A lock's longitudinal UV follows its root-to-tip tangent, including the
    # longer temple waves and the swept bun. The scalp uses a whorl chart.
    lookup={}
    for o in p.w.objects:
        comb=o.data.uv_layers.get('Comb')
        if comb:
            for loop in o.data.loops:
                q=o.data.vertices[loop.vertex_index]
                a,b,c=q.co+p.w.centers['Head']
                lookup[(round(b*10000),round(c*10000),round(a*10000))]=tuple(comb.data[loop.index].uv)
        if 'strand_width' not in o:continue
        n=int(o['strand_width'])
        for i,q in enumerate(o.data.vertices):
            a,b,c=q.co+p.w.centers['Head']
            lookup[(round(b*10000),round(c*10000),round(a*10000))]=(.371+.014*(i%n),.05+.9*(i//n)/(len(o.data.vertices)//n-1))
    u=.5+.075*np.arctan2(x,-z)
    t=.035+.92*np.clip((y-1.42)*3.1,0,1)
    for j,key in enumerate(np.rint(coords[mask]*10000).astype(int)):
        hit=lookup.get(tuple(key))
        if hit:u[j],t[j]=hit
    uv[mask,0]=np.rint(u*65535)
    v[mask]=t
    uv[:,1]=np.rint((dye[:,1]+np.clip(v,.015,.985))*65535/8)
    # Preserve skin luminosity in the orbit, a delicately flushed alar wing,
    # and break up the silvering along older temples.
    x,y,z=coords.T
    a=np.abs(x)
    front=np.clip((-z-.037)/.041,0,1)
    skin=match('Skin')*front
    glow=skin*np.exp(-((a-.035)/.023)**2-((y-1.57)/.019)**2)
    color=rgba[:,:3].astype(float)
    if p.kind in (1,2,4,6):
        # Diffuse fill in the cheek and jaw. Retain the socket and nasal AO.
        region=skin*np.exp(-((a-.039)/.035)**2-((y-1.544)/.042)**2)
        ao=dye[:,2].astype(float)/255
        lift=(1-ao)*region*.46
        color*=1+(lift/np.maximum(.2,ao))[:,None]
        dye[:,2]=np.rint((ao+lift)*255)
        color*=1+glow[:,None]*[.014,.008,.006]
    else:
        color*=1+glow[:,None]*[.102,-.043,-.063]
    # Fade short hair down to the hairline, and pick out irregular clusters.
    if p.kind==5:
        fade=mask*np.clip((1.646-y)/.082,0,1)*np.clip((a-.035)/.029,0,1)
        color+=fade[:,None]*np.array(p.w.coats['Skin'][0])*7680
        color[mask]*=(.914+.285*np.cos(2156*x[mask]+708*z[mask])*np.sin(1340*y[mask]))[:,None]
    else:
        if p.kind in (1,2,4,6):
            # Lighter and darker strands run down the same comb isolines.
            phase=(u-.5)/.139
            color[mask]*=(.965+.135*np.cos(14*phase+.58*np.sin(5*phase))+.055*np.sin(72*phase))[:,None]
        else:
            color[mask]*=(.955+.083*np.sin(1240*uv[mask,0].astype(float)/65535))[:,None]
    if p.kind in (2,3,6):
        # Fine shadows along nasolabial and orbital folds remain under broad light.
        age={2:.26,3:.88,6:.16}[p.kind]
        orbit=np.exp(-((a-.035)/.018)**2-((y-1.586-.145*(a-.032))/.0022)**2)
        malar=np.exp(-((a-.019+.39*(y-1.552))/.0026)**2-((y-1.539)/.018)**2)
        color*=1-(skin*age*(orbit*.21+malar*.23))[:,None]
    if p.kind in (1,3,5):
        edge=skin*np.exp(-((a-.011)/.019)**2-((y-1.543)/.007)**2)
        color*=1-edge[:,None]*[.37,.31,.25]
    for key in ('Iris','Sclera','Catchlight'):
        m=match(key)
        color[m]=np.maximum(color[m],rgb[m]*(.93 if key=='Catchlight' else .58)*65535)
    rgba[:,:3]=np.clip(color,0,65535)
    path.write_bytes(data)

def include_proxy(p,low):
    w=p.w
    _,a,idx=low[2][0]
    geo=bpy.data.meshes.new('Street')
    geo.from_pydata(a['POSITION'][:,[2,0,1]].tolist(),[],idx.reshape(-1,3).tolist())
    geo.shade_smooth()
    geo.update()
    colors=geo.color_attributes.new(name='Base colour',type='FLOAT_COLOR',domain='POINT')
    colors.data.foreach_set('color',np.column_stack([a['COLOR_0'],np.ones(len(a['POSITION']))]).astype('f').ravel())
    obj=bpy.data.objects.new('StreetLOD',geo)
    col=bpy.data.collections.new('11  |  Street proxy')
    w.scene.collection.children.link(col)
    col.objects.link(obj)
    obj.parent=bpy.data.objects['Skeleton']
    groups=[obj.vertex_groups.new(name=n) for n in p.skeleton.names]
    for j,(ids,weight) in enumerate(zip(a['JOINTS_0'],a['WEIGHTS_0'])):
        for i,b in zip(ids,weight):
            if b>0:groups[i].add([j],float(b),'REPLACE')
    obj.modifiers.new('Deformation','ARMATURE').object=obj.parent
    m=bpy.data.materials.new('Street palette')
    attr=m.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name=colors.name
    m.node_tree.links.new(attr.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    geo.materials.append(m)
    col.hide_render=True
    col.hide_viewport=True

def release(p,letter,tmp,phase):
    stem='vehicle_local_'+letter
    w=p.w
    low=proxy(p,stem)
    stats=portrait(p,stem)
    assert stats['baseBounds'][0][2]>.00198
    raw=tailor.dissect(stem)[2][0][1]
    if phase=='final':tailor.shadow_field=occlusion
    tailor.finish(p,stem,stats,low)
    apply_bands(p,stem,raw,tmp/(stem+'.glb'))
    assert stats['lodTriangles']<=8000
    if phase=='final':
        tools.EDITABLE=tmp
        p.skeleton.editable()
        include_proxy(p,low)
        w.save(stem,(0,0,.91),(-5,-2,1.43),2.86)
        for ext,folder in [('.glb',RUNTIME),('.json',CHECKS),('.blend',EDITABLE)]:
            file=tmp/(stem+ext)
            file.replace(folder/file.name)
