import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js'
import { url } from './asset-url.js'

const V = THREE.Vector3
const Q = THREE.Quaternion
const { clamp, smoothstep } = THREE.MathUtils
const straight = { at: s => ({ x: 0, y: 0, z: -s }) }
const Y = new V(0, 1, 0)
const ONE = new V(1, 1, 1)

// Shared, deterministic finish for the whole fleet. The lower fairing and
// coupler collect fine flecks of brake dust. Faint rain tracks in the upper
// alloy run down the length of the shoulder. Both remain in the bind pose.
function finishes(template) {
  if (template.userData.zterFinishes) return
  const size = 384
  const pixels = new Uint8Array(size * size * 4)
  let seed = 21522
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const streak = Float32Array.from({ length:size }, () => random() ** 3)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const y = 5 * j / size
    const skirt = 1 - smoothstep(y, .246, 1.48)
    const grain = random(), speckle = grain ** 15
    const grime = (.014 + .049 * skirt) * grain + (.061 + .522 * skirt) * speckle
      + .112 * skirt + .036 * streak[i] * (.5 + .5 * Math.sin(streak[i] * 39 + y * 4))
    const index = (j * size + i) * 4
    pixels[index] = (1 - .869 * grime) * 255
    pixels[index + 1] = (1 - .933 * grime) * 255
    pixels[index + 2] = (1 - grime) * 255
    pixels[index + 3] = 255
  }
  const patina = new THREE.DataTexture(pixels, size, size)
  patina.wrapS = THREE.RepeatWrapping
  patina.minFilter = THREE.LinearMipmapLinearFilter
  patina.magFilter = THREE.LinearFilter
  patina.generateMipmaps = true
  patina.needsUpdate = true
  // The emissive ramp lets the glass and upholstery respond to the reading
  // lamps without introducing point lights for every row of passengers.
  const tone = new THREE.DataTexture(new Uint8Array([0,0,0,255,255,255,255,255]), 2, 1)
  tone.magFilter = tone.minFilter = THREE.LinearFilter
  tone.needsUpdate = true
  template.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return
    const kind = mesh.material.name
    if (!['VertexAlloy', 'VertexGlass', 'VertexSaloon'].includes(kind)) return
    const { position:p, color:c, normal:n } = mesh.geometry.attributes
    const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)
    for (let j=0; j<p.count; j++) {
      const x = p.getX(j), y = p.getY(j), z = p.getZ(j)
      if (kind === 'VertexAlloy') {
        uv.setXY(j, (z + x * .87) / 4.82, y / 5)
      } else {
        const lamps = .49 + .49 * smoothstep(y, 1.2, 3.19)
        const daylight = kind === 'VertexGlass'
          ? lamps * (1 - .945 * smoothstep(Math.abs(z), 35.6, 36.2))
          : lamps * clamp((c.getX(j) + c.getY(j) + c.getZ(j)) * 1.32, .097, 1) * (.79 + n.getY(j) * .17)
        uv.setXY(j, .25 + .5 * daylight, .5)
      }
    }
    mesh.geometry.setAttribute('uv', uv)
    if (kind === 'VertexAlloy') mesh.material.map = patina
    else mesh.material.emissiveMap = tone
  })
  template.userData.zterFinishes = true
}

// A seven-row dot matrix built directly into a small texture. The displays
// share one atlas, geometry and draw across all six vestibules.
const letters = {
  A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30], C: [15,16,16,16,16,16,15],
  D: [30,17,17,17,17,17,30], E: [31,16,16,30,16,16,31], F: [31,16,16,30,16,16,16],
  G: [15,16,16,23,17,17,15], H: [17,17,17,31,17,17,17], I: [14,4,4,4,4,4,14],
  J: [7,2,2,2,2,18,12], K: [17,18,20,24,20,18,17], L: [16,16,16,16,16,16,31],
  M: [17,27,21,21,17,17,17], N: [17,25,25,21,19,19,17], O: [14,17,17,17,17,17,14],
  P: [30,17,17,30,16,16,16], Q: [14,17,17,17,21,18,13], R: [30,17,17,30,20,18,17],
  S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4], U: [17,17,17,17,17,17,14],
  V: [17,17,17,17,17,10,4], W: [17,17,17,21,21,21,10], X: [17,17,10,4,10,17,17],
  Y: [17,17,10,4,4,4,4], Z: [31,1,2,4,8,16,31], '-': [0,0,0,31,0,0,0],
}
function displays(root, cars, resources) {
  const w = 256, h = 40
  const pixels = new Uint8Array(w * h * 4)
  const texture = new THREE.DataTexture(pixels, w, h)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  const panel = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.122, .192),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), 6)
  panel.name = 'Rémi / Destination'
  panel.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  panel.boundingSphere = new THREE.Sphere(new V(0, 2.5, 0), 33)
  resources.add(panel).add(texture).add(panel.geometry).add(panel.material)
  root.add(panel)
  const p = new V(), q = new Q(), m = new THREE.Matrix4()
  let text = null
  return {
    pose() {
      let i = 0
      for (const coach of cars) for (const sign of [-1, 1]) {
        const z = coach.name === 'M' ? -3.496 : (coach.name === 'A' ? -3.546 : 3.546)
        p.set(sign * 1.482, 2.461, z).applyQuaternion(coach.quaternion).add(coach.position)
        q.setFromAxisAngle(Y, sign * Math.PI / 2).premultiply(coach.quaternion)
        panel.setMatrixAt(i++, m.compose(p, q, ONE))
      }
      panel.instanceMatrix.needsUpdate = true
    },
    set(value) {
      if (text === value) return
      text = value
      const line = String(value).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().slice(0, 14)
      const width = Math.min(5, Math.floor(w / Math.max(line.length * 6, 1)))
      const x0 = Math.floor((w - (line.length * 6 - 1) * width) / 2)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const u = Math.floor((x - x0) / width), v = Math.floor((36 - y) / 5)
        const on = (letters[line[Math.floor(u / 6)]]?.[v] ?? 0) & (16 >> (u % 6))
        const f = on ? ((x - x0) % width && (36 - y) % 5 ? 1 : .53) : 0
        pixels[i] = 9 + 246 * f
        pixels[i + 1] = 15 + 176 * f
        pixels[i + 2] = 18 + 50 * f
        pixels[i + 3] = 255
      }
      texture.needsUpdate = true
    },
  }
}

// The collector arms rotate about the transverse axis. Preserve both link
// lengths when the contact wire rises or falls and keep the bow level.
function pantograph(get) {
  const base = get('CollectorBase'), elbow = get('CollectorKnee'), shoe = get('CollectorShoe')
  const a = base.position, b = elbow.position, c = shoe.position
  const first = a.distanceTo(b), second = b.distanceTo(c)
  const angle = (p, q) => Math.atan2(q.y - p.y, q.z - p.z)
  const lower = angle(a, b), upper = angle(b, c)
  function reach(height) {
    c.y = clamp(height, 4.32, 6.81) - .081
    const dy = c.y - a.y, dz = c.z - a.z, d = Math.hypot(dy, dz)
    const along = (first * first - second * second + d * d) / (2 * d)
    const bend = Math.sqrt(Math.max(0, first * first - along * along))
    b.y = a.y + (dy * along - dz * bend) / d
    b.z = a.z + (dz * along + dy * bend) / d
    base.rotation.x = lower - angle(a, b)
    elbow.rotation.x = upper - angle(b, c)
  }
  return { base, elbow, shoe, reach }
}

function rig(template) {
  const root = cloneRig(template)
  const get = name => root.getObjectByName(name)
  const spec = get('Chassis').userData
  const resources = new Set()
  const lights = {}
  root.name = 'Langeais / Z 21500 Rémi'
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return
    const part = mesh.material.name.replace(/^Vertex/, '')
    mesh.boundingSphere = new THREE.Sphere(new V(0, 2.2, 0), 41.5)
    mesh.castShadow = part === 'Alloy' || part === 'Hardwear'
    mesh.receiveShadow = true
    resources.add(mesh.skeleton)
    if (mesh.castShadow) return
    const mat = mesh.material = mesh.material.clone()
    resources.add(mat)
    if (part === 'Glass') {
      mat.transparent = true
      mat.depthWrite = false
      mat.forceSinglePass = true
      mat.emissive.setHex(0xfcd8ac)
    } else {
      mat.emissive.setHex(part.startsWith('Tail') ? 0xff0301
        : part === 'Warning' ? 0xff8e15 : 0xffe6bc)
      if (part === 'Warning' || part.startsWith('Tail') || part.startsWith('Forward')) {
        mat.color.setScalar(.095)
        mat.roughness = .195
      }
    }
    lights[part] = mat
  })
  // Three caches a separate graph for zero-valued intensity. Dim these
  // two materials through their linear colour uniforms so a first sighting
  // at dusk reuses the daylight program, with exact black when unlit.
  const saloonLight = lights.Saloon.emissive.clone()
  const windowLight = lights.Glass.emissive.clone()
  lights.Saloon.emissiveIntensity = .27
  lights.Glass.emissiveIntensity = .17
  const cars = ['A', 'M', 'B'].map(get)
  const stations = cars.map(car => -car.position.z)
  const bogies = cars.flatMap(car => [get('Bogie' + car.name + '1'), get('Bogie' + car.name + '2')])
  const axles = bogies.flatMap(b => ['F', 'R'].map(s => get('Axle' + b.name.slice(5) + s)))
  const doors = cars.flatMap(car => ['L', 'R'].map(side => {
    const node = get('Door' + car.name + side)
    return { node, rest: node.position.clone(), side: side === 'R' ? 1 : -1,
      slide: car.name === 'B' ? -1 : 1, open: 0 }
  }))
  const bellows = [get('BellowsA'), get('BellowsB')]
  const collector = pantograph(get)
  const signs = displays(root, cars, resources)
  const first = new V(), last = new V(), endpoint = new V(), delta = new V()
  const euler = new THREE.Euler()
  const inverse = new Q()
  const point = {}
  function sample(track, s, out) {
    if (track.length > 0 && (s < 0 || s > track.length)) {
      // Keep the entire set rigid when its first or last coach is off-map.
      const end = s < 0 ? 0 : track.length
      const other = end + (s < 0 ? 1 : -1) * Math.min(track.length, 1.5)
      out.copy(track.at(end, 0, point))
      endpoint.copy(track.at(other, 0, point))
      return out.lerp(endpoint, (s - end) / (other - end))
    }
    return out.copy(track.at(s, 0, point))
  }
  function align(node, a, b) {
    delta.subVectors(a, b)
    node.position.lerpVectors(a, b, .5)
    node.quaternion.setFromEuler(euler.set(Math.atan2(delta.y, Math.hypot(delta.x, delta.z)),
      Math.atan2(-delta.x, -delta.z), 0, 'YXZ'))
  }
  function position(track, s) {
    sample(track, s, root.position)
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i]
      const centre = s + stations[i]
      const half = spec.wheelbase / 2
      sample(track, centre + half, first)
      sample(track, centre - half, last)
      align(car, first, last)
      car.position.sub(root.position)
      inverse.copy(car.quaternion).invert()
      for (let j = 0; j < 2; j++) {
        const bogie = bogies[i * 2 + j]
        const d = centre + (j ? -half : half)
        sample(track, d + 1.3, first)
        sample(track, d - 1.3, last)
        align(bogie, first, last)
        bogie.position.sub(root.position).sub(car.position).applyQuaternion(inverse)
        bogie.quaternion.premultiply(inverse)
      }
    }
    for (let i = 0; i < 2; i++) {
      const car = cars[i], next = cars[i + 1], joint = bellows[i]
      first.set(0, 0, i === 0 ? 13.225 : 12.8).applyQuaternion(car.quaternion).add(car.position)
      last.set(0, 0, i === 0 ? -12.8 : -13.225).applyQuaternion(next.quaternion).add(next.position)
      align(joint, first, last)
      joint.scale.z = clamp((delta.length() + .162) / .512, .7, 1.7)
    }
    signs.pose()
  }
  let elapsed = 0, priorS = null, priorTrack = null, phase = 0
  function update({ track = straight, s = 0, direction = 1, speed = 0, platformSide = 0,
    doors: request = false, destination = 'Tours', night = 0, wireHeight = spec.referenceWire } = {}, dt = 0) {
    elapsed += dt
    if (priorTrack !== track || priorS !== s) position(track, s)
    const move = s - priorS
    const travel = priorTrack === track && Math.abs(move) <= Math.max(3, Math.abs(speed) * dt * 2)
      ? move : Math.sign(direction) * Math.abs(speed) * dt
    phase = (phase - travel / spec.radius) % (2 * Math.PI)
    for (const axle of axles) axle.rotation.x = phase
    priorS = s
    priorTrack = track
    collector.reach(wireHeight)
    signs.set(destination)
    let moving = false
    for (const door of doors) {
      const target = request && door.side === platformSide && Math.abs(speed) < .18
      door.open = clamp(door.open + (target ? dt / 1.33 : -dt / 1.2), 0, 1)
      moving ||= door.open > 0 && door.open < 1
      door.node.position.x = door.rest.x + door.side * .095 * smoothstep(door.open, 0, .27)
      door.node.position.z = door.rest.z + door.slide * 1.121 * smoothstep(door.open, .17, 1)
    }
    night = clamp(night, 0, 1)
    const forward = direction >= 0
    lights.ForwardA.emissiveIntensity = forward ? 3.9 + night * 5 : 0
    lights.ForwardB.emissiveIntensity = forward ? 0 : 3.9 + night * 5
    lights.TailA.emissiveIntensity = forward ? 0 : 1.85 + night * .75
    lights.TailB.emissiveIntensity = forward ? 1.85 + night * .75 : 0
    lights.Warning.emissiveIntensity = moving && Math.sin(elapsed * 10) > 0 ? 3.6 : 0
    lights.Ceiling.emissiveIntensity = .83 + night * 3.9
    lights.Saloon.emissive.copy(saloonLight).multiplyScalar(night)
    lights.Glass.opacity = .694 - night * .24
    lights.Glass.emissive.copy(windowLight).multiplyScalar(night)
  }
  function installCivic(stage, trainFinish) {
    root.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return
      const glass = mesh.material === lights.Glass
      if (!glass && mesh.material.name !== 'VertexAlloy') return
      const material = trainFinish(stage, mesh.material, glass)
      resources.add(material)
      mesh.material = material
      if (glass) lights.Glass = material
    })
  }
  function dispose() {
    root.removeFromParent()
    for (const resource of resources) resource.dispose()
    resources.clear()
  }
  update()
  return { root, cars, bogies, axles, doors, bellows, lights, collector, update, dispose, installCivic,
    create: () => rig(template), length: spec.length }
}

/** Accept an already parsed glTF scene, e.g. for an offline simulator. */
export function trainFactory(template) {
  finishes(template)
  return rig(template)
}

/**
 * s and track.at(s) use metres and railhead elevations. A points towards
 * increasing chainage. direction selects the live cab. platformSide is -1
 * left or +1 right facing increasing chainage even for a reverse service.
 */
export async function loadTrain() {
  const asset = await new GLTFLoader().loadAsync(url('assets/vehicle_train.glb'))
  return trainFactory(asset.scene)
}
