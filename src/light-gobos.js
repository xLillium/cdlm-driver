import {Vector4} from 'three'
import {Fn,If,bool,dot,interleavedGradientNoise,mix,normalWorldGeometry,positionWorld,renderGroup,screenCoordinate,smoothstep,
  uniform,vec3,wgslFn} from 'three/tsl'
import {smooth} from './math.js'

// Delta points from the receiver to the bulb, so the collar is at positive y.
// Redirect the warm bulb flux into the panel centres. Fade the ribs out on axis.
export const lanternGobo=wgslFn(`
fn lanternGobo(delta:vec3f,d2:f32)->f32{
  let planar=delta.x*delta.x+delta.z*delta.z;
  let inv=inverseSqrt(max(planar,.0001));
  let u=abs(delta.x)*inv;
  let v=abs(delta.z)*inv;
  let y=delta.y*inverseSqrt(max(d2,.0001));
  let rib=1.-smoothstep(.018,.18,min(u,v));
  let prism=1.-smoothstep(.09,.84,abs(u-v));
  let panel=(.11*prism-.36*rib)*smoothstep(.005,.1,1.-y*y);
  let collar=1.-smoothstep(.01,.079,abs(y-.835));
  let gain=clamp(1.+panel-.14*collar,.58,1.099);
  return mix(gain,1.,smoothstep(22.,68.,d2));
}`)

export function canopyActive(night,overcast,rain,elevation){
  return (1-night)*(1-smooth(.35,.85,overcast))*(1-smooth(.2,.75,rain))*smooth(.03,.16,elevation)
}

// The street already binds all sixteen sampled textures. Hash the four
// corners together, then rotate the finer octave across the leaf clusters.
const noise=wgslFn(`
fn leafNoise(p:vec2f)->f32{
  let cell=vec2u(vec2i(floor(p)));
  let x=vec4u(cell.x)+vec4u(0,1,0,1);
  let y=vec4u(cell.y)+vec4u(0,0,1,1);
  let h=x*1597334677u+y*3812015801u;
  let n=(h^(h>>vec4u(16)))*2246822519u;
  let a=vec4f(n)*(1./4294967296.);
  let t=smoothstep(vec2f(0),vec2f(1),fract(p));
  return mix(mix(a.x,a.y,t.x),mix(a.z,a.w,t.x),t.y);
}`)
export const leafCookie=wgslFn(`
fn leafCookie(u:f32,v:f32)->f32{
  let x=u*.625;
  let y=v*.735;
  let cluster=leafNoise(vec2f(x,y));
  let detail=leafNoise(vec2f(1.4*(x-y)+7.,1.4*(x+y)));
  // Fine gaps are less frequent through the dense heart of each cluster.
  let raw=.56*cluster+.44*detail*mix(.4,1.,cluster);
  return smoothstep(.28,.72,raw);
}`,[noise])

// Orthonormal frame on the upper hemisphere, continuous even directly overhead.
// The translation is bounded in metres and always zero at the start of a take.
export function sunPlane({x,y,z},time,force,u,v){
  const k=1/(1+y)
  u.set(1-k*x*x,-x,-k*x*z,force*(.084*Math.sin(time*.91)+.032*Math.sin(time*1.67)))
  v.set(-k*x*z,-z,1-k*z*z,force*.058*Math.sin(time*.72))
}

export const foliage=wgslFn(`
fn foliage(leaf:f32,openness:f32)->f32{
  let green=leaf*.54/max(1.-openness,.015);
  return smoothstep(.56,.85,green)*smoothstep(.08,.23,leaf)*(1.-smoothstep(.83,.88,openness));
}`)

export function canopyLight(stage){
  const {focus,far}=stage.splits
  const active=uniform(0).setGroup(renderGroup)
  const u=uniform(new Vector4()).setGroup(renderGroup),v=uniform(new Vector4()).setGroup(renderGroup)
  const cookie=()=>leafCookie(dot(positionWorld,u.xyz).add(u.w),dot(positionWorld,v.xyz).add(v.w)).toVar()
  const probe=h=>{
    const field=stage.skylight.at(positionWorld.add(stage.optics.sunDir.mul(h))).toVar()
    return foliage(field.a,field.r)
  }
  const strength=r2=>active.mul(smoothstep(58*58,92*92,r2).oneMinus())
  const enabled=r2=>active.greaterThan(.001).and(r2.lessThan(92*92))
  // Keep the crown's existing cutout and LOD mask, including in the depth
  // passes. Hedges and solid casters on the same ray still write depth.
  const crown=stage.woodland.foliage
  const mask=crown.maskShadowNode??crown.maskNode??bool(true)
  crown.maskShadowNode=Fn(builder=>{
    if(builder.camera!==stage.sun.shadow.camera&&builder.camera!==far.shadow.camera)return mask
    const d=positionWorld.sub(focus),r2=dot(d,d)
    const opaque=bool(true).toVar()
    If(enabled(r2),()=>{
      // Fade coverage in shadow texels so even saturated gaps close smoothly.
      const fade=interleavedGradientNoise(screenCoordinate.xy).greaterThanEqual(strength(r2))
      opaque.assign(cookie().lessThanEqual(.63).or(fade))
    })
    return mask.and(opaque)
  })()
  return {
    update(){
      const {night,overcast,rain,sunDir}=stage.optics
      active.value=canopyActive(night.value,overcast.value,rain.value,sunDir.value.y)
      if(active.value>.001)sunPlane(sunDir.value,stage.time,stage.wind.force.value,u.value,v.value)
    },
    // Diffuse return is independent of the receiver's direct N·L. A wall
    // facing away from the sun can still see the illuminated paving.
    bounce(field,sun){
      const d=positionWorld.sub(focus),r2=dot(d,d)
      const fill=vec3(0).toVar()
      If(enabled(r2),()=>{
        const side=normalWorldGeometry.y.abs().oneMinus().max(0)
        const ambient=smoothstep(.16,.53,field.a).mul(smoothstep(.35,.68,field.r))
        const beam=stage.optics.atmosphere.clouds.light.mul(stage.optics.sunDir.y)
        const stone=vec3(.118,.081,.043).mul(side).add(vec3(.012,.017,.005))
        fill.assign(sun.mul(stone).mul(ambient).mul(beam).mul(strength(r2)))
      })
      return fill
    },
    shade(light,r2){
      If(enabled(r2),()=>{
        const penumbra=light.r.mul(light.r.oneMinus()).mul(4).toVar()
        If(penumbra.greaterThan(0),()=>{
          const cover=probe(4).max(probe(9.5)).mul(strength(r2))
          const amber=smoothstep(.43,.75,cookie())
          const tint=mix(vec3(.45,.64,.18),vec3(1,.72,.28),amber)
          // Both ends of the depth filter are fixed points. With a peak
          // gain below 1/4, the tinted transmission also stays below one.
          light.mulAssign(tint.mul(cover).mul(penumbra).mul(.22).add(1))
        })
      })
    }
  }
}
