import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera} from 'three'
import {loadMap} from '../qa/map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {pilot} from '../src/pilot.js'
import {Exploration} from '../src/navigation.js'
import {Walk} from '../src/walk.js'
import {riverside} from '../src/escale.js'
import {Interactions} from '../src/interactions.js'
import {angle,bearing,dist} from '../src/math.js'
import {EveningDrive} from '../src/weather.js'
import {GOLD} from '../src/daylight.js'

const net=loadMap()
riverside(net,[])
const idle={gas:0,brake:0,lookX:0,lookY:0,steer:0,moveZ:0}
function fixture(id){
  const car=new Driver(net,id),nav=new Exploration(net,car)
  const stage={scene:new Group(),backend:'WebGPU',camera:new PerspectiveCamera()}
  const cam={mode:0,reset(){}},notices=[],notify=message=>notices.push(message)
  const walk=new Walk(stage,net,{root:new Group()},car,cam,notify)
  const model={body:new Group(),spec:{id}}
  const game={stage,cam,walk,model,car,nav,net,notify,notices,state:'play',controls:{stopRumble(){}},
    promenade:{active:false},traffic:{near:[]},observation:{}}
  const controls=game.interactions=new Interactions(game)
  const evening=new EveningDrive(),weather={rain:0,overcast:0}
  evening.begin(weather,GOLD)
  const tick=(command=idle)=>{
    evening.step(weather,STEP)
    if(!controls.step(STEP,command)){
      car.step(command,weather.rain)
      nav.step(STEP)
    }
  }
  function run(seconds,input){
    for(let i=0;i<Math.round(seconds/STEP);i++)tick(input)
  }
  function follow(point){
    for(let i=0;i<3500&&dist(walk,point)>.11;i++){
      walk.heading=bearing(point.x-walk.x,point.z-walk.z)
      tick({...idle,gas:Math.min(1,2*dist(walk,point))*Math.max(0,Math.cos(angle(walk.yaw-walk.heading)))})
    }
    assert.ok(dist(walk,point)<.12,'Blocked on foot near '+walk.x+', '+walk.z)
  }
  return {...game,tick,run,follow,weather,action:(k,s)=>controls.action(k,s)}
}
for(const id of ['clio','rive']){
  test(id+' · cross the Loire, park under own power, watch night fall at the café, walk back and drive',()=>{
    const {nav,car,walk,cabin,boarding,seating,action,follow,tick,run,weather}=fixture(id)
    const target=nav.places.find(p=>p.id==='guinguette')
    assert.ok(nav.go(target))
    const path=nav.route,guide=pilot(path,car,.76)
    let deck=false
    for(let i=0;i<120*90;i++){
      const command=guide()
      tick(command)
      if(car.wheels.some(w=>w.bridge))deck=true
      if(command.s>path.length-2&&Math.abs(car.speed)<.13)break
    }
    assert.ok(deck&&car.collisions===0&&dist(car,target.access)<2)
    assert.equal(nav.footGoal,target)
    action('ignition')
    assert.equal(car.ignition,false)
    const parked={x:car.x,z:car.z}
    action('walk')
    run(1.2)
    assert.ok(boarding.active&&car.doorOpen>.9)
    run(1.6)
    assert.ok(walk.active&&!boarding.active)
    const landing={x:walk.x,z:walk.z},points=target.onFoot.slice(1)
    for(const point of points)follow(point)
    assert.equal(seating.target()?.label,'Sit at the guinguette')
    action('accept','keyboard')
    run(100)
    assert.ok(seating.active&&weather.night)
    assert.equal(car.ignition,false)
    assert.equal(dist(car,parked),0)
    action('up','pad')
    run(2)
    assert.ok(!seating.active)
    for(const point of points.slice(0,-1).reverse())follow(point)
    follow(landing)
    action('walk')
    run(3.6,{...idle,gas:1})
    assert.ok(!walk.active&&!car.ignition&&cabin.locked)
    assert.equal(dist(car,parked),0)
    action('ignition')
    run(1.4,{...idle,gas:1})
    assert.ok(car.ignition&&car.speed>1)
  })

  test(id+' · independent motors, motion lockouts, automatic restart and mid-exit recovery',()=>{
    const {car,cabin,walk,action,boarding,run}=fixture(id)
    action('window')
    action('passengerWindow')
    run(.6)
    const half=car.windowOpen
    assert.ok(half>0&&half<1)
    action('window')
    run(1.6)
    assert.equal(car.windowOpen,0)
    assert.equal(car.passengerWindowOpen,1)
    action('door')
    run(1,{...idle,gas:1})
    assert.ok(cabin.locked&&car.doorOpen===1&&car.speed===0)
    action('walk')
    run(3)
    assert.ok(walk.active&&!car.ignition&&car.doorOpen===0)
    action('walk')
    run(3.4)
    assert.ok(!walk.active&&car.ignition&&!cabin.locked)
    action('walk')
    run(.9)
    assert.ok(boarding.active)
    action('reset')
    assert.ok(!walk.active&&!boarding.active&&!car.doorOpen&&car.ignition)
    run(1,{...idle,gas:1})
    action('ignition');action('door');action('walk')
    run(.25)
    assert.ok(car.speed>1&&car.ignition&&!car.doorOpen&&!walk.active)
  })
}
