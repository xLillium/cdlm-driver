import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector4} from 'three'
import {playerLamp} from '../src/character-craft.js'
import {riverChairs,cafe} from '../src/escale.js'
import {doorSpecs} from '../src/vehicle_doors.js'

const night={hour:1,dusk:0}, day={hour:0,dusk:0}
const actor=position=>({visible:true,position})

test('Both roof lights travel with the car, fade over the hinge and leave daylight unchanged',()=>{
  for(const id of ['clio','rive']){
    const lamp=new Vector4(), car={id,x:72,y:44,z:13,yaw:Math.PI/2}, root={visible:false}
    playerLamp(lamp,night,car,root)
    assert.equal(lamp.w,0)
    car.doorOpen=.22
    playerLamp(lamp,night,car,root)
    const early=lamp.w
    assert.ok(early>0)
    car.doorOpen=1
    playerLamp(lamp,night,car,root)
    assert.ok(early<lamp.w)
    assert.ok(Math.abs(lamp.y-car.y-doorSpecs[id].top+.065)<1e-8)
    assert.ok(lamp.z>car.z)
    car.doorOpen=0
    car.passengerDoorOpen=1
    playerLamp(lamp,night,car,root)
    assert.ok(lamp.w>0&&lamp.z<car.z)
    const power=lamp.w
    playerLamp(lamp,night,car,actor({...car,x:car.x+2.4}))
    assert.ok(lamp.w<power&&lamp.w>0)
    playerLamp(lamp,night,car,actor({...car,x:car.x+3}))
    assert.equal(lamp.w,0)
    playerLamp(lamp,day,car,root)
    assert.equal(lamp.w,0)
  }
})

test('Both free guinguette chairs receive continuous overhead light confined to the two decks',()=>{
  const lamp=new Vector4(), car={id:'clio',x:0,y:44,z:310,yaw:0}
  const seats=riverChairs.filter(s=>!s.seed)
  assert.equal(seats.length,2)
  for(const seat of seats){
    const root=actor(seat)
    playerLamp(lamp,night,car,root)
    assert.ok(lamp.w>.8&&lamp.y-seat.y>2)
    assert.ok(Math.hypot(lamp.x-seat.x,lamp.z-seat.z)<1)
    playerLamp(lamp,day,car,root)
    assert.equal(lamp.w,0)
  }
  const previous=new Vector4()
  for(let i=0;i<600;i++){
    const [x,z]=cafe(-5+i*.01,-.61)
    playerLamp(lamp,night,car,actor({x,y:39.94,z}))
    if(i>0)assert.ok(Math.hypot(lamp.x-previous.x,lamp.z-previous.z)<.06)
    previous.copy(lamp)
  }
  playerLamp(lamp,night,car,actor(car))
  assert.equal(lamp.w,0)
})
