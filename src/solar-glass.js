import {float,positionViewDirection,normalViewGeometry,dot,vec4,output} from 'three/tsl'

// Uncoated parallel glass interfaces. Calibrate Beer attenuation at normal
// incidence against the artist's original alpha. The index is an estimate
// for soda-lime glass. No refraction pass or feedback from the main target.
export function paneCalibration(opacity,ior=1.52){
  const f=((ior-1)/(ior+1))**2,t=1-opacity
  const square=(1-f)**2
  // Positive solution of t = (1-f)^2 a / (1 - f^2 a^2).
  const absorption=2*t/(square+Math.sqrt(square*square+4*t*t*f*f))
  return {f,ior,absorption:Math.min(1,absorption)}
}

export function solarGlass(m){
  const {f,ior,absorption}=paneCalibration(m.opacity)
  const c=dot(normalViewGeometry,positionViewDirection).abs().saturate()
  const inside=c.pow2().oneMinus().div(ior*ior).oneMinus().sqrt()
  const a=float(absorption).pow(inside.reciprocal())
  const s=c.sub(inside.mul(ior)).div(c.add(inside.mul(ior)))
  const p=c.mul(ior).sub(inside).div(c.mul(ior).add(inside))
  const front=s.pow2().add(p.pow2()).mul(.5)
  const through=front.oneMinus().pow2().mul(a).div(front.mul(a).pow2().oneMinus())
  const reflectance=front.mul(through.mul(a).add(1))
  const alpha=through.oneMinus()
  // The physical shader already includes one interface and ordinary
  // transparent blending multiplies by alpha. Preserve specular energy.
  const schlick=c.oneMinus().pow(5).mul(1-f).add(f)
  m.ior=ior;m.metalness=0;m.color.setScalar(0)
  m.clearcoat=0;m.envMapIntensity=1
  m.opacityNode=alpha
  m.outputNode=vec4(output.rgb.mul(reflectance.div(schlick.mul(alpha).max(.001))),output.a)
}
