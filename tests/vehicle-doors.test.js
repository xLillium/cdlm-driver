import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { vehicleFactory, vehicleAsset } from '../src/vehicles.js'

// Exercise the actual GLBs before and after the renderer packs their
// materials. Canvas labels and decoding embedded images are browser-only.
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const id of ['rive','rive_cabin','clio','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const make=vehicleFactory(models)

function frame(car) {
  const panel=car.native.getObjectByName(car.spec.id==='clio'?'Chassis':'RIVE_37_GT_Surface')
  const meshes=panel.children.filter(m=>m.isMesh&&m.layers.isEnabled(0))
  if(car.cabin?.inside)meshes.push(car.cabin.inside.mesh)
  return meshes.map(m=>({mesh:m,positions:m.geometry.attributes.position.array.slice()}))
}

// A stray stationary corner in an otherwise moving face stretches from the
// pillar to the open door. Check all three edges, even in the packed stream.
function checkRigidity(parts) {
  const a=new Vector3(),b=new Vector3()
  let worst=0, moved=0
  for(const {mesh,positions} of parts) {
    const {index,attributes:{position:p}}=mesh.geometry
    for(let i=0;i<index.count;i++){
      const u=index.getX(i),v=index.getX(i%3===2?i-2:i+1)
      const before=a.fromArray(positions,u*3).distanceTo(b.fromArray(positions,v*3))
      const after=a.fromBufferAttribute(p,u).distanceTo(b.fromBufferAttribute(p,v))
      if(Math.abs(p.getZ(u)-positions[u*3+2])>.25)moved++
      worst=Math.max(worst,Math.abs(before-after))
    }
  }
  assert.ok(worst<2e-6,'A stretched edge changed by '+worst+' m')
  assert.ok(moved>2000)
}

for(const id of ['clio','rive']){
  test(id+' doors carry their own trim, mirrors and grip with no stretched seams',()=>{
    const car=make(id),foreign=make(id)
    car.batchFinishes()
    const state={parked:true}
    car.update(state)
    const initial=frame(car)
    const left=car.driverDoor.handleWorld(new Vector3())
    const right=car.passengerDoor.handleWorld(new Vector3())
    const mirror=car.mirrors[1].getWorldPosition(new Vector3())
    const gap=mirror.distanceTo(left)
    state.doorOpen=1
    car.update(state)
    const handle=car.driverDoor.handleWorld(new Vector3())
    assert.ok(handle.x < -1.6)
    assert.ok(handle.distanceTo(left)>.9)
    assert.ok(Math.abs(gap-car.mirrors[1].getWorldPosition(new Vector3()).distanceTo(handle))<1e-6)
    assert.deepEqual(car.passengerDoor.handleWorld(new Vector3()),right)
    assert.deepEqual(foreign.driverDoor.handleWorld(new Vector3()),left)
    checkRigidity(initial)
    state.passengerDoorOpen=1
    car.update(state)
    const passenger=car.passengerDoor.handleWorld(new Vector3())
    assert.ok(Math.abs(handle.x+passenger.x)<1e-6)
    checkRigidity(initial)
    car.update({parked:true})
    for(const {mesh,positions} of initial) {
      const p=mesh.geometry.attributes.position
      assert.deepEqual(p.array,positions)
      const version=p.version
      car.update({parked:true})
      assert.equal(p.version,version)
    }
    car.dispose()
    foreign.dispose()
  })

  test(id+' hazards work with the ignition off, including while parked',()=>{
    const car=make(id)
    const panel=car.native.getObjectByName(id==='clio'?'Chassis':'RIVE_37_GT_Surface')
    const front=panel.children.find(m=>m.material?.name==='Amber'||m.material?.name.startsWith('22 ')).material
    const quiet=front.emissiveIntensity
    car.update({hazardBlink:1,parked:true,ignition:false})
    assert.ok(front.emissiveIntensity>quiet+1)
    assert.deepEqual(car.signals,{left:1,right:1})
    if(id==='clio')assert.ok(car.root.getObjectByName('Rear hazard lamps').visible)
    car.update({hazardBlink:0,parked:true,ignition:false})
    assert.equal(front.emissiveIntensity,quiet)
    if(id==='clio')assert.ok(!car.root.getObjectByName('Rear hazard lamps').visible)
    car.dispose()
  })
}
