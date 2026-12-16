import test from 'node:test'
import assert from 'node:assert/strict'
import {EventDispatcher,Group,Matrix4,PerspectiveCamera,Texture,Vector3,Vector4} from 'three'
import {uniform} from 'three/tsl'
import {RoadShutter} from '../src/road-shutter.js'
import {MotionCraft} from '../src/motion-craft.js'

function vehicle(x,z,speed){
  const root=new Group(),body=new Group()
  root.position.set(x,0,z)
  root.add(body)
  const wheels=[-1,1,-1,1].map((side,i)=>{
    const wheel=new Group()
    wheel.position.set(.8*side,.34,i<2?-1.3:1.3)
    body.add(wheel)
    return {wheel,radius:.34,omega:speed/.34}
  })
  return {root,body,wheels,width:1.9,length:4.5,spec:{id:'rive'}}
}

function drive(speed=26){
  const shutter=new RoadShutter(),camera=new PerspectiveCamera(60,16/9,.1,3800)
  const player=vehicle(1250,-800,speed),car={speed},active=new Map()
  camera.position.copy(player.root.position).add(new Vector3(0,2,6))
  const track=(enabled=true,dt=1/60,mode=0)=>{
    camera.updateMatrixWorld()
    const {x,y,z}=player.root.position
    shutter.track(camera,{x,y,z,yaw:player.root.rotation.y},car,enabled,mode,dt,player,active)
    return shutter.travel.value.w
  }
  return {shutter,camera,player,track,active,car}
}

function close(a,b){
  a.toArray().forEach((v,i)=>assert.ok(Math.abs(v-b.toArray()[i])<1e-8))
}

test('reprojection includes changing focal length, camera roll, boom travel and sprung-body rotation',()=>{
  const {shutter,camera,player,track}=drive()
  track()
  const vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const old=player.body.matrixWorld.clone()
  camera.rotation.set(.03,-.05,-.02)
  camera.position.add(new Vector3(.1,.05,-1.2))
  camera.fov+=2
  camera.updateProjectionMatrix()
  player.root.position.z-=.44
  player.root.rotation.y=.035
  player.body.rotation.x=.021
  track()
  const p=new Vector4(.4,.7,-2.1,1)
  const world=p.clone().applyMatrix4(player.body.matrixWorld)
  const eye=world.clone().applyMatrix4(camera.matrixWorldInverse)
  close(eye.clone().applyMatrix4(shutter.worldClip),world.applyMatrix4(vp))
  close(eye.clone().applyMatrix4(shutter.previousClip[0]),p.applyMatrix4(old).applyMatrix4(vp))
})

test('held poses retain signed camera and oncoming lane velocity while tracking the player',()=>{
  const {shutter,camera,active,track}=drive(30)
  const passing=vehicle(1247,-805,18)
  passing.root.rotation.y=Math.PI
  active.set({speed:18},passing)
  track()
  const p=new Vector4(-3,-1,-11,1)
  const projected=dz=>p.clone().add(new Vector4(0,0,dz,0)).applyMatrix4(camera.projectionMatrix)
  close(p.clone().applyMatrix4(shutter.worldClip),projected(-30/60))
  close(p.clone().applyMatrix4(shutter.previousClip[0]),projected(0))
  close(p.clone().applyMatrix4(shutter.previousClip[1]),projected(-48/60))
  assert.ok(shutter.axles[0].w>shutter.axles[4].w&&shutter.axles[4].w>0)
})

test('the nearest twelve moving agents keep their own histories across a slot change',()=>{
  const {shutter,camera,player,active,track}=drive()
  for(let i=14;i>0;i--)active.set({speed:8},vehicle(1247,-800-i,8))
  active.set({speed:0},vehicle(1250,-800,0))
  active.set({speed:14,active:false},vehicle(1250,-800,14))
  track()
  assert.equal(shutter.count,12)
  const near=Array.from(active.values())[13]
  const old=near.body.matrixWorld.clone()
  const vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  near.root.position.z-=1.5
  near.root.rotation.y=.08
  player.root.position.z-=.45
  camera.position.z-=.45
  track()
  const p=new Vector4(0,.8,-1,1)
  const eye=p.clone().applyMatrix4(near.body.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
  close(eye.applyMatrix4(shutter.previousClip[2]),p.applyMatrix4(old).applyMatrix4(vp))
})

test('a stopped car needs real camera rotation and a continuous clock to expose',()=>{
  const {camera,track,car}=drive(0)
  assert.equal(track(),0)
  camera.rotation.y=.0015
  assert.equal(track(),0)
  camera.rotation.y=.08
  assert.ok(track()>0)
  assert.equal(track(),0)
  camera.rotation.y=1.5
  assert.equal(track(),0)
  car.speed=30
  assert.equal(track(false),0)
  assert.equal(track(true,0),0)
  assert.equal(track(true,.5),0)
  assert.ok(track()>0)
})

test('wheel exposure follows the steered axle, including a locked wheel and reverse',()=>{
  const {shutter,player,track}=drive(-15)
  player.wheels[0].wheel.rotation.y=.3
  player.wheels[2].omega=0
  track()
  assert.ok(shutter.axles[0].w<0)
  assert.equal(shutter.axles[2].w,0)
  assert.ok(Math.abs(shutter.axles[0].x-Math.sin(.3))<1e-8)
  const sweep=shutter.axles[0].w
  track(true,1/120)
  assert.equal(shutter.axles[0].w,sweep)
})

test('a stopped driver keeps offscreen traffic history without opening the shutter',()=>{
  const {shutter,active,track}=drive(0)
  const agent={speed:12},passing=vehicle(1250,-770,agent.speed)
  active.set(agent,passing)
  assert.equal(track(),0)
  assert.equal(shutter.count,1)
  assert.equal(shutter.objectExposure,0)
  passing.root.position.z-=.2
  track()
  assert.equal(shutter.bounds[1].w,-1)
  assert.equal(shutter.objectExposure,0)
  passing.root.position.z=-810
  assert.equal(track(),0)
  assert.ok(shutter.objectExposure>0)
  active.clear()
  track()
  assert.equal(shutter.objectExposure,0)
})

test('closed and photographic shutters return the original HDR texture without dispatch',()=>{
  const shutter=new MotionCraft(),camera=new PerspectiveCamera()
  const scene=new Texture(),image=new EventDispatcher()
  image.getTexture=()=>scene
  image.updateBefore=()=>{}
  const batches=[]
  const renderer={contextNode:{value:{}},compute:passes=>batches.push(passes)}
  const optics={lens:{active:false},viewport:{bounds:uniform(new Vector4(1,1,1,1))}}
  const stage={renderer,camera,optics}
  const hdr={value:new Texture(),renderTarget:{width:1919,height:1079}}
  shutter.tagSurfaces(stage,image)
  const expose=shutter.connect(stage,image,hdr)
  const draw=()=>{image.updateBefore();return expose()}
  assert.equal(draw(),hdr.value)
  shutter.travel.value.w=.5
  optics.lens.active=true
  assert.equal(draw(),hdr.value)
  assert.equal(batches.length,0)
  optics.lens.active=false
  const result=draw()
  assert.notEqual(result,hdr.value)
  assert.deepEqual(result.image,hdr.renderTarget)
  assert.equal(batches.length,1)
  shutter.travel.value.w=0
  assert.equal(draw(),hdr.value)
  assert.equal(batches.length,1)
  image.dispatchEvent({type:'dispose'})
})
