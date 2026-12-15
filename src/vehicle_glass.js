import * as THREE from 'three'

const { clamp, lerp } = THREE.MathUtils
const V = THREE.Vector3
const TAU = Math.PI * 2

// The original GLB combines the wipers and various seals in the same batches.
// Recover the two connected blade assemblies, leaving all other indices alone.
export function separateWipers(model) {
  const panel = model.getObjectByName('RIVE_37_GT_Surface')
  const movable = new THREE.Group()
  movable.name = 'Wipers'
  for (const mesh of panel.children) {
    const prefix = mesh.material.name.slice(0, 2)
    if (!['07', '10'].includes(prefix)) continue
    const { attributes, index } = mesh.geometry
    const pos = attributes.position
    const leader = Uint32Array.from({ length: pos.count }, (_, i) => i)
    function find(i) {
      while (i !== leader[i]) {
        leader[i] = leader[leader[i]]
        i = leader[i]
      }
      return i
    }
    const join = (i, j) => { leader[find(i)] = find(j) }
    const weld = new Map()
    for (let i = 0; i < pos.count; i++) {
      const key = Math.round(pos.getX(i) * 1e5) + ',' + Math.round(pos.getY(i) * 1e5) + ',' + Math.round(pos.getZ(i) * 1e5)
      const existing = weld.get(key)
      if (existing === undefined) weld.set(key, i)
      else join(existing, i)
    }
    for (let t = 0; t < index.count; t += 3) {
      const i = index.getX(t)
      join(i, index.getX(t + 1))
      join(i, index.getX(t + 2))
    }
    const candidates = new Map()
    const point = new V()
    for (let i = 0; i < pos.count; i++) {
      const component = find(i)
      if (!candidates.has(component)) candidates.set(component, new THREE.Box3())
      candidates.get(component).expandByPoint(point.fromBufferAttribute(pos, i))
    }
    const active = new Map()
    for (const [component, { min, max }] of candidates) {
      if (min.x <= -.9 || max.x >= -.6 || min.y <= .694 || max.y >= .813 ||
          Math.max(Math.abs(min.z), Math.abs(max.z)) > .598) continue
      const length = max.z - min.z
      if (length > .547 && length < .565) active.set(component, 'Blade')
      if (prefix === '07' && length > .18 && length < .194) active.set(component, 'Arm')
    }
    const keep = [], split = { Blade: [], Arm: [] }
    for (let t = 0; t < index.count; t += 3) {
      const i = index.getX(t)
      const name = active.get(find(i))
      const dest = name ? split[name] : keep
      dest.push(i, index.getX(t + 1), index.getX(t + 2))
    }
    mesh.geometry.setIndex(keep)
    for (const [name, selected] of Object.entries(split)) {
      if (!selected.length) continue
      const ids = [...new Set(selected)]
      const map = new Map(ids.map((i, j) => [i, j]))
      const geo = new THREE.BufferGeometry()
      for (const key of ['position', 'normal']) {
        const source = attributes[key]
        const data = new Float32Array(ids.length * 3)
        ids.forEach((v, i) => point.fromBufferAttribute(source, v).toArray(data, i * 3))
        geo.setAttribute(key, new THREE.BufferAttribute(data, 3))
      }
      geo.setIndex(selected.map(i => map.get(i)))
      const part = new THREE.Mesh(geo, mesh.material)
      part.name = name + '_' + prefix
      movable.add(part)
    }
  }
  model.add(movable)
}

// Measured sections of the RIVE screen in its original native coordinates.
// Each row has longitudinal X, centre and edge Y, half span Z and edge setback.
const stations = [
  [-.912, .676, .747, .682, .268], [-.81, .737, .784, .664, .231],
  [-.74, .787, .813, .65, .21], [-.6, .896, .898, .636, .177],
  [-.4, 1.055, 1.027, .611, .134], [-.2, 1.18, 1.132, .585, .093],
  [-.094, 1.222, 1.166, .573, .075],
]
function screen(t, span, out) {
  const x = -.912 + .818 * t
  let i = 1
  while (i < stations.length - 1 && x > stations[i][0]) i++
  const a = stations[i - 1], b = stations[i]
  const k = clamp((x - a[0]) / (b[0] - a[0]), 0, 1)
  const u = Math.abs(span) / lerp(a[3], b[3], k)
  const edge = lerp(a[2], b[2], k)
  const center = lerp(a[1], b[1], k)
  return out.set(x + lerp(a[4], b[4], k) * u ** 2.32, lerp(center, edge, u ** 2.43), span)
}

export function screenStation(x, z, point) {
  let t = .1
  for (let j = 0; j < 5; j++) t += (x - screen(t, z, point).x) / .77
  return t
}

function trajectory(z, angle, reach, t, out) {
  // Opposed blades sweep from each sill towards the centre. Project each
  // point back onto the bowed screen, leaving the two arm bases pinned.
  const span = Math.abs(z)
  const a = angle * 1.324
  const side = .211 + (span - .211) * Math.cos(a)
  out.x = lerp(span, side, reach) * Math.sign(z)
  out.y = t + (.225 + (span - .093) * .972) * Math.sin(a) * reach
  return out
}

function sweep(part, resources) {
  const arm = part.name.startsWith('Arm')
  const geo = part.geometry = part.geometry.clone()
  resources.push(geo)
  const pos = geo.getAttribute('position'), normal = geo.getAttribute('normal')
  const p = new V(), q = new V(), uv = new THREE.Vector2()
  const count = 18
  // Invert the measured screen once per vertex. A blade follows the same
  // arc in both directions. Store its surface normals beside the positions
  // so each frame only interpolates two poses, including the return stroke.
  const keys = Array.from({ length: count + 1 }, () => new Float32Array(pos.array.length))
  const parked = normal.array.slice(), normals = []
  keys[0].set(pos.array)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const t = screenStation(x, z, p)
    const reach = arm ? clamp((Math.abs(z) - .16) / .176, 0, 1) : 1
    screen(t, z, p)
    for (let step = 1; step <= count; step++) {
      const points = keys[step]
      trajectory(z, step / count, reach, t, uv)
      screen(uv.y, uv.x, q)
      q.sub(p)
      points[3 * i] = x + q.x
      points[3 * i + 1] = y + q.y
      points[3 * i + 2] = z + q.z
    }
  }
  for (let step = 0; step <= count; step++) {
    pos.array.set(keys[step])
    geo.computeVertexNormals()
    normals.push(normal.array.slice())
  }
  pos.array.set(keys[0])
  normal.array.set(parked)
  part.frustumCulled = false
  part.castShadow = false
  let last = 0
  const move = value => {
    if (value === last) return
    last = value
    const x = value * count, i = Math.min(count - 1, Math.floor(x))
    const a = keys[i], b = keys[i + 1], t = x - i
    const u = value === 0 ? parked : normals[i], v = normals[i + 1]
    const positions = pos.array, directions = normal.array
    for (let j = 0; j < a.length; j++) {
      positions[j] = a[j] + t * (b[j] - a[j])
      directions[j] = u[j] + t * (v[j] - u[j])
    }
    pos.needsUpdate = normal.needsUpdate = true
  }
  return { move, keys }
}

function dropletTexture(resources) {
  const size = 40
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1
    const r = Math.hypot(x, y)
    const glint = Math.exp(-((x + .28) ** 2 + (y - .43) ** 2) * 11)
    const rim = Math.exp(-((r - .83) ** 2) * 128)
    const light = clamp(.15 + glint + .31 * rim + .22 * y, 0, 1)
    const alpha = clamp(.087 + .68 * glint + .47 * rim + .16 * Math.max(0, -y), 0, 1)
    pixels[i * 4] = Math.floor(239 * light)
    pixels[i * 4 + 1] = Math.floor(247 * light)
    pixels[i * 4 + 2] = Math.floor(254 * light)
    pixels[i * 4 + 3] = r > .95 ? 0 : Math.floor(255 * alpha)
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.needsUpdate = true
  map.magFilter = map.minFilter = THREE.LinearFilter
  resources.push(map)
  return map
}

function rainGlass(native, resources) {
  const capacity = 520
  const geometry = new THREE.PlaneGeometry(1, 1)
  const material = new THREE.MeshBasicMaterial({
    map: dropletTexture(resources), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, toneMapped: false,
  })
  const field = new THREE.InstancedMesh(geometry, material, capacity)
  field.frustumCulled = false
  field.name = 'Windscreen beads'
  field.visible = false
  field.renderOrder = 5
  field.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  native.add(field)
  resources.push(geometry, material, field)
  let seed = 0x37054
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // Keep the glass state in contiguous doubles. Waiting drops only need
  // a countdown, and wiper passes keep the original random sequence.
  const sides = new Float64Array(capacity), travel = new Float64Array(capacity)
  const radii = new Float64Array(capacity), delays = new Float64Array(capacity)
  for (let i = 0; i < capacity; i++) {
    sides[i] = (random() * 2 - 1) * .596
    travel[i] = random() * .875 + .085
    radii[i] = .00205 + .0061 * random() ** 2
    delays[i] = random() * 1.7
  }
  const mat = new THREE.Matrix4()
  const pos = new V(), xu = new V(), yu = new V(), nz = new V()
  const c0 = new THREE.Vector2(), c1 = new THREE.Vector2()
  let acc = 0
  return (state, dt, alpha) => {
    const rain = state.rain
    field.visible = state.cockpit && rain > .025
    if (!field.visible) return
    acc += dt
    if (acc < 1 / 35 && field.count !== capacity) return
    const elapsed = Math.min(.09, acc)
    acc = 0
    const count = Math.floor(capacity * rain)
    material.opacity = .69 * rain
    let visible = 0
    trajectory(.033, alpha, 1, .098, c0)
    trajectory(.584, alpha, 1, .141, c1)
    const dx = c1.x - c0.x, dy = c1.y - c0.y
    const inverse = 1 / (dx * dx + dy * dy)
    for (let i = 0; i < count; i++) {
      delays[i] -= elapsed
      if (delays[i] > 0) continue
      const speed = state.speed, side = sides[i], radius = radii[i]
      const t = travel[i] += (.013 * speed - .113) * elapsed * (radius / .01)
      const u = Math.abs(side) - c0.x, v = t - c0.y
      const along = clamp((u * dx + v * dy) * inverse, 0, 1)
      if ((u - along * dx) ** 2 + (v - along * dy) ** 2 < .0022 || t < .067 || t > .937) {
        sides[i] = (random() * 2 - 1) * .592
        travel[i] = random() * .867 + .077
        delays[i] = .24 + random() * .68
        continue
      }
      screen(t, side, pos)
      screen(t, side + .004, xu).sub(pos).normalize()
      screen(t + .004, side, yu).sub(pos).normalize()
      nz.crossVectors(xu, yu).normalize()
      yu.crossVectors(nz, xu).normalize()
      pos.y += .005
      xu.multiplyScalar(radius)
      yu.multiplyScalar(radius * (1.13 + Math.min(Math.abs(speed) * .015, .52)))
      field.setMatrixAt(visible++, mat.makeBasis(xu, yu, nz).setPosition(pos))
    }
    field.count = visible
    field.instanceMatrix.needsUpdate = true
  }
}

export function wetWindscreen(native, resources) {
  const group = native.getObjectByName('Wipers')
  if (!group || !group.children.length) return null
  let blades = null, rain = null, phase = 0, value = 0, frequency = 0
  function prepare(optical = false) {
    blades ??= group.children.map(part => sweep(part, resources))
    if (!optical) rain ??= rainGlass(native, resources)
  }
  function pose(at) {
    phase = at
    value = .5 - .5 * Math.cos(phase * TAU)
    for (const blade of blades) blade.move(value)
  }
  return {
    group, prepare, pose,
    // The optical pass takes its footprint from the same 3D keyframes as
    // the rubber, including its bow, contact width and opposed end caps.
    get rubber() { return blades[group.children.findIndex(p => p.name === 'Blade_10')].keys },
    get phase() { return phase },
    get frequency() { return frequency },
    get swept() { return value },
    update(state, dt) {
      if (!blades && state.rain <= .025) return
      if (!blades) prepare()
      const active = state.rain > .025
      frequency = active || phase > 0 ? .654 + state.rain * .518 : 0
      if (frequency) {
        const next = phase + dt * frequency
        pose(next < 1 ? next : active ? next % 1 : 0)
      }
      rain?.(state, dt, value)
    },
  }
}
