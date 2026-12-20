import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3, Color, Matrix4, Texture, Scene } from 'three'
import { vehicleFactory, vehicleSpecs, trafficSpecs } from '../../src/vehicles.js'
import { trafficFinish } from '../../src/vehicle_traffic.js'
import { SUN_LAYER } from '../../src/shadows.js'
import { Driver, STEP } from '../../src/driving.js'
import { paintTextures, paintExposure } from '../../src/vernis.js'

// This test exercises the rig without needing a GPU. The companion viewer
// checks the real CanvasTexture, lights, glass and reflections in Chromium.
const draw = new Proxy({}, {
  get(_t, name) {
    if (name === 'createRadialGradient') return () => ({ addColorStop() {} })
    return () => {}
  },
})
globalThis.document = { createElement: () => ({ getContext: () => draw }) }

const loader = new GLTFLoader()
const keys = ['rive', 'hatch', 'super', 'driver', 'rive_lod', 'hatch_lod', 'super_lod', 'rive_cabin',
  ...Object.keys(trafficSpecs).map(id => id + '_lod')]
const models = {}
let riveDigest = ''
for (const key of keys) {
  const name = key === 'rive' ? 'Rive37' : 'vehicle_' + key
  const bytes = await readFile(new URL('../../public/assets/' + name + '.glb', import.meta.url))
  if (key === 'rive') riveDigest = createHash('sha256').update(bytes).digest('hex')
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  models[key] = (await loader.parseAsync(data, '')).scene
}
const make = vehicleFactory(models)

test('mounted passing beam keeps its lighting pipeline, alignment and lifetime through hidden captures', () => {
  const car = make('rive')
  const scene = new Scene()
  scene.add(car.root)
  car.mountBeam(scene)
  car.mountBeam(scene)
  const beam = car.headlights
  assert.equal(scene.children.length, 2)
  for (const [lights, visible] of [[false, true], [true, true], [true, false], [false, false]]) {
    car.root.visible = visible
    car.root.position.set(lights ? 123 : 22, 44.68, visible ? -97 : 635)
    car.root.rotation.set(.071, visible ? -.27 : 2.85, -.032, 'YXZ')
    car.update({ lights, pitch: .027, roll: -.06, night: 1 }, .01)
    scene.updateMatrixWorld()
    const active = []
    scene.traverseVisible(o => { if (o.isLight) active.push(o) })
    assert.deepEqual(active, [beam])
    if (lights) assert.ok(beam.intensity > 1000)
    else assert.equal(beam.intensity, 0)
    for (const o of [beam, beam.target]) {
      const expected = o.position.clone().applyMatrix4(car.body.matrixWorld)
      near(new Vector3().setFromMatrixPosition(o.matrixWorld).distanceTo(expected), 0)
    }
  }
  car.dispose()
  assert.equal(scene.children.length, 0)
})
const near = (a, b, tol = .00001) => assert.ok(Math.abs(a - b) < tol, a + ' expected near ' + b)

test('visual contact follows the true RIVE tyre geometry through lock, roll and pitched roads', () => {
  const car = make()
  const check = {
    height(x,z) { return 53 + .074 * x - .123 * z },
  }
  let worst = 0, measuredGap = 0, measuredPenetration = 0
  for (let k = 0; k < 48; k++) {
    const t = k * .13, yaw = k * .29
    const x = t * 1.73, z = t * -.58
    const pitch = Math.atan(-Math.sin(yaw) * .074 + Math.cos(yaw) * .123)
    const bank = Math.atan(Math.cos(yaw) * .074 + Math.sin(yaw) * .123)
    car.root.position.set(x, check.height(x,z) + .006, z)
    car.root.rotation.set(pitch, yaw, bank, 'YXZ')
    car.update({
      steer: Math.sin(t) * .64, pitch: .022 * Math.sin(t), roll: .037 * Math.cos(t),
      compression: [.021,-.021,.031,-.032], speed: 22,
    }, STEP)
    const rotation = car.wheels.map(w => w.wheel.rotation.z)
    const snap = car.body.getWorldPosition(new Vector3())
    const rows = car.ground(check, true)
    assert.deepEqual(rows.map(r => r.key), ['FL','FR','RL','RR'])
    assert.deepEqual(rows, car.ground(check, true))
    car.root.updateMatrixWorld(true)
    near(car.body.getWorldPosition(new Vector3()).distanceTo(snap), 0)
    for (const [i, row] of rows.entries()) {
      const w = car.wheels[i]
      near(w.wheel.getWorldPosition(new Vector3()).distanceTo(row.hub), 0)
      near(w.wheel.rotation.z, rotation[i])
      if (w.steer) near(w.steer.rotation.y, Math.sin(t) * .64)
      let rubber
      w.wheel.traverse(o => { if (o.material?.name.startsWith('11')) rubber = o })
      const p = rubber.geometry.attributes.position
      const pt = new Vector3()
      let nearest = Infinity
      for (let j = 0; j < p.count; j++) {
        pt.fromBufferAttribute(p, j).applyMatrix4(rubber.matrixWorld)
        nearest = Math.min(nearest, pt.y - check.height(pt.x, pt.z))
      }
      worst = Math.max(worst, Math.abs(row.residual))
      measuredGap = Math.max(measuredGap, nearest)
      measuredPenetration = Math.max(measuredPenetration, -nearest)
      assert.equal(row.limited, false)
    }
  }
  console.log('tyre residual, actual mesh gap and penetration (mm)',
    [worst, measuredGap, measuredPenetration].map(v => +(v * 1000).toFixed(4)))
  assert.ok(worst < .00004 && measuredGap < .00046 && measuredPenetration < .0001)
  car.dispose()
})

test('curb contact, sample-only terrain API and suspension limits remain local to each wheel', () => {
  const car = make()
  car.update({ steer: .12, hand: 1, speed: 10 }, .02)
  const curb = { sample: (x, z) => ({ y: x < -.81 && z < 0 ? .106 : 0 }) }
  const rows = car.ground(curb, true)
  near(rows[0].correction, .106)
  near(rows[0].residual, 0)
  assert.ok(rows.slice(1).every(row => Math.abs(row.correction) < .000001))
  const cliff = car.ground({ height: () => -3 }, true)
  assert.ok(cliff.every(row => row.limited && row.residual > 2.8))
  assert.ok(cliff.every(row => row.travel >= -.1181 && row.travel <= .1361))
  assert.ok(car.ground({ height: () => .007 }, true).every(row => Math.abs(row.residual) < .00001))
  car.dispose()
})
const stats = scene => {
  let triangles = 0, batches = 0
  scene.traverse(m => {
    if (!m.isMesh) return
    const index = m.geometry.index
    if (index) triangles += index.count / 3
    else triangles += m.geometry.attributes.position.count / 3
    batches++
  })
  return { triangles, batches }
}

// Clipping a face on the shut line creates new triangles, but should
// neither delete area from the finish nor leave a second copy underneath.
function surfaceArea(mesh) {
  const { index, attributes: { position } } = mesh.geometry
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let area = 0
  for (let i=0; i<index.count; i+=3) {
    a.fromBufferAttribute(position,index.getX(i))
    b.fromBufferAttribute(position,index.getX(i+1))
    c.fromBufferAttribute(position,index.getX(i+2))
    area += b.sub(a).cross(c.sub(a)).length() * .5
  }
  return area
}

test('RIVE master and each closed surface are preserved after splitting the wheel and doors', () => {
  assert.equal(riveDigest, '3ee0a4f8a1c50bffbb5df895ad2a6ef51a4d91fa9015f7899b96386f52cbeb09')
  const car = make()
  const original = car.controls.original
  assert.equal(original.children.length, 4)
  assert.equal(stats(models.rive).triangles, 233144)
  const added = { 1:910, 5:48, 10:48, 13:108, 16:128 }
  const source = models.rive.getObjectByName('RIVE_37_GT_Surface')
  const panel = car.native.getObjectByName(source.name)
  for (const mesh of panel.children) {
    const n = added[parseInt(mesh.material.name,10)]
    if (!n) continue
    const master = source.children.find(m => m.material.name === mesh.material.name)
    assert.equal(mesh.geometry.index.count - master.geometry.index.count,n*3,mesh.material.name)
    near(surfaceArea(mesh),surfaceArea(master),1e-6)
  }
  assert.equal(stats(car.native).triangles, 233144 + Object.values(added).reduce((a,b) => a+b,0))
  assert.equal(original.getObjectByName('RIVE_Wheel_10').geometry.index.count / 3, 56 * 8 * 2)
  assert.ok(original.getObjectByName('RIVE_Wheel_06').geometry.index.count / 3 >= 100)
  assert.ok(original.getObjectByName('RIVE_Wheel_06').geometry.index.count / 3 < 140)
  car.dispose()
})

test('the RIVE rain bake follows every cut edge and duplicated door vertex', async () => {
  const raw = gunzipSync(await readFile(new URL('../../public/textures/vernis.bin.gz', import.meta.url)))
  const data = paintTextures(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
  const car = make()
  car.batchFinishes()
  const enamel = scene => scene.getObjectByName('RIVE_37_GT_Surface').children
    .find(o => o.material?.name.startsWith('01 ')).geometry
  assert.equal(paintExposure(enamel(models.rive),data.exposure),data.exposure)
  const geometry = enamel(car.native)
  const { position } = geometry.attributes
  const splits = geometry.userData.doorSplits
  const exposure = paintExposure(geometry,data.exposure)
  const original = data.exposure.count
  assert.equal(exposure.count,position.count)
  assert.equal(splits.length,3*(position.count-original))
  assert.deepEqual(exposure.array.subarray(0,original),data.exposure.array)
  let blended = 0, chained = 0, duplicated = 0
  const a = new Vector3(), b = new Vector3(), p = new Vector3()
  for (let i=original; i<position.count; i++) {
    const k = 3*(i-original), u = splits[k], v = splits[k+1], t = splits[k+2]
    assert.ok(u<i && v<i && t>=0 && t<=1)
    a.fromBufferAttribute(position,u)
    b.fromBufferAttribute(position,v)
    p.fromBufferAttribute(position,i)
    near(p.distanceTo(a.lerp(b,t)),0,2e-7)
    near(exposure.getX(i),(1-t)*exposure.getX(u)+t*exposure.getX(v),1e-7)
    if (u===v) duplicated++
    else if (exposure.getX(u)!==exposure.getX(v)) blended++
    if (u>=original || v>=original) chained++
  }
  assert.ok(blended && chained && duplicated)
  data.caps.dispose()
  data.tracks.dispose()
  car.dispose()
})

test('exiting clears the seat and steering-wheel gloves, entering restores them', () => {
  const car = make()
  const { driver, head, links, rotor } = car.controls
  for (const parked of [true, false]) {
    car.update({ parked, steer: .12 }, .016)
    assert.equal(driver.visible, !parked)
    assert.equal(head.visible, !parked)
    assert.ok(links.every(link => link.glove.visible === !parked))
    assert.ok(rotor.visible)
  }
  car.dispose()
})

for (const id of Object.keys(trafficSpecs)) {
  test(id + ' has four batches, independent skeletal motion and no shared paint', () => {
    const a = make(id, true), b = make(id, true)
    assert.equal(stats(a.native).batches, 4)
    assert.equal(stats(a.root).batches, 5)
    assert.ok(stats(a.native).triangles < 8000)
    const front = a.wheels[0].link.getWorldPosition(new Vector3())
    const rear = a.wheels[2].link.getWorldPosition(new Vector3())
    near(rear.z - front.z, a.wheelbase)
    const skin = a.native.getObjectByName('TrafficBatch')
    assert.ok(skin.isSkinnedMesh)
    assert.equal(skin.skeleton.bones[1], a.wheels[0].wheel)
    assert.notEqual(skin.skeleton.bones[1], b.wheels[0].wheel)
    a.update({ speed: 10, steer: .182 }, 1 / 60)
    near(a.wheels[0].steer.rotation.y, .182)
    near(b.wheels[0].steer.rotation.y, 0)
    near(b.wheels[0].wheel.rotation.z, 0)
    a.setPaint(0x415e93)
    assert.notEqual(a.paint.color.getHex(), b.paint.color.getHex())
    a.dispose()
    b.dispose()
  })
}

test('a parked street uses bounded instancing and colour, independent of traffic rigs', () => {
  const keys = Object.keys(trafficSpecs)
  const rows = Array.from({ length: 60 }, (_, i) => ({
    id: keys[i % 4], x: -18 + (i % 12) * 3, z: Math.floor(i / 12) * 5, y: .9, yaw: .194,
    rack: [false, 'ladder', 'box', 'bars'][i % 4], paint: 0xbb8855,
  }))
  const start = performance.now()
  const park = make.parked(rows)
  const a = park.update({ x: 0, z: 0 })
  console.log('parking build', (performance.now() - start).toFixed(2), 'ms, close', { ...a })
  assert.equal(a.active, rows.length)
  assert.equal(a.detailed, rows.length)
  assert.equal(a.calls, 12)
  assert.ok(a.triangles < 470000)
  const contact = park.root.getObjectByName('Contact patches')
  const panels = park.root.getObjectByName('estate / Paint')
  const m = new Matrix4(), color = new Color()
  panels.getColorAt(0, color)
  assert.equal(color.getHex(), 0xbb8855)
  assert.equal(contact.count, rows.length)
  contact.getMatrixAt(0, m)
  near(m.elements[13], .924)
  const b = park.update({ x: 107, z: 0 })
  console.log('distant', { ...b })
  assert.equal(b.active, rows.length)
  assert.equal(b.detailed, 0)
  assert.equal(b.calls, 9)
  assert.ok(b.triangles < 112000)
  park.root.traverse(o => {
    if (!o.isMesh) return
    assert.ok(o.isInstancedMesh)
    for (const k of Object.keys(o.geometry.attributes)) {
      assert.ok(o.geometry.getAttribute(k).array.every(Number.isFinite))
    }
  })
  assert.equal(park.update({ x: 430, z: -1300 }).active, 0)
  assert.equal(park.update({ x: 0, z: 0 }, 0).active, 0)
  assert.equal(park.update({ x: 0, z: 0 }).active, rows.length)
  park.dispose()
})

test('the exterior tint follows the camera after a reflection material swap', () => {
  const car = make()
  car.batchFinishes()
  const panes = []
  car.native.traverse(o => {
    if (o.isMesh && o.material.name.startsWith('13 ')) {
      o.material = o.material.clone()
      panes.push(o)
    }
  })
  assert.ok(panes.length)
  for (const state of [{ cockpit: true }, {}, { cockpit: true }, { cockpit: true, parked: true }]) {
    car.update(state)
    for (const pane of panes) assert.equal(pane.visible && pane.material.visible, !!state.parked || !state.cockpit)
  }
  for (const pane of panes) pane.material.dispose()
  car.dispose()
})

test('RIVE sweeps the original opposed wipers in rain and parks them when dry', () => {
  const car = make()
  assert.equal(car.glass.group.children.length, 3)
  const blade = car.glass.group.getObjectByName('Blade_10')
  const position = () => blade.geometry.attributes.position.array
  const initial = position().slice()
  const originalNormals = blade.geometry.attributes.normal.array.slice()
  car.glass.prepare()
  const geo=blade.geometry
  const drops=car.root.getObjectByName('Windscreen beads')
  assert.ok(drops && !drops.visible)
  car.glass.prepare()
  car.update({ rain: 1, cockpit: true }, .41)
  assert.equal(geo,blade.geometry)
  assert.equal(drops,car.root.getObjectByName('Windscreen beads'))
  assert.ok(drops.visible && drops.count>0)
  assert.ok(car.glass.swept > .95)
  assert.ok(position().some((v, i) => Math.abs(v - initial[i]) > .3))
  assert.ok(position().every(Number.isFinite))
  car.update({ rain: 0 }, 1)
  assert.equal(car.glass.swept, 0)
  assert.equal(drops.visible,false)
  assert.deepEqual(position(), initial)
  assert.deepEqual(geo.attributes.normal.array, originalNormals)
  const { position: p, normal: n } = geo.attributes
  const versions = [p.version, n.version]
  car.update({ rain: 0 }, 1 / 60)
  assert.deepEqual([p.version, n.version], versions)
  const reference = new Map(), a = new Vector3(), b = new Vector3()
  for (const part of car.glass.group.children) {
    reference.set(part, part.geometry.clone())
    part.geometry.computeVertexNormals = () => assert.fail('Unexpected normal rebuild while moving')
  }
  for (let frame = 0; frame < 60; frame++) {
    car.update({ rain: 1 }, 1 / 60)
    for (const part of car.glass.group.children) {
      const ref = reference.get(part), { normal, position } = part.geometry.attributes
      ref.attributes.position.array.set(position.array)
      ref.computeVertexNormals()
      for (let i = 0; i < normal.count; i++) {
        a.fromBufferAttribute(normal, i)
        b.fromBufferAttribute(ref.attributes.normal, i)
        assert.ok(a.length() > .7 && a.length() < 1.001)
        assert.ok(a.angleTo(b) < Math.PI / 180, 'Surface direction changed by over one degree')
      }
    }
  }
  for (const geo of reference.values()) geo.dispose()
  car.dispose()
})

test('the original RIVE tyre surfaces follow the signed contact paths of the 120 Hz driver', () => {
  const map = {
    getStart: () => ({ x: 0, z: 0, yaw: 0, y: 0 }),
    map: { bounds: [-1e4,-1e4,1e4,1e4] }, height: () => 0, nearest: () => null,
    sample: () => ({ y: 0, asphalt: true, curb: false }), walls: { at: () => [] }, trees: { at: () => [] },
  }
  const car = make()
  const d = new Driver(map)
  let worst = 0, maxSteer = 0, lockSpeed = 0
  for (const sign of [-1,1]) {
    d.place(map.getStart())
    d.speed = sign * 2.85
    d.gear = sign
    car.root.position.set(0,0,0)
    car.root.rotation.set(0,0,0)
    car.update(d, 0)
    car.root.updateMatrixWorld(true)
    const points = car.wheels.map(w => w.wheel.getWorldPosition(new Vector3()))
    const travel = [0,0,0,0]
    for (let frame = 0; frame < 360; frame++) {
      d.step({ gas: 0, brake: 0, hand: 0, steer: 1 })
      maxSteer = Math.max(maxSteer, d.steer)
      const old = car.wheels.map(w => w.wheel.rotation.z)
      car.root.position.set(d.x, d.y, d.z)
      car.root.rotation.y = d.yaw
      car.update(d, STEP)
      car.root.updateMatrixWorld(true)
      for (const [i, w] of car.wheels.entries()) {
        const hub = w.wheel.getWorldPosition(new Vector3())
        const heading = d.yaw + (i < 2 ? d.steer : 0)
        const forward = new Vector3(-Math.sin(heading), 0, -Math.cos(heading))
        const path = hub.clone().sub(points[i]).dot(forward)
        points[i].copy(hub)
        const a = w.wheel.rotation.z - old[i]
        const arc = w.radius * Math.atan2(Math.sin(a), Math.cos(a))
        worst = Math.max(worst, Math.abs(arc - path))
        assert.ok(arc * sign > 0)
        travel[i] += arc
        if (w.steer) near(w.steer.rotation.y, d.steer)
        else assert.equal(w.steer, null)
      }
      if (frame > 300) lockSpeed = Math.max(lockSpeed, Math.abs(d.speed))
    }
    console.log('RIVE wheel travel in metres', sign > 0 ? 'forward' : 'reverse', travel.map(x => +x.toFixed(3)))
    assert.ok(Math.abs(travel[1]) > Math.abs(travel[0]))
    assert.ok(Math.abs(travel[3]) > Math.abs(travel[2]))
    assert.ok(travel.every(m => Math.abs(m) > 4))
  }
  console.log('peak tyre projection error per tick (mm)', (worst * 1000).toFixed(4))
  assert.ok(worst < .00095)
  assert.ok(maxSteer > .62 && lockSpeed > 1)
  for (const w of car.wheels) {
    let rim, rubber
    w.wheel.traverse(m => {
      if (!m.isMesh) return
      if (m.material.name.startsWith('03')) rim = m
      if (m.material.name.startsWith('11')) rubber = m
    })
    assert.ok(rim && rubber)
    const pos = rubber.geometry.attributes.position
    let r = 0
    for (let i=0; i<pos.count; i++) r = Math.max(r, Math.hypot(pos.getX(i), pos.getY(i)))
    near(r, w.radius, .003)
  }
  car.dispose()
})

test('smooth lock-to-lock motion keeps RIVE cuffs, wrists and elbows continuous', () => {
  const car = make()
  const { links, rotor } = car.controls
  const peak = { glove: 0, upper: 0, fore: 0 }
  let last = null, maxStretch = 0, previous
  for (let frame = 0; frame <= 480; frame++) {
    const steer = -.64 * Math.cos(Math.PI * frame / 240)
    car.update({ steer, cockpit: true }, STEP)
    car.root.updateMatrixWorld(true)
    const now = links.map(arm => ({
      glove: rotor.quaternion.clone(), upper: arm.upper.quaternion.clone(), fore: arm.fore.quaternion.clone(),
    }))
    if (last) for (let i=0; i<links.length; i++) {
      for (const key of Object.keys(peak)) {
        peak[key] = Math.max(peak[key], last[i][key].angleTo(now[i][key]))
      }
      maxStretch = Math.max(maxStretch, Math.abs(1 - links[i].upper.scale.y), Math.abs(1 - links[i].fore.scale.y))
    }
    if (frame === 240 || frame === 480) {
      assert.ok(Math.abs(rotor.rotation.z - previous) < .0001)
      assert.ok(Math.abs(rotor.rotation.z) > 1.65)
    }
    last = now
    previous = rotor.rotation.z
  }
  console.log('peak angular changes per tick in degrees', Object.fromEntries(
    Object.entries(peak).map(([k,v]) => [k, +(v * 180 / Math.PI).toFixed(3)])))
  assert.ok(Math.max(...Object.values(peak)) < .063)
  assert.ok(maxStretch < .00001)
  car.dispose()
})

for (const id of Object.keys(vehicleSpecs)) {
  test(id + ' has grounded tires, signed rotation, steering and independent suspension travel', () => {
    const car = make(id)
    const [fl, fr, rl, rr] = car.wheels
    car.root.updateMatrixWorld(true)
    const a = fl.link.getWorldPosition(new Vector3())
    const b = rl.link.getWorldPosition(new Vector3())
    near(b.z - a.z, car.wheelbase)
    near(b.z + a.z, 0)
    assert.ok(a.x < 0 && b.x < 0)
    for (const w of car.wheels) near(w.link.getWorldPosition(new Vector3()).y, w.radius)
    car.update({ speed: 5, steer: .329, compression: [.03, .02, -.01, -.02] }, .1)
    near(fl.steer.rotation.y, .329)
    near(fr.steer.rotation.y, .329)
    near(fl.wheel.rotation.z, .5 / fl.radius)
    near(rr.wheel.rotation.z, .5 / rr.radius)
    near(fl.link.position.y, fl.radius + .03)
    near(rr.link.position.y, rr.radius - .02)
    car.update({ speed: -5 }, .1)
    near(rl.wheel.rotation.z, 0)
    car.dispose()
  })

  test(id + ' two-link IK closes the wrist chain through both locks', () => {
    const car = make(id)
    const { rotor, links, base } = car.controls
    for (let i = -20; i <= 20; i++) {
      const steer = i * .034
      car.update({ steer, cockpit: true, speed: 13, rpm: 4510 }, .02)
      car.root.updateMatrixWorld(true)
      assert.ok(Math.sign(rotor.rotation.z) === Math.sign(steer))
      for (const arm of links) {
        const joint = arm.upper.localToWorld(new Vector3(0, .234, 0))
        const cuff = arm.fore.localToWorld(new Vector3(0, .244, 0))
        const grip = arm.glove.getWorldPosition(new Vector3())
        const sign = arm.glove.name === 'GripL' ? -1 : 1
        const destination = arm.glove.localToWorld(new Vector3(.016 * sign, -.024, .061))
        near(joint.distanceTo(arm.fore.getWorldPosition(new Vector3())), 0)
        near(cuff.distanceTo(destination), 0)
        near(grip.distanceTo(base.getWorldPosition(new Vector3())), car.spec.radius)
        assert.ok(arm.fore.scale.y >= .99 && arm.fore.scale.y < 1.12)
        assert.ok(arm.upper.scale.y >= .99 && arm.upper.scale.y < 1.12)
      }
    }
    car.dispose()
  })

  test(id + ' lights, mirrors, cockpit visibility and materials are instance-local', () => {
    const a = make(id), b = make(id)
    const texture = new Texture()
    a.setMirrorTexture(texture)
    assert.equal(a.mirrors.length, 3)
    for (const mirror of a.mirrors) assert.equal(mirror.material.map, texture)
    const live=a.mirrors[0].material, version=live.version
    a.setMirrorTexture(null)
    for (const mirror of a.mirrors) assert.equal(mirror.material.map, null)
    a.setMirrorTexture(texture)
    assert.equal(a.mirrors[0].material, live)
    assert.equal(live.version, version)
    a.update({ speed: 30, rpm: 7600, brake: 1, lights: true, cockpit: true, gear: 3 }, 1)
    assert.ok(a.headlights.visible && a.headlights.intensity > 1000)
    assert.equal(b.headlights.visible, false)
    assert.equal(a.controls.head.visible, false)
    assert.ok(b.controls.head.visible)
    const before = b.paint.color.getHex()
    a.setPaint(0x1234ef)
    assert.equal(b.paint.color.getHex(), before)
    assert.ok(a.screen.material.map.version > 1)
    a.dispose()
    b.dispose()
  })

  test(id + ' traffic version stays under the proxy budget', () => {
    const car = make(id, true)
    const { triangles, batches } = stats(car.native)
    assert.ok(triangles <= 6500)
    assert.equal(batches, 8)
    car.update({ speed: 22, steer: .13 }, 1 / 60)
    car.dispose()
  })
}

test('RIVE batching retains all triangles, original pivots, tyre width and per-vertex finishes', () => {
  const car = make(), original = make()
  const counts = root => {
    let calls = 0, indices = 0
    root.traverse(m => {
      if (!m.isMesh || !m.layers.isEnabled(0)) return
      calls++
      indices += m.geometry.index?.count ?? m.geometry.attributes.position.count
    })
    return { calls, indices }
  }
  const old = counts(car.native)
  car.batchFinishes()
  car.batchFinishes()
  const fresh = counts(car.native)
  assert.equal(fresh.indices, old.indices)
  assert.ok(fresh.calls < old.calls - 46)
  assert.ok(car.paint && car.paint !== original.paint)
  const body = car.native.getObjectByName('RIVE_37_GT_Surface · fittings')
  const mask = body.geometry.attributes.enamel
  assert.equal(mask.count, body.geometry.attributes.position.count)
  const names = /^(02|04|25) /
  const decal = original.native.getObjectByName('RIVE_37_GT_Surface').children
    .filter(mesh => names.test(mesh.material.name))
  assert.equal(decal.length, 3)
  const count = decal.reduce((n, mesh) => n + mesh.geometry.attributes.position.count, 0)
  assert.equal(mask.array.reduce((n, v) => n + v, 0), count)
  assert.ok(count > 6000 && count < mask.count / 2)
  const state = { speed: 17, steer: .38, pitch: .012, roll: -.027,
    compression: [.015, -.018, .032, -.005], rpm: 3920 }
  const road = { height: (x, z) => .022 * x - .012 * z }
  for (const model of [car, original]) {
    model.update(state, STEP)
    model.ground(road)
    model.root.updateMatrixWorld(true)
  }
  for (const [k, w] of car.wheels.entries()) {
    const other = original.wheels[k]
    assert.equal(w.tread, other.tread)
    assert.deepEqual(w.wheel.matrixWorld.elements, other.wheel.matrixWorld.elements)
    const source = other.wheel.getObjectByName(other.wheel.name + '_Surface')
    const result = w.wheel.getObjectByName(w.wheel.name + '_Surface · fittings')
    const attrs = result.geometry.attributes
    assert.ok(attrs.enamel.array.every(v => v === 0))
    let j = 0
    for (const part of source.children) {
      const m = part.material
      near(m.color.r, attrs.color.getX(j))
      near(m.color.g, attrs.color.getY(j))
      near(m.color.b, attrs.color.getZ(j))
      near(m.metalness, attrs.finish.getX(j))
      near(m.roughness, attrs.finish.getY(j))
      near(m.clearcoat, attrs.finish.getZ(j))
      near(m.clearcoatRoughness, attrs.finish.getW(j))
      const p = part.geometry.attributes.position
      for (let i = 0; i < p.count; i++, j++) {
        near(p.getX(i), attrs.position.getX(j))
        near(p.getY(i), attrs.position.getY(j))
        near(p.getZ(i), attrs.position.getZ(j))
      }
    }
    assert.equal(attrs.position.count, j)
  }
  car.dispose()
  original.dispose()
})

test('cabin batches retain every seat, mirror, glove and helmet pivot through steering and walking', () => {
  const car = make()
  car.batchFinishes()
  const { inside, hardware } = car.cabin
  assert.ok(inside && hardware)
  assert.equal(inside.parts.length, 16)
  assert.equal(hardware.parts.length, 8)
  const p = new Vector3(), q = new Vector3(), reference = new Vector3()
  const states = [{}, { cockpit: true }, { parked: true }]
  for (const pose of states) for (const steer of [-.64, -.21, 0, .28, .64]) {
    car.root.position.set(132.81,74.59,-1422.74)
    car.root.rotation.set(.13,1.21,-.087,'YXZ')
    car.update({ ...pose, steer, roll:.05, pitch:.09, time:75.24 }, STEP)
    car.root.updateMatrixWorld(true)
    for (const batch of [inside,hardware]) {
      const {mesh,parts,matrices}=batch
      mesh.onBeforeRender()
      const { attributes:a, index, drawRange, boundingSphere }=mesh.geometry
      let base=0,consumed=0
      for (let id=0;id<parts.length;id++) {
        const part=parts[id]
        const source=part.geometry
        const n=source.index?.count??source.attributes.position.count
        const hidden=pose.parked && (part.name.startsWith('Helmet_')||/^(Grip|Fore|Upper|Suit)/.test(part.name)) ||
          pose.cockpit && part.name.startsWith('Helmet_')
        if(!hidden)consumed+=n
        assert.equal(part.layers.mask,0)
        for(let i=0;i<source.attributes.position.count;i++){
          const j=base+i
          if(a.joint.getX(j)!==id)assert.fail('Incorrect rigid joint')
          p.fromBufferAttribute(a.position,j).applyMatrix4(matrices[id])
          if(!boundingSphere.containsPoint(p))assert.fail('Vertex outside sprung mass bounds on '+part.name)
          q.copy(p).applyMatrix4(mesh.matrixWorld)
          reference.fromBufferAttribute(source.attributes.position,i).applyMatrix4(part.matrixWorld)
          if(q.distanceTo(reference)>1e-6)assert.fail('Displaced vertex on '+part.name)
        }
        base+=source.attributes.position.count
      }
      assert.equal(drawRange.count,consumed)
      assert.equal(index.count,batch.n)
    }
  }
  car.cabin.enable(false)
  assert.equal(inside.mesh.visible,false)
  assert.ok(inside.parts.every(p=>p.layers.mask===1))
  assert.ok(car.mirrors.every(m=>m.layers.mask===1))
  car.dispose()
})

test('traffic packing shares geometry while preserving wheel poses, light outputs and paint per agent',()=>{
  for(const id of Object.keys(trafficSpecs)){
    const a=make(id,true),b=make(id,true)
    a.finish=trafficFinish(a)
    b.finish=trafficFinish(b)
    const {parts,batch}=a.finish
    const twin=b.finish.batch
    assert.equal(batch.geometry,twin.geometry)
    assert.equal(batch.skeleton,parts[0].skeleton)
    assert.notEqual(batch.skeleton,twin.skeleton)
    assert.notEqual(batch.material.userData.lamps,twin.material.userData.lamps)
    assert.equal(batch.geometry.index.count,parts.reduce((s,p)=>s+p.geometry.index.count,0))
    a.setPaint(0x916723);b.setPaint(0x453783)
    a.update({lights:true,brake:.76,steer:.64,speed:13.6},1/60)
    b.update({lights:false,brake:0,steer:-.18,speed:18.9},1/60)
    batch.onBeforeRender();twin.onBeforeRender()
    assert.equal(batch.material.color.getHex(),0x916723)
    assert.equal(twin.material.color.getHex(),0x453783)
    assert.equal(batch.material.userData.lamps.x,parts[2].material.emissiveIntensity)
    assert.equal(batch.material.userData.lamps.y,parts[3].material.emissiveIntensity)
    assert.ok(batch.material.userData.lamps.y>twin.material.userData.lamps.y)
    assert.ok(parts.every(p=>!p.layers.isEnabled(0)&&p.layers.isEnabled(SUN_LAYER)===p.castShadow))
    a.root.updateMatrixWorld(true)
    const current=new Vector3(),old=new Vector3()
    for(let i=0;i<parts[0].geometry.attributes.position.count;i++){
      batch.getVertexPosition(i,current)
      parts[0].getVertexPosition(i,old)
      if(current.distanceTo(old)>1e-6)assert.fail('Incorrect rigid wheel joint on '+id)
    }
    a.finish.enable(false)
    assert.ok(parts.every(p=>p.layers.isEnabled(0)))
    assert.equal(batch.visible,false)
    assert.equal(twin.visible,true)
    a.dispose();b.dispose()
  }
})


test('each low beam and stop lamp stays at its two lens centres on a grade',()=>{
  for(const [id,spec] of Object.entries(trafficSpecs)){
    const model=make(id,true)
    for(const slope of [0,.16,-.18]){
      model.root.position.set(-411,45.09,308)
      model.root.rotation.set(slope,-.39,0,'YXZ')
      model.update({pitch:slope,lights:true},.01)
      model.root.updateMatrixWorld(true)
      const found=[]
      model.native.traverse(m=>{
        const material=m.material?.name
        if(!['Headlamp','Brake'].includes(material))return
        const pair=material==='Headlamp'?spec.lamps:spec.tails
        const p=m.geometry.attributes.position
        for(const sign of [-1,1]){
          const centre=new Vector3()
          let n=0
          for(let i=0;i<p.count;i++){
            const v=new Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld)
            model.root.worldToLocal(v)
            // Exclude the central high stop light and the low fog bulbs.
            if(sign*v.x<.36||v.y<.48)continue
            centre.add(v)
            n++
          }
          assert.ok(n>0)
          centre.divideScalar(n)
          assert.ok(centre.distanceTo(new Vector3(pair[0]*sign,pair[1],pair[2]))<.00015,id+' '+material)
          found.push(centre)
        }
      })
      assert.equal(found.length,4)
    }
    model.dispose()
  }
})

test('the dashboard sample is built from the cabin without changing the original RIVE', async () => {
  const { dashboardMap } = await import('../../src/dash-reflection.js')
  const car = make('rive')
  const panel = car.root.getObjectByName('RIVE_37_GT_Surface')
  const cabin = car.root.getObjectByName('RIVE cabin')
  const snapshot = () => {
    const hash = createHash('sha256')
    car.root.traverse(o => {
      if (!o.isMesh) return
      hash.update(o.geometry.attributes.position.array)
      if (o.geometry.index) hash.update(o.geometry.index.array)
    })
    return hash.digest('hex')
  }
  const before = snapshot()
  const { width, height, pixels } = dashboardMap(panel, cabin)
  assert.equal(pixels.length, 4 * width * height)
  const heights = pixels.filter((_, i) => i % 4 === 3)
  const covered = heights.filter(x => x > 0).length / heights.length
  assert.ok(covered > .1 && covered < .98, 'dashboard coverage ' + covered)
  assert.ok(new Set(heights).size > 30)
  assert.equal(snapshot(), before)
})
