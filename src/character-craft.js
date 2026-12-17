import * as T from 'three/webgpu'
import {
  Fn, If, Loop, buffer, renderGroup, uint, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix,
  dFdx, dFdy, diffuseColor,
  dot, float, fwidth, mix, modelPosition, negateOnBackSide, normalView, normalViewGeometry,
  normalWorld, normalWorldGeometry, output, positionGeometry, positionView, positionViewDirection,
  positionWorld, reflect, screenCoordinate, smoothstep, texture, uv, vec2, vec3, vec4, wgslFn,
} from 'three/tsl'
import { reflectedStreet } from './artisan.js'
import { random, smooth } from './math.js'

// The first eight values also index the mipmapped surface library. The
// artist's two face bands share the hand microstructure, retaining the
// authored complexion, freckles and beard map. Zero is reserved for trim.
const TRIM = 0, WOOL = 1, DENIM = 2, SKIN = 3, HIDE = 4, NOMEX = 5, ENAMEL = 6, HAIR = 7
const EYE = 8, STRIPE = 9, BRASS = 10, VISOR = 11, CABIN = 12
const helmet = { Lacquer: ENAMEL, PaintedStripe: STRIPE, Brass: BRASS, Visor: VISOR, VertexVisor: VISOR }
const complexions = [0xc48a6b, 0xdca583, 0x975e44, 0xde9c75, 0x844b37, 0xaa7056]
const grooms = [0x39271f, 0x9e9687, 0x66544a, 0x623622, 0x211c1a, 0x2e211d]
const shoes = [0x895337, 0x50322d, 0x3d3533, 0x764629, 0xbda28e, 0x592f2c]
const bags = new Set([0x514139, 0x995f35, 0x121a1f])
const { clamp } = T.MathUtils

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

// RGBA8: finish, optical/detail mask, ambient transfer, lid/root gradient.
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
    const end = i + part.geometry.attributes.position.count
    const name = part.material.name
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
      } else if (name === 'VertexTextile') {
        kind = rgb === 0x11181c || part.name.startsWith('Grip') && rgb === 0x25383c ? HIDE :
          rgb === 0x18272c || rgb === 0x207980 ? NOMEX : TRIM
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
          ao *= 1 - .19 * smooth(1.42, 1.49, y) * (1 - smooth(1.49, 1.55, y))
        } else if (kind === HAIR) {
          detail = variant === 4 ? 1 : 0
          gradient = smooth(1.51, 1.73, y)
        } else if (kind === DENIM) {
          detail = Math.max((1 - smooth(.017, .096, Math.abs(y - .49))) * smooth(.01, .08, -z),
            1 - smooth(.106, .153, y))
        }
      }
      tags.setXYZW(i, (kind ?? CABIN) / 255, detail, ao, gradient)
    }
  }
  geometry.setAttribute('tailor', tags)
  if (suit) geometry.setAttribute('position', suit)
}

// Periodic layers, with independent mip chains. RG hold signed fibre slopes,
// B the dye modulation, A pore/flake variance or droplet coverage. One
// filtered read resolves the weave even on an oblique, moving sleeve.
function samples() {
  const size = 256, area = size * size
  const pixels = new Uint8Array(8 * area * 4)
  const height = new Float32Array(area)
  const rng = random(3737)
  const hair = Float32Array.from({ length: size }, () => rng() - .5)
  const at = (x, y) => (x & 255) + (y & 255) * size
  const tau = 2 * Math.PI
  for (let layer = 0; layer < 8; layer++) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = at(x, y), j = 4 * (area * layer + i)
      const noise = rng() - .5
      const twill = Math.sin((x * 2 + y) * tau / 16)
      const warp = Math.cos(x * tau / 4) * Math.sin(y * tau / 4)
      let h = 0, dye = 0, variance = noise + .5
      if (layer === WOOL) {
        const rib = Math.cos(x * tau / 16 + .6 * Math.sin(y * tau / 8))
        h = rib * .57 + twill * .24 + warp * .21 + noise * .32
        dye = h * .55
      } else if (layer === DENIM) {
        h = twill * .66 + warp * .21 + noise * .26
        dye = h * .68 + Math.cos(x * tau / 8) * .19
      } else if (layer === NOMEX) {
        const chevron = Math.abs((x % 32) - 16)
        h = Math.sin((chevron + y) * tau / 8) * .61 + warp * .27 + noise * .18
        dye = h * .69 + Math.cos(x * tau / 32) * .2
      } else if (layer === HIDE) {
        const u = x * tau / 8, v = y * tau / 8
        h = Math.sin(u + Math.cos(v * .375)) * Math.cos(v + Math.sin(u * .625)) * .64 + noise * .43
        dye = h * .31
      } else if (layer === SKIN) {
        h = noise * .35 - (rng() < .087 ? .51 : 0)
      } else if (layer === HAIR) {
        const drift = Math.round(2 * Math.sin(y * tau / 128) + 1.6 * Math.sin(y * tau / 64))
        h = hair[(x + drift) & 255] + .58 * hair[((x + drift) & 255) >> 2] + noise * .24
        dye = h
      } else if (layer === ENAMEL) {
        dye = noise
        variance = 0
      }
      height[i] = h
      pixels[j + 2] = clamp(128 + 126 * dye, 0, 255)
      pixels[j + 3] = variance * 255
    }
    if (layer === ENAMEL) {
      // Spherical cap heights and a soft meniscus. Only water can tilt
      // the outer lacquer, the dry flakes live below it.
      for (let k = 0; k < 410; k++) {
        const cx = rng() * size, cy = rng() * size, r = .95 + rng() ** 3 * 3.2
        for (let y = Math.floor(cy-r); y <= cy+r; y++) for (let x = Math.floor(cx-r); x <= cx+r; x++) {
          const t = 1 - ((x-cx)**2 + (y-cy)**2) / (r*r)
          if (t <= 0) continue
          const i = at(x,y)
          height[i] = Math.max(height[i], .94 * Math.sqrt(t))
          pixels[4 * (area * layer + i) + 3] = 255 * smooth(0, .36, t)
        }
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const j = 4 * (area * layer + at(x, y))
      pixels[j] = clamp(128 + 94 * (height[at(x-1,y)] - height[at(x+1,y)]), 0, 255)
      pixels[j+1] = clamp(128 + 94 * (height[at(x,y-1)] - height[at(x,y+1)]), 0, 255)
    }
  }
  const map = new T.DataArrayTexture(pixels, size, size, 8)
  map.name = 'Langeais · fibres, pores et vernis'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Pre-integrate the cosine against a two-scale diffusion profile on a
// curved surface. Red travels farther than green and blue. The vertical
// axis spans broad planes through thin, highly curved ears and fingers.
function diffusionTable() {
  const w = 128, h = 16, data = new Uint8Array(w*h*4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const theta = Math.acos(2 * x / (w-1) - 1)
    for (let c = 0; c < 3; c++) {
      const width = [.39, .24, .18][c] * (.68 + .86 * y / (h-1))
      let sum = 0, weight = 0
      for (let j = -32; j <= 32; j++) {
        const angle = j * .055, t = angle * angle / (width * width)
        const k = .74 * Math.exp(-t * 2.4) + .26 * Math.exp(-t * .33)
        sum += k * Math.max(0, Math.cos(theta + angle))
        weight += k
      }
      data[4 * (x + y*w) + c] = Math.round(sum / weight * 255)
    }
  }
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
  direct(data, builder) {
    super.direct(data, builder)
    if (data.lightNode.light !== this.stage.sun) return
    const { lightDirection: l, lightColor: light, reflectedLight } = data
    const { skin, hair, thin, curl, flow, fresnel } = this.surface
    const n = normalView, v = positionViewDirection
    const nl = dot(n, l), cos = nl.max(0)
    const h = l.add(v).div(l.add(v).length().max(.0001))
    const albedo = diffuseColor.rgb
    const table = texture(this.lut, vec2(nl.mul(.5).add(.5), thin)).level(0).rgb
    const wrap = nl.add(.32).div(1.32).saturate()
    const dermis = mix(table, vec3(wrap), vec3(.32, .18, .12)).sub(cos)
    const blood = vec3(1, .34, .18).mul(fresnel).mul(thin).mul(nl.negate().saturate()).mul(.17)
    const scatter = albedo.mul(dermis.add(blood)).mul(skin).mul(.31831)
    reflectedLight.directDiffuse.addAssign(light.mul(scatter))
    // The pore lobe is physical GGX. Add only its broad, low-amplitude
    // sebum tail, with a warmer roll-off on strongly pigmented skin.
    const soft = dot(n,h).saturate().pow(14).mul(cos).mul(.014).mul(skin)
    const oil = mix(vec3(1,.76,.62), vec3(1,.96,.91), smoothstep(.1,.57,albedo.r)).mul(soft)
    const tilt = dot(n,h)
    const longitudinal = dot(flow,h)
    const lobe = (shift, power) => longitudinal.add(tilt.mul(shift)).pow2().negate().mul(power).exp2()
    const primary = lobe(.105, mix(51, 19, curl)).mul(vec3(.019,.024,.031))
    const pigment = albedo.max(.003).sqrt().mul(vec3(.18,.115,.071))
    const secondary = lobe(-.205, mix(21, 10, curl)).mul(pigment)
    const reflection = primary.add(secondary).mul(cos).mul(curl.mul(-.53).add(1))
    const rim = pigment.mul(fresnel).mul(nl.negate().saturate()).mul(.77)
    reflectedLight.directSpecular.addAssign(light.mul(oil.add(reflection.add(rim).mul(hair))))
  }
}

// A single atlas read supplies slopes, colour and variance. Keep the
// existing hand-painted skin and stubble chart independent of the weave.
const tailoring = wgslFn(`
fn tailoring(id: i32, tag: vec4f, rgb: vec3f, chart: vec3f, sample: vec4f,
             facing: f32, wet: f32, bead: f32, aa: f32) -> mat4x4f {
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
  let edge = (1.-facing)*(1.-facing);
  if (id == 1 || id == 2 || id == 5) {
    let race = id == 5;
    let jeans = id == 2;
    let wear = select(0.,tag.y,jeans);
    let thread = grain * select(.32,.44,jeans);
    let tint = select(vec3f(1.),vec3f(.94,1.,1.09),jeans);
    base *= (1. + thread*tint + wear*vec3f(.17,.145,.12)) * (1.-wet*.245);
    rough = select(.85,.76,race) - .105*wet + .047*glint;
    spec = .32 + .16*wet;
    relief = select(.26,.205,race);
    velvet = select(select(.36,.245,jeans),.33,race) * (.2+.8*edge) * (1.-.55*wet);
    occlusion = 1. + min(0.,grain)*.13;
  } else if (id == 4) {
    let crease = max(0.,-grain);
    relief = .38;
    rough = .46 - .109*wet - .056*edge + .115*glint + .18*crease;
    spec = .78;
    base *= (1. + grain*.29) * (1.-wet*.14);
    occlusion = 1.-crease*.35;
  } else if (id == 3) {
    let melanin = 1.-smoothstep(.085,.51,rgb.r);
    base *= chart * mix(vec3f(1.055,1.02,1.005),vec3f(1.18,1.095,1.05),melanin);
    relief = .19;
    rough = .418 + .086*glint + .026*melanin;
    spec = .53 - .11*melanin;
  } else if (id == 7) {
    let curl = tag.y;
    base *= chart * (1.13 + .46*grain + .22*tag.w);
    relief = .37 + .15*curl;
    rough = .615 + .118*curl + glint*(.065+.18*curl) - .09*wet;
    spec = .265;
    occlusion = .79 + .21*tag.w;
  } else if (id == 8) {
    let iris = tag.y > .5 && tag.y < .9;
    base *= select(1.12,1.34,iris) * (1.-.32*tag.w);
    spec = .86;
    rough = .135;
    occlusion = 1.-.23*tag.w;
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
  return mat4x4f(vec4f(base,clamp(rough + aa*.18,.128,.97)),
    vec4f(slope*relief,metal,spec), vec4f(velvet,occlusion,coat,max(.112,polish)+aa*.23),
    vec4f(vec3f(0.),0.));
}`)

// Preserve hue above the shoulder. The asymptote is 1.088 in scene-linear
// units, including direct specular, sky, lamp and local probe returns.
function shoulder(rgb) {
  const peak = rgb.r.max(rgb.g).max(rgb.b).max(.76)
  const excess = peak.sub(.76)
  return rgb.mul(excess.mul(.328).div(excess.add(.328)).add(.76).div(peak))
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

function finish(stage, map, lut, material, family, atlas) {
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
  if (portrait) {
    const strand = uv().mul(vec2(2.7, 18))
    const curl = strand.y.mul(47).add(strand.x.mul(58)).sin().mul(.008).mul(tag.y)
    st = mix(st, strand.add(vec2(curl, 0)), hair)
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
  const grain = street ? vec4(.502,.502,.5,.5) : texture(map, st).depth(layer.toInt())
  const chart = portrait ? texture(atlas, uv().mul(vec2(4,1))).rgb : vec3(1)
  const aa = smoothstep(.012,.39,fwidth(n).length())
  const layers = tailoring(id, tag, base, chart, grain, face, wetness, bead, aa).toVar()
  const pigment = layers[0], micro = layers[1], surface = layers[2]
  const frame = weaveFrame(n,dFdx(positionView),dFdy(positionView),dFdx(st),dFdy(st)).toVar()
  const tilt = frame[0].mul(micro.x).add(frame[1].mul(micro.y))
  const perturbed = street ? n : n.add(tilt).normalize()
  const choose = (value, previous) => cabin ? active.select(value, previous) : value
  const oldOutput = material.outputNode
  material.vertexColors = false
  let dye = pigment.rgb.mul(tag.z)
  if (family === 'VertexCloth') {
    dye = dye.add(topstitch(p,id).mul(vec3(.103,.133,.119)))
  }
  material.colorNode = choose(dye, material.colorNode)
  material.roughnessNode = choose(pigment.a, material.roughnessNode)
  material.metalnessNode = choose(micro.z, material.metalnessNode)
  material.normalNode = choose(perturbed, material.normalNode)
  material.aoNode = choose(surface.y, material.aoNode)
  material.specularIntensityNode = choose(micro.w, float(1))
  if (local || cabin || !hard) {
    material.sheenNode = pigment.rgb.max(.001).sqrt().mul(surface.x)
    material.sheenRoughnessNode = float(.69)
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
  if (local) {
    if (street) material.maskNode = coverage(true)
    const curl = tag.y.mul(hair)
    const flow = frame[1].div(frame[1].length().max(.0001))
    material.setupLightingModel = () => new PortraitLight(stage, lut, {
      skin, hair, thin: tag.y, curl, flow, fresnel: rim,
    })
    const bent = stage.skylight.at(positionWorld).gb.sub(128/255)
    const window = vec3(bent.x, .19, bent.y).normalize()
    const opening = dot(normalWorld,window).mul(.78).add(.38).saturate()
    const bounce = pigment.rgb.mul(ambient).mul(vec3(1.38,1.16,.94)).mul(skin)
      .mul(opening.mul(.93).add(.38)).mul(tag.z).mul(tag.y.mul(.08).add(1))
    const soft = smoothstep(-.05,.41,ray.y).mul(rim.mul(.56).add(.44))
    const ridge = dot(ray,window).saturate().pow(5)
    const highlight = ambient.mul(vec3(.056,.041,.032)).mul(soft.add(ridge)).mul(skin)
    // Under an awning the bent sky direction replaces the sun as a broad
    // strip light. Keep the longitudinal highlight locked to the groom.
    const source = cameraViewMatrix.mul(vec4(window,0)).xyz.add(positionViewDirection)
    const bentFlow = dot(flow,source).add(dot(n,source).mul(.12))
    const strip = bentFlow.pow2().mul(-3.7).exp2().mul(opening).mul(.095)
    const halo = ambient.mul(vec3(1.23,.93,.74)).mul(hair).mul(up).mul(rim.mul(.139).add(.025).add(strip))
      .mul(curl.mul(-.34).add(1)).mul(grain.b.mul(1.16).add(.42))
    fill = fill.add(bounce).add(highlight).add(halo)
    if (portrait) {
      // Preserve the modelled glint and the depth ordering of the iris.
      // Moving eyelid geometry occludes the cornea and its reflection.
      const glint = smoothstep(.8,.96,tag.y)
      const schlick = face.oneMinus().pow(5).mul(.974).add(.026)
      const point = dot(ray,stage.optics.sunDir).saturate().pow(680).mul(aa.oneMinus())
      const tear = ambient.mul(schlick.mul(soft).mul(.62).add(glint.mul(2.25)))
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
  // The RIVE batch already applies its luminance shoulder after WetStreet.
  material.outputNode = cabin ? active.select(shaded, oldOutput) : vec4(shoulder(shaded.rgb), shaded.a)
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

export function characterCraft(stage, net) {
  const map = samples(), lut = diffusionTable(), library = new Map()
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
        finish(stage, map, lut, m, family, material.map)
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
      finish(stage, map, lut, material, 'inside')
    },
    contacts: capsuleShadows(stage,net),
  }
}
