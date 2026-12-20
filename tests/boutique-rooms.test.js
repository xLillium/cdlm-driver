import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {boutiqueRoom} from '../src/boutique-rooms.js'
import {batchStatic} from '../src/room-workshop.js'

test('room batching preserves each prototype transform and moving pivot',()=>{
  const scene=new T.Scene(),hinge=new T.Group(),panel=new T.Group()
  scene.add(hinge)
  hinge.position.set(1,2,-3)
  hinge.rotation.y=1.27
  hinge.add(panel)
  panel.position.set(-.7,1.18,0)
  const first=new T.Mesh(new T.BoxGeometry(.04,.04,.06),new T.MeshStandardMaterial())
  const second=first.clone()
  first.position.x=-.44
  second.position.x=.44
  panel.add(first,second)
  const bounds=new T.Box3().setFromObject(scene,true)
  batchStatic(hinge)
  assert.equal(hinge.children.length,1)
  const after=new T.Box3().setFromObject(scene,true)
  assert.ok(after.min.distanceTo(bounds.min)<1e-6&&after.max.distanceTo(bounds.max)<1e-6)
  hinge.rotation.y=0
  const open=new T.Box3().setFromObject(scene,true)
  assert.ok(open.max.x-open.min.x>.9)
})

test('bakery bell rebounds and a 500 g loaf changes the reading by a quarter of the dial',()=>{
  const room=boutiqueRoom('bakery'),part=name=>room.scene.getObjectByName(name)
  const bell=part('Bell plunger'),loaf=part('Country loaf'),dial=part('Scale needle')
  const [ring,weigh]=room.objects
  room.update(0)
  const y=bell.position.y,origin=loaf.position.clone(),zero=dial.rotation.z
  ring.use()
  room.update(.11)
  assert.ok(bell.position.y<y-.02)
  room.update(1)
  assert.equal(bell.position.y,y)
  weigh.use()
  room.update(.48)
  assert.ok(loaf.position.y>origin.y+.36)
  assert.equal(dial.rotation.z,zero)
  room.update(.52)
  assert.ok(loaf.position.x<origin.x-.66)
  assert.equal(dial.rotation.z,zero-1.25)
  weigh.use()
  room.update(1)
  assert.ok(loaf.position.distanceTo(origin)<1e-6)
  assert.equal(dial.rotation.z,zero)
})

test('both frames turn in the first-person view then return to their own felt tray',()=>{
  const room=boutiqueRoom('optician'),camera=new T.PerspectiveCamera(66,1.7,.035,50)
  camera.position.set(-.17,1.61,1.76)
  camera.rotation.set(-.38,.29,0,'YXZ')
  camera.updateMatrixWorld()
  for(const [index,name] of ['Sunglasses','Reading glasses'].entries()){
    const pair=room.scene.getObjectByName(name),rest=pair.position.clone()
    room.objects[index].use()
    room.update(.8,{},camera)
    const position=camera.worldToLocal(pair.position.clone())
    assert.ok(position.distanceTo(new T.Vector3(0,-.035,-.263))<1e-6)
    const rotation=pair.quaternion.clone()
    room.update(.3,{},camera)
    assert.ok(pair.quaternion.angleTo(rotation)>.15)
    room.update(2.2,{},camera)
    assert.ok(pair.position.equals(rest))
    assert.ok(pair.quaternion.equals(new T.Quaternion()))
  }
  const lamp=room.scene.getObjectByName('Eye chart lamp')
  room.objects[2].use()
  room.update(.5)
  assert.ok(lamp.intensity<.001)
  room.objects[2].use()
  room.update(.5)
  assert.ok(lamp.intensity>1.6)
})
