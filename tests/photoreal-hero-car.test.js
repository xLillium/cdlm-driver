import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BufferAttribute,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {groundOcclusion,vehicleAsset,vehicleFactory} from '../src/vehicles.js'
import {paintExposure} from '../src/vernis.js'
import {batchRive} from '../src/vehicle_finish.js'
import {openRearCorners} from '../src/rive-craft.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const id of ['rive','rive_cabin','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const shell=scene=>scene.getObjectByName('RIVE_37_GT_Surface').children
const paintOf=scene=>shell(scene).find(m=>m.material?.name?.startsWith('01 '))
const source=paintOf(models.rive).geometry
const vertices=source.attributes.position.array.slice(),count=source.attributes.position.count
const make=vehicleFactory(models)
const car=make('rive')
const resources=[],body=batchRive(car.native,resources)[0]
const drawn=shell(car.native).length,packed=body.mesh.geometry.attributes.position
openRearCorners(body.mesh.parent,body)
car.update({parked:true})

test('the opened bumper keeps the baked paint order and never writes to the prototype',()=>{
  assert.deepEqual(paintOf(models.rive).geometry.attributes.position.array,vertices)
  const {geometry}=paintOf(car.native),{position}=geometry.attributes
  assert.deepEqual(position.array.slice(0,vertices.length),vertices)
  assert.ok(position.count>count)
  // A field linear in Y must survive both the door and corner splits.
  const baked=new BufferAttribute(Float32Array.from({length:count},(_,i)=>position.getY(i)),1)
  const exposure=paintExposure(geometry,baked)
  assert.equal(exposure.count,position.count)
  for(let i=count;i<position.count;i++)assert.ok(Math.abs(exposure.getX(i)-position.getY(i))<1e-5)
})

test('both rear tyres can be seen down to the road from the chase camera',()=>{
  car.root.updateMatrixWorld(true)
  const eye=new Vector3(0,2.24,6.63),target=new Vector3(),ray=new Raycaster()
  const solid=shell(car.native).filter(m=>m.isMesh&&m.layers.isEnabled(0))
  for(const side of [-1,1])for(const [y,z] of [[.03,1.45],[.12,1.55],[.25,1.63]]){
    target.set(side*.925,y,z)
    ray.set(eye,target.clone().sub(eye).normalize())
    ray.far=eye.distanceTo(target)-.02
    assert.deepEqual(ray.intersectObjects(solid,false).map(h=>h.object.name||h.object.material.name),[],
      `tyre hidden at ${side} ${y}`)
  }
})

test('the housings share the fittings draw and every vertex keeps its finish',()=>{
  const meshes=shell(car.native),{geometry}=body.mesh,{position}=geometry.attributes
  assert.equal(meshes.length,drawn)
  assert.ok(position.count>packed.count)
  assert.deepEqual(position.array.slice(0,packed.array.length),packed.array)
  for(const key in geometry.attributes)assert.equal(geometry.attributes[key].count,position.count,key)
  // Spans tile the stream without a gap, which is how finishes are looked up.
  let next=0
  for(const {start,count:n} of body.spans){assert.equal(start,next);next+=n}
  assert.equal(next,position.count)
  assert.equal(body.spans.at(-1).id,30)
  // The sun's depth draw must follow the doors through the new buffer.
  const depth=meshes.filter(m=>m!==body.mesh&&m.name.endsWith('· shadow'))
  assert.ok(depth.length)
  assert.ok(depth.every(m=>m.geometry.attributes.position===position))
})

test('the contact shadow has a near-black core and lets go within a hand of the sills',()=>{
  const at=(x,z)=>groundOcclusion(car.spec,car.wheels,x,z)
  assert.ok(at(0,0)>=.88&&at(0,0)<=.94)
  for(const w of car.wheels){
    const patch=at(w.right,-w.forward)
    assert.ok(patch>=.94&&patch<=.98,String(patch))
  }
  assert.ok(at(car.width/2+.3,0)<.01)
  assert.ok(at(0,car.length/2+.3)<.01)
  let last=1
  for(let x=0;x<1.4;x+=.05){const v=at(x,0);assert.ok(v<=last+1e-9);last=v}
})
