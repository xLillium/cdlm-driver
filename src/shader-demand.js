import * as T from 'three/webgpu'
import {Fn,If,clearcoatNormalView,dot,float,lightTargetDirection,normalView,vec4,wgslFn} from 'three/tsl'

// Skip fetches and light loops whose result is multiplied by exactly zero.
// Nothing here fades or approximates: a pixel either needs the value and
// gets the same one as before, or never reads it.

// A sample with an implicit mip level needs all four pixels of its quad.
// Two fine differences spread the request to the neighbour across, the one
// below and the diagonal. Call this in uniform control flow.
const spread=wgslFn(`
fn spreadQuad(on:f32)->f32{
  let near=max(on,max(abs(dpdxFine(on)),abs(dpdyFine(on))));
  return max(near,max(abs(dpdxFine(near)),abs(dpdyFine(near))));
}`)
const native=builder=>builder.renderer.backend.isWebGPUBackend===true

// `flat` conditions are constant over a triangle or a draw. Any other
// condition has to be widened to the quad before it can guard a sample.
export const inQuad=on=>({on,wide:true})
export const sampleIf=(when,sample,other=vec4(0))=>Fn(builder=>{
  if(!when||!native(builder))return vec4(sample)
  const on=when.wide?spread(when.on.select(float(1),float(0))).greaterThan(0):when
  const value=vec4(other).toVar()
  If(on,()=>{value.assign(sample)})
  return value
})()

// Whether this material can see the sun beam at all, before the shadow
// filter runs. A model that adds light behind the terminator states its own
// `sunlit` range. One that replaces `direct` without it is never skipped.
const stock=T.PhysicalLightingModel.prototype.direct
const matte=T.PhongLightingModel.prototype.direct
export function sunlit(model,sun){
  if(!model)return null
  const l=lightTargetDirection(sun),nl=dot(normalView,l),lit=nl.greaterThan(0)
  if(model.sunlit)return model.sunlit(lit,nl,l)
  if(model.direct===matte)return lit
  if(model.direct!==stock)return null
  return model.clearcoat===true?lit.or(dot(clearcoatNormalView,l).greaterThan(0)):lit
}

// Headlamps and shop lamps have a finite cone and range, and stay in the
// light list at zero power by day. Their colour already carries all three.
class DemandLights extends T.LightsNode {
  static get type(){return 'DemandLights'}
  setupDirectLight(builder,node,data){
    if(!native(builder)||!(node.light?.isSpotLight||node.light?.isPointLight))
      return super.setupDirectLight(builder,node,data)
    const lightColor=data.lightColor.toVar()
    If(lightColor.r.max(lightColor.g).max(lightColor.b).greaterThan(0),()=>{
      super.setupDirectLight(builder,node,{...data,lightColor})
    })
  }
}
export function demandLights(renderer){
  renderer.lighting.createNode=(lights=[])=>new DemandLights().setLights(lights)
}
