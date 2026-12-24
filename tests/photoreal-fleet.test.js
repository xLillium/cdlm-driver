import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Color, Euler, Matrix4, Vector3, Vector4, ZeroFactor } from 'three'
import { uniform, vec3 } from 'three/tsl'
import { loadMap } from '../qa/map.mjs'
import { trafficSpecs } from '../src/vehicles.js'
import { parkedVehicles } from '../src/vehicle_parking.js'

const loader = new GLTFLoader()
const models = {}
for (const id of Object.keys(trafficSpecs)) {
  const bytes = await readFile(new URL('../public/assets/vehicle_' + id + '_lod.glb', import.meta.url))
  models[id + '_lod'] = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene
}

function parking(rows) {
  const stage = {
    backend: 'WebGPU',
    optics: { wetness: uniform(0), rain: uniform(0), night: uniform(0), sunDir: uniform(new Vector3(0,1,0)) },
    skylight: { sky: uniform(new Color()), openness: uniform(1) },
    skyIBL: { environment: vec3(0), specular: () => vec3(0) },
    lamps: { sample: uniform(new Vector4()), color: uniform(new Color()) },
  }
  const original = globalThis.document
  const draw = new Proxy({}, { get: () => () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => draw }) }
  try {
    return parkedVehicles(models, trafficSpecs, null, rows, { stage })
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
}

test('parked steering uses only front bind points and survives WebGPU clustering', () => {
  const ids = Object.keys(trafficSpecs)
  const rows = Array.from({ length: 60 }, (_, i) => ({
    id: ids[i % 4], x: i % 12, y: 0, z: Math.floor(i / 12), yaw: 0,
    rack: [false, 'ladder', 'box', 'bars'][i % 4],
  }))
  const park = parking(rows)
  const close = { ...park.update({ x: 0, z: 0 }) }
  const far = park.update({ x: 107, z: 0 })
  console.log('WebGPU parking', close, far)
  assert.ok(close.calls === 12 && close.triangles < 470000)
  assert.ok(far.calls === 9 && far.triangles < 112000)
  for (const id of ids) for (const part of ['Trim','Distant trim']) {
    const mesh = park.root.getObjectByName(id + ' / ' + part)
    const { steerHub, position, fleetPart } = mesh.geometry.attributes
    assert.equal(steerHub.data, fleetPart.data)
    const sides = new Set()
    for (let i = 0; i < position.count; i++) {
      const pivot = steerHub.getX(i)
      if (!pivot) continue
      sides.add(Math.sign(pivot))
      assert.ok(Math.abs(position.getZ(i) + fleetPart.getY(i)) < .36)
      assert.ok(Math.abs(position.getX(i) - pivot) < .13)
    }
    assert.equal(sides.size, 2)
  }
  assert.equal(park.root.getObjectByName('Contact patches').material.blendSrcAlpha, ZeroFactor)
  park.dispose()
})

test('rendered parking stays on the survey grade and within 10 cm of every collision corner', () => {
  const net = loadMap()
  const park = parking(net.parked)
  const matrix = new Matrix4(), surveyed = new Matrix4(), p = new Vector3(), q = new Vector3()
  let worst = 0, residual = 0
  for (const row of net.parked) {
    const { width, length, wheelbase } = trafficSpecs[row.id]
    park.update(row, 1, 1)
    const paint = park.root.getObjectByName(row.id + ' / Paint')
    assert.equal(paint.count, 1)
    paint.getMatrixAt(0, matrix)
    surveyed.makeRotationFromEuler(new Euler(row.pitch,row.yaw,row.roll,'YXZ')).setPosition(row.x,row.y + .008,row.z)
    for (const a of [-1,1]) for (const b of [-1,1]) {
      p.set(a * width / 2,0,b * length / 2)
      worst = Math.max(worst, q.copy(p).applyMatrix4(surveyed).distanceTo(p.applyMatrix4(matrix)))
      p.set(a * width * .433,0,b * wheelbase / 2).applyMatrix4(matrix)
      residual = Math.max(residual, Math.abs(net.height(p.x,p.z) + (row.lift ?? 0) - (p.y - .008)))
    }
  }
  console.log('Maximum corner offset and wheel residual (m)', worst, residual)
  assert.ok(worst > .04 && worst < .1)
  assert.ok(residual < .036)
  park.dispose()
})
