import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {meadowMaterial} from './terrain.js'
import {archiveBytes} from './archive.js'
import {geometryParts,SurfaceIndex} from './contact.js'
import {surveyFiles} from './survey-codec.js'
import {fieldFiles} from './field-codec.js'
import {unpackWorld} from './world-codec.js'
import {launchWorker} from './launch-workers.js'

import {loadGlb,url} from './asset-url.js'

const decoder=new TextDecoder()
// A single background decoder for the launch wave. Fetch on the page
// so the inspector can account for every transfer. Release the worker
// (and its WASM heap) once the last concurrent request has settled.
const pending=new Map()
let worker,active=0,serial=0
async function decodeSurvey(path,field){
  active++
  try{
    // Request the decoder before the material and landmark downloads
    // occupy the available connections. The first ground tile gates
    // construction of the entire driving network.
    if(!worker){
      const current=launchWorker('survey-worker')
      worker=current
      current.onmessage=({data:{id,archive,error}})=>{
        const job=pending.get(id)
        pending.delete(id)
        if(error)job.reject(Error(error))
        else job.resolve(archive)
      }
      current.onerror=current.onmessageerror=e=>{
        e.preventDefault()
        if(current!==worker)return
        for(const job of pending.values())job.reject(Error('Survey worker unavailable'))
        pending.clear()
        current.terminate()
        worker=null
      }
    }
    const target=worker
    const res=await fetch(path,{cache:'force-cache'})
    if(!res.ok)throw Error(path+' returned '+res.status)
    const packed=await archiveBytes(res)
    if(target!==worker)throw Error('Survey worker unavailable')
    return await new Promise((resolve,reject)=>{
      const id=++serial
      target.postMessage({id,packed,field},[packed])
      pending.set(id,{resolve,reject})
    })
  }finally{
    if(!--active){worker?.terminate();worker=null}
  }
}
export async function compressed(file,json=false,folder){
  const wide=import.meta.env.DEV&&new URLSearchParams(location.search).has('wide')
  const path=url((folder??(wide?'data/wide/release/':'map/'))+file+'.gz')
  if(import.meta.env.PROD&&typeof Worker==='function'&&(!folder||folder==='map/')){
    const field=fieldFiles.some(name=>file===name+'.bin')
    if(field||surveyFiles.some(name=>file===name+'.bin')){
      try{return await decodeSurvey(path.replace('.bin.gz?',field?'.bin.grid.gz?':'.bin.tiles.gz?'),field)}
      catch{ /* Original archive also works on hosts that block workers. */ }
    }
  }
  const res=await fetch(path,import.meta.env.PROD?{cache:'force-cache'}:undefined)
  if(!res.ok)throw new Error(file+' returned '+res.status)
  const value=await archiveBytes(res)
  return json?JSON.parse(decoder.decode(value)):value
}
// The manifest gates the landmark requests, so start it alongside device
// selection. The original JSON stays available on older deployments.
export async function worldMap(stage){
  if(import.meta.env.PROD&&stage.renderer.backend.isWebGPUBackend){
    const path=url('map/world.json.gz').replace('.json.gz?','.trees.gz?')
    try{
      const response=await fetch(path,{cache:'force-cache'})
      if(response.ok)return unpackWorld(await archiveBytes(response))
    }catch{ /* The original manifest below contains the same survey. */ }
  }
  return compressed('world.json',true)
}
// Each Blender archive still works on a plain file server. Vite also serves
// a compressed version whose immutable map URLs are shared by all buildings.
// Reuse a single decode, with a texture view per colour space and channel.
const sources=new Map()
const models=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
models.register(parser=>({
  name:'LangeaisMaterialLibrary',
  loadTexture(i){
    const t=parser.json.textures[i]
    const uri=parser.json.images[t.source]?.uri
    if(!uri?.startsWith('maps/'))return null
    const key=uri+JSON.stringify(parser.json.samplers?.[t.sampler]??{})
    if(!sources.has(key)){
      const job=parser.loadTexture(i).then(image=>{
        if(!image)throw Error('Missing material map '+uri)
        image.name=key
        image.anisotropy=4
        return image
      }).catch(e=>{sources.delete(key);throw e})
      sources.set(key,job)
    }
    return sources.get(key).then(image=>image.clone())
  }
}))
const sharedLandmarkTextures=new Map()
const landmarkMaterials=new Map()

// Called only after site-local paint, glass and display overrides. Compare
// linear colour components (Color.toJSON rounds to 8 bits), every scalar
// render flag, and the actual shared textures. Animated lamps and interiors
// retain their own schedules and their original material references.
export function shareLandmarkMaterials(root){
  root.traverse(mesh=>{
    if(!mesh.isMesh)return
    const m=mesh.material
    if(m.constructor!==T.MeshStandardMaterial&&m.constructor!==T.MeshBasicMaterial)return
    if(/ \| (Lampes|Nuit|Piece|Type|Logis|Veille)$/.test(m.name))return
    if(m.transparent&&!m.name.endsWith(' | Vitrine'))return
    const props=[]
    for(const key of Object.keys(m).sort()){
      if(key==='uuid'||key==='version'||key==='id'||key==='_listeners')continue
      const value=m[key]
      props.push(key,value?.isTexture?value.uuid:value?.isColor?value.toArray():value)
    }
    const key=JSON.stringify(props),shared=landmarkMaterials.get(key)
    if(shared)mesh.material=shared
    else landmarkMaterials.set(key,m)
  })
}
// The loading wave is complete. Live materials still own every texture
// they use. Allow decoded images replaced by array layers to be collected.
export function releaseLandmarkCache(){
  sources.clear()
  sharedLandmarkTextures.clear()
  landmarkMaterials.clear()
}
export async function loadModel(name){
  const {scene}=await loadGlb(models,name)
  const landmark=name.startsWith('landmark_')
  scene.traverse(m=>{
    if(!m.isMesh)return
    // Exclude the display layers before either the welded hull or the
    // individual SUN_LAYER pass. Type has its own contact ink. Rameaux
    // and Mailles still need their alpha-tested depth silhouettes.
    m.castShadow=!(landmark&&/^Val de Loire \| (Type|Vitrine|Lampes|Piece)$/.test(m.material.name))
    m.receiveShadow=true
    // The editable GLBs embed the same local materials. Reuse one GPU copy
    // for matching Blender maps across the château, town and bridge.
    if(landmark){
      for(const field of ['map','normalMap','metalnessMap','roughnessMap','aoMap']){
        const t=m.material[field]
        if(!t?.name)continue
        const tag=t.name+'|'+t.colorSpace+'|'+t.image.width+'x'+t.image.height+'|'+t.channel+'|'+t.wrapS+'|'+t.wrapT
        const original=sharedLandmarkTextures.get(tag)
        if(original)m.material[field]=original
        else {t.anisotropy=4;sharedLandmarkTextures.set(tag,t)}
      }
    }
  })
  return scene
}

const textureLoader=new T.TextureLoader()
const bitmapLoader=typeof createImageBitmap==='function'?
  new T.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none'}):null
const textureCache=new Map()
async function textureSource(name){
  const path=url('textures/'+name+'.webp')
  // Off-thread decode avoids paying for 27.7 million land-cover texels
  // on the first frame. Keep the existing alpha path for plant cutouts.
  if(bitmapLoader&&!['bocage','graminees','mailles'].includes(name)){
    try{
      const image=await bitmapLoader.loadAsync(path)
      const map=new T.Texture(image)
      map.flipY=false
      map.needsUpdate=true
      return map
    }catch{ /* Some browsers decode WebP only in an image element. */ }
  }
  return textureLoader.loadAsync(path)
}
export function tex(name,color=true,wrap=true){
  if(textureCache.has(name))return textureCache.get(name)
  const job=textureSource(name).then(t=>{
    t.name=name
    if(color)t.colorSpace=T.SRGBColorSpace
    if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=8
    return t
  }).catch(err=>{textureCache.delete(name);throw new Error('Unable to decode texture '+name,{cause:err})})
  textureCache.set(name,job)
  return job
}
export async function materials(gardens=false){
  const standard=opts=>new T.MeshStandardMaterial({vertexColors:true,...opts})
  // Older material archives lack these layers. Fall back to the original
  // scalar roughness and never advertise missing height or cavity data.
  const optionalARH=name=>tex(name+'-r',false).catch(()=>null)
  async function pbr(n,strength,rough,extra={}){
    const [map,normalMap,roughnessMap]=await Promise.all([tex(n),tex(n+'-n',false),extra.roughnessMap??null])
    const material=standard({map,normalMap,normalScale:new T.Vector2(strength,strength),roughness:rough,...extra,roughnessMap})
    // Linear AO / roughness / height. Fonte uses blue for metalness.
    if(roughnessMap&&n!=='fonte')material.userData.arhPacked=true
    return material
  }
  // Start all required layers together. Decoding the 6.3 km land mask
  // should not hold up the slate, cobble and façade requests.
  // WebGPU fragment bindings including 9 for lighting with both cascades:
  // road and meadow 16/16, kerb 15, pavers 14, valley (soil) 11.
  // Custom roughness nodes bypass the map until they explicitly sample it.
  // Current -> with ARH: stone/rubble and paths 14 -> 15, render 13 -> 14,
  // concrete/ballast 11 -> 12. Reuse that same sample for red and blue.
  const [ground,valley,road,paving,path,render,stone,slate,cutStone,sidewalk,stripe,kerb,
    facade,concrete,ballast,rubble,meshFence,panorama,calade,ruban,fonte]=await Promise.all([
    meadowMaterial(tex),pbr('soil',.91,.96,{roughnessMap:optionalARH('soil')}),
    pbr('asphalt',.73,.95,{roughnessMap:tex('asphalt-r',false)}),
    pbr('pavers',.68,.8,{roughnessMap:optionalARH('pavers')}),
    pbr('grit',.97,.91,{roughnessMap:optionalARH('grit')}),
    pbr('render',.63,.88,{roughnessMap:optionalARH('render')}),
    pbr('tuffeau',.53,.81,{roughnessMap:optionalARH('tuffeau')}),
    pbr('slate',.82,.91,{roughnessMap:tex('slate-r',false)}),
    pbr('setts',.99,.89,{roughnessMap:tex('setts-r',false)}),
    pbr('walkway',.66,.94,{roughnessMap:tex('walkway-r',false)}),
    pbr('marking',.85,.88,{roughnessMap:tex('marking-r',false),polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
    pbr('kerb',.85,.87,{roughnessMap:optionalARH('kerb'),side:T.DoubleSide}),tex('facades'),
    pbr('concrete',.77,.91,{roughnessMap:tex('concrete-r',false),side:T.DoubleSide}),
    pbr('ballast',1.18,.92,{roughnessMap:tex('ballast-r',false)}),
    gardens?pbr('moellon',.974,.915,{roughnessMap:optionalARH('moellon'),side:T.DoubleSide}):undefined,
    gardens?pbr('mailles',.714,.398,{side:T.DoubleSide,alphaTest:.315,alphaToCoverage:true,metalness:.46}):undefined,
    tex('vallee',true,false),
    pbr('calade',1.22,.91,{roughnessMap:tex('calade-r',false)}),
    pbr('ruban',1.06,.96,{roughnessMap:tex('ruban-r',false)}),
    pbr('fonte',1,.89,{roughnessMap:tex('fonte-r',false),metalness:1,side:T.DoubleSide})
  ])
  fonte.metalnessMap=fonte.roughnessMap
  const cobbles=cutStone.clone(),gravel=path.clone(),parking=road.clone()
  const repair=road.clone(),island=cutStone.clone(),cycle=sidewalk.clone()
  cycle.color.setRGB(1.335,.44,.49)
  repair.color.setScalar(7.85)
  gravel.color.setHex(0xdacdb8)
  cobbles.color.setRGB(.86,.87,.91)
  parking.color.setHex(0xbcbcc0)
  const curb=standard({color:0xb8b1a3,roughness:.93,side:T.DoubleSide,map:render.map})
  const paint=standard({side:T.DoubleSide,roughness:.77,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  const detail=standard({side:T.DoubleSide,roughness:.79})
  const glass=standard({color:0xb3cfdb,metalness:.46,roughness:.21,side:T.DoubleSide})
  const tiles=slate.clone()
  tiles.color.setRGB(1.7,.71,.37)
  const facades=standard({map:facade,roughness:.52,metalness:.05})
  const horizon=standard({color:0x79845a,roughness:1})
  const galvanised=standard({side:T.DoubleSide,roughness:.48,metalness:.61})
  const railhead=standard({roughness:.25,metalness:.83})
  const capping=standard({side:T.DoubleSide,roughness:.62,metalness:.26})
  const gables=render.clone();gables.side=T.DoubleSide
  const sheet=concrete.clone();sheet.color.setHex(0x98989b);sheet.metalness=.29;sheet.roughness=.53
  const gutter=galvanised.clone()
  let gardenWall,fretwork
  if(gardens){
    gardenWall=render.clone();gardenWall.side=T.DoubleSide
    gardenWall.color.setScalar(1.47)
    rubble.color.setScalar(1.46)
    fretwork=standard({side:T.DoubleSide,roughness:.43,metalness:.27})
  }
  const vista=new T.MeshLambertMaterial({map:panorama})
  const skyline=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  return {vista,skyline,gardenWall,rubble,fretwork,meshFence,calade,ruban,fonte,ground,valley,road,paving:cutStone,oldPaving:paving,path,curb,paint,render,stone,slate,detail,glass,tiles,facades,horizon,
    sidewalk,parking,cobbles,gravel,stripe,kerb,repair,island,cycle,concrete,ballast,galvanised,railhead,
    gables,capping,gutter,sheet}
}
export async function landSurvey(mapJob,prepareVerge){
  let worker
  // Let the browser fetch the contact code alongside the large land
  // archive. Late worker requests can otherwise queue behind every map.
  try{
    worker=launchWorker('contact-worker')
    worker.onerror=e=>{e.preventDefault();worker?.terminate();worker=null}
  }catch{ /* The local index is available when workers are blocked. */ }
  let archive,extent
  try{
    const data=await Promise.all([compressed('land.bin'),mapJob])
    archive=data[0]
    const map=data[1]
    extent=map.extent??[-1500,-1500,1500,1500]
    // Only the lawn outlines and railway axes are needed here. Avoid
    // cloning the live navigation graph or any of its methods.
    const fields=await prepareVerge&&worker?{
      buildings:map.buildings.map(({h,pts})=>({h,pts})),
      quarters:map.quarters?.filter(q=>['residence','motte'].includes(q.asset)).map(({asset,solids})=>({asset,solids})),
      railway:{axes:map.railway.axes}
    }:null
    if(!worker)throw Error('Contact worker unavailable')
    const result=await new Promise((resolve,reject)=>{
      worker.onerror=e=>{e.preventDefault();reject(e.error||Error(e.message))}
      worker.onmessageerror=reject
      worker.onmessage=({data})=>resolve(data)
      worker.postMessage({archive,extent,map:fields},[archive])
    })
    if(result.error)throw Error(result.error)
    result.contact=Object.assign(Object.create(SurfaceIndex.prototype),result.contact)
    return result
  }catch(error){
    if(!archive)throw error
    // Worker scripts can be blocked on embedded or restricted browsers.
    const groups=geometryParts(archive.byteLength?archive:await compressed('land.bin'))
    return {groups,contact:new SurfaceIndex(groups,extent)}
  }finally{worker?.terminate()}
}
export async function readBatches(name,palette,net,archive=compressed(name+'.bin')){
  const [data,mats]=await Promise.all([archive,palette])
  const groups=data.groups??geometryParts(data)
  if(net&&name==='land'){
    net.contact=data.contact??new SurfaceIndex(groups,net.extent)
    net.verges=data.verges
  }
  const batch=[]
  for(const part of groups){
    const {g,pos}=part
    const {m}=g
    const material=name==='valley'&&m==='ground'?mats.valley:mats[g.finish??m]
    if(!material)throw new Error('Missing material '+m)
    const box=new T.Box3().setFromArray(pos)
    const obj={name:name+' / '+(g.finish??m),material,visible:true,
      castShadow:g.l==='house'||g.l==='street'||g.l==='hero'}
    batch.push({part,obj,box,c:new T.Vector3(...g.c),r:g.r,d:g.d,layer:g.l,
      bounds:g.tile??g.block,transition:g.tile?267:238})
  }
  return batch
}
