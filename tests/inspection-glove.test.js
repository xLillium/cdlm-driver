import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
import {boutiqueRoom} from '../src/boutique-rooms.js'
import {heritageRoom} from '../src/heritage-rooms.js'

function checkGrip(room,index,name,edge,ticket=false){
  const action=room.objects[index],hand=room.scene.getObjectByName('Inspection glove')
  const item=room.scene.getObjectByName(name)
  const camera=new PerspectiveCamera(66,16/9,.035,50)
  camera.position.set(action.x,1.61,action.z+1.12)
  camera.rotation.set(-.4,.15,0,'YXZ')
  camera.updateMatrixWorld()
  assert.equal(hand.visible,false)
  if(ticket){
    action.use()
    room.update(.7,{},camera)
    assert.equal(hand.visible,false)
  }
  action.use()
  for(const dt of [.26,.6,.2]){
    camera.rotation.y+=.14
    camera.updateMatrixWorld()
    room.update(dt,{},camera)
    assert.equal(hand.visible,true)
    assert.ok(hand.position.distanceTo(item.localToWorld(edge.clone()))<1e-6)
    const position=hand.geometry.attributes.position
    assert.ok(position.array.every(Number.isFinite))
    // At least part of the sleeve must extend behind the eye, even on pickup.
    const vertex=new Vector3()
    let behind=false
    for(let i=position.count-1;i>=0&&!behind;i--){
      vertex.fromBufferAttribute(position,i)
      behind=camera.worldToLocal(hand.localToWorld(vertex)).z>0
    }
    assert.ok(behind)
  }
  action.putAway()
  room.update(0,{},camera)
  assert.equal(hand.visible,false)
}

test('one glove tracks the right hinge of either frame while looking around',()=>{
  const room=boutiqueRoom('optician')
  checkGrip(room,0,'Sunglasses',new Vector3(.068,.012,0))
  checkGrip(room,1,'Reading glasses',new Vector3(.068,.012,0))
})

test('the ticket is gripped at its corner after stamping',()=>{
  checkGrip(heritageRoom('gare'),1,'Rail ticket',new Vector3(.084,0,.079),true)
})
