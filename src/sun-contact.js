import {Fn,If,abs,vec2,vec3,float,dot,smoothstep,transpose,cross,dFdx,dFdy} from 'three/tsl'

// The optional direct attachment is square-root encoded. In driving use
// the measured diffuse bounce as a floor, leaving headroom for sky
// reflection and quantisation. Ignore unlit materials and blended edges.
export function solarContact(stage,direct,color,bounce,irradiance,at,z,sceneAt){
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
    const gate=smoothstep(.025,.19,cosine).mul(smoothstep(.006,.019,edge).oneMinus())
      .mul(smoothstep(21,32,z).oneMinus()).mul(stage.optics.overcast.mul(-.87).add(1))
      .mul(stage.optics.night.mul(-.85).add(1))
    const result=vec3(0).toVar()
    If(z.greaterThan(.6).and(z.lessThan(32)).and(gate.greaterThan(0)).and(dot(beam,beam).greaterThan(.002)),()=>{
      const occlusion=float(0).toVar()
      const bias=z.mul(.0012).add(.006)
      for(const d of [.022,.038,.057,.081,.11,.15,.198,.26,.34,.45]){
        const v=p.add(toLight.mul(d))
        const dist=v.z.negate().max(.1)
        const q=v.xy.mul(focal).mul(vec2(.5,-.5)).div(dist).add(.5)
        const delta=dist.sub(sceneAt(q)).toVar()
        const overlap=smoothstep(bias,bias.mul(2),delta)
          .mul(smoothstep(.036+d*.16,.083+d*.27,delta).oneMinus())
        const edge=abs(q.sub(.5))
        const weight=smoothstep(.468,.5,edge.x.max(edge.y)).oneMinus().mul(1-d*1.88)
        occlusion.assign(occlusion.max(overlap.mul(weight)))
      }
      result.assign(beam.mul(occlusion).mul(gate).mul(.72))
    })
    return result
  })()
}
