import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3, OrthographicCamera, PerspectiveCamera } from 'three'
import { walkerFactory } from '../../src/vehicle_walker.js'

const loader = new GLTFLoader()
const keys = ['walker', 'local_a', 'local_b', 'local_c', 'local_d', 'local_e', 'local_f']
const templates = await Promise.all(keys.map(async key => {
  const raw = await readFile(new URL('../../public/assets/vehicle_' + key + '.glb', import.meta.url))
  const { scene } = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '')
  return scene
}))

test('the driver and six residents have normalized weights, independent poses and shared LOD bones', () => {
  const driver = walkerFactory(templates)
  const locals = Array.from({ length: 12 }, (_, i) => driver.createLocal(i))
  for (const [i, p] of [driver, ...locals].entries()) {
    let count = 0, tris = 0
    p.root.traverse(m => {
      if (!m.isSkinnedMesh) return
      count++
      tris += m.geometry.index.count / 3
      assert.equal(m.skeleton.bones.length, i === 0 ? 19 : 21)
      const w = m.geometry.getAttribute('skinWeight')
      const dye = m.geometry.getAttribute('_dye')
      let minimum = 255
      for (let j = 0; j < w.count; j++) {
        assert.ok(Math.abs(w.getX(j) + w.getY(j) + w.getZ(j) + w.getW(j) - 1) < .00001)
        minimum = Math.min(minimum, dye.getZ(j))
      }
      if (i > 0) {
        const low = m.name === 'StreetLOD'
        assert.ok(m.geometry.index.count / 3 <= (low ? 8000 : 60000))
        assert.equal(minimum < 180, !low)
        assert.equal(!!m.geometry.attributes.uv, !low)
        assert.equal(!!m.material.map, !low)
      }
    })
    assert.equal(count, i === 0 ? 3 : 2)
    if (i === 0) assert.ok(tris < 40000)
    else {
      const [a,b] = p.lod.levels.map(l => l.object)
      assert.equal(a.skeleton,b.skeleton)
      assert.equal(a.visible,!b.visible)
      assert.equal(p.lids.length, 2)
    }
  }
  assert.notEqual(locals[0].head, locals[6].head)
  const [first, second] = [locals[0], locals[6]].map(p => p.lod.levels[0].object)
  assert.equal(first.geometry.attributes.position, second.geometry.attributes.position)
  assert.notEqual(first.geometry.attributes.color, second.geometry.attributes.color)
  assert.equal(first.material, second.material)
  const before = locals[0].head.quaternion.clone()
  locals[6].update({ speed: 2, turn: 1.2 }, .1)
  assert.ok(before.equals(locals[0].head.quaternion))
  for (const p of [driver, ...locals]) p.dispose()
})

test('street LOD follows perspective focal length, hysteresis and main-camera shadow choice', () => {
  const driver = walkerFactory(templates)
  const actor = driver.createLocal(5)
  const view = new PerspectiveCamera(55)
  const sun = new OrthographicCamera()
  const [high,low] = actor.lod.levels.map(l => l.object)
  actor.root.updateMatrixWorld(true)
  function choose(distance, fov, portrait) {
    view.position.z = distance
    view.fov = fov
    view.updateMatrixWorld(true)
    actor.lod.update(view)
    assert.equal(high.visible, portrait)
    assert.equal(low.visible, !portrait)
    actor.lod.update(sun)
    assert.equal(high.visible, portrait)
    assert.equal(low.visible, !portrait)
  }
  choose(6,55,true)
  choose(20,55,false)
  choose(12,55,false)
  choose(11,55,true)
  choose(12,55,true)
  const river = new PerspectiveCamera(55)
  river.position.z = 24
  river.updateMatrixWorld(true)
  actor.lod.update(river)
  assert.equal(low.visible,true)
  choose(12,55,true)
  river.position.z = 12
  river.updateMatrixWorld(true)
  actor.lod.update(river)
  assert.equal(low.visible,true)
  choose(12,55,true)
  choose(45,55,false)
  choose(45,12,true)
  choose(120,12,false)
  actor.dispose()
  driver.dispose()
})

test('seated elbow and foot IK place each resident at benches and tables', () => {
  const driver = walkerFactory(templates)
  const v = new Vector3()
  let low = 1, high = 0
  for (let seed=0; seed<6; seed++) {
    const actor = driver.createLocal(seed)
    const mesh = actor.lod.levels[0].object
    const joints = mesh.geometry.attributes.skinIndex
    const fingers = actor.arms.map(arm => {
      const slot = mesh.skeleton.bones.indexOf(arm.hand)
      const indexes = []
      for (let i=0; i<joints.count; i++) {
        if (joints.getX(i) === slot && joints.getY(i) === slot) indexes.push(i)
      }
      assert.ok(indexes.length > 200)
      return indexes
    })
    for (const seatHeight of [.395,.46,.51]) {
      for (const tableHeight of [undefined, .74]) {
        for (let tick=0; tick<12; tick++) {
          actor.update({ pose:'seated', seatHeight, tableHeight, look:.57*Math.sin(tick),
            blink:tick%2 }, .15)
          actor.root.updateMatrixWorld(true)
          mesh.skeleton.update()
          for (const lid of actor.lids)
            assert.ok(Math.abs(lid.position.y - lid.userData.open + (tick%2)*.00831) < 1e-7)
          for (const leg of actor.legs) {
            leg.shoe.getWorldPosition(v)
            assert.ok(Math.abs(v.y - .083 * actor.scale) < 1e-6)
            assert.ok(v.z < -.333)
            assert.ok(v.multiplyScalar(1/actor.scale).distanceTo(leg.ankle) < .00002)
          }
          for (const [i, arm] of actor.arms.entries()) {
            arm.hand.getWorldPosition(v)
            assert.ok(Number.isFinite(v.length()))
            if (!tableHeight) {
              assert.ok(v.y > seatHeight + .05 && v.y < seatHeight + .27)
              continue
            }
            assert.ok(v.y > tableHeight+.036 && v.y < tableHeight+.056)
            assert.ok(v.z < -.327)
            let min = Infinity
            for (const j of fingers[i]) {
              mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld)
              min = Math.min(min,v.y - tableHeight)
            }
            low = Math.min(low,min)
            high = Math.max(high,min)
          }
        }
      }
    }
    actor.dispose()
  }
  console.log('fingertip clearance, mm', (low*1000).toFixed(2), (high*1000).toFixed(2))
  assert.ok(low >= 0 && high < .003)
  driver.dispose()
})

test('both legs close the ankle chain on slopes at forward and reverse speeds', () => {
  const driver = walkerFactory(templates)
  const walkers = [driver, driver.createLocal(3)]
  const point = new Vector3()
  for (const p of walkers) {
    for (let i = 0; i < 800; i++) {
      const t = i / 120
      p.update({ speed: Math.sin(t * 3.2) * 5.3, turn: Math.sin(t * 2.7),
        groundL: .057 * Math.sin(t * 3), groundR: -.033 * Math.cos(t * 2.1) }, 1 / 120)
      p.root.updateMatrixWorld(true)
      for (const leg of p.legs) {
        leg.shoe.getWorldPosition(point).multiplyScalar(1 / p.scale)
        assert.ok(point.distanceTo(leg.ankle) < .00002)
        assert.ok(leg.foot.y > -.061)
      }
    }
    p.dispose()
  }
})

test('walk and run contact phases follow ground speed and bound vertical excursion', () => {
  const player = walkerFactory(templates)
  for (const speed of [0, .5, 1.25, 1.72, 2.1, 2.5, 3.8, 4.6, 5.3, 6.6]) {
    const heights = [], velocities = [], acceleration = []
    let stable = 0, previous
    const hips = player.root.getObjectByName('Hips')
    for (let i = 0; i < 660; i++) {
      player.update({ speed }, 1 / 120)
      if (i < 240) continue
      heights.push(hips.position.y)
      if (heights.length > 1) velocities.push((heights.at(-1) - heights.at(-2)) * 120)
      if (velocities.length > 1) acceleration.push((velocities.at(-1) - velocities.at(-2)) * 120)
      const foot = player.feet[0]
      if (previous && foot.y < .0001 && previous.y < .0001) {
        if (Math.abs((foot.z - previous.z) * 120 - speed) < .012) stable++
      }
      previous = foot.clone()
    }
    const excursion = Math.max(...heights) - Math.min(...heights)
    const vel = Math.max(...velocities.map(Math.abs)), acc = Math.max(...acceleration.map(Math.abs))
    console.log('gait', speed, 'm/s  vertical', excursion.toFixed(3), 'peak speed', vel.toFixed(3), 'peak accel', acc.toFixed(2))
    assert.ok(excursion < .055)
    assert.ok(vel < .72)
    assert.ok(acc < 21)
    if (speed >= .7) assert.ok(stable > 55)
  }
  player.dispose()
})

test('resident shadows share the walking pose and keep the portrait lens independent', async () => {
  const {residentShadow,SUN_LAYER} = await import('../../src/shadows.js')
  const driver = walkerFactory(templates)
  const actor = driver.createLocal(3)
  const [high,low] = actor.lod.levels.map(l => l.object)
  const sun = residentShadow(actor.lod)
  assert.equal(sun.skeleton,high.skeleton)
  assert.equal(sun.geometry,low.geometry)
  assert.equal(sun.layers.mask,1 << SUN_LAYER)
  assert.equal(sun.castShadow,true)
  assert.equal(high.castShadow,false)
  assert.equal(low.castShadow,false)
  const camera = new PerspectiveCamera(55)
  for(const z of [1.5,35,3.8]){
    actor.update({speed:1.55,turn:.3},1/60)
    actor.root.updateMatrixWorld(true)
    camera.position.z=z
    camera.updateMatrixWorld(true)
    actor.lod.update(camera)
    assert.equal(high.visible,z<12)
    assert.equal(sun.visible,true)
    assert.ok(sun.matrixWorld.equals(low.matrixWorld))
  }
  actor.dispose()
  driver.dispose()
})
