import {Node,UnsignedByteType,NearestFilter,AgXToneMapping} from 'three/webgpu'
import {mrt,output,outputStruct,vec4,normalView,normalViewGeometry,roughness} from 'three/tsl'

// URL switches deliberately operate on the actual play pipeline. Keep
// captures, probes, WebGL and the player's saved quality independent.
export function transportOptions(backend,renderer,query=globalThis.location?.search){
  const flags=new Set(backend==='WebGPU'?(new URLSearchParams(query).get('transport')??'').split(','):[])
  if(flags.has('agx'))renderer.toneMapping=AgXToneMapping
  return {span:flags.has('span'),fine:flags.has('fine'),surface:flags.has('surface'),indirect:flags.has('indirect'),none:flags.has('off'),
    show:flags.has('show'),agx:flags.has('agx')}
}

// Capture the actual final irradiance accumulator from this material's
// lighting context. The same node is updated later by its lighting model.
// No WGSL symbol assumptions or second render of the opaque geometry.
class LightingTap extends Node{
  constructor(gi,lights){super('vec3');this.gi=gi;this.lights=lights}
  setup(builder){
    const l=builder.context.reflectedLight
    if(l)this.lights.set(builder,l)
    return this.gi
  }
}
class LightBuffer extends Node{
  constructor(lights){super('vec4');this.lights=lights}
  setup(builder){
    const l=this.lights.get(builder)
    if(!l||builder.material.transparent)return vec4(0)
    // Square-root encoding resolves dark interiors in eight bits. Retain
    // headroom up to 4.0 in each channel before display exposure.
    return vec4(l.indirectDiffuse.max(0).sqrt().mul(.5),1)
  }
}
class SurfaceBuffer extends Node{
  constructor(){super('vec4')}
  setup(builder){
    const m=builder.material
    if(m.transparent||!(m.isMeshStandardMaterial||m.isMeshStandardNodeMaterial||m.isMeshPhysicalNodeMaterial||m.isMeshLambertMaterial))return vec4(0)
    const pbr=m.roughness!==undefined
    const n=pbr?normalView:normalViewGeometry
    return vec4(n.mul(.5).add(.5),pbr?roughness:1)
  }
}

export function transportBuffers(stage,image,view){
  const {surface,indirect}=stage.transport
  if(!surface&&!indirect)return {}
  const outputs={output},lights=new WeakMap()
  if(indirect)outputs.bounce=new LightBuffer(lights)
  if(surface)outputs.surface=new SurfaceBuffer()
  const buffers=mrt(outputs)
  image.setMRT(buffers)
  const extra=Object.keys(outputs).slice(1)
  for(const name of extra)buffers.setBlendMode(name,buffers.getBlendMode('output'))
  // The rain, tyre spray and mist passes author complete fragments, so
  // Three skips the stock material MRT path. Alpha zero leaves the
  // underlying receiver unchanged on those auxiliary attachments.
  stage.scene.traverse(obj=>{
    const m=obj.material
    if(!m?.fragmentNode||!m.transparent)return
    const base=m.setupOutput
    m.setupOutput=function(builder,color){
      const value=base.call(this,builder,color)
      return builder.renderer.getMRT()===buffers?outputStruct(value,...extra.map(()=>vec4(0))):value
    }
  })
  const context=stage.renderer.contextNode.value
  const getGI=context.getGI,getOutput=context.getOutput
  if(indirect)context.getGI=(value,builder)=>{
    const gi=getGI(value,builder)
    return gi&&builder.renderer.getMRT()===buffers?new LightingTap(gi,lights):gi
  }
  // A custom getOutput is evaluated after Three assigns its default output.
  // Preserve the negative road mask and vehicle highlights in the MRT.
  context.getOutput=(color,builder)=>{
    const adjusted=getOutput(color,builder)
    if(builder.renderer.getMRT()===buffers&&adjusted!==color)output.assign(adjusted)
    return adjusted
  }
  const sample=name=>{
    const t=image.getTexture(name)
    t.type=UnsignedByteType;t.minFilter=t.magFilter=NearestFilter
    return view.samples(image.getTextureNode(name))
  }
  return {bounce:indirect?sample('bounce'):null,surface:surface?sample('surface'):null}
}

export function bounceAt(node,at){
  const radiance=node.sample(at).level(0).rgb.mul(2)
  return radiance.mul(radiance)
}
