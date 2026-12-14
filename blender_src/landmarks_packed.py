"""Read back every native file and check that all edits remain self-contained.

Run in a separate background Blender, after generating the landmarks. This is
a read-only check on the .blend files and does not update the game or sources.
"""
import json,sys
from pathlib import Path
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
from landmark_lib import BUILD,QA

labels=('bridge','approach','chateau','jardins','eglise','mairie','gare','saint_laurent','college','gymnase','sports','stade')
labels+=tuple(p.stem.removeprefix('quartier_') for p in sorted(Path(__file__).parent.glob('quartier_*.json')))
# A targeted check must never overwrite the complete inventory.
selection=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
report={}
for label in selection or labels:
    assert label.isidentifier(),label
    name='landmark_'+label
    path=BUILD/(name+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    meta=json.loads(scene['construction'])
    manifest=json.loads((QA/(name+'.json')).read_bytes())
    for key,value in meta.items():
        assert value==manifest[key],(path,key)
    parts=[ob for ob in scene.objects if ob.type=='MESH']
    assert len(parts)==manifest['parts']>1, name
    for ob in parts:
        assert ob.data.uv_layers.get('MetricUV') and ob.data.color_attributes.get('Patine'),ob.name
        assert tuple(ob.scale)==(1,1,1) and tuple(ob.location)==(0,0,0)
    pictures=[im for im in bpy.data.images if im.source=='FILE']
    for picture in pictures:
        assert picture.packed_file and picture.packed_file.size>0,(path,picture.filepath)
    assert len(pictures)>=manifest['embeddedMaps'],name
    assert not bpy.data.libraries,name
    report[name]={'images':len(pictures),'editableParts':len(parts),
                  'sceneCollections':len(scene.collection.children),
                  'packedImageBytes':sum(im.packed_file.size for im in pictures)}
    print('PACKED',name,report[name])
if not selection:
    (QA/'landmark_packed.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
