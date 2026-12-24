import * as THREE from 'three'
import { random, smooth } from './math.js'
import { bakeFleet, fleetContact, fleetLOD, fleetMaterial } from './fleet-craft.js'

const V = THREE.Vector3
const M = THREE.Matrix4
const Color = THREE.Color
const palette = [
  0xc3c8cc, 0x17406d, 0x1c493f, 0xadbac3, 0x932535, 0xe7e6dd, 0x777e84, 0x384659,
  0x84766c, 0x313941, 0x682837, 0xebe9df, 0x595c5e, 0x49555d, 0x236159, 0x24282d,
  0xcdc6b8, 0x84939a, 0xbcaa87, 0x536052, 0x274670, 0x54716b, 0x194f91, 0xa9442f,
]
// Centre of the load, roof height, lateral and longitudinal rack scales.
// The short commercial van already carries factory bars in the source model.
const mounts = {
  traffic: [.506, 1.465, .94, .875],
  van: [.592, 1.962, 1.02, 1.23],
  estate: [.791, 1.523, 1.068, 1.05],
  city: [.476, 1.425, .913, .847],
}

function geometry(vertices, normals, triangles, colors) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setIndex(triangles)
  if (normals) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  else geo.computeVertexNormals()
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeBoundingSphere()
  return geo
}

// Convert each original glTF into two stationary, indexed surfaces. The rigid
// wheel skin was exported in bind position. Its local vertices already include
// the four hub offsets, so parked instances require no skeleton or bone texture.
function staticSurfaces(scene, gpu) {
  const p = new V(), n = new V(), c = new Color()
  const transform = new M(), normals = new THREE.Matrix3()
  const make = () => ({ xyz: [], nrm: [], tri: [], rgb: [] })
  const paint = make(), trim = make()
  const steering = []
  const native = new M().makeRotationY(-Math.PI / 2)
  scene.updateMatrixWorld(true)
  scene.traverse(m => {
    if (!m.isMesh) return
    const name = m.material.name
    const data = name === 'Paint' ? paint : trim
    const { index, attributes: attr } = m.geometry
    const base = data.xyz.length / 3
    transform.multiplyMatrices(native, m.matrixWorld)
    normals.getNormalMatrix(transform)
    for (let i = 0; i < attr.position.count; i++) {
      p.fromBufferAttribute(attr.position, i).applyMatrix4(transform).toArray(data.xyz, data.xyz.length)
      n.fromBufferAttribute(attr.normal, i).applyNormalMatrix(normals).toArray(data.nrm, data.nrm.length)
      if (data === trim) {
        if (gpu) {
          const bone = m.skeleton?.bones[attr.skinIndex.getX(i)]
          // Front wheel bones sit at the origin of their steering link.
          steering.push(bone?.parent.name.startsWith('Steer_') ? -bone.parent.position.z : 0)
        }
        if (name === 'Brake') c.setHex(0x9a1016)
        else if (name === 'Headlamp') c.setHex(0xb9c6c2)
        else if (attr.color) c.fromBufferAttribute(attr.color, i)
        else c.copy(m.material.color)
        c.toArray(data.rgb, data.rgb.length)
      }
    }
    for (let i = 0; i < index.count; i++) data.tri.push(base + index.getX(i))
  })
  const hardware = geometry(trim.xyz, trim.nrm, trim.tri, trim.rgb)
  if (gpu) hardware.setAttribute('steerHub', new THREE.Float32BufferAttribute(steering, 1))
  return [geometry(paint.xyz, paint.nrm, paint.tri), hardware]
}

// Distant bodies retain the original cars' roofline, width, wheel openings
// and principal glass surfaces. Spatial clustering is done once per silhouette
// in vehicle-local metres, and never merges a tyre, its hub or a window.
function simplified(src) {
  const { position, normal, color, fleetPart } = src.attributes
  const representatives = fleetPart ? [] : null
  const cells = new Map(), index = new Int32Array(position.count).fill(-1)
  const points = [], normals = [], colors = [], tris = [], counts = []
  const c = new Color(), temp = new V()
  const keep = new Set([0x26373e, 0x181b20, 0xa8a9ae, 0x080d11, 0x9e0610, 0xf1ebdd, 0xb9c6c2])
  const precise = new Set([0xf1ebdd, 0xe2b536, 0xb9c6c2, 0x9a1016, 0x9e0610, 0xb4c9ca, 0xfa973a])
  if (fleetPart) for (const hex of [...precise, 0x161c23, 0x687078, 0xc7d0d6]) keep.add(hex)
  for (let i = 0; i < position.count; i++) {
    const dye = color ? c.fromBufferAttribute(color, i).getHex() : 0
    if (color && !keep.has(dye)) continue
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    // The plates and the Mésange lenses are shorter than one cell. Keep
    // their outlines and UV bounds through the distant transition.
    const finish = fleetPart ? dye * 16 + fleetPart.getX(i) : dye
    const key = fleetPart && precise.has(dye) ? -1 - i :
      finish * 262144 + Math.round(32 + x / .182) * 4096
      + Math.round(y / .177) * 64 + Math.round(32 + z / .236)
    let k = cells.get(key)
    if (k === undefined) {
      k = counts.length
      cells.set(key, k)
      representatives?.push(i)
      points.push(0, 0, 0)
      normals.push(0, 0, 0)
      if (color) c.toArray(colors, k * 3)
      counts.push(0)
    }
    const off = k * 3
    points[off] += x
    points[off + 1] += y
    points[off + 2] += z
    normals[off] += normal.getX(i)
    normals[off + 1] += normal.getY(i)
    normals[off + 2] += normal.getZ(i)
    counts[k]++
    index[i] = k
  }
  for (let k = 0; k < counts.length; k++) {
    const off = k * 3
    temp.fromArray(points, off).multiplyScalar(1 / counts[k]).toArray(points, off)
    temp.fromArray(normals, off)
    if (temp.lengthSq() < 1e-8) temp.set(0, 1, 0)
    temp.normalize().toArray(normals, off)
  }
  const ids = src.index.array
  for (let i = 0; i < ids.length; i += 3) {
    const a = index[ids[i]], b = index[ids[i + 1]], d = index[ids[i + 2]]
    if (a < 0 || b < 0 || d < 0 || a === b || b === d || d === a) continue
    tris.push(a, b, d)
  }
  const far = geometry(points, normals, tris, color ? colors : null)
  return fleetPart ? fleetLOD(src, far, representatives) : far
}

// Each complete rack or ladder is a single mesh. These details stay off the
// distant cars and are instanced across all nearby vehicle silhouettes.
function loadGeometry(kind) {
  const points = [], colors = [], tris = [], c = new Color()
  const point = (x, y, z, tint) => {
    points.push(x, y, z)
    c.setHex(tint).toArray(colors, colors.length)
  }
  const box = (x, y, z, dx, dy, dz, tint) => {
    for (const [a, b, d] of [[1,2,3],[-1,3,2],[2,3,1],[-2,1,3],[3,1,2],[-3,2,1]]) {
      const o = points.length / 3
      for (const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const axis = []
        axis[Math.abs(a)] = Math.sign(a)
        axis[b] = s
        axis[d] = t
        point(x + dx * .5 * axis[1], y + dy * .5 * axis[2], z + dz * .5 * axis[3], tint)
      }
      tris.push(o, o+1, o+2, o, o+2, o+3)
    }
  }
  if (kind === 'ladder') {
    for (const sign of [-1, 1]) {
      box(-.239 + sign * .213, .042, 0, .029, .074, 2.26, 0xb5b7b1)
      for (const z of [-1.128, 1.128]) box(-.239 + sign * .213, .041, z, .032, .077, .042, 0x474e51)
    }
    for (let i = 0; i < 9; i++) box(-.239, .041, i * .244 - .976, .41, .033, .037, 0x848887)
    for (const sign of [-1, 1]) box(-.239, .085, sign * .74, .465, .016, .038, 0x965529)
  } else {
    for (const sign of [-1, 1]) {
      for (const end of [-1, 1]) box(end * .536, .018, sign * .447, .066, .085, .107, 0x202327)
      box(0, .066, sign * .447, 1.295, .033, .058, 0x848c91)
    }
    if (kind === 'box') {
      const stations = [
        [-.895, .094, .135, .157], [-.812, .257, .102, .181], [-.62, .309, .088, .24],
        [-.351, .329, .083, .304], [.24, .34, .083, .341], [.613, .329, .089, .312],
        [.816, .312, .104, .268], [.872, .261, .124, .229],
      ]
      const start = points.length / 3
      for (const [z,w,lo,hi] of stations) {
        const base = points.length / 3
        for (const [x,v] of [[-.8,0],[.8,0],[1,.27],[.98,.43],[.86,.84],[.53,1],
                            [-.53,1],[-.86,.84],[-.98,.43],[-1,.27]]) {
          point(x * w, lo + v * (hi - lo), z, v < .42 ? 0x161a20 : 0xadb3b6)
        }
        if (base > start) for (let j = 0; j < 10; j++) {
          const i = base + j, k = base + (j + 1) % 10
          tris.push(i-10, k-10, k, i-10, k, i)
        }
      }
      const last = points.length / 3 - 10
      for (let j = 1; j < 9; j++) tris.push(start, start+j+1, start+j, last, last+j, last+j+1)
    }
  }
  return geometry(points, null, tris, colors)
}

export function parkedVehicles(prototypes, specs, ground, rows, { distance = 195, detail = 62, stage } = {}) {
  const root = new THREE.Group()
  root.name = 'Stationnement'
  const gpu = stage?.backend === 'WebGPU'
  const paint = gpu ? fleetMaterial(stage, 'paint') : new THREE.MeshStandardMaterial({ metalness: .48, roughness: .263, side: THREE.DoubleSide })
  const trim = gpu ? fleetMaterial(stage, 'trim') : new THREE.MeshStandardMaterial({ metalness: .21, roughness: .43, vertexColors: true, side: THREE.DoubleSide })
  const load = gpu ? fleetMaterial(stage, 'rack') : trim
  const shadow = gpu ? fleetContact(stage) : new THREE.MeshBasicMaterial({ color: 0x07080b, map: ground, transparent: true,
    opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const bins = new Map()
  const typed = new Map()
  const accessories = new Map()
  const layers = []
  const stats = { active: 0, detailed: 0, calls: 0, triangles: 0 }
  const angles = new THREE.Euler()
  const q = new THREE.Quaternion()
  const one = new V(1,1,1)
  const grid = 92
  const cellKey = (x,z) => (x + 32768) * 65536 + z + 32768
  const add = (name, geo, mat, count, shade) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count))
    if (gpu) {
      m.parkedSlots = new Array(count)
      geo.setAttribute('fleetPose', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3))
      if (mat === shadow) geo.setAttribute('footprint', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4))
    }
    m.name = name
    m.count = 0
    m.visible = false
    m.frustumCulled = false
    if (mat !== shadow) {
      if (m.instanceColor === null) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * 3), 3)
      }
      m.castShadow = !!shade
      m.receiveShadow = !!shade
    }
    root.add(m)
    layers.push(m)
    return m
  }
  for (const r of rows) {
    const spec = specs[r.id]
    if (!spec || !Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.z))
      throw new Error('Invalid parked vehicle row ' + JSON.stringify(r))
    // Survey seeds progress arithmetically along a row. Scramble before
    // the first palette draw so the colours don't repeat every few bays.
    const seed = r.seed ?? (Math.imul(Math.round(r.x * 91), 2713) ^ Math.imul(Math.round(r.z * 77), 1721))
    const rng = random(Math.imul(seed ^ (seed >>> 16), 0x9e3779b1))
    const van = r.id === 'van'
    const tint = r.paint ?? (van && rng() < .72 ? 0xe2e1da : palette[Math.floor(rng() * palette.length)])
    let rack = r.rack
    if (rack === undefined) rack = rng() < (van ? .349 : r.id === 'estate' ? .284 : .127)
    if (rack === true) rack = van ? 'ladder' : rng() < .46 ? 'box' : 'bars'
    // Keep the visual corners within 10 cm of the surveyed footprint.
    // Move on the existing grade so contact, rack and shell stay together.
    // On steep bays even a centimetre can put one tyre over a kerb.
    const freedom = 1 - smooth(.035,.065,Math.hypot(r.pitch || 0,r.roll || 0))
    const yaw = (r.yaw || 0) + (rng() - .5) * .052 * freedom
    const matrix = new M().compose(new V(r.x, r.y + .008, r.z),
      q.setFromEuler(angles.set(r.pitch || 0, yaw, r.roll || 0, 'YXZ')), one)
    matrix.multiply(new M().makeTranslation(0,0,(rng() - .5) * .056 * freedom))
    const pad = matrix.clone().multiply(new M().makeTranslation(0,.016,0))
      .scale(new V(spec.width * 1.454, 1, spec.length * 1.244))
    const row = { x: r.x, z: r.z, matrix, pad, color: new Color(tint), trim: new Color().setScalar(.77 + rng() * .34) }
    if (!typed.has(r.id)) typed.set(r.id, { count: 0 })
    row.parts = typed.get(r.id)
    row.parts.count++
    if (['box','ladder','bars'].includes(rack)) {
      const [z,y,xs,zs] = mounts[r.id]
      row.roof = matrix.clone().multiply(new M().makeTranslation(0,y,z)).scale(new V(xs,1,zs))
      row.tint = new Color().setScalar(rack === 'box' && rng() < .69 ? .17 : .81)
      if (!accessories.has(rack)) accessories.set(rack, { count: 0 })
      row.rack = accessories.get(rack)
      row.rack.count++
    }
    if (gpu) row.pose = [Math.cos(yaw), Math.sin(yaw), rng()]
    const key = cellKey(Math.floor(r.x / grid), Math.floor(r.z / grid))
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key).push(row)
  }
  for (const [id, group] of typed) {
    const source = prototypes[id + '_lod']
    const [panels, hardware] = staticSurfaces(source, gpu)
    if (gpu) {
      const hub = source.getObjectByName('Wheel_RL').position
      const spec = { ...specs[id], radius: hub.y }
      group.footprint = [spec.width, spec.length, Math.abs(hub.z), spec.wheelbase / 2]
      bakeFleet(panels, spec)
      bakeFleet(hardware, spec)
    }
    group.near = [
      add(id + ' / Paint', panels, paint, group.count, true),
      add(id + ' / Trim', hardware, trim, group.count, true),
    ]
    group.far = [
      add(id + ' / Distant paint', simplified(panels), paint, group.count),
      add(id + ' / Distant trim', simplified(hardware), trim, group.count),
    ]
  }
  for (const [name, group] of accessories) {
    const geo = loadGeometry(name)
    group.mesh = add('Rack / ' + name, gpu ? bakeFleet(geo) : geo, load, group.count)
  }
  const pads = add('Contact patches', new THREE.PlaneGeometry(1,1).rotateX(-Math.PI * .5), shadow, rows.length)
  let lastX = Infinity, lastZ = Infinity, lastDistance = -1, lastDetail = -1
  const write = (target, row, matrix, color) => {
    // All attributes of a surveyed car are immutable. Reusing the same
    // slot keeps both the GPU buffers and its visibility bounds valid.
    if (gpu) {
      if (target.count < target.parkedValid && target.parkedSlots[target.count] === row) {
        target.count++
        return
      }
      target.parkedSlots[target.count] = row
      target.parkedDirty = true
    }
    target.setMatrixAt(target.count, matrix)
    if (color) target.setColorAt(target.count, color)
    if (gpu) {
      const { fleetPose, footprint } = target.geometry.attributes
      const p = row.pose, f = row.parts.footprint
      fleetPose.setXYZ(target.count, p[0], p[1], p[2])
      if (footprint) footprint.setXYZW(target.count, f[0], f[1], f[2], f[3])
    }
    target.count++
  }
  function update(focus, limit = distance, near = detail) {
    const { x, z } = focus
    if (limit === lastDistance && near === lastDetail && (x - lastX) ** 2 + (z - lastZ) ** 2 < 1.4) return stats
    lastX = x
    lastZ = z
    lastDistance = limit
    lastDetail = near
    stats.active = stats.detailed = stats.triangles = stats.calls = 0
    root.visible = limit > 0
    for (const m of layers) {
      // Only trust the last submitted prefix. A culled mesh may still
      // have a deferred upload when the visible row count shrinks.
      if (gpu) m.parkedValid = m.count
      m.count = 0
      m.visible = false
    }
    if (!root.visible) return stats
    const close2 = near * near, max2 = limit * limit
    const xmin = Math.floor((x - limit) / grid), xmax = Math.floor((x + limit) / grid)
    const zmin = Math.floor((z - limit) / grid), zmax = Math.floor((z + limit) / grid)
    for (let ix = xmin; ix <= xmax; ix++) for (let iz = zmin; iz <= zmax; iz++) {
      const batch = bins.get(cellKey(ix, iz))
      if (!batch) continue
      for (const row of batch) {
        const r2 = (x - row.x) ** 2 + (z - row.z) ** 2
        if (r2 > max2) continue
        const close = r2 < close2
        const pair = close ? row.parts.near : row.parts.far
        write(pair[0], row, row.matrix, row.color)
        write(pair[1], row, row.matrix, row.trim)
        write(pads, row, row.pad)
        if (row.rack && close) write(row.rack.mesh, row, row.roof, row.tint)
        stats.active++
        if (close) stats.detailed++
      }
    }
    for (const m of layers) {
      if (!m.count) continue
      m.visible = true
      stats.calls++
      stats.triangles += m.count * m.geometry.index.count / 3
      if (gpu && !m.parkedDirty) continue
      if (gpu) m.parkedDirty = false
      const { fleetPose, footprint } = m.geometry.attributes
      for (const buffer of [m.instanceMatrix, m.instanceColor, fleetPose, footprint]) if (buffer) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, m.count * buffer.itemSize)
        buffer.needsUpdate = true
      }
    }
    return stats
  }
  function dispose() {
    root.removeFromParent()
    for (const m of layers) { m.geometry.dispose(); m.dispose() }
    paint.dispose()
    if (load !== trim) load.dispose()
    trim.dispose()
    shadow.dispose()
    bins.clear()
  }
  return { root, update, stats, dispose }
}
