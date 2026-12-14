import {Fn,If,abs,vec2,vec3,float,dot,smoothstep,transpose} from 'three/tsl'

// Short receiver-to-sun rays only test the remaining direct term. A floor
// already in shade has zero solar radiance, as do lights behind windows.
// Work in metres and avoid darkening the whole picture at thin silhouettes.
export function solarContact(stage,buffer,at,z,sceneAt){
  const {focal,viewToWorld}=stage.wetStreet
  const toLight=transpose(viewToWorld).mul(stage.optics.sunDir)
  return Fn(()=>{
    const beam=buffer.sample(at).level(0).rgb.mul(3)
    const result=vec3(0).toVar()
    If(z.greaterThan(.6).and(z.lessThan(35)).and(dot(beam,beam).greaterThan(.007)),()=>{
      const p=vec3(at.sub(.5).mul(vec2(2,-2)).div(focal),-1).mul(z)
      const occlusion=float(0).toVar()
      const bias=z.mul(.00105).add(.012)
      for(const d of [.037,.073,.127,.208,.328,.501,.751,1.08]){
        const v=p.add(toLight.mul(d))
        const dist=v.z.negate().max(.1)
        const q=v.xy.mul(focal).mul(vec2(.5,-.5)).div(dist).add(.5)
        const delta=dist.sub(sceneAt(q)).toVar()
        const overlap=smoothstep(bias,bias.mul(1.84),delta)
          .mul(smoothstep(.062+d*.135,.163+d*.26,delta).oneMinus())
        const edge=abs(q.sub(.5))
        const weight=smoothstep(.468,.5,edge.x.max(edge.y)).oneMinus().mul(1-d*.73)
        occlusion.assign(occlusion.max(overlap.mul(weight)))
      }
      result.assign(beam.mul(beam).mul(occlusion).mul(.86).mul(smoothstep(22,35,z).oneMinus()))
    })
    return result
  })()
}
