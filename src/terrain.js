import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import * as T from 'three/webgpu'
import {Fn,attribute,dot,materialRoughness,positionWorld,renderGroup,texture,vec2,vec3,mix,smoothstep,uniform} from 'three/tsl'

// Keep the quartz grain, UV origin and saturated albedo continuous through
// the waterline. The underwater ray displaces the same bed, in metres.
export const riverSand=(beds,p)=>texture(beds,p.div(5.5)).rgb
export const riverUV=p=>p.sub(vec2(-3500,1700)).div(vec2(6300,-1800))

// Original fallback palette. WebGPU installs the surveyed layers once
// the road and meadow archives have both arrived.
function thatch(turf,p){
  const fine=texture(turf,p.div(4.6)).rgb
  const landscape=texture(turf,vec2(p.x.add(p.y.mul(.54)),p.y.sub(p.x.mul(.54))).div(61)).rgb
  const breakup=landscape.b.sub(.49).mul(.39).add(fine.b.sub(.49).mul(.21))
  return {fine,landscape,breakup}
}
function fallback({cover,turf,wet},p,blades=true,grain=thatch(turf,p)){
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

// Use the very same warped frames for roots, the mat below them and
// the distant grass. Warp with the continuous binder fields, never with
// individual straw texels (that would blow up the texture derivatives).
export const rotateField=(p,c,s)=>vec2(dot(p,vec2(c,s)),dot(p,vec2(-s,c)))
export function pasture(grain,p){
  const valley=texture(grain,rotateField(p,.926,.378).div(213)).rg.sub(.5)
  const flood=texture(grain,rotateField(p.add(valley.mul(9)),.582,-.813).div(53)).rg.sub(.5)
  const clump=texture(grain,rotateField(p,.263,.965).div(8.7)).rg.sub(.5)
  const wash=valley.x.mul(.58).add(flood.y.mul(.67)).add(clump.x.mul(.51))
  const flow=flood.x.mul(.68).add(valley.y.mul(.49)).add(clump.y.mul(.54))
  return {wash,flow,clump,flood}
}

export function sward({cover,turf,wet,grain},p,y,lawn=null){
  const {wash,flow,clump,flood}=pasture(grain,p)
  const site=texture(cover,p.sub(vec2(-3500,1700)).div(vec2(6300,-4400))).rgb
  const bent=p.add(flood.mul(1.47)).add(clump.mul(.19))
  const a=rotateField(bent,.893,.45).div(4.17),b=rotateField(bent,.783,-.622).div(6.91)
  const blend=smoothstep(-.24,.24,flow).mul(.68).add(.16)
  const first=texture(turf,a).depth(1),second=texture(turf,b).depth(1)
  const pair=mix(first.rg,second.rg,blend)
  const fine=vec3(pair.x,pair.x.mul(.64).add(.17),pair.y)
  const fibres=mix(rotateField(first.ba.sub(.5),.893,-.45),rotateField(second.ba.sub(.5),.783,.622),blend)
  const breakup=fine.b.sub(.49).mul(.47).add(clump.y.mul(.51)).add(flood.x.mul(.22))
  const fall=y.sub(p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL))
  const hollow=smoothstep(2.9,6.6,fall.add(wash.mul(3.2))).oneMinus()
  let grass=smoothstep(.063,.48,site.r.add(breakup.mul(.84)))
  let green=smoothstep(.04,.88,site.b.mul(.76).add(.19).add(wash.mul(.98)).add(hollow.mul(.24)).add(breakup.mul(.38)))
  const hay=mix(vec3(.296,.216,.075),vec3(.177,.19,.05),flow.add(.5).clamp())
  const clover=mix(vec3(.10,.158,.037),vec3(.046,.108,.031),hollow.mul(.45).add(flow).add(.34).clamp())
  let canopy=mix(hay,clover,green)
  if(lawn){
    // The metre mask erodes small garden strips from both sides. Recover
    // the mat on actual earth, retaining dry hairs and irregular clover
    // patches where shallow shade holds the moisture after mowing.
    const leaf=smoothstep(-.19,.25,breakup.add(flow.mul(.46)).add(site.g.mul(.21)))
    const rye=mix(vec3(.168,.188,.052),vec3(.079,.143,.033),wash.mul(1.47).add(.58).clamp())
    const moss=mix(vec3(.105,.157,.038),vec3(.041,.107,.026),leaf)
    const greenPatch=leaf.mul(.67).add(green.mul(.19)).add(.12)
    canopy=mix(canopy,mix(rye,moss,greenPatch),lawn)
    grass=grass.max(lawn.mul(leaf.mul(.117).add(.874)))
    green=mix(green,greenPatch.mul(.56).add(.39),lawn)
  }
  const soil=mix(vec3(.181,.145,.096),vec3(.301,.259,.188),flow.add(.5).clamp())
  const base=mix(soil,canopy,grass)
  const fibre=mix(fine.g,fine.r,grass)
  const litter=texture(grain,rotateField(bent,.663,.749).div(129)).a.sub(.5)
  const detail=fibre.sub(.49).mul(.98).add(1).mul(flow.mul(.52).add(clump.x.mul(.49)).add(.96))
    .mul(litter.mul(.34).add(1))
  const shade=site.g.mul(.59).oneMinus().mul(wet.mul(.31).oneMinus())
  return {fibres,base,soil,detail,green,shade,canopy,grass,fall,breakup,flow,wash,fine,hollow}
}

// Height over the waterline sorts a shelving beach into three zones. A
// saturated film mirrors the sky, capillary water darkens the grains above
// it, and the last flood left a broken line of organic silt higher still.
export function capillary(fall,breakup,wet){
  const rise=fall.add(breakup.mul(.42)).sub(wet.mul(.095))
  return {
    rise,
    film:smoothstep(.02,.34,rise).oneMinus(),
    damp:smoothstep(.1,.92,rise).oneMinus(),
    drift:smoothstep(.36,.55,rise).mul(smoothstep(.57,.86,rise).oneMinus()).mul(smoothstep(-.06,.2,breakup))
  }
}
// Water between the grains returns light into them by total internal
// reflection. Repeated absorption deepens the hue along with the tone.
export const soaked=rgb=>rgb.min(1).mul(.42).div(rgb.min(1).mul(-.58).add(1))

// Warm Loire sand with its quartz flecks. Bound the finished albedo: the
// tone, tint and flecks all lift a texel that may already be near white.
export const drySand=(texel,tone,quartz)=>
  texel.mul(tone.mul(.59).add(.68)).mul(vec3(1.045,1,.925)).mul(quartz.add(1)).clamp(0,1)

// Quartz and river silt stay continuous across the wet line, including
// bars below the water plane. Neither roads nor scree replace these.
export function riverMargin({bars,beds,wet},p,fall,breakup,fine,landscape){
  const uv=riverUV(p)
  const sediment=texture(bars,uv).g
  const shore=smoothstep(.11,.82,sediment.add(breakup.mul(.48))).mul(smoothstep(2.42,3.55,fall).oneMinus())
  // Outside the basin greves.r is also 1. Require nearby open water in
  // the 16 m footprint, or classified sand, even at matching elevation.
  const margin=smoothstep(.015,.19,texture(bars,uv).level(4).r.oneMinus()).max(shore)
  const zone=capillary(fall,breakup,wet)
  const film=zone.film.mul(margin),damp=zone.damp.mul(margin)
  const sheen=fine.b.mul(.06).add(zone.rise.clamp(0,.34).mul(.11)).add(.112).sub(wet.mul(.02)).clamp(.105,.205)
  const alluvium=smoothstep(.295,.94,attribute('color','vec4').b.add(breakup.mul(.18)))
  const silt=mix(vec3(.093,.108,.042),vec3(.066,.046,.023),alluvium)
  const quartz=smoothstep(.6,.84,fine.b).mul(damp.oneMinus()).mul(.24)
  const sand=drySand(riverSand(beds,p),landscape.g,quartz)
  const bar=mix(sand,vec3(.112,.087,.049),zone.drift.mul(margin).mul(.46))
  return {film,sheen,shore,color:(base,detail,shade)=>{
    const dry=mix(mix(base,silt,alluvium).mul(detail).mul(shade),bar.mul(shade),shore)
    return mix(dry,soaked(dry),damp.mul(shore.mul(.36).add(.62)))
  }}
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
  // The paths, gravel and distant slopes also sample this field. Their
  // object bindings can remain resident while rain advances each frame.
  const wet=uniform(0).setGroup(renderGroup)
  const soil=new T.MeshStandardNodeMaterial({
    name:'Touraine · prairies, talus et cours',roughness:.963,
    normalMap,normalScale:new T.Vector2(.69,.69)
  })
  const p=positionWorld.xz
  const fields=soil.sward={cover,turf,wet,bars,beds}
  const grain=thatch(turf,p)
  const {fine,landscape,breakup}=grain
  const fall=positionWorld.y.sub(p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL))
  const {film,sheen,color}=riverMargin(fields,p,fall,breakup,fine,landscape)
  soil.roughnessNode=mix(materialRoughness,sheen,film)
  soil.colorNode=Fn(builder=>{
    const {base,detail,shade}=fallback(fields,p,builder.renderer.backend.isWebGPUBackend,grain)
    return color(base,detail,shade)
  })()
  soil.userData.wet=wet
  return soil
}
