import {Vector4} from 'three'
import {Fn,If,bool,dot,mix,normalWorldGeometry,positionWorld,renderGroup,smoothstep,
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
  let panel=(.095*prism-.245*rib)*smoothstep(.005,.1,1.-y*y);
  let collar=1.-smoothstep(.01,.079,abs(y-.835));
  let gain=clamp(1.+panel-.105*collar,.66,1.095);
  return mix(gain,1.,smoothstep(12.25,36.,d2));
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
  let x=u*1.28;
  let y=v*1.74;
  return .56*leafNoise(vec2f(x,y))+.44*leafNoise(vec2f(2.*x-2.*y+7.,2.*x+2.*y));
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
  // Open gaps on the leaf cards themselves. A solid surface anywhere on
  // the same ray still writes depth, even for a car parked under a tree.
  const gaps=Fn(builder=>{
    if(builder.camera!==stage.sun.shadow.camera&&builder.camera!==far.shadow.camera)return bool(true)
    const d=positionWorld.sub(focus),r2=dot(d,d)
    const opaque=bool(true).toVar()
    If(enabled(r2),()=>{
      const gap=cookie()
      // Check beneath the crown too. Low shrubs against solid façades
      // share the woodland material but must keep their original silhouette.
      If(gap.greaterThan(.59),()=>{
        opaque.assign(gap.lessThan(strength(r2).mul(probe(-3)).mul(-.41).add(1)))
      })
    })
    return opaque
  })()
  for(const {material:m} of stage.woodland.parts){
    if(m.alphaTest>0&&!m.maskNode)m.maskNode=gaps
  }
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
        const mask=probe(4).max(probe(9.5)).mul(strength(r2)).toVar()
        If(mask.greaterThan(.001),()=>{
          const value=cookie()
          const gap=smoothstep(.51,.63,value).toVar()
          const beam=mix(.20,.62,smoothstep(.55,.74,value))
          const edge=gap.mul(gap.oneMinus()).mul(.36)
          const leaves=vec3(.48,.66,.22).mul(edge)
          const card=mix(vec3(.12,.15,.09),vec3(1,.93,.76).mul(beam),gap).add(leaves)
          // Scale only transmitted rays. A closed shadow must stay exactly black.
          light.mulAssign(mix(vec3(1),card.min(1),mask))
        })
      })
    }
  }
}
