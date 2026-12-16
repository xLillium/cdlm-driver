import {surveySteps} from './survey-steps.js'
import * as T from 'three/webgpu'
import {copyPositions,copyNormals,fillPairs} from './landmark-streams.js'
import {architecturePages,mappedMaterial} from './architecture-maps.js'
import {markOpal} from './civic-craft.js'
import {attribute,uniformArray,cameraViewMatrix,positionGeometry,vec4} from 'three/tsl'
import {SUN_LAYER,boundSurveyMesh} from './shadows.js'
import {SurveySurface,STREET_LAYER,CAPTURE_LAYER} from './survey.js'

// The GLBs share textures but give each building a separate material.
// Merge only opaque finishes with the same complete rendering state.
// Transparent glazing stays separate. Handle cutouts, labels, silhouettes and animated
// bulbs below where their depth geometry and light schedules are retained.
function state(mesh,detail=false,kind,layer){
  const palette=kind==='finishes'
  const m=mesh.material,g=mesh.geometry
  if(!m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.transparent||
    m.alphaMap||m.emissiveMap||!mesh.receiveShadow||!g.index||g.groups.length)return null
  if(!detail&&(m.alphaTest||m.emissive.getHex()||mesh.castShadow))return null
  const {position,normal,color,uv}=g.attributes
  if(!uv&&(!detail||m.map||m.normalMap||m.aoMap||m.roughnessMap||m.metalnessMap))return null
  if(!position||!normal||color?.itemSize!==4||!color.normalized||
    !(color.array instanceof Uint16Array||color.array instanceof Uint8Array)||
    color.isInterleavedBufferAttribute||uv?.isInterleavedBufferAttribute||Object.keys(g.attributes).length!==(uv?4:3))return null
  if(mesh.matrixWorld.determinant()<=0)return null
  return [
    layer?.key??(palette?'Finitions':m.name.split(' | ').at(-1)),color.array.BYTES_PER_ELEMENT,m.side,
    layer?null:m.color.r,layer?null:m.color.g,layer?null:m.color.b,
    palette?null:m.metalness,palette?null:m.roughness,m.vertexColors,m.flatShading,m.opacity,!!uv,
    m.alphaTest,m.emissive.r,m.emissive.g,m.emissive.b,m.emissiveIntensity,
    layer?null:m.map?.uuid,layer?null:m.normalMap?.uuid,m.normalMapType,m.normalScale.x,m.normalScale.y,
    layer?null:m.roughnessMap?.uuid,layer?null:m.metalnessMap?.uuid,m.aoMap?.uuid,m.aoMapIntensity,m.envMapIntensity
  ].join('/')
}

function collect(parts,local=false,kind){
  const palette=kind==='finishes'
  const n=parts.reduce((sum,p)=>sum+p.mesh.geometry.attributes.position.count,0)
  const position=new T.BufferAttribute(new Float32Array(3*n),3)
  const normal=new T.BufferAttribute(new Float32Array(3*n),3)
  const uv=parts[0].mesh.geometry.attributes.uv&&new T.BufferAttribute(new Float32Array(2*n),2)
  const Channel=parts[0].mesh.geometry.attributes.color.array.constructor
  const color=new T.BufferAttribute(new Channel(4*n),4,true)
  const streams={position,normal,color}
  if(uv)streams[palette?'siteFinish':'uv']=uv
  if(kind==='maps')streams.siteLayer=new T.BufferAttribute(new Float32Array(2*n),2)
  if(local)streams.siteFrame=new T.BufferAttribute(new Float32Array(n),1)
  const tiles=[]
  const matrix=new T.Matrix3()
  let offset=0
  for(const {mesh,root,layer} of parts){
    const {index,attributes:a}=mesh.geometry
    matrix.getNormalMatrix(mesh.matrixWorld)
    const end=offset+a.position.count
    if(streams.siteLayer)fillPairs(streams.siteLayer.array,offset,end,layer.index,layer.tint)
    if(palette)fillPairs(uv.array,offset,end,mesh.material.metalness,mesh.material.roughness)
    if(local){
      streams.siteFrame.array.fill(tiles.length,offset,end)
      const p=a.position
      if(p.isInterleavedBufferAttribute||p.normalized){
        for(let i=0;i<p.count;i++)position.setXYZ(offset+i,p.getX(i),p.getY(i),p.getZ(i))
      }else position.array.set(p.array,offset*3)
    }else copyPositions(position.array,offset,a.position,mesh.matrixWorld)
    copyNormals(normal.array,offset,a.normal,matrix)
    if(uv&&!palette)uv.array.set(a.uv.array,offset*2)
    color.array.set(a.color.array,offset*4)
    const indices=new Uint32Array(index.count)
    for(let i=0;i<index.count;i++)indices[i]=offset+index.array[i]
    offset+=a.position.count
    tiles.push({obj:root,indices,box:mesh.worldBox,c:mesh.worldBox.getCenter(new T.Vector3())})
    if(mesh.castShadow)mesh.layers.set(SUN_LAYER)
    else mesh.removeFromParent()
  }
  return {streams,tiles}
}

// The coloured metal and matte Blender finishes have no texture samples.
// Reuse each unused UV pair for the two scalar PBR properties. A triangle
// belongs to exactly one finish, so neither value crosses a paint seam.
function untextured(mesh){
  const m=mesh.material
  return / \| (Matte|Iron|Paint|Glass|Tissu|Bronze)$/.test(m.name)&&
    !m.map&&!m.normalMap&&!m.roughnessMap&&!m.metalnessMap&&
    !m.aoMap&&!m.bumpMap&&!m.displacementMap&&!m.envMap&&!m.lightMap
}
function untexturedMaterial(source){
  const material=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(material,source)
  const finish=attribute('siteFinish','vec2').toVarying().setInterpolation('flat')
  material.metalnessNode=finish.x
  material.roughnessNode=finish.y
  material.name='Val de Loire | Finitions'
  return material
}
// The survey tools also assemble small fixtures synchronously.
export function assembleArchitecture(scene,landmarks,inspect=false,dress=null,civicMeshes=null,yieldFrame){
  const steps=architectureSteps(scene,landmarks,inspect,dress,civicMeshes)
  return surveySteps(steps,yieldFrame)
}

function* architectureSteps(scene,landmarks,inspect,dress,civicMeshes){
  const groups=new Map()
  // Keep the order independent of the order in which downloads finish.
  const buildings=landmarks.slice().sort((a,b)=>a.name.localeCompare(b.name))
  for(const {high:root} of buildings)root.traverse(mesh=>{
    if(!mesh.isMesh)return
    const key=state(mesh)
    if(!key)return
    let parts=groups.get(key)
    if(!parts)groups.set(key,parts=[])
    parts.push({root,mesh})
  })
  const layers=architecturePages(groups,!!dress)
  const batches=[],families=new Map(),reference=[],merged=[]
  const add=(parts,kind,target)=>{
    const source=parts[0].mesh.material
    const original=kind==='maps'?mappedMaterial(source,parts[0].layer.maps):
      kind==='finishes'?untexturedMaterial(source):source
    const {streams,tiles}=collect(parts,false,kind)
    const material=dress?dress(original,kind,parts,streams):original
    const label='Architecture / '+material.name.split(' | ').at(-1)
    for(const layer of [STREET_LAYER,CAPTURE_LAYER]){
      const packed=new SurveySurface(label,material,tiles,streams,layer)
      scene.add(packed)
      batches.push(packed)
      target?.push(packed)
    }
  }
  for(const parts of groups.values()){
    yield
    if(parts.length<2)continue
    const {mesh}=parts[0]
    const layer=layers.get(mesh.material)
    if(!layer&&!untextured(mesh)){add(parts);continue}
    const kind=layer?'maps':'finishes'
    if(layer)for(const part of parts)part.layer=layer
    const key=state(mesh,false,kind,layer)
    let family=families.get(key)
    if(!family)families.set(key,family={sets:[],kind})
    family.sets.push(parts)
  }
  for(const {sets,kind} of families.values()){
    yield
    if(sets.length===1){add(sets[0]);continue}
    const verify=inspect===kind
    if(verify)for(const parts of sets)add(parts,null,reference)
    const parts=sets.flat()
    // The local reflection pair trades places with the shop's two ink
    // samplers. A single shared civic batch keeps both within WebGPU's
    // 16-texture limit, with unchanged indices, culling and shadow hulls.
    if(kind==='finishes'&&civicMeshes){
      const civic=[],shops=[]
      for(const part of parts)(civicMeshes.has(part.mesh)?civic:shops).push(part)
      if(civic.length)add(civic,kind,verify?merged:null)
      yield
      if(shops.length)add(shops,kind,verify?merged:null)
    }else add(parts,kind,verify?merged:null)
  }
  // Single-site materials never entered a batch. Only decorate their
  // colour passes, leaving the independent solar hulls alone.
  if(dress)for(const {high} of buildings)high.traverse(mesh=>{
    if(mesh.isMesh&&mesh.layers.isEnabled(0))mesh.material=dress(mesh.material)
  })
  if(inspect){
    if(inspect==='maps')batches.atlas=layers
    batches.enable=active=>{
      for(const m of merged)m.visible=active
      for(const m of reference)m.visible=!active
    }
    batches.enable(true)
  }
  return batches
}

// Retain the order of transformations used for the Blender sources.
// Rounding the position in map space before projection shifts fine shop
// lettering, intersecting trim and the silhouette of the leaf cutouts.
function localFinish(family,commerce){
  const source=family[0].mesh.material
  const enamel=commerce&&/ \| (Type|Piece)$/.test(source.name)
  const material=enamel?new T.MeshPhysicalNodeMaterial():new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(material,source)
  const poses=uniformArray(family.map(({mesh})=>mesh.matrixWorld),'mat4')
  const transform=poses.element(attribute('siteFrame','float').toInt())
  const local=vec4(positionGeometry,1)
  material.positionNode=transform.mul(local).xyz
  material.setupPositionView=()=>cameraViewMatrix.mul(transform).mul(local).xyz
  return material
}

// The same survey also contains simplified landmark silhouettes, lanterns,
// shop lettering and leaf cutouts. Keep their depth passes in the original
// local coordinate frame (a small rounding shift shows up on a cutout).
// Group only the visible colour geometry, preserving each site's LOD owner.
export function assembleDetails(scene,landmarks,inspect=false,commerce=null){
  const families=new Map(),parts=[],reference=[]
  const gather=(root,low)=>root?.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.layers.isEnabled(0))return
    const m=mesh.material,key=m.name.split(' | ').at(-1)
    if(low?key!=='Matte':!['Rameaux','Mailles','Lampes','Piece','Type'].includes(key))return
    const signature=state(mesh,true)
    if(!signature)return
    const k=low?'low/'+signature:signature
    let list=families.get(k)
    if(!list)families.set(k,list=[])
    list.push({root,mesh})
  })
  for(const entry of landmarks.slice().sort((a,b)=>a.name.localeCompare(b.name))){
    gather(entry.high,false);gather(entry.low,true)
  }
  for(const family of families.values()){
    if(family.length<2)continue
    if(inspect)for(const {mesh} of family){
      const copy=mesh.clone(false)
      copy.castShadow=false;copy.layers.set(0)
      copy.visible=false
      boundSurveyMesh(copy)
      mesh.parent.add(copy)
      reference.push(copy)
    }
    const material=localFinish(family,commerce)
    const {streams,tiles}=collect(family,true)
    if(commerce&&material.name.endsWith(' | Type'))commerce.lettering(material)
    if(commerce&&material.name.endsWith(' | Piece'))commerce.posters(family,streams)
    if(commerce&&material.name.endsWith(' | Lampes'))markOpal(family,streams)
    for(const layer of [STREET_LAYER,CAPTURE_LAYER]){
      const group=new SurveySurface('Vues / '+material.name.split(' | ').at(-1),material,tiles,streams,layer)
      // Keep the original day, dusk and rain schedule on every view.
      const source=family[0].mesh.material
      if(source.emissive.getHex())group.onBeforeRender=()=>{
        material.emissiveIntensity=source.emissiveIntensity
      }
      scene.add(group)
      parts.push(group)
    }
  }
  const sets={parts}
  if(inspect)sets.enable=active=>{
    for(const mesh of parts)mesh.visible=active
    for(const mesh of reference)mesh.visible=!active
  }
  return sets
}
