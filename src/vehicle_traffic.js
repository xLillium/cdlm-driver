import * as T from 'three/webgpu'
import {Fn,attribute,materialReference,mix,normalLocal,normalGeometry,positionLocal,positionGeometry} from 'three/tsl'
import {SUN_LAYER} from './shadows.js'
import {bakeFleet,fleetMaterial} from './fleet-craft.js'

// The four Blender traffic models share one chassis frame across paint,
// lights and their five-bone wheel rig. Pool their immutable vertex streams.
// Keep the original shadow silhouettes. In particular, lamp glass should
// never cast an extra shadow or erase the bumper shadow at night.
const streams=new WeakMap()
const fleetStreams=new WeakMap()
const input=attribute('coachFinish','vec4')
const lamps=materialReference('userData.lamps','vec2')
const paint=materialReference('color','color')
const base=attribute('coachColor','vec3')
const emission=attribute('lampColor','vec3')
const bodyColor=mix(base,paint,input.z)
const lightColor=emission.mul(mix(lamps.x,lamps.y,input.w))
const local=Fn(()=>{
  // The paint, glass and lamps enter after the skinning step. Their
  // coordinates are already body-local. Avoid a world-space round trip.
  const rigid=attribute('fixedBody','float')
  normalLocal.assign(mix(normalLocal,normalGeometry,rigid))
  return mix(positionLocal,positionGeometry,rigid)
})()

function join(parts){
  const n=parts.reduce((s,p)=>s+p.geometry.attributes.position.count,0)
  const length=parts.reduce((s,p)=>s+p.geometry.index.count,0)
  const g=new T.BufferGeometry()
  const array=(name,size,type=Float32Array)=>{
    const a=new T.BufferAttribute(new type(n*size),size)
    g.setAttribute(name,a)
    return a
  }
  const pos=array('position',3),norm=array('normal',3)
  const skin=array('skinIndex',4,Uint8Array),weight=array('skinWeight',4)
  const tint=array('coachColor',3),emit=array('lampColor',3),finish=array('coachFinish',4),rigid=array('fixedBody',1)
  const indices=n>65535?new Uint32Array(length):new Uint16Array(length)
  let offset=0,k=0
  for(const p of parts){
    const {index,attributes:a}=p.geometry
    const f=p.material,b=f.color,e=f.emissive
    const paint=f.name==='Paint',stop=f.name==='Brake'
    for(let i=0;i<a.position.count;i++){
      const j=offset+i
      pos.copyAt(j,a.position,i)
      norm.copyAt(j,a.normal,i)
      if(a.skinIndex){
        skin.copyAt(j,a.skinIndex,i)
        weight.copyAt(j,a.skinWeight,i)
      }else{
        weight.setX(j,1)
        rigid.setX(j,1)
      }
      if(a.color)tint.setXYZ(j,a.color.getX(i)*b.r,a.color.getY(i)*b.g,a.color.getZ(i)*b.b)
      else tint.setXYZ(j,b.r,b.g,b.b)
      emit.setXYZ(j,e.r,e.g,e.b)
      finish.setXYZW(j,f.metalness,f.roughness,paint?1:0,stop?1:0)
    }
    for(let i=0;i<index.count;i++)indices[k++]=index.getX(i)+offset
    offset+=a.position.count
  }
  g.setIndex(new T.BufferAttribute(indices,1))
  g.computeBoundingSphere()
  g.boundingSphere.radius+=.35
  return g
}

export function trafficFinish(model,stage){
  const {native,paint}=model
  const skin=native.getObjectByName('TrafficBatch')
  if(!skin?.isSkinnedMesh||skin.skeleton.bones[0]?.name!=='BodyAnchor')return
  const group=skin.parent.children
  const part=name=>group.find(m=>m.material?.name===name)
  const front=part('Headlamp'),stop=part('Brake')
  const parts=[skin,part('Paint'),front,stop]
  if(parts.some(m=>!m?.geometry?.index||m.material.map||m.material.transparent||
    m.material.side!==T.DoubleSide||m.receiveShadow||!m.matrix.equals(skin.matrix)))return
  const gpu=stage?.backend==='WebGPU'
  const cache=gpu?fleetStreams:streams
  let geometry=cache.get(skin.geometry)
  if(!geometry){
    geometry=join(parts)
    if(gpu)bakeFleet(geometry,{...model.spec,radius:model.wheels[0].radius},true)
    cache.set(skin.geometry,geometry)
  }
  const f=gpu?fleetMaterial(stage,'traffic',bodyColor,lightColor):new T.MeshStandardNodeMaterial({side:T.DoubleSide})
  f.name='Vallée · coachwork and running lights'
  f.color=paint.color
  f.userData.lamps=new T.Vector2()
  f.positionNode=local
  if(!gpu){
    f.metalnessNode=input.x
    f.roughnessNode=input.y
    f.colorNode=bodyColor
    f.emissiveNode=lightColor
  }
  const batch=skin.clone(false)
  batch.name='Vallée · circulating traffic'
  batch.material=f
  batch.castShadow=false
  batch.geometry=geometry
  batch.boundingSphere=geometry.boundingSphere
  batch.layers.set(0)
  batch.onBeforeRender=()=>{
    f.userData.lamps.set(front.material.emissiveIntensity,stop.material.emissiveIntensity)
  }
  skin.parent.add(batch)
  function enable(on){
    batch.visible=on
    for(const original of parts){
      if(on)original.layers.disable(0)
      else original.layers.enable(0)
      if(original.castShadow)original.layers.enable(SUN_LAYER)
    }
  }
  enable(true)
  return {enable,batch,parts,dispose:()=>f.dispose()}
}
