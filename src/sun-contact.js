import {Fn,If,abs,vec2,vec3,float,dot,mix,smoothstep,transpose,cross,dFdx,dFdy,screenSize,wgslFn} from 'three/tsl'

// Depth can change by most of a texel's slope before a tap leaves the
// receiver. Scale the bias with that slope, so receding asphalt cannot
// shadow itself while kerbs and chair legs near the camera stay sharp.
export const contactBias=wgslFn(`
fn solarBias(z:f32,slope:f32)->f32{
  return max(.0045+.00095*z,.22*slope);
}`)

// An occluder occupies a finite interval behind its visible face. It
// widens along the ray. Hold the umbra near the contact, then release it
// completely by the last tap. The entry widens with distance as well,
// or the discrete taps cut a stepped edge into the far side of a shadow.
export const contactOverlap=wgslFn(`
fn solarOverlap(d:f32,delta:f32,bias:f32)->f32{
  let hit=smoothstep(bias,bias*2.+.2*d,delta);
  let thin=1.-smoothstep(.040+d*.18,.088+d*.30,delta);
  return hit*thin*(1.-smoothstep(.05,.45,d));
}`)

// The optional direct attachment is square-root encoded. In driving use
// the measured diffuse bounce as a floor, leaving headroom for sky
// reflection and quantisation. Ignore unlit materials and blended edges.
export function solarContact(stage,direct,color,bounce,irradiance,at,z,observedZ,sceneAt){
  const {focal,viewToWorld}=stage.wetStreet
  const toLight=transpose(viewToWorld).mul(stage.optics.sunDir)
  return Fn(()=>{
    const beam=direct?direct.sample(at).level(0).rgb.mul(3).pow2():
      color.sample(at).level(0).rgb.sub(irradiance.mul(1.18)).sub(.018).max(0).min(irradiance.mul(8))
        .mul(smoothstep(.96,1,bounce.sample(at).level(0).a))
    const p=vec3(at.sub(.5).mul(vec2(2,-2)).div(focal),-1).mul(z).toVar()
    const dx=dFdx(p),dy=dFdy(p)
    // TSL already changes the sign of WGSL dpdy for view coordinates.
    const face=cross(dx,dy)
    const cosine=dot(face,toLight).div(dot(face,face).max(1e-20).sqrt())
    // Reject quads straddling a silhouette and back-facing receivers.
    const edge=abs(dx.z).max(abs(dy.z)).div(z.max(.1))
    // Level ground keeps its contacts further out, where perspective alone
    // produces the slope that identifies a silhouette on other surfaces.
    const up=transpose(viewToWorld).mul(vec3(0,1,0))
    const level=smoothstep(.97,.992,dot(face,up).div(dot(face,face).max(1e-20).sqrt()))
    const gate=smoothstep(.025,.17,cosine)
      .mul(smoothstep(mix(.006,.010,level),mix(.019,.032,level),edge).oneMinus())
      .mul(smoothstep(21,32,z).oneMinus()).mul(stage.optics.overcast.mul(-.87).add(1))
      .mul(stage.optics.night.mul(-.85).add(1))
    const bias=contactBias(z,edge.mul(z.max(.1))).toVar()
    const result=vec3(0).toVar()
    If(z.greaterThan(.6).and(z.lessThan(32)).and(gate.greaterThan(0)).and(dot(beam,beam).greaterThan(.002)),()=>{
      const occlusion=float(0).toVar()
      // Keep the smooth receiver plane for normals. At fractional scale,
      // launch from the centre and depth of the observed texel so the
      // nearest depth taps cannot shadow the slope between output rows.
      const view=stage.optics.viewport
      const origin=vec3(p).toVar()
      if(view.jitter)If(view.bounds.x.lessThan(1),()=>{
        const size=screenSize.mul(view.bounds.xy)
        const centre=view.observation(at).floor().add(.5).div(size).add(view.jitter.xy)
        origin.assign(vec3(centre.sub(.5).mul(vec2(2,-2)).div(focal),-1).mul(observedZ))
      })
      for(const d of [.017,.031,.049,.072,.102,.141,.19,.255,.34,.45]){
        const v=origin.add(toLight.mul(d))
        const dist=v.z.negate().max(.1)
        const q=v.xy.mul(focal).mul(vec2(.5,-.5)).div(dist).add(.5)
        const delta=dist.sub(sceneAt(q)).toVar()
        const overlap=contactOverlap(d,delta,bias)
        const edge=abs(q.sub(.5))
        const weight=smoothstep(.468,.5,edge.x.max(edge.y)).oneMinus()
        occlusion.assign(occlusion.max(overlap.mul(weight)))
      }
      result.assign(beam.mul(occlusion).mul(gate).mul(.84))
    })
    return result
  })()
}
