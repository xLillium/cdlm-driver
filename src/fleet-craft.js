import * as T from 'three/webgpu'
import { interleaveAttributes } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  Fn, If, attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, dFdx, dFdy, dot, float, fwidth, materialReference,
  mix, modelWorldMatrix, negateOnBackSide, normalViewGeometry, positionGeometry, positionLocal,
  positionWorld, reflect, smoothstep, texture, vec2, vec3, vec4,
} from 'three/tsl'
import { reflectedStreet } from './artisan.js'

// The GLBs use solid sRGB swatches, including separate (raised) ink and blue
// end strips. Resolve these before instance tint, interpolation or lighting.
const PAINT = 1, GLASS = 2, TYRE = 3, ALLOY = 4, GRILLE = 5, HEAD = 6, TAIL = 7
const PLATE = 8, BAR = 9, BOX = 10, POLYMER = 11, BEZEL = 12, AMBER = 13, DISC = 14
const finishes = new Map([
  [0x26373e, GLASS], [0x181b20, TYRE], [0xa8a9ae, ALLOY], [0xc7d0d6, ALLOY],
  [0x080d11, GRILLE], [0xb9c6c2, HEAD], [0x9a1016, TAIL], [0x9e0610, TAIL],
  [0xf1ebdd, PLATE], [0xe2b536, PLATE], // the original city car has a yellow rear plate
  [0x687078, BAR], [0xb5b7b1, BAR], [0x848887, BAR], [0x848c91, BAR],
  [0xadb3b6, BOX], [0x161a20, BOX],
  [0xb4c9ca, BEZEL], [0xfa973a, AMBER],
])

// Work in the parked frame (nose -Z). The circulating cars retain Blender's
// -X skinning frame. No changes to the shared source or the shadow casters.
export function bakeFleet(geo, spec, moving = false) {
  const { position, color, coachColor, coachFinish, lampColor } = geo.attributes
  const rgb = moving ? coachColor : color
  const part = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  const dye = new T.Color()
  const plates = [new T.Box3(), new T.Box3()]
  const p = new T.Vector3()
  const read = i => {
    p.fromBufferAttribute(position, i)
    if (moving) p.set(-p.z, p.y, p.x)
  }
  const axle = spec ? spec.wheelbase / 2 : 0
  // Rear hubs are at the same height as the steering pivots on all four rigs.
  const radius = spec ? spec.radius : 0
  for (let i = 0; i < position.count; i++) {
    read(i)
    const hex = rgb && dye.fromBufferAttribute(rgb, i).getHex()
    let role = !rgb || coachFinish?.getZ(i) ? PAINT : finishes.get(hex) ?? POLYMER
    if (moving && lampColor.getX(i) > 0) role = coachFinish.getW(i) ? TAIL : HEAD
    if (role === TYRE && (p.y > radius * 2.01 || Math.abs(Math.abs(p.z) - axle) > radius + .01)) role = POLYMER
    // The wheel backing discs share a swatch with the seals and centre
    // caps. Their only vertices are the two outer rings of each cylinder.
    if (hex === 0x161c23 && Math.abs(p.x) > .6 && p.y < radius * 1.8) {
      const r = Math.hypot(Math.abs(p.z) - axle, p.y - radius)
      if (r > radius * .55 && r < radius * .73) role = DISC
    }
    if (role === PLATE) {
      // The van's reverse lamps also use the white plate swatch.
      if (Math.abs(p.x) < .25) plates[+(p.z > 0)].expandByPoint(p)
      else role = HEAD
    }
    part.setXYZW(i, role, axle, radius, spec?.id === 'van' ? 1 : 0)
  }
  geo.setAttribute('fleetPart', part)
  if (!rgb || !spec) return geo

  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
  const remove = new Uint8Array(position.count)
  for (let i = 0; i < position.count; i++) {
    read(i)
    const { min, max } = plates[+(p.z > 0)]
    if (part.getX(i) === PLATE) {
      const x = (p.x - min.x) / (max.x - min.x)
      uv.setXY(i, p.z > 0 ? x : 1 - x, (p.y - min.y) / (max.y - min.y))
    } else if (p.y >= min.y - .002 && p.y <= max.y + .002 && Math.abs(p.x) <= max.x + .002 &&
               Math.abs(p.z - (p.z > 0 ? max.z : min.z)) < .008) {
      const hex = dye.fromBufferAttribute(rgb, i).getHex()
      if (hex === 0x080d11 || hex === 0x102f5c) remove[i] = 1
    }
  }
  // Delete complete ink triangles only. Do not cut holes in a grille that
  // happens to share a vertex with the plate's bounding box.
  const indices = geo.index.array
  let k = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    if (remove[a] && remove[b] && remove[c]) continue
    indices[k++] = a
    indices[k++] = b
    indices[k++] = c
  }
  geo.setIndex(new T.BufferAttribute(indices.subarray(0, k), 1))
  geo.setAttribute('plateUV', uv)
  return packFinish(geo, moving)
}

// Use the original classification: spatial clustering displaces the
// cylinder rings enough to confuse a disc with its neighbouring hub cap.
export function fleetLOD(src, far, representatives) {
  for (const name of ['fleetPart', 'plateUV']) {
    const from = src.getAttribute(name)
    if (!from) continue
    const to = new T.BufferAttribute(new Float32Array(representatives.length * from.itemSize), from.itemSize)
    // copyAt assumes tightly packed source data. Trim is interleaved.
    representatives.forEach((i,k) => {
      for (let j = 0; j < from.itemSize; j++) to.setComponent(k, j, from.getComponent(i, j))
    })
    far.setAttribute(name, to)
  }
  return far.hasAttribute('plateUV') ? packFinish(far, false) : far
}

function packFinish(geo, moving) {
  // Keep the five-bone rig and instanced LODs below WebGPU's portable
  // eight vertex-buffer limit. All finish data is immutable and float32.
  const names = moving ? ['coachColor','lampColor','coachFinish','fixedBody','fleetPart','plateUV']
    : ['color','fleetPart','plateUV']
  const packed = interleaveAttributes(names.map(name => geo.getAttribute(name)))
  names.forEach((name, i) => geo.setAttribute(name, packed[i]))
  return geo
}

// Mip-filter the entire embossing together. Individual bars or an unfiltered
// procedural font turn back into a picket fence at driving distances.
function registrations() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 16 * 128
  const ctx = canvas.getContext('2d')
  const codes = ['FV-372-LR','DY-851-BC','GH-609-XT','BK-294-NV','EP-704-SL','CX-568-FR','GR-251-MJ','FD-920-LH',
    'DT-617-RS','AV-492-TK','GN-708-VX','DB-143-CL','FA-486-MP','EW-317-HB','CG-815-XA','FS-230-QD']
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const code of codes) {
    ctx.fillStyle = '#eceadf'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#003399'
    ctx.fillRect(0, 0, 49, 128)
    ctx.fillRect(463, 0, 49, 128)
    ctx.fillStyle = '#efc34d'
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      ctx.fillRect(23 + Math.cos(a) * 13, 42 + Math.sin(a) * 13, 3, 3)
    }
    ctx.font = 'bold 29px Arial'
    ctx.fillStyle = '#faf9ed'
    ctx.fillText('F', 25, 85)
    ctx.fillText('37', 487, 85, 38)
    ctx.fillStyle = '#5ac3c4'
    ctx.fillRect(474, 35, 26, 15)
    ctx.fillStyle = '#f6d697'
    ctx.fillRect(474, 50, 26, 4)
    ctx.font = 'bold 78px Arial'
    ctx.fillStyle = '#fffef9'
    ctx.fillText(code, 257, 69, 374)
    ctx.fillStyle = '#121820'
    ctx.fillText(code, 256, 67, 374)
    ctx.translate(0, 128)
  }
  const map = new T.CanvasTexture(canvas)
  map.name = 'Touraine · SIV'
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A single body frame for view parallax, paint grain and deposited water.
// Parked matrices are compacted each time the visible cells change. Store the
// heading and stable seed alongside the colour, never derive them from draw ID.
function frame(moving) {
  const local = positionGeometry
  const pose = attribute('fleetPose', 'vec3')
  const p = moving ? vec3(local.z.negate(), local.y, local.x) : local
  const seed = moving ? materialReference('userData.fleetSeed', 'float') : pose.z
  const across = moving ? modelWorldMatrix[2].xyz.negate() : vec3(pose.x, 0, pose.y.negate())
  const along = moving ? modelWorldMatrix[0].xyz : vec3(pose.y, 0, pose.x)
  const up = moving ? modelWorldMatrix[1].xyz : vec3(0, 1, 0)
  const toWorld = v => across.mul(v.x).add(up.mul(v.y)).add(along.mul(v.z))
  const eye = cameraPosition.sub(positionWorld)
  const view = eye.normalize()
  const localView = vec3(dot(view, across), dot(view, up), dot(view, along))
  return { p, seed, toWorld, view, localView, range: eye.length() }
}

// Intersect the inward continuation of the eye ray with two seat rows.
// The silhouette moves behind the glass, which remains a single opaque draw.
function cabin({ p, localView: v }, van) {
  const end = smoothstep(.39,.8,v.z.abs())
  const row = mix(.13,.96,smoothstep(.32,.68,p.z))
  const distance = p.z.sub(row).abs().div(v.z.abs().max(.3)).min(1.3)
  const q = p.sub(v.mul(mix(.34,distance,end)))
  const belt = q.y.sub(van.mul(.24))
  const front = q.x.abs().sub(.353)
  const side = q.z.sub(.13).abs().min(q.z.sub(.96).abs())
  const horizontal = mix(side,front,end)
  const seat = vec2(horizontal, belt.sub(1.078)).div(vec2(.142,.116))
  const head = smoothstep(.61,1.22,seat.pow2().length()).oneMinus()
  const back = smoothstep(.89,1.045,belt.add(horizontal.pow2().mul(1.45))).oneMinus()
  const pillar = smoothstep(.034,.078,q.z.sub(.381).abs()).oneMinus().mul(end.oneMinus())
  const light = smoothstep(.77,1.21,belt).mul(.74).add(.26)
  const cargo = van.mul(smoothstep(.53,1.1,p.z))
  const shadow = head.max(back).max(pillar).mul(-.64).add(1)
  return light.mul(mix(shadow,.38,cargo))
}

// One sample of the same low-pass filtered droplet slopes as the RIVE.
// Project along a slight diagonal to give steep windscreens a finite footprint.
function beads(stage, body, exposure) {
  const field = stage.paintRain?.data
  if (!field) return vec3(0)
  const { p, seed } = body
  const st = p.xz.add(p.y.mul(vec2(.24,.43))).div(field.spacing).add(seed)
  return Fn(() => {
    const dx = dFdx(st).toVar(), dy = dFdy(st).toVar()
    const slope = vec3(0).toVar()
    If(exposure.greaterThan(.001), () => {
      const sample = texture(field.caps, st).grad(dx, dy)
      const tilt = sample.rg.mul(255 / 127).sub(128 / 127)
      slope.assign(vec3(tilt.x, 0, tilt.y).mul(exposure))
    })
    return slope
  })()
}

// Local gradient of metallic inclusions. Resolve only when the projected
// footprint is smaller than the grain and fade before it can sparkle in motion.
function grain({ p, seed, range }, facing, paint) {
  const st = p.add(p.yzx.mul(.61)).mul(245).add(seed)
  const filter = smoothstep(.34, 1.38, fwidth(st).length()).oneMinus()
  const weight = filter.mul(smoothstep(2.2, 8, range).oneMinus()).mul(facing).mul(paint)
  const cell = st.floor().mul(vec3(.1031,.11369,.13787)).fract()
  const h = cell.add(dot(cell, cell.yzx.add(19.19)))
  return h.xxy.add(h.yzz).mul(h.zyx).fract().sub(.5).mul(weight)
}

function wrap(stage, body, n, facing, visibility, finish, glass, wet) {
  const ray = reflect(body.view.negate(), n)
  const { sunDir, night } = stage.optics
  const edge = facing.oneMinus()
  const fresnel = edge.pow(5).mul(.96).add(.04)
  const high = ray.y.add(dot(sunDir.xz, ray.xz).mul(.09))
  const card = smoothstep(.22,.40,high).mul(smoothstep(.52,.72,high).oneMinus())
  const street = reflectedStreet(stage, ray, n)
  // Keep the parallax-corrected shop fronts in the glass. Above the
  // surveyed skyline use the same filtered return as the clearcoat.
  const line = stage.skylight.openness.oneMinus().mul(.48).sub(.09)
  const open = smoothstep(line.sub(.165),line.add(.14),ray.y)
  const vault = stage.skyIBL.specular(ray,glass.mul(-.06).add(.155))
  const sky = mix(street,vault,open)
  const horizon = vault.mul(card).mul(edge.pow2().mul(.24).add(.044))
  const lamps = stage.lamps
  const glint = dot(ray, lamps.sample.xyz).saturate().pow(14).mul(lamps.sample.w)
  const reflected = sky.mul(fresnel.mul(.49).add(.013).mul(glass.mul(edge.mul(.91).sub(.21)).add(1)))
    .add(horizon).mul(night.mul(-.47).add(1)).add(lamps.color.mul(glint).mul(.38))
  return reflected.mul(finish).mul(visibility).mul(wet.mul(.34).add(1))
}

function plateFace(map, seed) {
  const uv = attribute('plateUV', 'vec2')
  const row = seed.mul(16).floor().min(15)
  const coord = vec2(uv.x, row.add(uv.y.mul(.79)).add(.105).div(16))
  return texture(map, coord).rgb
}

const templates = new WeakMap()

// Compress reflected energy before Three applies fog or writes the MRT.
// The only exception to the 1.08 peak is the existing live lamp emission,
// which must still be attenuated by the same mist as the rest of the car.
class FleetMaterial extends T.MeshPhysicalNodeMaterial {
  setupLighting(builder) {
    return this.finishLight(super.setupLighting(builder))
  }
}

// Per-stage nodes share cloud, water, street and SIV textures across all
// parked batches and pooled traffic. Lamp intensity and paint remain per car.
export function fleetMaterial(stage, mode, paintColor, lamps) {
  let cache = templates.get(stage)
  if (!cache) {
    cache = { plates: registrations(), users: 0 }
    templates.set(stage, cache)
  }
  const m = new FleetMaterial({ side: T.DoubleSide })
  m.name = 'Touraine · ' + mode
  m.userData.fleetSeed = 0
  cache[mode] ??= finishNodes(stage, mode, cache.plates, paintColor, lamps)
  cache.users++
  const release = () => {
    m.removeEventListener('dispose', release)
    if (--cache.users === 0) {
      cache.plates.dispose()
      templates.delete(stage)
    }
  }
  m.addEventListener('dispose', release)
  return Object.assign(m, cache[mode])
}

function finishNodes(stage, mode, plates, paintColor, lamps) {
  const moving = mode === 'traffic', panels = mode === 'paint', racks = mode === 'rack'
  const body = frame(moving)
  const { p, seed, range, view, toWorld } = body
  const { wetness: wet, rain } = stage.optics
  const part = attribute('fleetPart', 'vec4')
  const van = part.w
  const is = id => part.x.sub(id).abs().lessThan(.5).select(1, 0)
  const paint = is(PAINT), glass = is(GLASS), alloy = is(ALLOY), tyre = is(TYRE)
  const bar = is(BAR), box = is(BOX), grille = is(GRILLE), plate = is(PLATE), disc = is(DISC)
  const head = is(HEAD), tail = is(TAIL), bezel = is(BEZEL), amber = is(AMBER)
  const lens = head.add(tail).add(bezel).add(amber)
  const original = negateOnBackSide(normalViewGeometry)
  const world = cameraWorldMatrix.mul(vec4(original,0)).xyz
  const facing = dot(world, view).saturate()
  const hub = vec2(p.z.abs().sub(part.y), p.y.sub(part.z))
  const radial = hub.length()
  const wheel = smoothstep(.23,.36,radial).oneMinus()
  const pixels = fwidth(hub).length()
  const resolved = smoothstep(.003,.018,pixels).oneMinus()
  // Four recessed lug seats on the hub face. Fold the two axes instead of
  // differentiating an angle across the seam of a spinning wheel.
  const lug = hub.abs().sub(.029).length()
  const socket = smoothstep(.008,.012,lug).oneMinus().mul(resolved).mul(alloy)
  const nut = smoothstep(.004,.006,lug).oneMinus().mul(socket)
  const recess = socket.sub(nut.mul(.78))
  const arch = smoothstep(.025,.19,radial.sub(part.z).abs()).oneMinus()
    .mul(smoothstep(.5,.71,p.x.abs()))
  // Contact follows the post-skin height, tooling follows the spinning hub.
  const low = smoothstep(.025,.47,moving ? positionLocal.y : p.y).oneMinus()
  const well = arch.mul(.35).add(low.mul(.64)).add(grille.mul(.31))
  const visibility = racks ? float(1) : well.clamp(0,.84).oneMinus()
  const passenger = van.oneMinus()
  // The stable registration seed survives pool reuse and both parked LODs.
  // Faded shoulders and a recent wash are independent of one another.
  const age = smoothstep(.29,.92,seed)
  const patina = age.mul(smoothstep(.51,1.31,p.y).mul(.47).add(.53)).mul(wet.mul(-.69).add(1))
  const clear = paint.mul(seed.mul(.062).add(.914).sub(van.mul(.19)).sub(patina.mul(.085)))
  const enamel = mix(clear,1,wet.mul(.75)).mul(paint)
  const coat = enamel.add(glass).add(lens).add(box.mul(.55)).add(alloy.mul(.18)).add(plate.mul(.24))
  const exposure = wet.mul(.7).add(rain.mul(.3)).mul(smoothstep(4,17,range).oneMinus())
    .mul(smoothstep(.04,.77,world.y)).mul(paint.add(glass.mul(.72)))
  const drops = racks ? vec3(0) : beads(stage, body, exposure)
  const flakes = panels || moving ? grain(body, facing, paint.mul(passenger)) : vec3(0)
  const tilt = delta => {
    const d = cameraViewMatrix.mul(vec4(toWorld(delta),0)).xyz
    return original.add(d.sub(original.mul(dot(original,d)))).normalize()
  }
  const normal = tilt(flakes.mul(.072).add(drops.mul(.32)))
  const top = tilt(drops.mul(.95))
  const n = cameraWorldMatrix.mul(vec4(top,0)).xyz
  const spread = fwidth(top).length().mul(.33).min(.18)
  const floor = facing.mul(-.065).add(.112).max(.056)
  const aa = floor.add(spread)
  const paintRough = seed.mul(.042).add(.207).add(van.mul(.112)).add(patina.mul(.038)).sub(wet.mul(.056))
  const coatRough = seed.mul(.03).add(.072).add(van.mul(.057)).add(patina.mul(.032)).sub(wet.mul(.034))
  // In both body frames the nose is -Z. Oxide clings to the lug wells
  // even after rain rinses most of the fine powder off the turned faces.
  const brake = racks || panels ? float(0) : alloy.mul(wheel).mul(smoothstep(.52,.67,p.x.abs()))
    .mul(p.z.lessThan(0).select(.215,.096)).mul(seed.mul(.58).add(.72))
    .mul(wet.mul(-.68).add(1).add(recess.mul(.37)))
  let color = panels ? vec3(1) : moving ? paintColor : attribute('color','vec3')
  let metal = paint.mul(passenger.mul(.32).add(.125))
  let rough = paintRough
  let clearRough = coatRough
  if (!panels) {
    // Radial tooling varies the width of the lobe around the actual axle.
    // Fade tool marks and lens ribs before they become narrower than a pixel.
    const tool = radial.mul(480)
    const rings = tool.sin().mul(smoothstep(.75,3.1,fwidth(tool)).oneMinus())
    const spokes = hub.x.mul(hub.y).div(radial.pow2().max(.0001))
    const spin = rings.mul(.019).add(spokes.mul(.048))
    const rib = p.x.add(p.y.mul(.31)).mul(312)
    const facets = rib.cos().mul(smoothstep(.6,3,fwidth(rib)).oneMinus())
    const reflector = facets.mul(.15).add(facing.oneMinus().mul(.24)).add(.83)
    const r = radial.div(part.z.max(.1))
    const wall = smoothstep(.64,.86,r)
    const bead = r.sub(.774).abs().min(r.sub(.899).abs())
    const relief = smoothstep(.003,.013,bead).oneMinus().mul(resolved)
    const rubber = vec3(.011,.013,.016).mul(wall.mul(.53).add(.69)).mul(wet.mul(-.39).add(1))
      .mul(relief.mul(.57).add(1))
    const swept = smoothstep(.066,.081,radial).mul(smoothstep(.43,.5,r).oneMinus())
    const steel = vec3(.155,.153,.149).mul(swept.mul(.79).add(.21)).mul(rings.mul(.13).add(1))
    color = mix(color, steel, disc)
    color = color.mul(recess.mul(-.93).add(1)).mul(vec3(.86,.95,1).mul(brake).oneMinus())
    color = mix(color, rubber, tyre)
    color = mix(color, vec3(.026,.046,.054).mul(cabin(body, van)), glass)
    color = mix(color, vec3(.58,.68,.73).mul(reflector), head)
    color = mix(color, vec3(.385,.0035,.006).mul(reflector), tail)
    color = mix(color, vec3(.18,.235,.255).mul(reflector), bezel)
    color = mix(color, vec3(.71,.176,.009).mul(reflector), amber)
    const front = smoothstep(1.72,1.81,p.z.negate()).mul(smoothstep(.45,.57,p.x.abs()).oneMinus())
    const slat = p.y.mul(264)
    const detail = smoothstep(.8,3.1,fwidth(slat)).oneMinus()
    const lip = slat.cos().mul(.5).add(.5).pow2().mul(detail)
    color = mix(color, vec3(.006,.009,.012).mul(lip.mul(3.3).add(1)), front.mul(grille))
    color = mix(color, vec3(.035,.047,.061), box)
    if (!racks) color = mix(color, plateFace(plates, seed), plate)
    metal = metal.add(glass.mul(.055)).add(alloy.mul(.92)).add(bar.mul(.82))
      .add(head.mul(.71)).add(tail.mul(.18)).add(plate.mul(.18)).add(bezel.mul(.77)).add(amber.mul(.21))
      .add(disc.mul(.78)).sub(recess.mul(.54))
    rough = mix(.615, paintRough, paint)
    rough = mix(rough, wet.mul(-.48).add(.91), tyre)
    rough = mix(rough, wet.mul(-.011).add(.06), glass)
    rough = mix(rough, spin.add(.239).add(brake.mul(.41)), alloy)
    rough = mix(rough, .54, recess)
    rough = mix(rough, swept.mul(-.17).add(.55), disc)
    rough = mix(rough, .34, bar)
    rough = mix(rough, .22, box)
    rough = mix(rough, .43, front.mul(grille).mul(lip))
    rough = mix(rough, facets.mul(.014).add(.078), lens)
    rough = mix(rough, .32, plate)
    clearRough = mix(.205, coatRough, paint)
    clearRough = mix(clearRough, wet.mul(-.012).add(.063), glass.add(lens))
  }
  // A low chalk line broadens into the wheel spray behind each axle.
  // Restrict unpainted deposits to trim at the bumper ends.
  const washed = seed.mul(7.43).fract()
  const wake = arch.mul(smoothstep(-.19,.21,p.z.sub(p.z.sign().mul(part.y))))
  const band = p.y.sub(wake.mul(.16)).add(p.z.mul(8).add(seed.mul(17)).sin().mul(.021))
  const bumper = is(POLYMER).mul(smoothstep(.22,.44,p.z.abs().sub(part.y)))
  const dust = racks ? float(0) : smoothstep(.13,.41,band).oneMinus().mul(paint.add(bumper))
    .mul(washed.mul(.65).add(.28)).mul(wet.oneMinus())
  rough = rough.add(dust.mul(.096))
  clearRough = clearRough.add(dust.mul(.057))
  color = color.mul(wet.mul(paint).mul(-.112).add(1)).mul(dust.mul(-.12).add(1))
  const gloss = enamel.add(glass).add(lens.mul(.59)).add(alloy.mul(.62)).add(bar.mul(.27)).add(box.mul(.43))
  const fill = Fn(() => wrap(stage, body, n, facing, visibility, gloss, glass, wet))()
  const chalk = stage.skylight.sky.mul(vec3(.064,.046,.026)).mul(dust)
  // The ground-facing half of a turned rim still sees a broad, cool return
  // from the street. Break up flat spoke faces with the hub's radial slope.
  const turned = mix(.085, hub.y.div(radial.max(.012)).mul(.095).add(.205), wheel)
  const metalFill = turned.mul(alloy).mul(recess.mul(-.95).add(1)).mul(brake.oneMinus()).add(disc.mul(.034))
  const silver = stage.skylight.sky.mul(metalFill).mul(visibility)
  // The night camera opens up for the masonry. Compensate only the
  // exposed roof and glazing in the sky return, leaving the incident
  // beam, lamp glints and reflected shop fronts at their metered level.
  const canopy = paint.mul(smoothstep(.22,.85,world.y)).max(glass)
  const skyGain = mix(vec3(1),vec3(.62,.54,.48),canopy.mul(stage.optics.night))
  const bounded = Fn(([radiance]) => {
    const rgb = radiance.max(0).mul(visibility.mul(.31).add(.69))
    const knee = stage.optics.night.mul(-.34).add(.72)
    const span = stage.optics.night.mul(-.14).add(.36)
    const peak = rgb.r.max(rgb.g).max(rgb.b).max(knee)
    const excess = peak.sub(knee)
    const limit = excess.mul(span).div(excess.add(span)).add(knee)
    const light = rgb.mul(limit.div(peak))
    return moving ? light.add(lamps) : light
  })
  return {
    rollingSurface: moving ? alloy.add(tyre).add(disc).greaterThan(.5) : null,
    envNode: stage.skyIBL.environment.mul(skyGain),
    colorNode: color, metalnessNode: metal, roughnessNode: rough.max(aa),
    clearcoatNode: coat, clearcoatRoughnessNode: clearRough.max(aa),
    normalNode: normal, clearcoatNormalNode: top, aoNode: visibility,
    retroreflectivityNode: panels || racks ? null : plate.mul(stage.optics.night).mul(.42),
    emissiveNode: fill.add(chalk).add(silver), finishLight: bounded,
  }
}

// Four footprints and a broad displaced occlusion lobe in one instanced
// draw. The footprint dimensions are in metres, independent of body length.
export function fleetContact(stage) {
  // Darken the ground normally, but only attenuate its signed wet return.
  // Adding the pad opacity to alpha would cut the film off under the car.
  const m = new T.MeshBasicNodeMaterial({ color: 0x050609, transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const dims = attribute('footprint', 'vec4')
  const pose = attribute('fleetPose', 'vec3')
  const p = positionGeometry.xz.mul(dims.xy).mul(vec2(1.454,1.244))
  const sun = stage.optics.sunDir.xz
  const side = vec2(pose.x, pose.y.negate())
  const along = vec2(pose.y, pose.x)
  const offset = vec2(dot(side,sun),dot(along,sun)).mul(.095)
  const wheel = p.abs().sub(dims.zw).div(vec2(.139,.19))
  const patch = dot(wheel,wheel).mul(-.92).exp()
  const q = p.add(offset).div(dims.xy.mul(vec2(.53,.493)))
  const shape = q.pow2().pow2()
  const belly = shape.x.add(shape.y).mul(-.78).exp()
  const edge = smoothstep(.405,.498,positionGeometry.xz.abs()).oneMinus()
  m.opacityNode = belly.mul(.73).add(patch.mul(.67)).min(.958).mul(edge.x).mul(edge.y)
  return m
}
