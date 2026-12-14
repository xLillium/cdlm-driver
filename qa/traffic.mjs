import assert from 'node:assert/strict'
import {Traffic} from '../src/traffic.js'
import {Driver,STEP} from '../src/driving.js'
import {loadMap} from './map.mjs'

// A stationary car may appear on a lane during fast travel or recovery.
// Reproduce a sudden stop in town, a crossing and two bends at the levée.
const net=loadMap(),tour=net.getIntro(true)
const stops=new Set([12,335,618,875,975,1425,1464,1466,1498,1567])
if(process.argv.includes('--full'))for(let s=0;s<tour.length;s+=10)stops.add(s)
let peak=0
for(const s of stops){
  const traffic=new Traffic(net)
  const car=new Driver(net)
  car.place(tour.at(s))
  traffic.makeSpace(car)
  const origin={x:car.x,z:car.z}
  for(let k=0;k*STEP<9;k++){
    traffic.step(car)
    car.step(undefined,0,traffic.near)
    peak=Math.max(peak,Math.hypot(car.x-origin.x,car.z-origin.z))
    assert.equal(car.collisions,0,'Traffic struck the stationary RIVE at '+s+' m')
  }
}
console.log('Traffic at '+stops.size+' recovery points, maximum displacement '+peak.toFixed(3)+' m')
