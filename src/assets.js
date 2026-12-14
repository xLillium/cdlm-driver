import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {meadowMaterial} from './terrain.js'
import {geometryParts,SurfaceIndex} from './contact.js'

export const url=path=>import.meta.env.BASE_URL+path
const decoder=new TextDecoder()
export async function compressed(file,json=false,folder){
  const wide=import.meta.env.DEV&&new URLSearchParams(location.search).has('wide')
  const res=await fetch(url((folder??(wide?'data/wide/release/':'map/'))+file+'.gz'))
  if(!res.ok)throw new Error(file+' returned '+res.status)
  const raw=await res.arrayBuffer()
  const data=new Uint8Array(raw)
  // Either a plain file server or an HTTP server that auto-decodes gzip is OK.
  const value=data[0]===31&&data[1]===139?
    await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():raw
  return json?JSON.parse(decoder.decode(value)):value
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
export async function loadModel(name){
  const {scene}=await models.loadAsync(url('assets/'+name+'.glb'))
  scene.traverse(m=>{
    if(!m.isMesh)return
    m.castShadow=true;m.receiveShadow=true
    // The editable GLBs embed the same local materials. Reuse one GPU copy
    // for matching Blender maps across the château, town and bridge.
    if(name.startsWith('landmark_')){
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
const textureCache=new Map()
export function tex(name,color=true,wrap=true){
  if(textureCache.has(name))return textureCache.get(name)
  const job=textureLoader.loadAsync(url('textures/'+name+'.webp')).then(t=>{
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
  async function pbr(n,strength,rough,extra={}){
    const [map,normalMap]=await Promise.all([tex(n),tex(n+'-n',false)])
    return standard({map,normalMap,normalScale:new T.Vector2(strength,strength),roughness:rough,...extra})
  }
  const roadRough=tex('asphalt-r',false)
  const entries=await Promise.all([
    meadowMaterial(tex),pbr('soil',.91,.96),
    pbr('asphalt',.73,.95,{roughnessMap:await roadRough}),
    pbr('pavers',.68,.8),pbr('grit',.97,.91),pbr('render',.63,.88),
    pbr('tuffeau',.53,.81),pbr('slate',.82,.91,{roughnessMap:await tex('slate-r',false)}),
  ])
  const [ground,valley,road,paving,path,render,stone,slate]=entries
  const [cutStone,sidewalk,stripe,kerb]=await Promise.all([
    pbr('setts',.99,.89,{roughnessMap:await tex('setts-r',false)}),
    pbr('walkway',.66,.94,{roughnessMap:await tex('walkway-r',false)}),
    pbr('marking',.85,.88,{roughnessMap:await tex('marking-r',false),polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
    pbr('kerb',.85,.87,{side:T.DoubleSide})
  ])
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
  const facades=standard({map:await tex('facades'),roughness:.52,metalness:.05})
  const horizon=standard({color:0x79845a,roughness:1})
  const [concrete,ballast]=await Promise.all([
    pbr('concrete',.77,.91,{side:T.DoubleSide}),pbr('ballast',1.18,.92)
  ])
  const galvanised=standard({side:T.DoubleSide,roughness:.48,metalness:.61})
  const railhead=standard({roughness:.25,metalness:.83})
  const capping=standard({side:T.DoubleSide,roughness:.62,metalness:.26})
  const gables=render.clone();gables.side=T.DoubleSide
  const sheet=concrete.clone();sheet.color.setHex(0x98989b);sheet.metalness=.29;sheet.roughness=.53
  const gutter=galvanised.clone()
  let gardenWall,rubble,fretwork,meshFence
  if(gardens){
    gardenWall=render.clone();gardenWall.side=T.DoubleSide
    gardenWall.color.setScalar(1.47)
    rubble=await pbr('moellon',.974,.915,{side:T.DoubleSide})
    rubble.color.setScalar(1.46)
    fretwork=standard({side:T.DoubleSide,roughness:.43,metalness:.27})
    meshFence=await pbr('mailles',.714,.398,{side:T.DoubleSide,alphaTest:.315,alphaToCoverage:true,metalness:.46})
  }
  const vista=new T.MeshLambertMaterial({map:await tex('vallee',true,false)})
  const skyline=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  return {vista,skyline,gardenWall,rubble,fretwork,meshFence,ground,valley,road,paving:cutStone,oldPaving:paving,path,curb,paint,render,stone,slate,detail,glass,tiles,facades,horizon,
    sidewalk,parking,cobbles,gravel,stripe,kerb,repair,island,cycle,concrete,ballast,galvanised,railhead,
    gables,capping,gutter,sheet}
}
export async function readBatches(name,mats,net){
  const data=await compressed(name+'.bin')
  const groups=geometryParts(data)
  if(net&&name==='land')net.contact=new SurfaceIndex(groups,net.extent)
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
export function batchVisibility(batch,eye,factor=1){
  for(const b of batch){
    const dx=eye.x-b.c.x,dz=eye.z-b.c.z,dd=dx*dx+dz*dz
    const radius=b.d*factor+b.r
    if(b.bounds){
      const [x0,z0,x1,z1]=b.bounds
      const x=Math.max(0,x0-eye.x,eye.x-x1),z=Math.max(0,z0-eye.z,eye.z-z1)
      const close=x*x+z*z<(b.transition*factor)**2
      b.obj.visible=dd<radius*radius&&(b.layer==='vista'?!close:close)
    }else b.obj.visible=dd<radius*radius
    if(b.layer==='house'||b.layer==='street')b.obj.castShadow=dd<(115+b.r)**2
  }
}
