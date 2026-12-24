import * as THREE from 'three'
import { Fn, lightPosition, positionWorld, vec3, dot } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js'
import { separateRiveWheel, cockpitRig, mountMirrors } from './vehicle_driver.js'
import { clioControls } from './clio_controls.js'
import { doorRig } from './vehicle_doors.js'
import { instruments } from './vehicle_instruments.js'
import { separateClioWipers, separateWipers, wetWindscreen } from './vehicle_glass.js'
import { parkedVehicles } from './vehicle_parking.js'
import { cabinBatches, dressSwitches } from './vehicle_cabin.js'
import { batchRive, dressClio } from './vehicle_finish.js'
import { dressRive } from './rive-craft.js'
import { tyreContact } from './vehicle_contact.js'
import { CARS, DEFAULT_CAR } from './driving.js'
import { kerbContact } from './kerb-contact.js'
import { loadGlb } from './asset-url.js'
import { BEAM, dippedBeam } from './passing-lights.js'

const V = THREE.Vector3
const { clamp } = THREE.MathUtils
const TAU = Math.PI * 2
const KEYS = ['FL', 'FR', 'RL', 'RR']
const REST = [0, 0, 0, 0]

// Camera, cockpit and lamp mounts use the game-local, forward -Z frame.
// Each car's source file stays in the RIVE convention, forward -X.
export const vehicleSpecs = {
  rive: {
    id: 'rive', name: 'RIVE 37 GT', wheelbase: 2.613, width: 1.972, length: 4.472,
    shift: .0155, wheel: [-.348, .759, -.0575], radius: .159, tilt: .37,
    seat: [-.337, .468, .178], cockpit: [-.343, 1.038, .301], hood: [0, .978, -.894],
    sides: [.961, .857, -.311, .158, .081], rear: [.004, 1.109, -.24, .219, .061],
    header: [0, 1.215, -.082], lamps: [.697, .531, -2.163], tails: [.705, .552, 2.144], ride: .465,
  },
  hatch: {
    id: 'hatch', name: 'SILEX R2', wheelbase: 2.5, width: 1.89, length: 4.17,
    shift: 0, wheel: [-.358, .873, -.149], radius: .167, tilt: .323,
    seat: [-.358, .582, .154], cockpit: [-.358, 1.173, .317], hood: [0, 1.192, -.881],
    sides: [1.003, 1.03, -.396, .174, .092], rear: [0, 1.298, -.367, .242, .068],
    header: [0, 1.397, -.227], lamps: [.623, .654, -2.04], tails: [.681, .856, 1.954], ride: .525,
  },
  super: {
    id: 'super', name: 'SILLAGE V10', wheelbase: 2.75, width: 2.04, length: 4.685,
    shift: 0, wheel: [-.352, .721, -.091], radius: .149, tilt: .35,
    seat: [-.352, .425, .148], cockpit: [-.351, .998, .276], hood: [0, .914, -1.032],
    sides: [1.055, .884, -.302, .182, .073], rear: [.003, 1.067, -.327, .22, .056],
    header: [0, 1.165, -.174], lamps: [.64, .48, -2.298], tails: [.706, .719, 2.204], ride: .418,
  },
}
// Only these cars have a finished player interior. The Chipie's reduced
// model retains its cabin and is not one of the eight-batch traffic proxies.
export const playerSpecs = {
  rive: vehicleSpecs.rive,
  clio: {
    id: 'clio', name: 'Clio I Chipie', wheelbase: 2.472, width: 1.616, length: 3.709,
    shift: 0, wheel: [-.335, .845, -.185], radius: .175, tilt: .36,
    seat: [-.335, .505, .135], cockpit: [-.335, 1.115, .265], hood: [0, 1.045, -.780],
    sides: [.868, .935, -.460, .145, .088], rear: [0, 1.215, -.350, .205, .058],
    header: [0, 1.320, -.220], lamps: [.58958, .64165, -1.89650], tails: [.73795, .71044, 1.61544], ride: .485,
  },
}
const specs = { ...vehicleSpecs, ...playerSpecs }
// Centroids of the paired lamp lenses in the driving frame. Exclude the
// third stop light and fog lamps. Keep the rigs checked against each GLB.
export const trafficSpecs = {
  traffic: {
    id: 'traffic', name: 'Quai', wheelbase: 2.528, width: 1.748, length: 4.017,
    lamps: [.6569, .611, -1.9712], tails: [.6452, .8485, 1.9181],
    shift: 0, ride: .519, cockpit: [-.345, 1.17, .276], hood: [0, 1.16, -.934],
  },
  van: {
    id: 'van', name: 'Atelier', wheelbase: 2.818, width: 1.866, length: 4.544,
    lamps: [.6623, .7722, -2.2245], tails: [.7737, .85, 2.2021],
    shift: 0, ride: .643, cockpit: [-.387, 1.451, -.11], hood: [0, 1.4, -1.285],
  },
  estate: {
    id: 'estate', name: 'Vallée', wheelbase: 2.718, width: 1.819, length: 4.615,
    lamps: [.652, .6215, -2.1615], tails: [.6441, .9091, 2.2977],
    shift: 0, ride: .514, cockpit: [-.364, 1.174, .312], hood: [0, 1.082, -.928],
  },
  city: {
    id: 'city', name: 'Mésange', wheelbase: 2.376, width: 1.618, length: 3.763,
    lamps: [.5146, .5506, -1.8862], tails: [.631, .6915, 1.7151],
    shift: 0, ride: .485, cockpit: [-.334, 1.131, .206], hood: [0, 1.013, -.75],
  },
}

function required(object, name) {
  const part = object.getObjectByName(name)
  if (!part) throw new Error('Missing vehicle part ' + name)
  return part
}

function generatedMasks() {
  // A soft contact patch and the diffraction around lit lenses are the only
  // sprite textures. Both are generated deterministically, without image files.
  const mask = (w, h, opacity) => {
    const data = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = 4 * (y * w + x)
      data[o] = data[o + 1] = data[o + 2] = 255
      data[o + 3] = 255 * clamp(opacity((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1), 0, 1)
    }
    const texture = new THREE.DataTexture(data, w, h)
    texture.magFilter = texture.minFilter = THREE.LinearFilter
    texture.needsUpdate = true
    return texture
  }
  const ground = mask(128, 256, (x, y) => {
    const corner = (x ** 6 + y ** 6) ** (1 / 6)
    const belly = Math.exp(-2.2 * (corner / .827) ** 7)
    const patch = Math.exp(-((Math.abs(x) - .574) ** 2 * 57 + (Math.abs(y) - .487) ** 2 * 175))
    return .69 * belly + .32 * patch
  })
  const halo = mask(96, 96, (x, y) => {
    const r2 = x * x + y * y
    return (.58 * Math.exp(-r2 * 17) + .36 * Math.exp(-r2 * 4.5) + .22 * Math.exp(-x*x*5 - y*y*180))
  })
  return { ground, halo, contacts: new Map(), soft: mask }
}

// Umbra of the player's car, measured from its own track and wheelbase in
// metres. The floor hides the sky almost completely, so hold a near-black
// core out to the sills. Only the last nine centimetres are penumbra, and each
// contact patch closes the remaining light around the rubber.
export function groundOcclusion(spec, wheels, x, y) {
  const box = (u, v, a, b, r) => {
    const p = Math.abs(u) - a + r, q = Math.abs(v) - b + r
    return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r
  }
  const edge = (a, b, v) => 1 - THREE.MathUtils.smoothstep(v, a, b)
  const belly = .91 * edge(-.12, .09, box(x, y, spec.width * .5 - .06, spec.length * .5 - .13, .34))
  let patch = 0
  for (const w of wheels) {
    const d = box(x - w.right, y + w.forward, .138, .125, .05)
    patch = Math.max(patch, .95 * edge(-.02, .09, d))
  }
  return Math.max(belly, patch, 1 - (1 - belly) * (1 - patch * .6))
}

// The stage meters for the road, several stops brighter than the wheel.
// Compensate only inside the car. Keep the baked contact shading in the
// diffuse term and use a small warm return on the untextured plastics.
const cabinResponse = {
  Liner: [1.90, .103], Trim: [1.78, .092], Seat_vinyl: [1.67, .091],
  Ink: [1.47, .052], Felt: [1.64, 0], Cabin_detail: [1.32, 0],
  Upholstery_Watt: [1.12, 0],
}

function clioDaylight(mats) {
  const surfaces = Object.entries(cabinResponse).map(([name, [exposure, bounce]]) => {
    const material = mats[name]
    const original = material.color.clone()
    if (bounce) {
      material.emissive.copy(original).multiply(new THREE.Color(1, .77, .46))
      material.emissiveIntensity = 0
    }
    return { material, original, gain: exposure - 1, bounce }
  })
  let last = 0
  return state => {
    const amount = state.cockpit ? 1 - state.night : 0
    if (amount === last) return
    for (const { material, original, gain, bounce } of surfaces) {
      material.color.copy(original).multiplyScalar(1 + amount * gain)
      if (bounce) material.emissiveIntensity = amount * bounce
    }
    last = amount
  }
}

function materials(native, low, resources, glazing, clio) {
  const special = new Map()
  const labels = {
    '01': 'Paint', '13': 'Glass', '20': 'Headlamp', '22': 'Amber',
    '23': 'Lens', '24': 'Brake',
  }
  const local = new Set(['Paint', 'Glass', 'Brake', 'Headlamp', 'Amber', 'Lens', 'Smoke', 'Dashboard_Print'])
  if (clio) for (const name of Object.keys(cabinResponse)) local.add(name)
  native.traverse(o => {
    if (!o.isMesh) return
    const name = labels[o.material.name.slice(0, 2)] || o.material.name
    if (name === 'Badge_Chipie' && o.material.map) o.material.map.anisotropy = 8
    if (local.has(name)) {
      if (!special.has(name)) {
        const part = o.material.clone()
        resources.push(part)
        special.set(name, part)
      }
      o.material = special.get(name)
    }
    // A broad clear reflection and thin tint preserve sight of the cabin
    // without an extra transmission pass for every camera and mirror.
    if (name === 'Glass') {
      if (!low) glazing.push(o)
      const m = o.material
      if ('transmission' in m) m.transmission = 0
      m.transparent = true
      m.opacity = .405
      m.depthWrite = false
      m.side = THREE.DoubleSide
      m.forceSinglePass = true
      m.metalness = .58
      m.roughness = .075
      m.color.setHex(0x426071)
      m.envMapIntensity = 1.37
      o.renderOrder = 2
    }
    // Shadow the vehicle's silhouette, keeping tiny brake/brightwork details
    // out of the sun map and reducing draws on the high-resolution RIVE.
    o.castShadow = low ? name === 'Paint' || name === 'VertexCoach'
      : ['Paint','Trim','Rubber','Ink','Liner','Wheel','Ivory'].includes(name)
        || ['01','02','08','09','10','11','16','17'].includes(name.slice(0, 2))
    o.receiveShadow = !low && name !== 'Glass'
  })
  return Object.fromEntries(special)
}

// The Chipie's smoked rear strips carry white reversing bulbs in the GLB
// emission map. The adjacent amber chambers share the same prism UVs, so
// give them a separate filament return and preserve reverse independently.
function clioIndicators(body, resources) {
  const strip = body.getObjectByName('Chassis').children.find(m => m.material?.name === 'Smoke')
  const geometry = strip.geometry.clone()
  const { position, normal } = geometry.attributes
  const p = new V(), n = new V()
  for (let i=0; i<position.count; i++) {
    p.fromBufferAttribute(position,i).addScaledVector(n.fromBufferAttribute(normal,i),.0008)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  // Sample the bulb footprint in the lower row of the rear lens atlas.
  const data = new Uint8Array(256*128*4)
  for (let y=0; y<128; y++) for (let x=0; x<256; x++) {
    const r2 = ((x-119)/49)**2 + ((y-101)/22)**2
    const glow = Math.exp(-1.6*r2) * (.93 + .07*Math.cos(x*2)*Math.cos(y*2))
    const j = (256*y+x)*4
    data[j]=255
    data[j+1]=68+42*glow
    data[j+2]=3
    data[j+3]=255*glow
  }
  const map = new THREE.DataTexture(data,256,128)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const amber = new THREE.MeshBasicMaterial({ map, color:new THREE.Color(3.4,1.3,.8),
    side:THREE.DoubleSide, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending })
  amber.forceSinglePass = true
  const pair = new THREE.Mesh(geometry,amber)
  pair.name = 'Rear hazard lamps'
  pair.rotation.y = -Math.PI * .5
  pair.renderOrder = 2
  body.add(pair)
  resources.push(geometry,amber,map)
  return pair
}

function lampRig(body, spec, mats, halo, resources, low) {
  let spot = null, fronts = null, backs = null, mount = null
  const masked = spec.id === 'clio'
  const indicators = masked && !low ? clioIndicators(body,resources) : null
  if (masked) {
    // The Clio stores per-chamber light masks with minimal emission
    // in static viewers. Brightness in play is set by the lamp rig.
    for (const name of ['Headlamp','Brake','Lens','Smoke']) mats[name].emissive.setHex(0xffffff)
  }
  if (!low) {
    spot = new THREE.SpotLight(0xffe9c9, 0, 74, BEAM.angle, BEAM.penumbra, 2)
    spot.name = 'Passing beam'
    const aim = [.085, -.41 - spec.lamps[1], -21.2 + .5 * spec.length + (CARS[spec.id].offset ?? 0) + .04]
    const reach = Math.tan(BEAM.angle), pitch = aim[1] / -aim[2], yaw = aim[0] / -aim[2]
    spot.colorNode = Fn(([uv]) => {
      const beam = positionWorld.sub(lightPosition(spot))
      const q = dot(beam, beam)
      // Projected coordinates run from edge to edge of the cone. Soften the
      // near field, where two separate reflectors light the same patch.
      const x = uv.x.sub(.5).mul(2 * reach).add(yaw)
      const y = uv.y.sub(.5).mul(2 * reach).add(pitch)
      return vec3(dippedBeam(x, y).mul(q.div(q.add(BEAM.near))))
    })
    // Keep the source in front of the bumper on asymmetric overhangs.
    spot.position.set(0, spec.lamps[1], -.5 * spec.length - (CARS[spec.id].offset ?? 0) - .04)
    spot.target.position.set(.085, -.41, -21.2)
    spot.visible = false
    body.add(spot, spot.target)
    const pair = (coords, color, size) => {
      const material = new THREE.SpriteMaterial({
        map: halo, color, blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, opacity: 0, toneMapped: false,
      })
      resources.push(material)
      const group = new THREE.Group()
      group.name = 'Lens glow'
      for (const sign of [-1, 1]) {
        const sprite = new THREE.Sprite(material)
        sprite.position.set(coords[0] * sign, coords[1], coords[2])
        sprite.scale.setScalar(size)
        sprite.renderOrder = 3
        group.add(sprite)
      }
      body.add(group)
      return { group, material }
    }
    fronts = pair(spec.lamps, 0xffefd7, .56)
    backs = pair(spec.tails, 0xf32b13, .42)
  }

  return {
    spot,
    // Keep a single shader light layout across day, dusk, rain and mirror
    // captures. The chassis can be hidden from a capture without removing
    // the beam from the scene. The body owns the shared world transform.
    mount(scene) {
      if (!spot || mount) return
      mount = new THREE.Group()
      mount.name = 'Passing beam mount'
      mount.matrixWorldAutoUpdate = false
      mount.matrixWorld = body.matrixWorld
      mount.add(spot, spot.target)
      scene.add(mount)
      spot.visible = true
    },
    dispose() { mount?.removeFromParent() },
    update(state) {
      const b = clamp(Math.max(state.brake * 2.9, state.hand * .82), 0, 1)
      if (masked) {
        mats.Headlamp.emissiveIntensity = state.lights ? 4.8 : 0
        mats.Brake.emissiveIntensity = (state.lights ? .32 : 0) + b * 2.85
        mats.Lens.emissiveIntensity = (state.lights ? 1.05 : 0) + b * .13
        mats.Smoke.emissiveIntensity = state.gear < 0 && !state.parked && state.ignition ? 1.85 : 0
        if (indicators) {
          indicators.visible = state.hazardBlink > 0
          indicators.material.opacity = state.hazardBlink
        }
      } else {
        if (mats.Headlamp) mats.Headlamp.emissiveIntensity = state.lights ? 6.8 : .42
        if (mats.Brake) mats.Brake.emissiveIntensity = (state.lights ? 1.56 : .17) + b * 6.1
        if (mats.Lens) mats.Lens.emissiveIntensity = (state.lights ? 3.2 : .08) + b * 7.5
      }
      if (mats.Amber) mats.Amber.emissiveIntensity = (state.lights ? .46 : .055) + state.hazardBlink * 5.2
      if (mats.Dashboard_Print) {
        const panel = mats.Dashboard_Print
        const dialLight = state.lights && !state.parked && state.ignition
        panel.emissive.setHex(dialLight ? 0xffc284 : 0xffffff)
        panel.emissiveIntensity = dialLight ? .78 : .12
      }
      if (!spot) return
      spot.visible = !!mount || state.lights
      // Candela-like peak. By day the lamps only mark the car's presence.
      spot.intensity = state.lights ? 240 + state.night * 8260 : 0
      fronts.group.visible = state.lights && !state.cockpit
      const soft = masked || mats.Headlamp?.userData.opticalLens
      fronts.material.opacity = state.lights ? (soft ? .105 : .26) : 0
      backs.group.visible = (state.lights || b > .05) && !state.cockpit
      backs.material.opacity = ((state.lights ? .135 : 0) + b * .27) * (soft ? .31 : 1)
    },
  }
}

function makeCar(spec, prototype, driver, low, masks, cabinPrototype) {
  const resources = []
  const root = new THREE.Group()
  root.name = spec.name + (low ? ' LOD' : '')
  const suspension = new THREE.Group()
  suspension.name = 'Sprung mass'
  root.add(suspension)
  const body = new THREE.Group()
  body.position.y = -spec.ride
  suspension.add(body)
  const native = trafficSpecs[spec.id] ? cloneRig(prototype) : prototype.clone(true)
  if (trafficSpecs[spec.id]) resources.push(required(native, 'TrafficBatch').skeleton)
  native.rotation.y = -Math.PI * .5
  native.position.z = spec.shift
  body.add(native)

  const glazing = []
  const clio = !low && spec.id === 'clio'
  const mats = materials(native, low, resources, glazing, clio)
  const daylight = clio ? clioDaylight(mats) : null
  if (!low && spec.id === 'rive' && cabinPrototype) {
    const cockpitTrim = cabinPrototype.clone(true)
    cockpitTrim.position.z = spec.shift
    cockpitTrim.name = 'RIVE cabin'
    cockpitTrim.traverse(m => { if (m.isMesh) m.receiveShadow = true })
    body.add(cockpitTrim)
  }
  const wheels = KEYS.map((key, i) => {
    const wheel = required(native, 'Wheel_' + key)
    const steer = i < 2 ? required(native, 'Steer_' + key) : null
    const link = steer || wheel
    return {
      wheel, steer, link, radius: link.position.y, restRadius: link.position.y,
      mountX: link.position.x, mountZ: link.position.z,
      right: -link.position.z, forward: -link.position.x - spec.shift,
    }
  })
  // Keep the source hierarchy for material batching, but cancel the sprung
  // transform at the axle mounts. The tyres then steer and roll in the road
  // frame, even when the tail rises beyond a wheel's local droop limit.
  const axles = low ? null : new THREE.Group()
  if (axles) {
    axles.name = 'Unsprung mass'
    axles.matrixAutoUpdate = false
    native.add(axles)
    for (const w of wheels) axles.add(w.link)
  }
  const rig = low ? null : cockpitRig(body, native, driver, spec, resources)
  const dash = low ? null : instruments(body, spec.id, spec, mats.Dashboard_Print?.map?.image)
  // Read by the upholstery and by the reflection in the windscreen.
  if (dash) root.userData.dialLight = { glow: dash.glow, frame: body.matrixWorld }
  const mechanical = clio ? clioControls(native, resources) : null
  const glass = !low && playerSpecs[spec.id] ? wetWindscreen(native, resources, spec.id) : null
  const { mirrors = [], setMirrorTexture = () => {} } = low ? {} : mountMirrors(body, spec, resources)
  const doors = low ? null : doorRig(body, native, mirrors, spec, resources)
  const light = lampRig(body, spec, mats, masks.halo, resources, low)
  // Traffic rigs share their immutable contact plane just like the GLB
  // streams. A newly occupied slot must never allocate a GPU geometry.
  let plane = masks.contacts.get(spec)
  if (!plane) {
    plane = new THREE.PlaneGeometry(spec.width * 1.454, spec.length * 1.244)
    if (trafficSpecs[spec.id]) masks.contacts.set(spec, plane)
    else resources.push(plane)
  }
  const grounded = !low && playerSpecs[spec.id]
  const { width: across, height: along } = plane.parameters
  // The Clio's shadow plane is offset below. Sample in the root's own frame.
  const axis = clio ? -CARS.clio.offset : 0
  const umbra = grounded ? masks.soft(160, 320, (x, y) =>
    groundOcclusion(spec, wheels, x * across * .5, axis - y * along * .5)) : masks.ground
  if (grounded) resources.push(umbra)
  const shadow = new THREE.Mesh(
    plane,
    new THREE.MeshBasicMaterial({ color: grounded ? 0x030303 : 0x07080b, map: umbra, transparent: true,
      opacity: grounded ? 1 : .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  )
  shadow.name = 'Contact'
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = .016
  if (clio) shadow.position.z = -CARS.clio.offset
  resources.push(shadow.material)
  root.add(shadow)
  const state = {}
  const signals = { left: 0, right: 0 }
  const cockpit = new V(...spec.cockpit)
  const hood = new V(...spec.hood)
  const anchors = [hood, cockpit]
  function update(input, dt = 0, localMinute = 610) {
    state.localMinute = localMinute
    state.speed = input.speed || 0
    state.steer = input.steer || 0
    state.roll = input.roll || 0
    // The root of a circulating car already follows the road grade.
    // Only the player's sprung body gets a second, dynamic rotation.
    state.pitch = trafficSpecs[spec.id] ? 0 : input.pitch || 0
    state.brake = input.brake || 0
    const blink = input.parked ? 0 : clamp(input.blink || 0, 0, 1)
    state.hazardBlink = clamp(input.hazardBlink || 0, 0, 1)
    signals.left = input.signal < 0 ? blink : state.hazardBlink
    signals.right = input.signal > 0 ? blink : state.hazardBlink
    state.hand = input.hand || 0
    state.rpm = input.rpm ?? 950
    state.gear = input.gear ?? 1
    state.odometer = input.odometer || 0
    state.throttle = input.throttle || 0
    state.ax = input.ax || 0
    state.ay = input.ay || 0
    state.omega = input.omega || 0
    state.rimKick = input.rimKick || 0
    state.shiftImpulse = input.shiftImpulse || 0
    state.parked = !!input.parked
    state.ignition = input.ignition !== false
    state.wipers = input.wipers || 'auto'
    state.cockpit = !state.parked && !!input.cockpit
    state.lights = !!input.lights
    state.night = clamp(input.night ?? 1, 0, 1)
    state.rain = clamp(input.rain || 0, 0, 1)
    state.time = input.time ?? input.elapsed ?? 0
    const travel = input.compression || REST
    const heave = input.heave ?? -.25 * (travel[0] + travel[1] + travel[2] + travel[3])
    suspension.position.x = input.sway || 0
    suspension.position.y = spec.ride + heave
    suspension.rotation.set(state.pitch, 0, state.roll)
    if (axles) {
      suspension.updateMatrix()
      body.updateMatrix()
      native.updateMatrix()
      axles.matrix.multiplyMatrices(suspension.matrix, body.matrix).multiply(native.matrix).invert().multiply(native.matrix)
      axles.matrixWorldNeedsUpdate = true
    }
    const yawRate = input.omega || 0
    const project = input.omega != null || input.v != null
    const cos = project ? Math.cos(state.steer) : 1
    const sin = project ? Math.sin(state.steer) : 0
    for (let i = 0; i < 4; i++) {
      const { wheel, steer, link, restRadius, right, forward } = wheels[i]
      // Only a few millimetres of compliant tread travel survive on the
      // planar survey triangles. Solve contact using the same loaded radius
      // as the rendered rolling circle, never add a post-contact Y offset.
      const flex = axles && input.hub ? clamp(input.hub[i] * .38, -.0035, .0035) : 0
      const radius = wheels[i].radius = restRadius + flex
      if (axles) wheel.scale.x = wheel.scale.y = radius / restRadius
      const lock = i > 1 ? 1 - .965 * state.hand : 1
      // Positive body lateral velocity points left. Account for the different
      // inside/outside hub paths and project front travel onto the steered tyre.
      const straight = state.speed + yawRate * right
      const lateral = (input.v || 0) + yawRate * forward
      const along = steer ? straight * cos + lateral * sin : straight
      const omega = input.wheelSpeeds?.[i] ?? along / radius * lock
      wheels[i].omega = omega
      wheel.rotation.z = (wheel.rotation.z + dt * omega) % TAU
      wheels[i].poseY = link.position.y = input.hub ? radius : radius + travel[i]
      if (steer) steer.rotation.y = state.steer
    }
    light.update(state)
    if (low) return
    // The local reflection pass can replace the original glass material.
    // Hide the exterior panes themselves from the driver. This keeps the
    // road mask behind the wiper beads intact, including in the side windows.
    for (const pane of glazing) pane.visible = !state.cockpit
    daylight?.(state)
    rig.update(state, mechanical?.(input, dt))
    if (doors) {
      state.doorOpen = input.doorOpen || 0
      state.passengerDoorOpen = input.passengerDoorOpen || 0
      state.windowOpen = input.windowOpen || 0
      state.passengerWindowOpen = input.passengerWindowOpen || 0
      doors.update(state)
    }
    cabin?.update(state)
    dash.update(state, dt)
    glass?.update(state, dt)
    // Camera anchors follow the sprung body, independent of world yaw and grade.
    for (const anchor of anchors) {
      anchor.fromArray(anchor === hood ? spec.hood : spec.cockpit)
      anchor.y -= spec.ride
      anchor.applyQuaternion(suspension.quaternion).add(suspension.position)
    }
  }
  let cabin
  update({}, 0)
  // Contact width is measured on the supplied rubber before render batching.
  const groundPlane = tyreContact(wheels)
  const ground = !low && (spec.id === 'rive' || clio)
    ? kerbContact(wheels, groundPlane, spec.id) : groundPlane
  let batched = false
  return {
    batchFinishes() {
      if (!batched && !low && playerSpecs[spec.id]) {
        const batches = clio ? null : batchRive(native, resources)
        cabin = cabinBatches(body, rig, mirrors, resources)
        doors.bind(batches, cabin.inside)
        cabin.update(state)
        // Stage invokes this hook only on WebGPU, after local reflections
        // and before the wet varnish composes its two roughness lobes.
        root.installRiveCraft = stage => {
          if (clio) dressClio(stage, native, doors, resources)
          else {
            dressRive(stage, batches, cabin, mats, resources)
            dash.craft(stage)
          }
          dressSwitches(stage, body, clio, resources)
          delete root.installRiveCraft
        }
      }
      batched = true
    },
    get cabin() { return cabin },
    driverDoor: doors?.driver, passengerDoor: doors?.passenger,
    root, body, native, wheels, cockpit, hood, mirrors, setMirrorTexture, update, ground,
    headlights: light.spot, mountBeam: light.mount, controls: rig, screen: dash?.screen, shadow, paint: mats.Paint, glass, signals,
    wheelbase: spec.wheelbase, width: spec.width, length: spec.length, spec,
    setPaint(color) { mats.Paint?.color.set(color) },
    dispose() {
      root.removeFromParent()
      this.finish?.dispose()
      light.dispose()
      dash?.dispose()
      for (const r of resources) r.dispose()
    },
  }
}

// Source geometry and neutral materials are shared. Lights, body colour,
// movement, instruments and mirror settings belong to individual instances.
export function vehicleFactory(prototypes, player = DEFAULT_CAR) {
  if (prototypes.clio) separateClioWipers(prototypes.clio)
  if (prototypes.rive) {
    separateRiveWheel(prototypes.rive)
    separateWipers(prototypes.rive)
  }
  const masks = generatedMasks()
  function createVehicle(id = player, low = false) {
    if (Object.hasOwn(trafficSpecs, id)) {
      return makeCar(trafficSpecs[id], prototypes[id + '_lod'], null, true, masks)
    }
    if (!Object.hasOwn(specs, id)) throw new Error('Unknown vehicle ' + id)
    const source = prototypes[id + (low ? '_lod' : '')]
    if (!source) throw new Error('Vehicle unavailable in the loaded set: ' + id + (low ? ' LOD' : ''))
    return makeCar(specs[id], source, prototypes.driver, low, masks, prototypes.rive_cabin)
  }
  createVehicle.parked = (rows, options) => parkedVehicles(prototypes, trafficSpecs, masks.ground, rows, options)
  return createVehicle
}

export function vehicleAsset(key) {
  if (key === 'rive') return 'Rive37'
  if (key === 'clio') return 'vehicle_clio_chipie'
  if (key === 'clio_lod') return 'vehicle_clio_chipie_lod'
  return 'vehicle_' + key
}

export async function loadVehicles({ explore = false, player = DEFAULT_CAR } = {}) {
  if (!Object.hasOwn(playerSpecs, player)) throw new Error('Unknown player car ' + player)
  const loader = new GLTFLoader()
  const names = ['driver', ...Object.keys(trafficSpecs).map(id => id + '_lod')]
  // Free roam only needs the selected high-detail cabin and distant traffic.
  if (explore) names.push(player)
  else for (const id of Object.keys(specs)) names.push(id, id + '_lod')
  if (names.includes('rive')) names.push('rive_cabin')
  const entries = await Promise.all(names.map(async key => {
    const { scene } = await loadGlb(loader, vehicleAsset(key))
    return [key, scene]
  }))
  return vehicleFactory(Object.fromEntries(entries), player)
}
