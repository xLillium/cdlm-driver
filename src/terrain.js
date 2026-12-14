import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import * as T from 'three/webgpu'
import {Fn,attribute,positionWorld,texture,vec2,vec3,mix,smoothstep,uniform} from 'three/tsl'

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
  soil.colorNode=Fn(()=>{
    const p=positionWorld.xz
    const site=texture(cover,p.sub(vec2(-3500,1700)).div(vec2(6300,-4400))).rgb
    const fine=texture(turf,p.div(4.6)).rgb
    // Cross the two scales obliquely to avoid repeating the same patch
    // along the straight river road. The blue channel holds broader noise.
    const landscape=texture(turf,vec2(p.x.add(p.y.mul(.54)),p.y.sub(p.x.mul(.54))).div(61)).rgb
    const breakup=landscape.b.sub(.49).mul(.39).add(fine.b.sub(.49).mul(.21))
    const grass=smoothstep(.145,.75,site.r.add(breakup))
    const green=smoothstep(-.136,.799,site.b.add(breakup).add(landscape.g.sub(.5).mul(.67)))
    const turfColor=mix(vec3(.255,.219,.087),vec3(.072,.124,.033),green)
    const limestone=mix(vec3(.153,.131,.098),vec3(.364,.291,.206),landscape.b)
    const base=mix(limestone,turfColor,grass)
    const fibres=mix(fine.g,fine.r,grass)
    const detail=fibres.mul(.956).add(.53).mul(landscape.r.mul(.529).add(.742))
    const shade=site.g.mul(.59).oneMinus().mul(wet.mul(.31).oneMinus())
    // Soil vertex blue above the ordinary palette denotes an exposed,
    // recently submerged bank. Keep the damp edge on the sloped TIN.
    const alluvium=smoothstep(.295,.94,attribute('color','vec4').b.add(breakup.mul(.18)))
    const silt=mix(vec3(.093,.108,.042),vec3(.066,.046,.023),alluvium)
    const albedo=mix(base,silt,alluvium).mul(detail).mul(shade)
    const s=texture(bars,p.sub(vec2(-3500,1700)).div(vec2(6300,-1800))).g
    const fall=positionWorld.y.sub(p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL))
    const exposure=smoothstep(.03,.438,fall.add(breakup.mul(.414)))
    const dry=exposure.mul(.673).add(.346)
    const sand=texture(beds,p.div(5.5)).rgb.mul(dry).mul(landscape.g.mul(.59).add(.68))
    const shore=smoothstep(.11,.82,s.add(breakup.mul(.48))).mul(smoothstep(2.42,3.55,fall).oneMinus())
    return mix(albedo,sand.mul(shade),shore)
  })()
  soil.userData.wet=wet
  return soil
}
