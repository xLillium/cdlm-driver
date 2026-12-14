"""Validate all manually modelled landmarks at the delivery boundary.

Run with the project .venv after headless export. No Blender session, browser
or GPU is needed. This reads the actual binary accessors and embedded images,
compares bounds after the glTF axis conversion, and verifies that the delivered
terrain, exclusion and collision masks still match all their Python builders.
"""
import io,json,struct
from hashlib import sha256
from collections import Counter
from pathlib import Path
import numpy as np
from PIL import Image
from shapely import Polygon
import landmark_site as Q
import landmarks_school_site as D
import landmarks_approach_site as A
import landmarks_sports_site as T

QA=Q.ROOT/'qa'/'landmarks'
DEST=Q.ROOT/'public'/'assets'
LABELS=['bridge','approach','chateau','jardins','eglise','gare','mairie',
        'saint_laurent','college','gymnase','sports','stade']
TYPES={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
DIM={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}


def read_glb(file):
    raw=file.read_bytes()
    magic,v,size,j,tag=struct.unpack_from('<4sIII4s',raw)
    assert (magic,v,size,tag)==(b'glTF',2,len(raw),b'JSON'),file
    doc=json.loads(raw[20:20+j])
    n,tag=struct.unpack_from('<I4s',raw,20+j)
    payload=memoryview(raw)[28+j:]
    assert tag==b'BIN\x00' and len(payload)==n
    assert len(doc['buffers'])==1 and 'uri' not in doc['buffers'][0]
    assert len(doc['nodes'])==len(doc['meshes'])==1
    assert doc['nodes'][0]['mesh']==0
    assert not {'matrix','translation','rotation','scale'}.intersection(doc['nodes'][0])
    def view(i):
        item=doc['bufferViews'][i]
        assert item['buffer']==0
        start=item.get('byteOffset',0)
        end=start+item['byteLength']
        assert 0<=start<end<=len(payload)
        return payload[start:end]
    def data(i):
        item=doc['accessors'][i]
        size=DIM[item['type']]
        dtype=TYPES[item['componentType']]
        start=item.get('byteOffset',0)
        stride=doc['bufferViews'][item['bufferView']].get('byteStride',np.dtype(dtype).itemsize*size)
        v=np.ndarray((item['count'],size),dtype,view(item['bufferView']),start,
                     strides=(stride,np.dtype(dtype).itemsize))
        assert np.isfinite(v).all(),(file,i)
        return v
    tiles=Q.ROOT/'blender_out'/'landmark_textures'
    for image in doc.get('images',[]):
        assert 'uri' not in image
        extension='.png' if image['mimeType']=='image/png' else '.jpg'
        tile=tiles/(image['name']+extension)
        assert tile.is_file(),(file,tile)
        assert sha256(view(image['bufferView'])).digest()==sha256(tile.read_bytes()).digest(),('Stale tile',file,tile)
        with Image.open(io.BytesIO(view(image['bufferView']))) as im:
            assert max(im.size)<=4096 and min(im.size)>=64
            im.verify()
    return doc,data


def verify_mesh(label,low):
    name='landmark_'+label+('_lod' if low else '')
    file=DEST/(name+'.glb')
    source=Q.ROOT/'blender_out'/('landmark_'+label+'.blend')
    assert source.is_file() and source.stat().st_size>50000
    info=json.loads((QA/(name+'.json')).read_bytes())
    doc,data=read_glb(file)
    primitives=doc['meshes'][0]['primitives']
    images=len(doc.get('images',[]))
    assert images==info['embeddedMaps']
    assert len(primitives)==info['draws']
    if low:assert len(primitives)==1 and images==0
    else:assert images and images%3==0
    count=0
    send=0
    maps=0
    minimum=None
    bounds=[]
    for primitive in primitives:
        attrs=primitive['attributes']
        assert {'POSITION','COLOR_0','NORMAL'}.issubset(attrs.keys())
        assert primitive.get('mode',4)==4
        p=data(attrs['POSITION']).astype('float64')
        n=data(attrs['NORMAL']).astype('float64')
        c=data(attrs['COLOR_0'])
        assert len(p)==len(c)==len(n)
        assert np.max(abs(np.linalg.norm(n,axis=1)-1))<.003,(name,primitive)
        indices=data(primitive['indices']).reshape((-1,3))
        assert indices.max()<len(p) and indices.min()>=0
        a,b,d=p[indices].transpose((1,0,2))
        area=.5*np.linalg.norm(np.cross(b-a,d-a),axis=1)
        assert area.min()>1e-10,(file,area.min())
        minimum=min(minimum or np.inf,area.min())
        count+=len(indices)
        send+=len(p)
        bounds.extend((p.min(axis=0),p.max(axis=0)))
        material=doc['materials'][primitive['material']]
        if material['name'].endswith(('Rameaux','Mailles')):
            assert material.get('doubleSided') and material.get('alphaMode')=='MASK'
            assert material.get('alphaCutoff',.5)==.5
        pbr=material.get('pbrMetallicRoughness',{})
        if 'baseColorTexture' in pbr:
            uv=data(attrs['TEXCOORD_0'])
            assert len(uv)==len(p) and np.ptp(uv)>0
            assert 'normalTexture' in material
            assert 'metallicRoughnessTexture' in pbr
            maps+=1
    assert maps*3==images,(file,maps,images)
    assert count==info['triangles'] and file.stat().st_size==info['bytes']
    # Blender coordinates become (X,Z,-Y) under the standard Y-up export.
    xyz=np.array(bounds)[:,[0,2,1]]*[1,-1,1]
    bb=np.array([xyz.min(axis=0),xyz.max(axis=0)])
    assert np.allclose(bb,[info['minXYZ'],info['maxXYZ']],atol=1.e-4),file
    origin=info.get('originLocalENU',info.get('local_origin_ENU'))
    if origin is None and 'position' in info:
        east,height,south=info['position']
        origin=[east,-south,height]
    assert len(origin)==3
    return {'pivotENU':origin,'triangles':count,'primitives':len(primitives),
            'verticesInGLB':send,'packedTextures':images,'bytes':info['bytes'],
            'minTriangleSquareMetres':float('%.5g'%minimum)},bb


def masks():
    out={}
    for path,builder in [(Q.OUT,Q.assemble),(D.OUT,D.campus),(A.OUT,A.assemble),(T.OUT,T.assemble)]:
        src=builder().data
        data=json.loads(path.read_bytes())
        assert data==json.loads(json.dumps(src)),('Stale spatial file',path)
        out[path.name]={}
        for key,rows in data.items():
            out[path.name][key]=len(rows)
            for record in rows:
                polygon=Polygon(record['ring'])
                assert polygon.is_valid and polygon.exterior.is_ccw,(key,record)
                if key=='solids':assert record['base']<record['top']
                if key in ['floors','stamps']:
                    a,b,c=record['plane']
                    for x,y in record['ring']:
                        assert 30<a*x+b*y+c<100,(key,record)
                if key=='stamps':assert record['feather']>0
    return out


if __name__=='__main__':
    report={'models':{},'ground':masks()}
    sums={'hero':Counter(),'lod':Counter()}
    for label in LABELS:
        hero,bb=verify_mesh(label,False)
        low,lb=verify_mesh(label,True)
        diff=float(np.abs(bb-lb).max())
        assert hero['pivotENU']==low['pivotENU'] and diff<.51
        assert low['triangles']<hero['triangles']*.25
        report['models'][label]={'hero':hero,'lod':low,'maxBoundChangeMetres':round(diff,4)}
        for key,item in [('hero',hero),('lod',low)]:
            sums[key].update({k:item[k] for k in ('triangles','primitives','packedTextures','bytes')})
        print(label,hero['triangles'],low['triangles'],round(diff,4))
    # A quartier file carries its own game coordinates. Its LOD omits
    # rooftop aerials, branches and other small exterior components.
    report['sites']={}
    for path in sorted(Path(__file__).parent.glob('quartier_*.json')):
        site=json.loads(path.read_bytes())
        label=site['asset']
        hero,bb=verify_mesh(label,False)
        low,lb=verify_mesh(label,True)
        x,y,z=site['position']
        assert hero['pivotENU']==low['pivotENU']==[x,-z,y]
        assert low['triangles']<hero['triangles']*.25
        for key in ('solids','floors','clear'):
            for feature in site[key]:
                geom=Polygon(feature if key=='clear' else feature['ring'])
                assert geom.is_valid and geom.area>1.e-6,(label,key,feature)
                if key=='solids':assert feature['base']<feature['top']
        report['sites'][label]={'hero':hero,'lod':low,'maxBoundChangeMetres':round(float(np.abs(bb-lb).max()),4)}
        print(label,hero['triangles'],low['triangles'])
    report['totals']=sums
    (QA/'landmark_quality.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(sums)
