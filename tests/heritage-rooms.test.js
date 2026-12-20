import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3,PerspectiveCamera} from 'three/webgpu'
import {heritageRoom} from '../src/heritage-rooms.js'
import {finishes} from '../src/room-finishes.js'

test('Wood and stone can share a room cache but never share GPU textures across rooms',()=>{
  const first=finishes(),next=finishes()
  const oak=first('oak',0x7d673a)
  assert.equal(first('oak',0x7d673a),oak)
  assert.equal(first('oak',0x57342a).normalMap,oak.normalMap)
  assert.notEqual(first('stone',0x7d673a).map,oak.map)
  const copy=next('oak',0x7d673a)
  assert.notEqual(copy.map,oak.map)
  assert.notEqual(copy.normalMap,oak.normalMap)
  assert.deepEqual(copy.map.image.data,oak.map.image.data)
  assert.deepEqual(copy.normalMap.image.data,oak.normalMap.image.data)
})

test('The guardroom lid opens clear of the coffer as the printed leaf turns about the binding',()=>{
  const room=heritageRoom('chateau')
  const [chest,book]=room.objects
  const lid=room.scene.getObjectByName('Coffer lid')
  const page=room.scene.getObjectByName('Illuminated leaf')
  const y0=new Box3().setFromObject(lid,true).max.y
  const edge=new Vector3(.4,0,0)
  const start=page.localToWorld(edge.clone())
  chest.use();book.use()
  room.update(.35)
  const mid=page.localToWorld(edge.clone())
  assert.ok(mid.y>start.y+.28)
  assert.ok(Math.abs(mid.x-book.x)<.022)
  assert.ok(new Box3().setFromObject(lid,true).max.y>y0+.4)
  const held=lid.rotation.x
  room.update(0)
  assert.equal(lid.rotation.x,held)
  room.update(1)
  const end=page.localToWorld(edge.clone())
  assert.ok(Math.abs(start.y-end.y)<1e-6&&Math.abs(start.x-end.x-.8)<1e-6)
  assert.equal(chest.label(),'Close the coffer')
  assert.equal(book.label(),'Turn back one page')
  chest.use();book.use()
  room.update(3)
  assert.ok(Math.abs(lid.rotation.x)<1e-6)
  assert.ok(page.localToWorld(edge.clone()).distanceTo(start)<1e-6)
  for(const door of [0,.5,1]){
    room.update(0,{door})
    for(const name of ['Left exit hinge','Right exit hinge']){
      const bounds=new Box3().setFromObject(room.scene.getObjectByName(name),true)
      assert.ok(bounds.min.z>room.depth/2-.4)
      if(door===1)assert.ok(bounds.max.z>room.depth/2+.5)
    }
  }
})

test('Station departure, clock, service bell and validator respond independently',()=>{
  const room=heritageRoom('gare')
  const get=name=>room.scene.getObjectByName(name)
  const [bell,punch]=room.objects
  const head=get('Bell plunger'),die=get('Ticket punch'),slip=get('Rail ticket')
  const y0=head.position.y,h0=die.position.y,z0=slip.position.z
  const state={utc:9.25,train:{destination:'Saumur',doors:false,speed:14}}
  room.update(.1,state)
  assert.equal(get('Tours').visible,false)
  assert.equal(get('Saumur').visible,true)
  assert.equal(get('En ligne').visible,true)
  assert.ok(Math.abs(Math.sin(get('Station minutes').rotation.z)+1)<1e-6)
  state.train={destination:'Tours',doors:true,speed:0}
  state.utc=16.5
  bell.use();punch.use()
  room.update(.016,state)
  assert.ok(head.position.y<y0-.02)
  assert.equal(get('Tours').visible,true)
  assert.equal(get('En gare').visible,true)
  assert.ok(Math.abs(Math.cos(get('Station minutes').rotation.z)+1)<1e-6)
  room.update(.224,state)
  assert.ok(slip.position.z<z0-.07&&die.position.y<h0-.024)
  room.update(.8,state)
  assert.equal(die.position.y,h0)
  assert.equal(slip.position.z,z0)
  assert.equal(punch.label(),'Take the ticket')
  punch.use()
  assert.ok(punch.held)
  const camera=new PerspectiveCamera(66,1.7,.035,50)
  camera.position.set(punch.x,1.61,punch.z+.82)
  camera.rotation.set(-.37,.04,0,'YXZ')
  room.update(.83,state,camera)
  const inHand=camera.worldToLocal(slip.position.clone())
  assert.ok(inHand.distanceTo(new Vector3(.044,-.035,-.367))<1e-6)
  assert.ok(slip.position.equals(punch))
  room.update(1.25,state,camera)
  assert.ok(!punch.held)
  assert.equal(slip.position.z,z0)
  assert.equal(punch.label(),'Stamp the ticket')
})
