import * as T from 'three/webgpu'
import {
  Fn, If, Loop, buffer, renderGroup, uint, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix,
  dFdx, dFdy, diffuseColor,
  dot, float, fwidth, mix, modelPosition, negateOnBackSide, normalView, normalViewGeometry,
  normalWorld, normalWorldGeometry, output, positionGeometry, positionView, positionViewDirection,
  positionWorld, reflect, screenCoordinate, smoothstep, texture, uniform, uv, vec2, vec3, vec4, wgslFn,
} from 'three/tsl'
import { reflectedStreet } from './artisan.js'
import { smooth } from './math.js'
import { cafe } from './escale.js'
import { doorSpecs } from './vehicle_doors.js'
import { TRIM, WOOL, DENIM, SKIN, HIDE, NOMEX, ENAMEL, HAIR } from './character-rasters.js'

const EYE = 8, STRIPE = 9, BRASS = 10, VISOR = 11, CABIN = 12
const helmet = { Lacquer: ENAMEL, PaintedStripe: STRIPE, Brass: BRASS, Visor: VISOR, VertexVisor: VISOR }
const complexions = [0xc49174, 0xd5a387, 0xa97a60, 0xd8a285, 0x7c5443, 0xc89375]
const grooms = [0x4a3324, 0x9e9687, 0x776a60, 0x6e4128, 0x211c1a, 0x4b3123]
const shoes = [0x895337, 0x50322d, 0x3d3533, 0x764629, 0xbda28e, 0x592f2c]
const bags = new Set([0x514139, 0x995f35, 0x121a1f])

// All twelve eyes use the same five disconnected, nested islands. Lashes
// and animated lids overlap the eye in XYZ and even reuse its rim colour.
// Union by index once per prototype, never by spatial proximity or hue.
function corneas({ index, attributes: { position, _dye } }) {
  const parent = Uint32Array.from({ length: position.count }, (_, i) => i)
  function find(i) {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    if (_dye.getY(a) || position.getY(a) < 1.57) continue
    parent[find(index.getX(i + 1))] = find(a)
    parent[find(index.getX(i + 2))] = find(a)
  }
  const sizes = new Uint16Array(parent.length)
  for (let i = 0; i < parent.length; i++) sizes[find(i)]++
  return i => {
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i)
    if (x < .015 || x > .051 || y < 1.595 || y > 1.607 || z < -.092 || z > -.072) return 0
    const n = sizes[find(i)]
    // Sclera, limbus/iris/pupil, glint. All other components stay dry.
    return n === 124 ? 1 : n === 90 ? 2 : n === 35 ? 3 : 0
  }
}

function streetBand(group, rgb, variant) {
  if (group) return group === 3 ? DENIM : WOOL
  if (rgb === complexions[variant]) return SKIN
  if (rgb === grooms[variant]) return HAIR
  if (rgb === shoes[variant] || bags.has(rgb)) return HIDE
  if ([0x291f1b, 0xb29d8b, 0x7c4238, 0x202327, 0x3c4448, 0x9cabb0].includes(rgb)) return TRIM
  return WOOL
}

// RGBA8: finish, optical or wear mask, ambient transfer, lid/root gradient
// (ground dirt for cloth, trim and hide, moisture for skin). All wear
// follows the bind pose.
// Encode before wardrobe substitution. clothes() shares this immutable
// stream across all residents using the same rig.
function label(geometry, variant, material, parts) {
  if (geometry.hasAttribute('tailor')) return
  const { position: p, color, _dye: dye, uv: chart } = geometry.attributes
  const suit = variant < 0 && material?.name === 'VertexCloth' ? p.clone() : null
  const tags = new T.Uint8BufferAttribute(p.count * 4, 4, true)
  const tint = new T.Color()
  const local = variant >= 0, street = local && !chart
  const eye = local && chart ? corneas(geometry) : null
  let i = 0
  for (const part of parts ?? [{ geometry, material }]) {
    const start = i, end = start + part.geometry.attributes.position.count
    const name = part.material.name
    const textile = name === 'VertexTextile', link = part.name ?? ''
    const grip = link.startsWith('Grip'), upper = link.startsWith('Upper'), fore = link.startsWith('Fore')
    for (; i < end; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i)
      // Only colour-coded trim and the uncharted proxy need sRGB decoding.
      const needsColor = !local || street || !dye.getY(i)
      const rgb = needsColor
        ? tint.fromBufferAttribute(color, i).multiplyScalar(dye ? 255 / dye.getZ(i) : 1).getHex()
        : 0
      let kind = helmet[name], detail = 0, ao = 1, gradient = 0
      if (name === 'VertexShell') {
        // The walker also batches brass buckles and cuff studs here.
        kind = tint.r < .02 ? STRIPE : tint.b < .15 ? BRASS : ENAMEL
      } else if (textile) {
        // The combined cabin has baked AO in RGB. Read the source band
        // before that tint so the shaded side of a glove stays leather.
        const band = part.geometry.attributes._dye?.getY(i-start)
        kind = band === HIDE || rgb === 0x11181c || grip && rgb === 0x25383c ? HIDE :
          band === WOOL || rgb === 0x18272c || rgb === 0x207980 ? NOMEX : TRIM
      } else if (name === 'VertexCloth') {
        if (street) {
          kind = streetBand(dye.getX(i), rgb, variant)
          // Street vertices omit the baked cavity tone in _DYE.z.
          ao = [ .76, .79, .94, .77, .8, 1, 1, .9 ][kind]
        } else {
          const band = dye.getY(i) // exactly floor(8 * TEXCOORD_0.y) on all seven skins
          kind = band === 5 || band === 6 ? SKIN : band
          if (!local && (band === WOOL || band === DENIM)) kind = NOMEX
          // Two raised piping strips run through the middle of the black
          // number plate on the supplied mesh. Tuck just those sections
          // below the patch, leaving the raised lettering and rim intact.
          if (suit && rgb === 0x217b78 && z > .09 && Math.abs(x-.059) < .003 &&
              y > 1.203 && y < 1.373) suit.setZ(i, Math.min(.117, z))
          if (!band && local) {
            const island = eye(i)
            if (island) {
              kind = EYE
              detail = island / 3
              gradient = smooth(1.596, 1.604, y - (variant % 2) * .0015)
            } else if (bags.has(rgb)) kind = HIDE
          }
        }
        if (kind === SKIN) {
          const cheek = smooth(.018, .046, x) * (1 - smooth(.013, .04, Math.abs(y - 1.574)))
          const ear = smooth(.07, .084, x) * smooth(1.51, 1.55, y)
          detail = y < 1 ? .57 : Math.max(ear, cheek * .72)
          // Lips, nose and brow of the residents, painted in the portrait.
          if (local && chart) gradient = dye.getW(i) / 255
          ao *= 1 - .19 * smooth(1.42, 1.49, y) * (1 - smooth(1.49, 1.55, y))
        } else if (kind === HAIR) {
          detail = variant === 4 ? 1 : 0
          gradient = smooth(1.51, 1.73, y)
        } else if (kind === DENIM) {
          detail = Math.max((1 - smooth(.017, .096, Math.abs(y - .49))) * smooth(.01, .08, -z),
            1 - smooth(.106, .153, y))
        }
      }
      if (kind === HIDE || kind === WOOL || kind === DENIM || kind === NOMEX || kind === TRIM) {
        // The seated suit's soles are 256 mm below its hip origin. Each
        // steering link has an unrelated local zero, including the grips.
        const foot = textile ? link === 'Suit' && z < -.39 : name === 'VertexCloth'
        const height = textile ? y + .256 : y
        if (foot && height < .256) {
          gradient = .64*(1-smooth(.012,.097,height)) + .36*(1-smooth(.042,.256,height))
        }
        if (textile) {
          if (grip) detail = smooth(.003,.038,Math.abs(y))*(1-smooth(.037,.068,z))
          else if (upper) detail = Math.max(1-smooth(.01,.085,y),smooth(.159,.235,y))
          else if (fore) detail = Math.max(1-smooth(.012,.082,y),smooth(.13,.21,y))
          else if (link === 'Suit') detail = Math.max(smooth(.306,.422,y),
            foot ? 1-smooth(.015,.078,Math.abs(z+.59)) : 0)
        } else if (name === 'VertexCloth') {
          const shoulder = smooth(1.335,1.462,y)*(1-smooth(1.497,1.531,y))
          const sleeve = smooth(.148,.211,x)
          const elbow = 1-smooth(.02,.106,Math.abs(y-1.11))
          const cuff = 1-smooth(.018,.082,Math.abs(y-(local ? .865 : .883)))
          const knuckle = kind === HIDE ? 1-smooth(.021,.078,Math.abs(y-.759)) : 0
          const toe = (1-smooth(.072,.138,y))*smooth(.079,.163,-z)
          detail = Math.max(detail,shoulder,sleeve*Math.max(elbow,cuff,knuckle),toe)
        }
      }
      tags.setXYZW(i, (kind ?? CABIN) / 255, detail, ao, gradient)
    }
  }
  geometry.setAttribute('tailor', tags)
  if (suit) geometry.setAttribute('position', suit)
}

function samples(pixels) {
  const size = 256
  const map = new T.DataArrayTexture(pixels, size, size, 8)
  map.name = 'Langeais · fibres, pores et vernis'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

function diffusionTable(data) {
  const w = 128, h = 16
  const lut = new T.DataTexture(data, w, h)
  lut.name = 'Langeais · diffusion cutanée'
  lut.magFilter = lut.minFilter = T.LinearFilter
  lut.needsUpdate = true
  return lut
}

// Use the deformed differential frame. The same derivatives orient the
// micro-normal and the two longitudinal hair lobes, even during head turns.
const weaveFrame = wgslFn(`
fn weaveFrame(n: vec3f, dx: vec3f, dy: vec3f, u: vec2f, v: vec2f) -> mat3x3f {
  let a = cross(dy,n);
  let b = cross(n,dx);
  let t = a*u.x + b*v.x;
  let s = a*u.y + b*v.y;
  let inv = inverseSqrt(max(1e-18,max(dot(t,t),dot(s,s))));
  return mat3x3f(t*inv, s*inv, n);
}`)

// This light model extends the shadowed directional beam. Reflections,
// lamps, cloud shadows and the vehicle headlights retain Three's GGX path.
class PortraitLight extends T.PhysicalLightingModel {
  constructor(stage, lut, surface) {
    super(false, true)
    this.stage = stage
    this.lut = lut
    this.surface = surface
  }
  sunlit(lit) {
    const { skin, hair } = this.surface
    return lit.or(skin.greaterThan(0)).or(hair.greaterThan(0))
  }
  direct(data, builder) {
    super.direct(data, builder)
    if (data.lightNode.light !== this.stage.sun) return
    const { lightDirection: l, lightColor: light, reflectedLight } = data
    const { skin, hair, cloth, thin, moist, curl, flow, fresnel, velvet, strand } = this.surface
    const n = normalView, v = positionViewDirection
    const nl = dot(n, l), cos = nl.max(0)
    const h = l.add(v).div(l.add(v).length().max(.0001))
    const albedo = diffuseColor.rgb
    const table = texture(this.lut, vec2(nl.mul(.5).add(.5), thin)).level(0).rgb
    const wrap = nl.add(.32).div(1.32).saturate()
    const dermis = mix(table, vec3(wrap), vec3(.32, .18, .12)).sub(cos)
    const blood = vec3(1, .34, .18).mul(fresnel).mul(thin).mul(nl.negate().saturate()).mul(.17)
    // Light entering just inside the terminator leaves again as a narrow
    // red-weighted band. The lit cheek keeps its own white balance.
    const band = nl.sub(.055).pow2().mul(-27).exp().mul(vec3(.046,.018,.010))
    const scatter = albedo.mul(dermis.add(blood).add(band)).mul(skin).mul(.31831)
    reflectedLight.directDiffuse.addAssign(light.mul(scatter))
    // The pore lobe is physical GGX. Add only its broad, low-amplitude
    // sebum tail, with a warmer roll-off on strongly pigmented skin.
    const soft = dot(n,h).saturate().pow(14).mul(cos).mul(moist.mul(.012).add(.004)).mul(skin)
    const oil = mix(vec3(1,.86,.76), vec3(1,.97,.94), smoothstep(.1,.57,albedo.r)).mul(soft)
    const tilt = dot(n,h)
    const longitudinal = dot(flow,h)
    const lobe = (shift, power) => longitudinal.add(tilt.mul(shift)).pow2().negate().mul(power).exp2()
    // Neighbouring locks lie at slightly different angles. Shift both lobes
    // together, so the band across the crown breaks up along the strands.
    const primary = lobe(strand.mul(.17).add(.105), mix(46, 19, curl)).mul(vec3(.029,.027,.024))
    const pigment = albedo.max(.003).sqrt().mul(vec3(.18,.115,.071))
    const secondary = lobe(strand.mul(.24).sub(.205), mix(21, 10, curl)).mul(pigment)
    const reflection = primary.add(secondary).mul(cos).mul(curl.mul(-.53).add(1))
    const rim = pigment.mul(fresnel).mul(nl.negate().saturate()).mul(.77)
    // Loose fibres standing off the cloth catch a low sun behind the
    // wearer. Keep to the lit side, where its shadow has been resolved.
    const against = dot(l, v).negate().saturate().pow2()
    const fuzz = albedo.max(.003).sqrt().mul(fresnel).mul(velvet).mul(cos.mul(3.2).min(1))
      .mul(against.mul(.31).add(.045)).mul(cloth)
    reflectedLight.directSpecular.addAssign(light.mul(oil.add(reflection.add(rim).mul(hair)).add(fuzz)))
  }
}

// A single atlas read supplies slopes, colour and variance. Keep the
// existing hand-painted skin and stubble chart independent of the weave.
const tailoring = wgslFn(`
fn tailoring(id: i32, tag: vec4f, rgb: vec3f, chart: vec3f, sample: vec4f,
             facing: f32, wet: f32, bead: f32, aa: f32, p: vec3f, melange: f32) -> mat4x4f {
  let grain = sample.b - .5;
  let glint = sample.a - .5;
  let slope = sample.rg - vec2f(128./255.);
  var base = rgb;
  var relief = .0;
  var rough = .63;
  var spec = .46;
  var metal = .0;
  var velvet = .0;
  var coat = .0;
  var polish = .18;
  var occlusion = 1.;
  var drape = .0;
  let edge = (1.-facing)*(1.-facing);
  if (id == 1 || id == 2 || id == 5) {
    let race = id == 5;
    let jeans = id == 2;
    let wear = tag.y;
    let thread = grain * select(.32,.44,jeans);
    let tint = select(vec3f(1.),vec3f(.94,1.,1.09),jeans);
    let fold = max(0.,-glint)*wear;
    let faded = select(vec3f(.086,.082,.071),vec3f(.17,.145,.12),jeans);
    base *= (1. + thread*tint + wear*faded - .156*fold) * (1.-wet*.245);
    rough = select(.85,.76,race) - .105*wet + .064*glint - .049*wear + .094*fold;
    spec = .32 + .16*wet;
    relief = select(.26,.205,race)*(1.+.21*fold-.12*wear);
    velvet = select(select(.36,.245,jeans),.33,race) * (.2+.8*edge) * (1.-.55*wet);
    occlusion = 1. + min(0.,grain)*.13;
    if (!race) {
      // Cloth gathers above the cuff and across the elbow, knee and
      // shoulder, and hangs almost flat between them. Folds run on the
      // bias, some 11 cm apart, and each dies out partway round the limb.
      let phase = p.y*57. + 23.*sqrt(p.x*p.x+.0012) - 9.*p.z + 3.1*sin(p.y*9.7+p.x*9.) + 2.2*sin(p.x*29.+p.z*21.) + sin(p.x*13.-p.z*17.+p.y*21.);
      let part = smoothstep(-.5,.7,sin(p.x*27.+p.y*15.+1.3)*sin(p.z*22.-p.y*9.4)+.9*melange);
      let gather = select(.13+.74*wear,.08+.6*wear,jeans)*(.2+.8*part)*(1.-.8*aa);
      let valley = .5-.5*sin(phase);
      drape = .085*cos(phase)*gather;
      occlusion *= 1.-.16*gather*valley*valley;
      // Heathered yarn and uneven indigo, broad enough to outlive the weave.
      base *= 1.+melange*select(.95,.8,jeans)-.05*gather*valley;
      // Indigo rubs off the raised yarn and leaves the grey of the weft.
      let weft = dot(base,vec3f(.25,.6,.15));
      base = mix(base,weft*vec3f(1.02,1.03,1.05)+.006,select(.06,.34+.16*wear,jeans));
      rough += select(.045,.03,jeans);
      spec -= select(.07,.03,jeans);
      relief *= select(1.02,1.05,jeans);
      velvet = select(.62,.34,jeans)*(.13+.87*edge)*(1.+.7*glint)*(1.-.6*wet);
    }
  } else if (id == 4) {
    let crease = max(0.,-grain);
    let rub = tag.y*(1.-smoothstep(.032,.19,crease));
    relief = .413-.099*rub;
    rough = .465 - .109*wet - .056*edge + .136*glint + .285*crease - .097*rub;
    spec = .78+.073*rub;
    base *= (1. + grain*.42 + .089*rub) * (1.-wet*.14);
    occlusion = 1.-crease*.35;
  } else if (id == 3) {
    let melanin = 1.-smoothstep(.085,.51,rgb.r);
    base *= chart * mix(vec3f(1.03,1.03,1.03),vec3f(1.13,1.10,1.08),melanin);
    // The painted chart already holds the flush of the cheeks. Under
    // tungsten it compounds, so ease only the strongest reds.
    let flush = smoothstep(1.9,4.2,base.r/max(.004,base.g));
    let tone = dot(base,vec3f(.34,.52,.14));
    // Lips are redder than any cheek and keep their own hue.
    base = mix(base,tone*vec3f(1.35,.917,.725),(.30+.44*flush)*(1.-.72*smoothstep(.36,.47,tag.w)));
    // Blood pools unevenly below the surface. The broad sample is centred
    // on zero, so the complexion keeps its mean.
    base *= 1. + clamp(melange,-.5,.5)*vec3f(.05,.11,.10);
    // Dry, matt skin between the pores. Only lips, nose and brow are moist.
    relief = .27 - .10*tag.w;
    rough = .575 + .13*glint + .07*clamp(melange,-.5,.5) - .02*melanin - .27*tag.w;
    spec = .36 - .04*melanin + .22*tag.w;
    occlusion = 1. + min(0.,grain)*.16;
  } else if (id == 7) {
    let curl = tag.y;
    base *= chart * (1.1 + .5*grain + .26*tag.w);
    relief = .34 + .15*curl;
    rough = .655 + .1*curl + glint*(.075+.18*curl) - .11*wet;
    spec = .205;
    occlusion = .79 + .21*tag.w;
  } else if (id == 8) {
    let iris = tag.y > .5 && tag.y < .9;
    // A film of tears over sclera and iris alike. The upper lid shades the
    // top of the globe, more gently on the white than across the iris.
    base *= select(1.1,1.42,iris) * (1.-select(.30,.36,iris)*tag.w);
    spec = 1.;
    rough = .055;
    occlusion = 1.-.27*tag.w;
  } else if (id == 6 || id == 9) {
    let flake = id == 9;
    let water = bead*sample.a;
    base *= select(vec3f(1.,1.015,1.06),vec3f(.82,1.14,1.21),flake)
          * (1.+grain*select(.056,.39,flake));
    metal = select(.135,.46,flake);
    rough = .315 + grain*.052 - wet*.046;
    spec = .72;
    coat = .88;
    polish = .172 - wet*.041 + .078*water;
    relief = .89*water;
  } else if (id == 10) {
    base *= vec3f(1.09,1.,.86)*(1.+grain*.18);
    rough = .348 + grain*.11;
    relief = .14;
    spec = .85;
    metal = .81;
  } else if (id == 11) {
    base *= vec3f(.41,.44,.49) + edge*vec3f(.08,.27,.39);
    rough = .186 - .026*wet;
    spec = .94;
    metal = .26;
    coat = .68;
    polish = .129 - .015*wet;
  }
  if (id <= 5 && id != 3 && tag.w > 0.) {
    let dirt = tag.w*saturate(.64+.92*glint-.79*grain);
    let loam = mix(vec3f(.083,.066,.048),vec3f(.034,.023,.014),wet);
    base = mix(base,loam,.34*dirt);
    rough = mix(rough,.824-.237*wet,.54*dirt);
    spec *= 1.-.19*dirt;
  }
  return mat4x4f(vec4f(base,clamp(rough + aa*.18,select(.128,.05,id == 8),.97)),
    vec4f(slope*relief+vec2f(0.,drape),metal,spec), vec4f(velvet,occlusion,coat,max(.112,polish)+aa*.23),
    vec4f(vec3f(0.),0.));
}`)

// Roll off per surface, with hue preserved. Wool, denim and skin settle just
// above diffuse white. Hair, leather, metal, eyes and rain-wet cloth keep
// scene-linear highlights up to the 4.2 ceiling of the sky, so a sunlit rim
// or a buckle holds its own beside the street under the shared film curve.
function shoulder(rgb, gloss) {
  const knee = mix(.92, 1.3, gloss), range = mix(.62, 2.9, gloss)
  const peak = rgb.r.max(rgb.g).max(rgb.b).max(knee)
  const excess = peak.sub(knee)
  return rgb.mul(excess.mul(range).div(excess.add(range)).add(knee).div(peak))
}

// Two rows of topstitching follow the 59 mm piping guides and the bound
// leather number panel. Integrate the thread duty cycle past a pixel.
function topstitch(p, kind) {
  const q = vec2(p.x.abs(), p.y.sub(1.288).abs())
  const patch = kind.equal(HIDE).and(p.z.greaterThan(.11))
    .and(q.x.lessThan(.098)).and(q.y.lessThan(.087))
  const edge = vec2(.091,.078).sub(q)
  const vertical = edge.x.lessThan(edge.y)
  const seam = patch.select(edge.x.min(edge.y), q.x.sub(.059).abs().sub(.004))
  const run = patch.and(vertical.not()).select(p.x,p.y)
  const width = fwidth(seam).max(.00008)
  const band = smoothstep(width.negate(),width,seam.abs().sub(.00054)).oneMinus()
  const line = kind.equal(NOMEX).and(p.y.greaterThan(.969)).and(p.y.lessThan(1.439))
    .and(p.z.abs().greaterThan(.085))
  const dash = run.mul(233).fract().sub(.5).abs()
  const thread = mix(smoothstep(.22,.37,dash).oneMinus(), .59, smoothstep(.0012,.0043,fwidth(run)))
  return patch.or(line).select(band.mul(thread).mul(smoothstep(.001,.006,width).oneMinus()),0)
}

// Complementary screen-door coverage keeps the existing single-pose LOD
// pair opaque and depth-writing. Orthographic sun views use the separate
// street caster. The ramp is measured in projected size for each lens.
function coverage(street) {
  const distance = modelPosition.sub(cameraPosition).length()
  const split = cameraProjectionMatrix[1].y.mul(6.7).clamp(8, 92)
  const blend = smoothstep(.89, 1.11, distance.div(split))
  const noise = dot(screenCoordinate.xy.floor(), vec2(.06711056,.00583715)).fract().mul(52.982).fract()
  return street ? noise.lessThan(blend) : noise.greaterThanEqual(blend)
}

// Opal globes and the centre of each run of festoons over the river
// tables, in the same frame as the bulbs in baku/guinguette.js.
const fixtures = [
  [-4.05,-.613,2.28],[-.38,-.613,2.28],[1.99,-.613,2.28],[4.52,-.613,2.28],
  [-2.04,-8.51,2.63],[-2.04,-12.49,2.63],[-4.12,-10.5,2.63],[.04,-10.5,2.63],
].map(([u,v,h])=>{
  const [x,z]=cafe(u,v)
  return {x,y:39.94+h,z}
})

// Fit one broad source to the player's stance. Blend the positions of
// neighbouring bulbs to avoid a snap as the player walks between tables.
// The driver's courtesy light moves with the roof. Fade its reach when
// the passenger door is left ajar and the driver walks away.
export function playerLamp(out,stage,car,root) {
  const night=stage.hour+.24*stage.dusk
  out.set(0,0,0,0)
  if(!night)return
  const {x,y,z}=root.visible?root.position:car
  const open=Math.max(car.doorOpen||0,car.passengerDoorOpen||0)
  const range2=open? (car.x-x)**2+(car.z-z)**2 : Infinity
  if(range2<9){
    const height=doorSpecs[car.id].top-.065
    const offset=-.12*(car.doorOpen||0)+.12*(car.passengerDoorOpen||0)
    const s=Math.sin(car.yaw),c=Math.cos(car.yaw)
    const power=night*.71*smooth(.01,.46,open)*(1-smooth(3,9,range2))
    out.set(car.x+offset*c-.08*s,car.y+height,car.z-offset*s-.08*c,power)
    return
  }
  if(!root.visible||x< -17||x>9||z<324||z>353||Math.abs(y-39.94)>1.5)return
  let sx=0,sy=0,sz=0,weight=0
  for(const lamp of fixtures){
    const d2=(x-lamp.x)**2+(z-lamp.z)**2
    if(d2>=16)continue
    const w=(1-d2/16)**2/(1+d2)
    weight+=w
    sx+=w*lamp.x;sy+=w*lamp.y;sz+=w*lamp.z
  }
  if(weight)out.set(sx/weight,sy/weight,sz/weight,night*.99*smooth(0,.14,weight))
}

function finish(stage, map, lut, material, family, atlas, lamp) {
  const cabin = family === 'inside'
  const street = family === 'street'
  const portrait = family === 'portrait'
  const local = portrait || street
  const hard = cabin || family === 'VertexShell' || family === 'VertexVisor'
  const tag = attribute('tailor', 'vec4')
  const id = tag.x.mul(255).round().toInt()
  const is = kind => id.equal(kind).select(1,0)
  const active = id.notEqual(CABIN)
  const skin = is(SKIN), hair = is(HAIR), eye = is(EYE), visor = is(VISOR)
  const cloth = is(WOOL).add(is(DENIM)).add(is(NOMEX))
  const shell = is(STRIPE).add(is(ENAMEL))
  const p = positionGeometry, n = negateOnBackSide(normalViewGeometry)
  const face = dot(n, positionViewDirection).abs().saturate()
  const rim = face.oneMinus().pow2()
  const { wetness, rain } = stage.optics
  const { sky, openness } = stage.skylight
  const bead = wetness.mul(.57).add(rain.mul(.43))
  const base = attribute('color', 'vec3')
  // Work in metres on the bind pose, including the independent IK links.
  // V follows each hair lock on the portrait chart. A second, curl-sized
  // modulation bends the strand frame on the close-cropped dark groom.
  let st = vec2(p.x.add(p.z.mul(.69)), p.y.add(p.z.mul(.29))).mul(7.7)
  let weave = float(1)
  if (portrait) {
    const strand = uv().mul(vec2(2.7, 18))
    const curl = strand.y.mul(47).add(strand.x.mul(58)).sin().mul(.008).mul(tag.y)
    // The portrait chart carries the length of cloth round each limb.
    st = mix(st, vec2(uv().x, p.y).mul(7.7), is(WOOL).add(is(DENIM)))
    st = mix(st, strand.add(vec2(curl, 0)), hair)
    // Yarn nearer its own gauge, short of shimmering on a walker, with
    // pores half as wide again apart as on the driver's hands.
    weave = is(WOOL).mul(1.5).add(is(DENIM).mul(.6)).add(skin.mul(.6)).add(1)
  }
  if (cabin || family === 'VertexShell') {
    // Octahedral projection in the helmet joint avoids stretching water
    // into lines on the crown or at the temples. Fold below the chin.
    const q = cabin ? p : p.sub(vec3(0,1.637,-.019))
    const v = q.div(dot(q.abs(),vec3(1)).max(.0001))
    const lower = v.zx.abs().oneMinus().mul(v.xz.sign())
    const oct = v.y.lessThan(0).select(lower,v.xz)
    st = mix(st, oct.mul(1.72), shell)
    st = mix(st, st.mul(vec2(.7, 9.5)), is(BRASS))
  }
  const layer = id.equal(BRASS).select(NOMEX, id.equal(STRIPE).select(ENAMEL, id.min(7)))
  const grain = street ? vec4(.502,.502,.5,.5) : texture(map, st.mul(weave)).depth(layer.toInt())
  const chart = portrait ? texture(atlas, uv().mul(vec2(4,1))).rgb : vec3(1)
  const aa = smoothstep(.012,.39,fwidth(n).length())
  // The same page once more, five times larger. Its fifth mip has averaged
  // out the twill, which would read as stripes, and keeps the broad nap.
  const melange = portrait ? texture(map, st.mul(.19)).depth(layer.toInt()).level(4).b.sub(.5).mul(3.4) : float(0)
  const layers = tailoring(id, tag, base, chart, grain, face, wetness, bead, aa, p, melange).toVar()
  const pigment = layers[0], micro = layers[1], surface = layers[2]
  const frame = weaveFrame(n,dFdx(positionView),dFdy(positionView),dFdx(st),dFdy(st)).toVar()
  const tilt = frame[0].mul(micro.x).add(frame[1].mul(micro.y))
  const perturbed = street ? n : n.add(tilt).normalize()
  const choose = (value, previous) => cabin ? active.select(value, previous) : value
  const oldOutput = material.outputNode
  material.vertexColors = false
  let dye = pigment.rgb.mul(tag.z), rough = pigment.a
  if (family === 'VertexCloth') {
    const stitches = topstitch(p,id)
    dye = dye.add(stitches.mul(vec3(.103,.133,.119)))
    rough = mix(rough,float(.861),stitches)
  }
  material.colorNode = choose(dye, material.colorNode)
  material.roughnessNode = choose(rough, material.roughnessNode)
  material.metalnessNode = choose(micro.z, material.metalnessNode)
  material.normalNode = choose(perturbed, material.normalNode)
  material.aoNode = choose(surface.y, material.aoNode)
  material.specularIntensityNode = choose(micro.w, float(1))
  if (local || cabin || !hard) {
    material.sheenNode = pigment.rgb.max(.001).sqrt().mul(surface.x)
    material.sheenRoughnessNode = is(DENIM).mul(-.16).add(.69)
  }
  if (hard) {
    material.clearcoatNode = choose(surface.z, material.clearcoatNode)
    material.clearcoatRoughnessNode = choose(surface.w, material.clearcoatRoughnessNode)
    material.clearcoatNormalNode = choose(perturbed, material.clearcoatNormalNode)
    // The Clio batches the driver alone, without the RIVE's brushed metal
    // and tangent frame. Anisotropy would ask for a nonexistent UV chart.
    if (cabin && material.anisotropyNode) material.anisotropyNode = choose(vec2(is(BRASS).mul(.43),0), material.anisotropyNode)
  }

  const lantern = stage.lamps.diffuse.mul(.08).add(stage.lamps.color.mul(stage.lamps.sample.w).mul(.035))
  const ambient = sky.mul(openness.mul(.52).add(.48)).add(lantern)
  const eyeWorld = cameraPosition.sub(positionWorld).normalize()
  const ray = reflect(eyeWorld.negate(), normalWorld)
  // Soft return from warm masonry below the skylight. Modulate by pigment
  // so a shaded dark face retains its chroma, including along the jaw.
  const up = normalWorldGeometry.y.mul(.42).add(.58)
  let fill = pigment.rgb.mul(ambient).mul(cloth.mul(.49).add(is(HIDE).mul(.21)))
    .mul(up.mul(.46).add(.54)).mul(vec3(1.42,1.12,.91))
  if (lamp) {
    // One finite-source diffuse return, a soft glancing lobe on the
    // fabric and a tighter reflection on the visor and helmet lacquer.
    const practical = Fn(() => {
      const light = vec3(0).toVar()
      If(lamp.w.greaterThan(0), () => {
        const q = lamp.xyz.sub(positionWorld)
        const d2 = dot(q,q)
        const l = q.div(d2.max(.001).sqrt())
        const cosine = dot(normalWorld,l).saturate()
        const energy = lamp.w.div(d2.mul(.79).add(1))
        const diffuse = pigment.rgb.mul(cosine.mul(.72).add(.28))
        // Use the same fibre tint as the material's broad sheen. This
        // keeps the very dark suit legible beneath the ivory helmet.
        const textile = cloth.add(is(HIDE).mul(.56))
        const nap = pigment.rgb.max(.001).sqrt().mul(textile).mul(cosine.mul(.14).add(.11))
        const edge = rim.mul(cloth.mul(.025).add(.009)).mul(cosine.add(.23))
        const shine = dot(ray,l).saturate().pow(24).mul(shell.mul(.12).add(visor.mul(.38)).add(.013))
        const direct = diffuse.add(edge).add(shine).mul(vec3(1,.665,.382))
        light.assign(direct.add(nap.mul(vec3(.84,.80,.72))).mul(energy))
      })
      return light
    })()
    fill = fill.add(practical)
  }
  if (local) {
    if (street) material.maskNode = coverage(true)
    const curl = tag.y.mul(hair)
    const flow = frame[1].div(frame[1].length().max(.0001))
    material.setupLightingModel = () => new PortraitLight(stage, lut, {
      skin, hair, cloth, thin: tag.y, moist: tag.w, curl, flow, fresnel: rim, velvet: surface.x, strand: grain.b.sub(.5),
    })
    const bent = stage.skylight.at(positionWorld).gb.sub(128/255)
    const window = vec3(bent.x, .19, bent.y).normalize()
    const opening = dot(normalWorld,window).mul(.78).add(.38).saturate()
    // The masonry return above has no direction. On cloth, let the open side
    // of the street and the valleys of the folds shape it, and let the nap
    // scatter that same sky at the silhouette.
    fill = fill.mul(mix(float(1), opening.mul(.88).add(.36).mul(surface.y), cloth))
    const fuzz = ambient.mul(pigment.rgb.max(.001).sqrt()).mul(surface.x).mul(rim).mul(cloth)
      .mul(opening.mul(1.9).add(.3))
    const bounce = pigment.rgb.mul(ambient).mul(vec3(1.33,1.11,.92)).mul(skin)
      .mul(opening.mul(.93).add(.38)).mul(tag.z).mul(tag.y.mul(.08).add(1))
    const soft = smoothstep(-.05,.41,ray.y).mul(rim.mul(.56).add(.44))
    const ridge = dot(ray,window).saturate().pow(5)
    const highlight = ambient.mul(vec3(.026,.022,.019)).mul(soft.add(ridge)).mul(tag.w.mul(1.5).add(.62)).mul(skin)
    // Under an awning the bent sky direction replaces the sun as a broad
    // strip light. Keep the longitudinal highlight locked to the groom.
    const source = cameraViewMatrix.mul(vec4(window,0)).xyz.add(positionViewDirection)
    const bentFlow = dot(flow,source).add(dot(n,source).mul(.12))
    const lock = bentFlow.add(grain.b.sub(.5).mul(.34)).sub(.16)
    const strip = bentFlow.pow2().mul(-3.7).exp2().mul(.095).add(lock.pow2().mul(-19).exp2().mul(.13)).mul(opening)
    const halo = ambient.mul(vec3(1.21,.91,.69)).mul(hair).mul(up).mul(rim.mul(.139).add(.025).add(strip))
      .mul(curl.mul(-.34).add(1)).mul(grain.b.mul(1.16).add(.42))
    fill = fill.add(bounce).add(highlight).add(halo).add(fuzz)
    if (portrait) {
      // Preserve the modelled glint and the depth ordering of the iris.
      // Moving eyelid geometry occludes the cornea and its reflection.
      const glint = smoothstep(.8,.96,tag.y)
      const schlick = face.oneMinus().pow(5).mul(.974).add(.026)
      const point = dot(ray,stage.optics.sunDir).saturate().pow(680).mul(aa.oneMinus())
      // The bright strip of sky between the eaves, mirrored in the tears.
      const pane = smoothstep(.80,.93,dot(ray,window)).mul(.17)
      const tear = ambient.mul(schlick.mul(soft).mul(.62).add(glint.mul(2.9)).add(pane))
        .add(stage.skylight.sun.mul(point).mul(.53))
      fill = fill.add(tear.mul(eye).mul(tag.w.mul(-.42).add(1)))
    }
  }
  if (hard) {
    const optical = shell.add(visor)
    const wrap = Fn(() => {
      const result = vec3(0).toVar()
      If(optical.greaterThan(.5), () => {
        const streetLight = reflectedStreet(stage, ray, normalWorldGeometry)
        const fresnel = face.oneMinus().pow(5)
        const polycarbonate = fresnel.mul(.944).add(.056)
        const smoke = mix(vec3(.65,.89,1), vec3(.41,.89,.92),rim)
        const glass = smoke.mul(polycarbonate.mul(1.73).add(.074))
        const paint = mix(vec3(1),vec3(.69,1.08,.72),is(STRIPE)).mul(fresnel.mul(.315).add(.119))
        result.assign(streetLight.mul(mix(paint,glass,visor)).mul(aa.mul(-.41).add(1)))
      })
      return result
    })()
    fill = fill.add(wrap)
  }
  const shaded = vec4(output.rgb.add(fill), output.a)
  const gloss = hair.mul(.6).add(is(HIDE).mul(.8)).add(is(TRIM).mul(.8)).add(is(BRASS)).add(eye).add(visor).add(shell)
    .max(wetness.mul(.7)).saturate()
  // The RIVE batch already applies its luminance shoulder after WetStreet.
  material.outputNode = cabin ? active.select(shaded, oldOutput) : vec4(shoulder(shaded.rgb, gloss), shaded.a)
}

// Evaluate occlusion on the *receiver*. No transparent plane, depth bias,
// extra pass, or footprint projected onto chair legs. The same geometry
// supplies the local ground normal, also on the bridge and kerb ribbons.
const distanceSquared = wgslFn(`
fn segmentDistance2(q: vec2f, segment: vec4f) -> f32 {
  let ab = segment.zw - segment.xy;
  let aq = q - segment.xy;
  let t = saturate(dot(aq,ab) / max(dot(ab,ab),1e-6));
  let delta = aq - t*ab;
  return dot(delta,delta);
}`)
const contact = wgslFn(`
fn contact(d2: f32, radius: f32) -> f32 {
  let falloff = saturate(1. - d2/(radius*radius));
  return falloff*falloff*falloff;
}`)

const firstBit = wgslFn('fn firstBit(bits: u32) -> i32 { return i32(countTrailingZeros(bits)); }')
const grounding = wgslFn(`
fn grounding(p: vec3f, n: vec3f, sun: vec3f, light: vec4f, centre: vec4f,
             a: vec4f, b: vec4f, pose: vec4f, lift: vec4f) -> f32 {
  let rel = p.xz-centre.xz;
  if (dot(rel,rel)>1.44 || abs(p.y-centre.y)>.48) { return 0.; }
  let day = (1.-light.z)*(1.-.56*light.y);
  let direct = day*(1.-light.x)*saturate(dot(n,sun)*1.6);
  let along = -sun.xz*direct;
  let seated = centre.w < 0.;
  let axis = select(along*.17,-pose.xy*.16,seated);
  let torso = contact(segmentDistance2(rel,vec4f(vec2f(0.),axis)),select(.56,.53,seated));
  var shadow = torso*select(.18,.31,seated)*(1.-smoothstep(.09,.23,abs(p.y-centre.y)));
  let height = abs(vec2f(p.y)-pose.zw);
  let weight = (1.-smoothstep(vec2f(.025),vec2f(.109),height)) / (1.+lift.xy*24.);
  let r = vec2f(.149)+lift.xy*.26;
  let d = vec2f(segmentDistance2(rel,a),segmentDistance2(rel,b));
  let shoe = vec2f(contact(d.x,r.x), contact(d.y,r.y));
  let core = vec2f(contact(d.x,.078), contact(d.y,.078));
  shadow += dot(weight,shoe*.37 + core*.22);
  if (seated) {
    let side = vec2f(pose.y,-pose.x);
    let local = abs(vec2f(dot(rel,side),dot(rel,pose.xy)));
    let leg = vec2f(.186, lift.z);
    shadow += .41*contact(segmentDistance2(local,vec4f(leg,leg+vec2f(.005,.007))),.081);
  }
  let strength = (.63+.22*day+.15*direct)*(1.-.18*light.w);
  return min(.71,shadow*abs(centre.w)*strength)*smoothstep(.48,.92,abs(n.y));
}`, [contact, distanceSquared])

function capsuleShadows(stage, net) {
  // 2 m bins with one bit per active actor (14 walkers, six seats, player).
  // Float32 represents all 21 bits exactly. Most fragments exit after the
  // grid lookup. The final five rows hold the small pose palette.
  // Static survey draws refresh shared uniforms only. Pack four cells
  // per vec4 in a live render group, independent of material dirtiness.
  const capacity = 21, cells = 32 * 32, origin = cells / 4 + 5 * capacity
  const data = new Float32Array((origin+1)*4)
  const grid = buffer(data,'vec4',origin+1).setGroup(renderGroup)
  const { overcast, dusk, night, wetness, sunDir } = stage.optics
  const shade = Fn(() => {
    const cell = positionWorld.xz.sub(grid.element(origin).xy).mul(.5).floor()
    const ao = float(0).toVar()
    If(cell.x.min(cell.y).greaterThanEqual(0).and(cell.x.max(cell.y).lessThan(32)), () => {
      const key = uint(cell.y.mul(32).add(cell.x))
      const bits = uint(grid.element(key.shiftRight(2)).element(key.bitAnd(3))).toVar()
      Loop(bits.greaterThan(0), () => {
        const i = firstBit(bits).toVar()
        const row = k => grid.element(i.add(cells/4+k*capacity))
        ao.assign(ao.max(grounding(positionWorld,normalWorldGeometry,sunDir,
          vec4(overcast,dusk,night,wetness),row(0),row(1),row(2),row(3),row(4))))
        bits.assign(bits.bitAnd(bits.sub(uint(1))))
      })
    })
    return ao.oneMinus()
  })().toVar()
  const receivers = new Set(['calade','ruban','ground','road','paving','oldPaving','path',
    'sidewalk','parking','cobbles','gravel','stripe','kerb','repair','island','cycle','paint']
    .map(key => stage.mats[key]))
  const context = stage.renderer.contextNode.value, previous = context.getOutput
  context.getOutput = (color,builder) => {
    const lit = previous(color,builder)
    return receivers.has(builder.material) ? vec4(lit.rgb.mul(shade),lit.a) : lit
  }

  let count, west, north
  const heel = new T.Vector3(), toe = new T.Vector3()
  function place(actor, seat) {
    if (!actor.root.visible) return
    const { x, y, z } = actor.root.position
    const fade = 1 - smooth(18,30,Math.hypot(stage.focus.x-x,stage.focus.z-z))
    if (fade <= 0) return
    const yaw = actor.root.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw)
    const col = count++, index = cells + 4*col
    const cx = (x-west)*.5, cz = (z-north)*.5
    for (let j = Math.floor(cz-.6); j <= cz+.6; j++) {
      for (let i = Math.floor(cx-.6); i <= cx+.6; i++) data[32*j+i] |= 1 << col
    }
    const ground = net.height(x,z,y)
    data[index] = x
    data[index+1] = ground
    data[index+2] = z
    // Sample the same sky volume once per stance, not once per pavement
    // fragment. Under an awning less of the incident light is occluded.
    const opening = stage.skylight.access.opening(x,ground+.68,z,0,0)
    data[index+3] = (seat ? -fade : fade) * (.84 + .16 * opening)
    const pose = index+3*capacity*4, lift = index+4*capacity*4
    data[pose] = s
    data[pose+1] = c
    // Folded steel legs on the red bistro set, cane on the other tables.
    data[lift+2] = seat?.seed === 222 ? .204 : .168
    for (let i = 0; i < 2; i++) {
      const { ankle, orientation } = actor.legs[i]
      heel.set(0,-.081,.047).applyQuaternion(orientation).add(ankle).multiplyScalar(actor.scale)
      toe.set(0,-.081,-.135).applyQuaternion(orientation).add(ankle).multiplyScalar(actor.scale)
      const foot = index+(1+i)*capacity*4
      data[foot] = heel.x*c+heel.z*s
      data[foot+1] = heel.z*c-heel.x*s
      data[foot+2] = toe.x*c+toe.z*s
      data[foot+3] = toe.z*c-toe.x*s
      const floor = net.height(x+(data[foot]+data[foot+2])*.5,z+(data[foot+1]+data[foot+3])*.5,ground)
      data[pose+2+i] = floor
      data[lift+i] = Math.max(0,y+Math.min(heel.y,toe.y)-floor-.014)
    }
  }
  return (player, patrons, live) => {
    data.fill(0,0,cells)
    count = 0
    data[origin*4] = west = stage.focus.x-32
    data[origin*4+1] = north = stage.focus.z-32
    place(player)
    for (const { actor, seat } of patrons) place(actor,seat)
    for (const actor of live.values()) place(actor)
  }
}

export function characterCraft(stage, net, [weave, diffusion], car) {
  const map = samples(weave), lut = diffusionTable(diffusion), library = new Map()
  const lamp = uniform(new T.Vector4(0,0,0,0)).setGroup(renderGroup)
  const shadow = capsuleShadows(stage,net)
  // Only for large portraits. Resolve overlapping sleeves, hair and facial
  // geometry before shading. Bias away from the eye for interpolator error.
  const depth = new T.MeshBasicNodeMaterial({ colorWrite: false, side: T.DoubleSide, polygonOffset: true,
    polygonOffsetFactor: 1, polygonOffsetUnits: 32 })
  depth.name = 'Langeais · portrait depth'
  return {
    portraitPasses(lod, portrait) {
      // Keep discard out of close-up shading for early depth rejection.
      // Both variants participate in the existing pipeline warm-up.
      function pass(material, order) {
        const mesh = portrait.clone(false)
        mesh.name = material.name
        mesh.castShadow = mesh.visible = false
        mesh.receiveShadow = material !== depth
        mesh.renderOrder = order
        mesh.material = material
        lod.add(mesh)
        return mesh
      }
      lod.portraitDepth = pass(depth, -2)
      lod.transition = pass(library.get('transition'), -1)
    },
    dress(mesh, variant) {
      const { geometry, material } = mesh
      const family = variant < 0 ? material.name : geometry.attributes.uv ? 'portrait' : 'street'
      label(geometry, variant, material)
      if (!library.has(family)) {
        const m = new T.MeshPhysicalNodeMaterial({ side: material.side })
        m.name = 'Langeais · ' + family
        finish(stage, map, lut, m, family, material.map, variant < 0 ? lamp : null)
        library.set(family, m)
        if (family === 'portrait') {
          const transition = new T.MeshPhysicalNodeMaterial({ side: material.side })
          transition.name = 'Langeais · portrait fade'
          finish(stage, map, lut, transition, family, material.map)
          transition.maskNode = coverage(false)
          library.set('transition', transition)
        }
      }
      mesh.material = library.get(family)
      mesh.renderOrder = -1
    },
    cockpit(inside) {
      if (!inside) return
      const { geometry, material } = inside.mesh
      label(geometry, -1, null, inside.parts)
      finish(stage, map, lut, material, 'inside', null, lamp)
    },
    contacts(player, patrons, live) {
      if(car)playerLamp(lamp.value,stage,car,player.root)
      shadow(player,patrons,live)
    },
  }
}
