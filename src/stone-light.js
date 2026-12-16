import {dot,float,output,positionWorld,vec3,vec4,smoothstep} from 'three/tsl'

// Keep interior ashlar and distant façades outside the bracket's hot core.
export function lanternLight(stage){
  let d2=float(6.25)
  for(const p of stage.practicals.clustered.diffusers){
    const delta=positionWorld.sub(vec3(p.x,p.y,p.z))
    d2=d2.min(dot(delta,delta))
  }
  return smoothstep(.81,6.25,d2).oneMinus().mul(stage.optics.night)
}

// Compress only the hot end of illuminated stone, after the forward
// lighting sum. Let a recessed joint reach its shoulder a little earlier
// than the exposed face so the two remain distinct under a nearby lamp.
export function stoneLight(m,night,relief){
  const lit=m.outputNode??output
  const peak=lit.r.max(lit.g).max(lit.b).max(.32)
  const excess=peak.sub(.32)
  const recess=smoothstep(.03,.46,relief)
  const width=recess.mul(-.23).add(.44)
  const shoulder=excess.mul(width).div(excess.add(width)).add(.32)
  const gain=peak.sub(shoulder).div(peak).mul(night)
  m.outputNode=vec4(lit.rgb.mul(gain.oneMinus()),lit.a)
}
