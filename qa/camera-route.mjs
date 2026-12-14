import {PerspectiveCamera,Vector3} from 'three'
import {loadMap} from './map.mjs'
import {Exploration} from '../src/navigation.js'
import {Driver,STEP} from '../src/driving.js'
import {pilot} from './pilot.mjs'
import {firstWall} from '../src/sound/acoustics.js'
import {CameraRig} from '../src/camera.js'
import assert from 'node:assert/strict'

// Sample the actual camera at 60 Hz with the simulation still at 120 Hz.
// Include both directions through the valley and main railway underpass.
const net=loadMap()
const place=(nav,id)=>nav.places.find(a=>a.id===id)
const legs=[['south','chateau'],['chateau','motte'],['motte','chateau'],['chemin','gare'],['anne','mistrais'],['motte','lake'],['lake','rabelais'],['chateau','loire'],['hills','bridge']]
const problems=[],worst=[]
let total=0,close=0,cover=0,pops=0,peak=0,maxDelta=0
for(const [a,b] of legs){
  const car=new Driver(net)
  const nav=new Exploration(net,car)
  nav.travel(place(nav,a))
  const path=net.routeTo(car,place(nav,b))
  car.place(path.at(0))
  const guide=pilot(path,car,.73)
  const rigs=[0,3].map(mode=>{
    const rig=new CameraRig(new PerspectiveCamera(54,16/9,.13,2600),net)
    rig.mode=mode
    rig.last=new Vector3()
    return rig
  })
  let s=0
  for(let i=0;i<120*(path.length*.32+60);i++){
    const command=guide(0)
    car.step(command)
    s=command.s
    if(s>path.length-4)break
    if(i%2!==0)continue
    for(const rig of rigs){
      rig.driving(2*STEP,car,car)
      const eye=rig.cam.position
      const x=car.x-eye.x,y=car.y+.97-eye.y,z=car.z-eye.z
      const range=Math.hypot(x,z)
      const delta=i?eye.distanceTo(rig.last):0
      const arm=i?Math.abs(range-rig.range):0
      const blocked=firstWall(net.walls,eye,x,y,z)<1
      const min=net.height(eye.x,eye.z,car.y+.97),max=net.headroom(eye.x,eye.z,car.y+.97)
      const fault=blocked?'wall':eye.y<min+.12?'terrain':eye.y>max+.06?'ceiling':null
      const row=()=>[a,b,rig.mode,+s.toFixed(2),car.road?.way.name,+range.toFixed(2),+arm.toFixed(3),+delta.toFixed(2),fault]
      if(fault){
        cover++
        if(problems.length<12)problems.push(row())
      }
      if(range<5.4)close++
      if(arm>.44){pops++;worst.push(row())}
      if(arm>peak)peak=arm
      maxDelta=Math.max(maxDelta,delta)
      rig.last.copy(eye)
      rig.range=range
      total++
    }
  }
  assert.ok(s>path.length-4&&car.collisions===0)
}
console.log({total,close,cover,pops,peak,maxDelta})
if(worst.length)console.log(JSON.stringify(worst.sort((a,b)=>b[6]-a[6]).slice(0,8)))
if(problems.length)console.log(JSON.stringify(problems))
assert.equal(cover,0)
assert.equal(pops,0)
assert.ok(peak<.25)
