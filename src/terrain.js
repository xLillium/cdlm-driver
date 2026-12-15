import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import * as T from 'three/webgpu'
import {Fn,attribute,materialRoughness,positionWorld,texture,vec2,vec3,mix,smoothstep,uniform} from 'three/tsl'

// Keep the quartz grain, UV origin and saturated albedo continuous through
// the waterline. The underwater ray displaces the same bed, in metres.
export const riverSand=(beds,p)=>texture(beds,p.div(5.5)).rgb
export const riverUV=p=>p.sub(vec2(-3500,1700)).div(vec2(6300,-1800))

// Sample at the collar of a tuft, never at its wind-displaced tip. Keep
// the same two thatch frequencies, summer pigments and canopy attenuation
// on either side of the transition from geometry to the terrain.
function thatch(turf,p){
  const fine=texture(turf,p.div(4.6)).rgb
  const landscape=texture(turf,vec2(p.x.add(p.y.mul(.54)),p.y.sub(p.x.mul(.54))).div(61)).rgb
  const breakup=landscape.b.sub(.49).mul(.39).add(fine.b.sub(.49).mul(.21))
  return {fine,landscape,breakup}
}
export function sward({cover,turf,wet},p,blades=true,grain=thatch(turf,p)){
  const {fine,landscape,breakup}=grain
  const site=texture(cover,p.sub(vec2(-3500,1700)).div(vec2(6300,-4400))).rgb
  // Pale aggregate should show through the thin, worn margin. Darken the
  // mat under dense stems, preserving exposed chalk in the gaps.
  const grass=blades?smoothstep(.072,.515,site.r.add(breakup.mul(.76))):smoothstep(.145,.75,site.r.add(breakup))
  const green=smoothstep(-.136,.799,site.b.add(breakup).add(landscape.g.sub(.5).mul(.67)))
  const turfColor=mix(vec3(.255,.219,.087),vec3(.072,.124,.033),green)
  const limestone=mix(vec3(.153,.131,.098),vec3(.364,.291,.206),landscape.b)
  const base=mix(limestone,turfColor,grass)
  const fibres=mix(fine.g,fine.r,grass)
  let detail=fibres.mul(.956).add(.53).mul(landscape.r.mul(.529).add(.742))
  if(blades)detail=detail.mul(fine.r.sub(.77).mul(.57).mul(grass).add(1))
  const shade=site.g.mul(.59).oneMinus().mul(wet.mul(.31).oneMinus())
  return {base,detail,shade,green}
}

// Three scalar fields at one texel per Lambert-93 metre, with north at the
// top of the image. No aerial RGB is used as albedo. See scripts/meadows.py.
export async function meadowMaterial(tex){
  const [cover,turf,normalMap,bars,beds]=await Promise.all([
    tex('landcover',false,false),tex('thatch',false),tex('thatch-n',false),
    tex('greves',false,false),tex('falun')
  ])
  cover.anisotropy=2
  normalMap.repeat.set(5.8/4.6,5.8/4.6)
  const wet=uniform(0)
  const soil=new T.MeshStandardNodeMaterial({
    name:'Touraine · prairies, talus et cours',roughness:.963,
    normalMap,normalScale:new T.Vector2(.69,.69)
  })
  const p=positionWorld.xz
  const fields=soil.sward={cover,turf,wet,bars}
  const grain=thatch(turf,p)
  const {fine,landscape,breakup}=grain
  const fall=positionWorld.y.sub(p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL))
  const uv=riverUV(p)
  const sediment=texture(bars,uv).g
  const shore=smoothstep(.11,.82,sediment.add(breakup.mul(.48))).mul(smoothstep(2.42,3.55,fall).oneMinus())
  // Outside the basin greves.r is also 1. Require nearby open water in
  // the 16 m footprint, or classified sand, even at matching elevation.
  const margin=smoothstep(.015,.19,texture(bars,uv).level(4).r.oneMinus()).max(shore)
  const film=smoothstep(.045,.48,fall.add(breakup.mul(.74)).sub(wet.mul(.095))).oneMinus().mul(margin)
  const sheen=fine.b.mul(.09).add(.145).sub(wet.mul(.038))
  soil.roughnessNode=mix(materialRoughness,sheen,film)
  soil.colorNode=Fn(builder=>{
    const {base,detail,shade}=sward(fields,p,builder.renderer.backend.isWebGPUBackend,grain)
    // Soil vertex blue above the ordinary palette denotes an exposed,
    // recently submerged bank. Keep the damp edge on the sloped TIN.
    const alluvium=smoothstep(.295,.94,attribute('color','vec4').b.add(breakup.mul(.18)))
    const silt=mix(vec3(.093,.108,.042),vec3(.066,.046,.023),alluvium)
    const albedo=mix(base,silt,alluvium).mul(detail).mul(shade)
    const sand=riverSand(beds,p).mul(landscape.g.mul(.59).add(.68))
    const damp=film.mul(shore.mul(.28).add(.36)).oneMinus()
    return mix(albedo,sand.mul(shade),shore).mul(damp)
  })()
  soil.userData.wet=wet
  return soil
}
