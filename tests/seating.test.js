import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {loadMap} from '../qa/map.mjs'
import {Walk} from '../src/walk.js'
import {walkerFactory} from '../src/vehicle_walker.js'
import {CameraRig} from '../src/camera.js'
import {dist,bearing,angle} from '../src/math.js'
import {riverside,cafe} from '../src/escale.js'
import {Seating} from '../src/seating.js'

const raw=readFileSync(new URL('../public/assets/vehicle_walker.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
const net=loadMap(),guests=[]
riverside(net,guests)
const step=1/120,idle={lookX:0,lookY:0,steer:0}
function setup(backend='WebGPU'){
  const sound=[],messages=[],notify=m=>messages.push(m)
  const stage={backend,camera:new PerspectiveCamera(57,16/9),scene:new Scene()}
  const car={x:1700,y:42,z:-250,yaw:0}
  const walk=new Walk(stage,net,walkerFactory([scene]),car,new CameraRig(stage.camera,net),notify)
  walk.active=true
  const seating=new Seating({walk,net,car,stage,traffic:{near:[]},notify,sound:{hit:name=>sound.push(name)}})
  return {seating,walk,car,stage,sound,messages}
}
function start(walk,x,z,yaw=0){
  const y=net.height(x,z)
  Object.assign(walk,{x,y,z,viewY:y,yaw,heading:yaw})
  walk.stop()
  walk.rig.reset()
}

// Check the visible suit, including the bulk of the gloves, rather than
// just the wrist bones. A resident opposite reaches ~675 mm from a chair
// centre and may be carrying an espresso.
function checkSeatFit(figure,seat){
  const v=new Vector3(),origin=new Vector3(seat.x,seat.y,seat.z),up=new Vector3(0,1,0)
  let hip=Infinity,glove=Infinity,reach=0
  figure.root.traverse(m=>{
    if(!m.isSkinnedMesh||m.material.name!=='VertexCloth')return
    const hands=figure.arms.map(a=>m.skeleton.bones.indexOf(a.hand))
    const joints=m.geometry.attributes.skinIndex
    m.skeleton.update()
    for(let i=0;i<joints.count;i++){
      m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).sub(origin).applyAxisAngle(up,-seat.yaw)
      if(Math.abs(v.x)<.17&&v.z>-.06&&v.y>.25)hip=Math.min(hip,v.y)
      if(hands.includes(joints.getX(i))){
        glove=Math.min(glove,v.y)
        reach=Math.max(reach,-v.z)
      }
    }
  })
  assert.ok(Math.abs(hip-seat.height)<.019,'suit rests on the board')
  if(seat.table){
    assert.ok(Math.abs(glove-seat.table)<.004,'gloves meet the tabletop')
    assert.ok(reach>.3&&reach<.36,'reach over the edge with space for a guest')
  }
}

test('Town chairs never use a guest anchor. Benches can only be approached from the front',()=>{
  const {walk,seating}=setup()
  const reserved=[...net.map.terraces.seats,...guests.map(g=>g.seat)]
  let benches=0,chairs=0
  for(const seat of seating.seats){
    assert.ok(reserved.every(p=>dist(seat,p)>.52))
    const s=Math.sin(seat.yaw),c=Math.cos(seat.yaw)
    if(seat.table){
      if(seat.riverView!=null)continue
      // Only count an approach if an aisle is clear of all the furniture.
      for(const side of [-.77,.77]){
        start(walk,seat.x+side*c,seat.z-side*s)
        const prompt=seating.target()
        if(prompt&&prompt===seat.prompt){chairs++;break}
      }
    }else{
      start(walk,seat.x+.68*s,seat.z+.68*c)
      assert.equal(seating.target(),null)
      start(walk,seat.x-.68*s,seat.z-.68*c)
      assert.equal(seating.target()?.label,'Sit on the bench')
      benches++
    }
  }
  assert.equal(benches,19)
  assert.ok(chairs>=40)
})

test('WebGL2 has the same playable guinguette and pontoon as WebGPU',()=>{
  const basic=setup('WebGL2')
  start(basic.walk,...cafe(-2.092,-1.20))
  assert.equal(basic.seating.target()?.label,'Sit at the guinguette')
  start(basic.walk,...cafe(-2.818,-10.76))
  assert.equal(basic.seating.target()?.label,'Sit by the Loire')
})

for(const [name,x,z] of [
  ['Sit at the guinguette',...cafe(-2.092,-1.20)],
  ['Sit by the Loire',...cafe(-2.818,-10.76)],
  ['Sit at the café',45.128,-47.392],
  ['Sit on the bench',251.5634,14.3774],
])test(name+' · seat contact, camera, planted shoes and return to walking',()=>{
  const {seating,walk,sound,stage}=setup()
  const {figure}=walk
  start(walk,x,z)
  const prompt=seating.target()
  assert.equal(prompt?.label,name)
  const seat=seating.seats.find(s=>s.prompt===prompt)
  walk.heading=walk.yaw=bearing(seat.x-x,seat.z-z)
  walk.draw(0)
  assert.ok(prompt.use())
  assert.equal(seating.target(),null)
  assert.equal(prompt.use(),false)
  const head=new Vector3(),last=new Vector3(),knee=new Vector3()
  for(let i=0;i<300;i++){
    seating.step(step,idle)
    seating.draw(step)
    figure.root.updateMatrixWorld(true)
    figure.head.getWorldPosition(head)
    if(i>0)assert.ok(last.distanceTo(head)<.025,'continuous head motion')
    last.copy(head)
    assert.ok(stage.camera.position.toArray().every(Number.isFinite))
  }
  assert.ok(walk.active&&seating.active)
  assert.equal(seating.target().label,'Stand up')
  assert.ok(dist(walk,seat)<.001&&Math.abs(angle(walk.yaw-seat.yaw))<.001)
  checkSeatFit(figure,seat)
  for(const leg of figure.legs){
    leg.shoe.getWorldPosition(knee)
    assert.ok(Math.abs(knee.y-net.height(knee.x,knee.z)-.091)<.018,'heel on pavement')
  }
  if(seat.riverView!=null){
    assert.ok(Math.abs(angle(walk.heading-seat.riverView))<.05)
    assert.ok(stage.camera.position.distanceTo(head)>1.9)
  }
  walk.first=true
  seating.draw(step)
  assert.equal(figure.root.visible,false)
  assert.ok(Math.abs(stage.camera.position.y-seat.y-1.28)<.08)
  const eye=stage.camera.position.clone(),before=walk.heading
  seating.draw(0,false)
  assert.ok(figure.root.visible&&eye.equals(stage.camera.position),'photo mode owns the camera')
  seating.step(step,{...idle,lookX:.8})
  assert.notEqual(walk.heading,before)
  assert.ok(seating.target().use())
  for(let i=0;i<200&&seating.active;i++){
    seating.step(step,idle)
    if(seating.active)seating.draw(step)
  }
  assert.equal(seating.active,false)
  assert.ok(walk.active&&dist(walk,seat)>.6)
  assert.deepEqual(sound,['seat','seat'])
  const q={x:walk.x,z:walk.z}
  walk.step({...idle,gas:0,brake:0,moveZ:0},[])
  assert.ok(dist(q,walk)<.002,'no collision correction or residual movement')
})

test('A blocked exit keeps the player seated. Recovery clears the active interaction',()=>{
  const {walk,seating,car,messages}=setup()
  start(walk,...cafe(-2.092,-1.20))
  assert.ok(seating.target().use())
  for(let i=0;i<250;i++)seating.step(step,idle)
  Object.assign(car,{x:walk.x,y:walk.y,z:walk.z})
  assert.equal(seating.target().use(),false)
  assert.equal(messages.length,1)
  assert.ok(seating.active)
  car.x+=8
  assert.ok(seating.target().use())
  seating.reset()
  assert.equal(seating.active,false)
})

test('First-person clicks discriminate the seat board and back from a neighbouring patron',()=>{
  const {walk,seating,stage}=setup()
  start(walk,...cafe(-2.092,-1.20))
  const p=seating.target(),seat=seating.seats.find(s=>s.prompt===p)
  const camera=stage.camera
  const aim=(x,y,z)=>{
    camera.position.set(walk.x,walk.y+1.66,walk.z)
    camera.lookAt(x,y,z)
    return seating.target(0,0)
  }
  assert.equal(aim(seat.x,seat.y+.46,seat.z),null)
  walk.first=true
  assert.equal(aim(seat.x,seat.y+.46,seat.z),p)
  assert.equal(aim(seat.x+.218*Math.sin(seat.yaw),seat.y+.77,seat.z+.218*Math.cos(seat.yaw)),p)
  const guest=guests.find(g=>g.seat.seed===168).seat
  assert.equal(aim(guest.x,guest.y+.46,guest.z),null)
  assert.equal(aim(seat.x,seat.y+2,seat.z),null)
  walk.x+=5
  assert.equal(p.use(),false,'stale selection is out of reach')
})
