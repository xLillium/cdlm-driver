import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Boarding} from '../src/boarding.js'
import {CameraRig} from '../src/camera.js'
import {STEP} from '../src/driving.js'
import {Grid,lineSegment} from '../src/math.js'
import {vehicleAsset,vehicleFactory} from '../src/vehicles.js'
import {walkerFactory} from '../src/vehicle_walker.js'
import {Walk,driverStepZ} from '../src/walk.js'

// Use the shipped rig, skin, cabin batches and both hinged door assemblies.
// Only dashboard painting and decoding the Clio's inline textures need a DOM.
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const id of ['clio','rive','rive_cabin','driver','walker']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const make=vehicleFactory(models)

function setup(id,yaw=0){
  const car={id,x:0,y:0,z:0,yaw,prev:{},roadRoll:0,roadPitch:0,doorOpen:0,speed:0,parked:false,park(){}}
  const net={height:()=>0,deckAt:()=>null,walls:new Grid(),trees:new Grid(),
    sample(x,z){return {y:this.height(x,z)}},headroom:()=>Infinity}
  const stage={scene:new Scene(),camera:new PerspectiveCamera(55,16/9,.1,1000)}
  const cam=new CameraRig(stage.camera,net),model=make(id)
  model.batchFinishes()
  model.root.rotation.y=yaw
  model.root.position.y=.006
  stage.scene.add(model.root)
  const messages=[],notify=message=>messages.push(message)
  const figure=walkerFactory([models.walker])
  const walk=new Walk(stage,net,figure,car,cam,notify)
  const game={car,walk,model,traffic:{near:[]},settings:{motion:true},cam,stage,net,notify}
  const boarding=new Boarding(game)
  cam.driving(.016,car,car,model)
  return {game,car,stage,walk,boarding,model,net,figure,messages}
}

for(const id of ['clio','rive'])test(id+' · complete exit and return on the real skeleton, door and camera',()=>{
  const {car,stage,walk,boarding,model,net,figure,messages}=setup(id,.74)
  const v=new Vector3(),previous=new Map(),bones=[]
  figure.root.traverse(node=>{if(node.isBone)bones.push(node)})
  // A low kerb under the outside boot checks independent ground sampling.
  net.height=(x,z)=>Math.cos(.74)*x-Math.sin(.74)*z< -1.32?.08:0
  const planted=new Vector3(),palm=new Vector3(),camera=stage.camera
  const shell=figure.root.getObjectByName('Portrait_1')
  let crown=-Infinity
  for(const entering of [false,true]){
    const eye=camera.position.clone()
    let open=0,samples=0
    previous.clear()
    assert.ok(boarding.start(entering))
    assert.equal(boarding.start(!entering),false)
    while(boarding.active){
      assert.equal(car.parked,true)
      assert.equal(walk.active,true)
      model.update(car,STEP)
      boarding.draw(STEP)
      assert.equal(figure.root.visible,true)
      assert.equal(model.controls.driver.visible,false)
      for(const arm of model.controls.links)assert.equal(arm.glove.visible,false)
      const t=boarding.phase
      open=Math.max(open,car.doorOpen)
      figure.root.updateMatrixWorld(true)
      for(const node of bones){
        node.getWorldPosition(v)
        const last=previous.get(node)
        if(last){
          assert.ok(v.distanceTo(last)<.095,node.name+' discontinuity at '+t)
          last.copy(v)
        }else previous.set(node,v.clone())
      }
      if(t>=.47&&t<=.68){
        const boot=figure.legs[0].shoe.getWorldPosition(v)
        if(!samples++)planted.copy(boot)
        assert.ok(boot.distanceTo(planted)<.001,'supporting boot slid at '+t)
        assert.ok(Math.abs(boot.y-net.height(boot.x,boot.z)-.093)<.001)
      }
      if(t>=.105&&t<=.113||t>=.901&&t<=.927){
        const inner=t<.5
        const grip=model.driverDoor.handleWorld(v,inner)
        const hand=figure.arms[inner?0:1].hand.localToWorld(palm.set(0,-.08,0))
        assert.ok(grip.distanceTo(hand)<.02,'palm missed the latch at '+t)
      }
      // Check the skinned crown at the roof rail, not just the head bone.
      if(!entering&&t>.24&&t<.42&&Math.floor(t*300)%5===0){
        shell.skeleton.update()
        for(let i=0;i<shell.geometry.attributes.position.count;i++){
          shell.getVertexPosition(i,v).applyMatrix4(shell.matrixWorld)
          const x=v.x*Math.cos(car.yaw)-v.z*Math.sin(car.yaw)
          if(x<-.58&&x>-.72)crown=Math.max(crown,v.y)
        }
      }
      assert.ok(camera.position.distanceTo(eye)<.17,'camera jumped at '+t)
      eye.copy(camera.position)
      boarding.step(STEP)
    }
    assert.ok(samples>55)
    assert.equal(open,1)
    assert.equal(car.doorOpen,0)
    assert.equal(walk.active,!entering)
    assert.equal(car.parked,!entering)
    assert.equal(figure.root.visible,!entering)
    assert.equal(boarding.nearDoor(),!entering)
    if(!entering){
      walk.draw(STEP)
      assert.ok(camera.position.distanceTo(eye)<.02)
    }
  }
  assert.ok(crown>1&&crown<(id==='clio'?1.28:1.18),'roof rail contact at '+crown+' m')
  model.update(car,STEP)
  assert.equal(model.controls.driver.visible,true)
  assert.equal(messages.length,0)
  figure.dispose();model.dispose()
})

test('a moving car, an obstruction in the sweep and an approach on the wrong side keep control with the player',()=>{
  const {car,game,net,walk,boarding,model,figure,messages}=setup('clio')
  car.speed=2
  assert.equal(boarding.start(false),false)
  car.speed=0
  net.walls.segment(lineSegment(-1.6,-.52,-1.6,.03,{id:'wall',base:0,top:2}),3.8)
  assert.equal(boarding.start(false),false)
  assert.ok(boarding.clearDoor(true))
  assert.equal(walk.active,false)
  assert.equal(car.parked,false)
  net.walls.buckets.clear()
  game.traffic.near.push({active:true,x:-2.2,y:0,z:0,yaw:0,id:'city'})
  assert.equal(boarding.clearDoor(),false)
  game.traffic.near.length=0
  car.doorOpen=.53
  assert.ok(boarding.start(false))
  boarding.step(STEP)
  assert.equal(car.doorOpen,.53)
  while(boarding.active)boarding.step(STEP)
  walk.x=1.42
  assert.equal(boarding.start(true),false)
  assert.equal(messages.length,3)
  walk.x=-1.85
  walk.z=driverStepZ(car)+.31
  walk.yaw=1.8
  assert.ok(boarding.start(true))
  boarding.step(STEP)
  assert.ok(walk.x< -1.84)
  while(boarding.phase>.5)boarding.step(STEP)
  assert.equal(car.doorOpen,1)
  boarding.reset()
  assert.equal(boarding.active,false)
  assert.equal(car.doorOpen,0)
  figure.dispose();model.dispose()
})

test('returning from the opposite direction keeps the driver framed through the pivot',()=>{
  const {car,stage,walk,boarding,model,figure}=setup('clio')
  assert.ok(walk.exit(true))
  walk.x-=.5;walk.z+=.2
  walk.heading=walk.yaw=2
  walk.draw(STEP)
  const v=new Vector3(),eye=stage.camera
  assert.ok(boarding.start(true))
  while(boarding.active){
    model.update(car,STEP)
    boarding.draw(STEP)
    eye.updateMatrixWorld()
    figure.head.getWorldPosition(v).project(eye)
    assert.ok(Math.abs(v.x)<.8&&Math.abs(v.y)<.8&&v.z<1)
    boarding.step(STEP)
  }
  assert.equal(walk.active,false)
  figure.dispose();model.dispose()
})
