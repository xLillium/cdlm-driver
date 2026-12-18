// Inspection assemblies and outward-wound local geometry for anne.py.
import bpy from 'bpy'
import {makeMaterial} from './mesh_kit.js'
import {maison,creperie,parasol} from './anne.js'

await ba.session.reset({width:720,height:540,fps:24})
const C=bpy.context
C.scene.unit_settings.system='METRIC'
C.scene.display.shading.color_type='MATERIAL'
C.scene.display.shading.show_cavity=true
const models={
  maison:[maison(),[0,0,0]],
  hermine:[creperie(true),[0,0,0]],
  annexe:[creperie(false),[-5.798,0,0]],
  terrasse:[parasol(),[7.25,0,0]]
}
const assemblies={},metrics={},objects={}
const rounded=x=>Math.round(x*100000)/100000
for(const [id,[front,offset]] of Object.entries(models)){
  const collection=bpy.data.collections.new(id)
  C.scene.collection.children.link(collection)
  const names=objects[id]=[],parts=assemblies[id]=[]
  for(const [key,{mat,col,b}] of front.parts){
    const material=makeMaterial(id+'_'+key,col,{roughness:mat==='glass'?.21:.73})
    const o=await b.buildObject(id+'_'+key,material,collection,bulk,{smooth:false})
    names.push(o.name)
    await ba.mesh.bmesh_ops({object:o.name,ops:[{op:'recalc_normals'}]})
    const mesh=await bulk.mesh_read({object:o.name,evaluated:false})
    const faces=[]
    let cursor=0
    for(const n of mesh.face_sizes){
      faces.push(Array.from(mesh.face_vertices.slice(cursor,cursor+n)))
      cursor+=n
    }
    parts.push({mat,col,verts:Array.from(mesh.positions,rounded),faces})
  }
  C.view_layer.update()
  metrics[id]=await ba.export.glb({path:id+'.glb',objects:names})
  for(const name of names)bpy.data.objects.get(name).location=offset
}
C.view_layer.update()
const section=await ba.spatial.section({object:'terrasse_iron_343338',axis:'z',value:0})
const joint=await ba.spatial.clearance({a:'terrasse_iron_343338',b:'terrasse_paint_795037'})
const wall=await ba.spatial.section({object:'maison_stone_dacfb9',axis:'z',value:1})
// The two sets share a frontage origin while exporting. Move the house
// away for the combined .blend, leaving each individual export local.
for(const name of objects.maison)bpy.data.objects.get(name).location=[0,12,0]
C.view_layer.update()
await ba.session.save({path:'./anne.blend'})
fs.write('anne.json',JSON.stringify(assemblies)+'\n')
return {metrics,section,joint,wall}
