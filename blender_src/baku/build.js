// Run with Baku 0.7.4 in a dedicated session. The .blend is an editable
// catalogue. Its node translations space the parts out for inspection.
// CDLM places the local meshes relative to the eight surveyed counters.
import {crate,hamper,skirt,punnet,paper} from './stand.js'
import {harvest} from './produce.js'
import {loaf,croissant} from './bread.js'
import {cup} from './cup.js'
import {shopping,novel} from './courses.js'
import {makeScale} from './counter-scale.js'
await ba.session.open({path:'balance_marche.blend'})
const scale=makeScale(D.collections.get('Balance_Marche').objects)
await ba.session.reset({width:1280,height:800})
const m=D.materials.new('Marche')
m.use_nodes=true
const tree=m.node_tree
const col=tree.nodes.new('ShaderNodeVertexColor')
col.layer_name='Color'
const shader=tree.nodes.get('Principled BSDF')
tree.links.new(col.outputs.get('Color'),shader.inputs.get('Base Color'))
shader.inputs.get('Roughness').default_value=.76
const catalogue=[
  [skirt(JSON.parse(fs.read('folds.json'))),[0,-1.02,0]],[punnet(),[.72,-.63,0]],[paper(),[.72,-.32,0]],
  [cup(),[.34,0,.039]],[shopping(),[-.58,.53,.401]],[novel(),[.84,.7,.18]],
  ...harvest(),[scale,[-.48,-.55,0]],
  [crate(false),[-.85,.1,0]],[crate(true),[.71,.1,0]],[hamper(),[.06,-.55,0]],
  [loaf(true),[-.37,0,0]],[loaf(false),[-.12,0,0]],[croissant(),[.12,0,0]],
]
for(const [part,location] of catalogue)await part.upload(m,location)
C.view_layer.update()
const info=await ba.export.glb({path:'etal.glb'})
if(info.degenerate_tris || info.non_manifold_edges)throw Error(JSON.stringify(info))
await ba.session.save({path:'marche.blend',compress:true})
return info
