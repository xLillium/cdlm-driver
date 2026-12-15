import * as T from 'three/webgpu'
import { attribute } from 'three/tsl'
import { depthMesh } from './shadows.js'

// The original body and wheels are split by Blender finish. Each island is
// independent, so per-vertex PBR values interpolate only within one finish.
// Keep the original groups and their pivots for steering, travel and rolling.
export function bakeFinish(group, material, resources, spans) {
  const parts = group.children.filter(p => {
    const m = p.material
    return p.isMesh && p.geometry.index && m.isMeshPhysicalMaterial && !m.map &&
      !m.transparent && !m.emissive.getHex() && !m.name.startsWith('01') &&
      !m.normalMap && !m.vertexColors && !m.transmission && m.side === T.DoubleSide
  })
  if (parts.length < 2) return
  const size = parts.reduce((n, p) => n + p.geometry.attributes.position.count, 0)
  const length = parts.reduce((n, p) => n + p.geometry.index.count, 0)
  const pos = new Float32Array(size * 3)
  const normal = new Float32Array(size * 3)
  const color = new Float32Array(size * 3)
  const finish = new Float32Array(size * 4)
  const enamel = new Float32Array(size)
  const indices = size > 65535 ? new Uint32Array(length) : new Uint16Array(length)
  const geom = new T.BufferGeometry()
  const transform = new T.Matrix3(), v = new T.Vector3()
  // A second index stream references just the original shadow casters.
  // This keeps trim and wheel hardware out of the depth pass.
  const lengthSun = parts.reduce((n, p) => n + (p.castShadow ? p.geometry.index.count : 0), 0)
  const solar = new indices.constructor(lengthSun)
  let start = 0, k = 0, s = 0
  for (const part of parts) {
    part.updateMatrix()
    transform.getNormalMatrix(part.matrix)
    const m = part.material
    const {attributes: a, index} = part.geometry
    // Keep the glTF finish number across the merge. The renderer is only
    // known later, when the stage can request the extra WebGPU streams.
    spans?.push({ start, count: a.position.count, id: parseInt(m.name, 10) })
    // The pinstripe finish is also used on the rims. Only the body carries
    // the continuous field across the ivory, gold and ink of the livery.
    if (group.name === 'RIVE_37_GT_Surface' && /^(02|04|25) /.test(m.name)) {
      enamel.fill(1, start, start + a.position.count)
    }
    for (let i = 0; i < a.position.count; i++) {
      const j = start + i
      v.fromBufferAttribute(a.position, i).applyMatrix4(part.matrix).toArray(pos, j * 3)
      v.fromBufferAttribute(a.normal, i).applyNormalMatrix(transform).toArray(normal, j * 3)
      m.color.toArray(color, j * 3)
      finish[4*j] = m.metalness
      finish[4*j+1] = m.roughness
      finish[4*j+2] = m.clearcoat
      finish[4*j+3] = m.clearcoatRoughness
    }
    for (let i = 0; i < index.count; i++) indices[k++] = start + index.getX(i)
    if (part.castShadow) {
      solar.set(indices.subarray(k - index.count, k), s)
      s += index.count
    }
    start += a.position.count
    part.removeFromParent()
  }
  geom.setIndex(new T.BufferAttribute(indices, 1))
  geom.setAttribute('position', new T.BufferAttribute(pos, 3))
  geom.setAttribute('normal', new T.BufferAttribute(normal, 3))
  geom.setAttribute('color', new T.BufferAttribute(color, 3))
  geom.setAttribute('finish', new T.BufferAttribute(finish, 4))
  geom.setAttribute('enamel', new T.BufferAttribute(enamel, 1))
  const mesh = new T.Mesh(geom, material)
  mesh.name = group.name + ' · fittings'
  mesh.receiveShadow = true
  if (s > 0) {
    const shadow = new T.BufferGeometry()
    shadow.setAttribute('position', geom.attributes.position)
    shadow.setIndex(new T.BufferAttribute(solar, 1))
    group.add(depthMesh(shadow, group.name))
    resources.push(shadow)
  }
  group.add(mesh)
  resources.push(geom)
  return mesh
}

export function batchRive(native, resources) {
  const finish = attribute('finish', 'vec4')
  const mat = new T.MeshPhysicalNodeMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.name = 'RIVE · metal, hide, rubber and enamel'
  mat.metalnessNode = finish.x
  mat.roughnessNode = finish.y
  mat.clearcoatNode = finish.z
  mat.clearcoatRoughnessNode = finish.w
  resources.push(mat)
  const batches = []
  for (const key of ['RIVE_37_GT_Surface', 'Wheel_FL_Surface', 'Wheel_FR_Surface',
    'Wheel_RL_Surface', 'Wheel_RR_Surface', 'Handwheel']) {
    const group = native.getObjectByName(key)
    if (!group) continue
    const spans = []
    const mesh = bakeFinish(group, mat, resources, spans)
    if (mesh) batches.push({ mesh, spans })
  }
  return batches
}
