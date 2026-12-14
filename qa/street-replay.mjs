// Compare two builds on the same host. Preserve bit patterns for traffic,
// contact heights, pedestrians and every visible drop of wheel spray.
import {Group} from 'three'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {loadMap} from './map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {Traffic} from '../src/traffic.js'
import {RailTraffic} from '../src/rail.js'
import {Promenade} from '../src/promenade.js'
import {Residents} from '../src/walk.js'
import {TyrePlumes,maxPuffs} from '../src/tyre-plumes.js'
import {BeamFan,SAMPLES,RIVE} from '../src/beam-visibility.js'

const net=loadMap(),road=net.getIntro(true)
const car=new Driver(net),tour=new Promenade(road,car)
const hashes={},counts={}
function channel(name){
  const hash=hashes[name]=createHash('sha256')
  counts[name]=0
  return (view,n=view.length)=>{
    hash.update(Buffer.from(view.buffer,view.byteOffset,n*view.BYTES_PER_ELEMENT))
    counts[name]++
  }
}
const vehicle=channel('playersAndTraffic'),people=channel('residents')
const points=channel('sprayPosition'),puffs=channel('sprayState'),light=channel('beam')
const xyz=new Float32Array(maxPuffs*4),info=xyz.slice()
const spray=new TyrePlumes(),fan=new BeamFan(),row=new Uint8Array(SAMPLES*2)
const lens={x:2.28,y:.54},dir={}
const actorData=new Float64Array(11)
const walkers=new Residents({quality:'high',scene:new Group()},net,{
  createLocal(seed){
    const root=new Group()
    const feet=[{x:-.19,z:.087},{x:.19,z:-.087}]
    return {root,feet,update(s){
      const p=root.position
      actorData.set([seed,p.x,p.y,p.z,root.rotation.y,s.speed??0,s.turn??0,
        s.groundL??0,s.groundR??0,s.look??0,s.pose==='seated'?1:0])
      people(actorData)
    }}
  }
})
walkers.prepare()
const wheels=Array.from({length:4},()=>({contact:{},gap:0}))
const traffic=new Traffic(net)
const train=new RailTraffic(net)
const state=new Float64Array(8+10*traffic.cars.length)
car.place(net.getStart())
tour.begin()
traffic.makeSpace(car,55)
let ticks=0,rendered=0
for(;ticks<230/STEP&&!tour.over;ticks++){
  train.step(ticks*STEP)
  traffic.step(car,1)
  const input=tour.drive(1,traffic.near)
  car.step(input,1,traffic.near)
  state.set([car.x,car.y,car.z,car.yaw,car.speed,tour.s,car.roadPitch,car.roadRoll])
  let j=8
  for(const a of traffic.cars){
    state[j++]=a.active?1:0;state[j++]=a.x;state[j++]=a.y;state[j++]=a.z
    state[j++]=a.yaw;state[j++]=a.pitch??0;state[j++]=a.steer;state[j++]=a.brake
    state[j++]=a.speed;state[j++]=a.s
  }
  vehicle(state)
  if(ticks%2===0)continue
  const t=(ticks+1)*STEP,dt=2*STEP
  const sn=Math.sin(car.yaw),cs=Math.cos(car.yaw)
  for(let k=0;k<4;k++){
    const p=wheels[k].contact
    const f=(k<2?.5:-.5)*car.car.base,l=(k%2?-.5:.5)*car.car.track
    p.x=car.x-sn*f-cs*l;p.z=car.z-cs*f+sn*l
    p.y=net.height(p.x,p.z,car.y)
  }
  spray.step(dt,car,wheels,1,traffic.near)
  const n=spray.pack(xyz,info,2.4,-.92)
  points(xyz,n*4);puffs(info,n*4)
  walkers.update(car,t,dt)
  dir.x=-sn;dir.y=-cs;dir.z=Math.tan(car.roadPitch)
  fan.begin(row,0,false,car,dir,lens,RIVE).survey(net.walls)
  light(row)
  rendered++
}
assert.ok(tour.over&&!car.collisions&&Math.abs(car.speed)<.5)
const report={ticks,rendered,cars:traffic.cars.length,collisions:car.collisions,
  metres:tour.s,counts,sha256:Object.fromEntries(Object.entries(hashes).map(([k,h])=>[k,h.digest('hex')]))}
const out=process.env.QA_OUT||'qa/tmp/street-replay'
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'replay.json'),JSON.stringify(report,null,2)+'\n')
if(process.argv[2])assert.deepEqual(report,JSON.parse(readFileSync(process.argv[2],'utf8')))
console.log(ticks,'physics ticks',rendered,'views',counts.residents,'resident poses',
  report.cars,'cars',process.argv[2]?'all five streams matched':'recorded')
