import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera} from 'three'
import {steeringResponse,STEP} from '../src/driving.js'
import {Grid} from '../src/math.js'
import {CameraRig} from '../src/camera.js'
import {RoadShutter} from '../src/road-shutter.js'

test('short steering taps settle quickly, full lock and the analogue path are retained',()=>{
  const d={steer:0,inputSteer:0}
  const tick=(steer,n,options={})=>{
    for(let i=0;i<n;i++)steeringResponse(d,{steer,...options},12,STEP,.44)
    return d.steer/.44
  }
  const tap=tick(1,9)
  assert.ok(tap>.29&&tap<.45)
  assert.ok(tick(0,20)<.04)
  assert.ok(tick(1,180)>.9999)
  assert.ok(tick(-1,11)<0)
  assert.ok(Math.abs(tick(.41,120,{analog:true})-.41)<1e-6)
  assert.ok(tick(0,14,{gamepadSteer:true})<.059)
})

test('camera moves with loads and speed but steady mode stays fixed',()=>{
  const net={walls:new Grid(12),trees:new Grid(20),headroom:()=>Infinity,deckAt:()=>null,height:()=>0}
  const c=new PerspectiveCamera(),rig=new CameraRig(c,net)
  const d={x:0,y:0,z:0,yaw:0,slip:0,omega:0,rough:0,ax:0,ay:0,elapsed:0,damagePulse:0,roadPitch:0}
  function at(speed,ax,dynamic=true){
    rig.reset();rig.dynamic=dynamic
    rig.driving(1/60,d,{...d,speed,ax})
    return [c.fov,...c.position.toArray()]
  }
  const rest=at(0,0),go=at(16,6),brake=at(16,-9)
  assert.ok(go[0]>rest[0]+8&&go[2]<rest[2]-.39)
  assert.ok(brake[0]<go[0]-3&&brake[2]>go[2]+.16)
  assert.deepEqual(at(40,8,false),rest)
})

test('shutter is tied to world velocity and switches off outside driving',()=>{
  const c=new PerspectiveCamera(),s=new RoadShutter()
  const d={speed:22,omega:0,v:0,roadPitch:0},pose={x:0,y:0,z:0,yaw:0}
  const read=()=>{c.updateMatrixWorld();s.track(c,pose,d,true,0);return s.travel.value.toArray()}
  const original=read()
  assert.ok(original[2]<-.2)
  c.position.add(new Vector3(1100,42,-1500))
  assert.deepEqual(read(),original)
  s.track(c,pose,d,false,0)
  assert.equal(s.travel.value.length(),0)
  d.speed=3;read()
  assert.equal(s.travel.value.length(),0)
})
