import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Color, Matrix4, Quaternion, Vector3 } from 'three'
import { trainFactory } from '../../src/vehicle_train.js'
import { track } from '../../src/math.js'

const buffer = await readFile(new URL('../../public/assets/vehicle_train.glb', import.meta.url))
const template = (await new GLTFLoader().parseAsync(
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length), '')).scene
const make = () => trainFactory(template)
const near = (x, y, limit = 1e-5) => assert.ok(Math.abs(x - y) < limit, x + ' expected near ' + y)
const world = node => node.getWorldPosition(new Vector3())
const forward = node => new Vector3(0,0,-1).applyQuaternion(node.getWorldQuaternion(new Quaternion()))

test('the 79.2 m Z 21500 has six independently orientable bogies and twelve wheelsets', () => {
  const train = make()
  near(train.length, 79.2)
  assert.equal(train.cars.length, 3)
  assert.equal(train.bogies.length, 6)
  assert.equal(train.axles.length, 12)
  assert.equal(train.doors.length, 6)
  let draws = 0, triangles = 0, skinned = 0
  train.root.traverse(node => {
    if (!node.isMesh) return
    draws++
    triangles += node.geometry.index.count / 3 * (node.isInstancedMesh ? node.count : 1)
    if (!node.isSkinnedMesh) return
    skinned++
    const { skinWeight, skinIndex } = node.geometry.attributes
    for (let i=0; i<skinWeight.count; i++) {
      near(skinWeight.getX(i), 1)
      assert.ok(skinIndex.getX(i) < node.skeleton.bones.length)
    }
  })
  console.log('Train size', buffer.byteLength, 'bytes', { draws, triangles, skinned })
  assert.equal(skinned, 10)
  assert.equal(draws, 11)
  assert.ok(triangles < 55000)
  assert.ok(buffer.byteLength < 2700000)
  for (let i = 0; i < 6; i++) {
    const bogie = world(train.bogies[i])
    near(bogie.z, [-35.875,-16.875,-9.5,9.5,16.875,35.875][i])
    near(bogie.y, 0)
    near(world(train.axles[2*i]).z, bogie.z - 1.3)
    near(world(train.axles[2*i+1]).z, bogie.z + 1.3)
    near(world(train.axles[2*i]).y, .46)
  }
  for (const [i,joint] of train.bellows.entries()) {
    near(joint.scale.z, 1)
    near(joint.position.z, i ? 12.975 : -12.975)
  }
  train.dispose()
})

test('the original model follows a 215 m curve, vertical grade and both route endpoints', () => {
  const train = make()
  const path = track(Array.from({ length: 141 }, (_, i) => ({
    x:215 * Math.sin(i / 215), z:215 * Math.cos(i / 215), y:54.21 + .013 * i,
  })))
  const expected = (s, n) => {
    const start = path.at(s + n), end = path.at(s - n)
    return { point:new Vector3().lerpVectors(start,end,.5),
      tangent:new Vector3().subVectors(start,end).normalize() }
  }
  for (let i=0; i<20; i++) {
    const s = 45 + i * 1.3
    train.update({ track:path,s, speed:26 }, .05)
    train.root.updateMatrixWorld(true)
    const matrix = new Matrix4()
    for (const [j,car] of train.cars.entries()) {
      const centre = s + (1-j) * 26.375
      const coach = expected(centre, 9.5)
      near(world(car).distanceTo(coach.point), 0)
      near(forward(car).dot(coach.tangent), 1)
      for (let n=0; n<2; n++) {
        const bogie = train.bogies[j*2+n]
        const axle = expected(centre + (n ? -9.5 : 9.5), 1.3)
        near(world(bogie).distanceTo(axle.point), 0)
        near(forward(bogie).dot(axle.tangent), 1)
        train.root.getObjectByName('Rémi / Destination').getMatrixAt(j*2+n, matrix)
        const offset = new Vector3().setFromMatrixPosition(matrix).add(train.root.position)
        const panel = car.worldToLocal(offset)
        near(panel.x, n ? 1.482 : -1.482)
        near(panel.y, 2.461)
      }
    }
    for (const joint of train.bellows) {
      assert.ok(joint.scale.z > .91 && joint.scale.z < 1.15)
    }
  }
  for (const s of [-15, 0, 130, 170]) {
    train.update({ track:path, s })
    for (let j=0; j<3; j++) {
      const first = world(train.bogies[j*2]), rear = world(train.bogies[j*2 + 1])
      near(first.distanceTo(rear), 19, .013)
    }
  }
  train.dispose()
})

test('lights reverse, both sides display a live destination and only stationary platform doors open', () => {
  const a = make(), b = a.create()
  const line = a.root.getObjectByName('Rémi / Destination').material.map
  const other = b.root.getObjectByName('Rémi / Destination').material.map
  assert.notEqual(line, other)
  const data = line.image.data.slice()
  a.update({ direction:-1, speed:5, doors:true, platformSide:1, destination:'Saumur', night:1 }, 2)
  assert.notDeepEqual(line.image.data, data)
  assert.deepEqual(other.image.data, data)
  assert.ok(a.doors.every(d => d.open === 0))
  assert.ok(a.lights.TailA.emissiveIntensity > 0 && a.lights.ForwardB.emissiveIntensity > 0)
  assert.ok(a.lights.TailB.emissiveIntensity === 0 && a.lights.ForwardA.emissiveIntensity === 0)
  assert.ok(b.lights.ForwardA.emissiveIntensity > 0 && b.lights.TailB.emissiveIntensity > 0)
  for (const side of [-1,1]) {
    const input = { direction:-1, speed:0, doors:true, platformSide:side, destination:'Saumur' }
    a.update(input,.115)
    for (const door of a.doors) {
      if (door.side === side) assert.ok(door.open > 0 && door.open < .15)
      else near(door.open, 0)
      near(door.node.position.z, door.rest.z)
    }
    a.update(input,2)
    for (const door of a.doors) {
      if (door.side === side) {
        near(door.open, 1)
        near(door.node.position.x, door.rest.x + .095 * side)
        near(Math.abs(door.node.position.z - door.rest.z), 1.121)
      } else near(door.node.position.distanceTo(door.rest), 0)
    }
    a.update({ ...input, speed:1 }, 1.3)
    assert.ok(a.doors.every(d => d.open === 0))
    assert.ok(b.doors.every(d => d.open === 0))
  }
  a.dispose()
  b.dispose()
})

test('the raised pantograph maintains both rigid link lengths and tyre roll follows chainage', () => {
  const t = make()
  const { base, elbow, shoe } = t.collector
  const initial1 = elbow.position.clone().sub(base.position)
  const initial2 = shoe.position.clone().sub(elbow.position)
  const at = (pivot, v) => v.clone().applyQuaternion(pivot.quaternion).add(pivot.position)
  for (let i=0; i<180; i++) {
    const s = .27*Math.sin(i/15)
    const wireHeight = 5.57 + 1.2 * Math.sin(i/36)
    t.update({ wireHeight, s }, 1/120)
    near(at(base, initial1).distanceTo(elbow.position), 0)
    near(at(elbow, initial2).distanceTo(shoe.position), 0)
    near(shoe.position.y + .081, wireHeight)
    for (const axle of t.axles) near(axle.rotation.x, -s/.46)
  }
  t.dispose()
})

test('train interiors fade to black without changing the daylight shader layout', () => {
  const train = make()
  const saloon = train.lights.Saloon, glass = train.lights.Glass
  for (const night of [0, .35, 1, .84, 0, 1]) {
    train.update({ night })
    for (const [material, gain, tint] of [[saloon, .27, 0xffe6bc], [glass, .17, 0xfcd8ac]]) {
      assert.equal(material.emissiveIntensity, gain)
      const expected = new Color(tint).multiplyScalar(night)
      for (const component of ['r', 'g', 'b']) near(material.emissive[component], expected[component])
      if (!night) assert.equal(material.emissive.getHex(), 0)
    }
  }
  train.dispose()
})
