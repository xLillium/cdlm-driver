import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {geometryParts,SurfaceIndex} from './contact.js'

export const url=path=>import.meta.env.BASE_URL+path
const decoder=new TextDecoder()
export async function compressed(file,json=false){
  const wide=import.meta.env.DEV&&new URLSearchParams(location.search).has('wide')
  const res=await fetch(url((wide?'data/wide/release/':'map/')+file+'.gz'))
  if(!res.ok)throw new Error(file+' returned '+res.status)
  const raw=await res.arrayBuffer()
  const data=new Uint8Array(raw)
  // Either a plain file server or an HTTP server that auto-decodes gzip is OK.
  const value=data[0]===31&&data[1]===139?
    await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():raw
  return json?JSON.parse(decoder.decode(value)):value
}
const models=new GLTFLoader()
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
  })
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
    pbr('soil',.91,.96),
    pbr('asphalt',.73,.95,{roughnessMap:await roadRough}),
    pbr('pavers',.68,.8),pbr('grit',.97,.91),pbr('render',.63,.88),
    pbr('tuffeau',.53,.81),pbr('slate',.82,.91,{roughnessMap:await tex('slate-r',false)}),
    tex('loire-n',false)
  ])
  const [ground,road,paving,path,render,stone,slate,wave]=entries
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
  const river=standard({color:0x376b69,metalness:.31,roughness:.235,normalMap:wave,normalScale:new T.Vector2(.29,.29),side:T.DoubleSide})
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
  return {gardenWall,rubble,fretwork,meshFence,ground,road,paving:cutStone,oldPaving:paving,path,curb,paint,river,render,stone,slate,detail,glass,tiles,facades,horizon,
    sidewalk,parking,cobbles,gravel,stripe,kerb,repair,island,cycle,concrete,ballast,galvanised,railhead,
    gables,capping,gutter,sheet}
}
export async function readBatches(name,mats,scene,net){
  const data=await compressed(name+'.bin')
  const groups=geometryParts(data)
  if(net&&name==='land')net.contact=new SurfaceIndex(groups,net.extent)
  const batch=[]
  for(const {g,pos,uv,normal,color,index} of groups){
    const {v,i,m}=g
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(pos,3))
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    // Padded vertex data keeps both GPU backends aligned to four bytes.
    const n=new Float32Array(v*3),c=new Float32Array(v*3)
    for(let j=0;j<v;j++)for(let k=0;k<3;k++){
      n[j*3+k]=normal[j*4+k]/127;c[j*3+k]=color[j*4+k]/255
    }
    geometry.setAttribute('normal',new T.BufferAttribute(n,3))
    geometry.setAttribute('color',new T.BufferAttribute(c,3))
    geometry.setIndex(new T.BufferAttribute(index,1))
    geometry.boundingSphere=new T.Sphere(new T.Vector3(...g.c),g.r+.5)
    if(!mats[m])throw new Error('Missing material '+m)
    const obj=new T.Mesh(geometry,mats[m])
    obj.name=name+' / '+m
    obj.castShadow=g.l==='house'||g.l==='street'||g.l==='hero'
    obj.receiveShadow=true;obj.matrixAutoUpdate=false;obj.updateMatrix()
    obj.userData.layer=g.l
    scene.add(obj)
    batch.push({obj,c:geometry.boundingSphere.center,r:g.r,d:g.d,layer:g.l})
  }
  return batch
}
export function batchVisibility(batch,eye,factor=1){
  for(const b of batch){
    const distance=Math.hypot(eye.x-b.c.x,eye.z-b.c.z)-b.r
    b.obj.visible=distance<b.d*factor
    if(b.layer==='house'||b.layer==='street')b.obj.castShadow=distance<115
  }
}
