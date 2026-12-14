import {loadMap} from './map.mjs'
import {catchment} from '../src/shower.js'
import {underCover} from '../src/vernis.js'
import {RailTraffic,servicePeriod} from '../src/rail.js'
import {Driver,STEP} from '../src/driving.js'
import {CameraRig} from '../src/camera.js'
import {PerspectiveCamera} from 'three'
import {clamp,dist} from '../src/math.js'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const net=loadMap(),rail=new RailTraffic(net)
const report={underpasses:[],crossings:[],arrivals:[],collision:[]}
// Use the original crossing rings. A point in the centre must lie
// behind all four clipping edges and each corner must touch two edges.
const roofs=[]
for(const cover of new Set([...net.ceilings.buckets.values()].flat())){
  const {planes,ceiling}=catchment(cover)
  roofs.push({planes,ceiling})
  const x=cover.ring.reduce((s,p)=>s+p[0]*.25,0)
  const z=cover.ring.reduce((s,p)=>s+p[1]*.25,0)
  const signed=(p,x,z)=>p.x*x+p.y+p.z*z
  assert.ok(planes.every(p=>signed(p,x,z)<-.5))
  assert.equal(underCover([{planes,ceiling}],{x,y:ceiling-3,z}),true)
  assert.equal(underCover([{planes,ceiling}],{x,y:ceiling+.5,z}),false)
  assert.ok(Math.abs(net.headroom(x,z,ceiling-1)+.34-ceiling)<.001)
  for(const [u,v] of cover.ring){
    assert.equal(planes.filter(p=>Math.abs(signed(p,u,v))<.0001).length,2)
  }
}
const driver=new Driver(net)
const cam=new PerspectiveCamera()
const rig=new CameraRig(cam,net)
for(const [id,x,z] of [[39195762,25,226],[230863398,-26,249]]){
  const way=net.byId.get(id)
  const s=way.route.nearest(x,z).s
  for(const mode of [0,3]){
    rig.mode=mode;rig.reset()
    let h=Infinity,wall=Infinity,samples=0,sheltered=0,separated=0
    for(let i=-16;i<=15;i+=.15){
      const p=way.route.at(s+i)
      driver.place(p)
      rig.driving(1/60,p,driver,null,{})
      const {x,y,z}=cam.position
      const covered=underCover(roofs,driver)
      sheltered+=covered
      separated+=covered!==underCover(roofs,cam.position)
      const ceiling=net.headroom(x,z,p.y)
      h=Math.min(h,ceiling+.34-y)
      for(const q of net.walls.at(x,z)){
        if(!q.feature.id.startsWith('Voie ferrée'))continue
        const t=clamp(((x-q.x)*q.dx+(z-q.z)*q.dz)*q.inv,0,1)
        wall=Math.min(wall,Math.hypot(x-q.x-q.dx*t,z-q.z-q.dz*t))
      }
      samples++
    }
    // At a portal the RIVE and chase camera cross at different times.
    // The paint must stop receiving rain when the roof reaches the deck.
    assert(sheltered>0&&sheltered<samples&&separated>0,'Missing rain boundary')
    report.underpasses.push({name:way.name,mode:rig.names[mode],h,wall,samples})
    assert(h>.16&&wall>.22,'Camera under structure')
  }
}
let prior=null
const period=servicePeriod(rail.source)
for(let i=0;i<2*period*120;i+=4){
  const t=i*STEP
  rail.step(t)
  const {ride:r,point:p}=rail
  if(rail.onLine&&prior)assert(dist(prior,p)<1.07,'Train discontinuity')
  prior=rail.onLine?p:null
  if(Math.abs(r.gap)<48)assert(r.warning&&r.barrier>.999)
  if(r.doors)assert(r.speed===0&&Math.abs(r.s-rail.source.stop)<1e-4)
  if(i%(period*120)===100*120)report.arrivals.push({time:t,...p,destination:r.destination,doors:r.doors})
}
for(const id of [22745032,39195764]){
  const road=net.byId.get(id).route
  const at=road.nearest(rail.crossing.x,rail.crossing.z).s
  const vehicle={speed:16}
  let station=at-72,minGap=1e5,maxWait=0,stopped=false,passed=false
  for(let i=0;i<120*33;i++){
    const t=35+i*STEP
    rail.step(t)
    Object.assign(vehicle,road.at(station))
    const speed=rail.limit(vehicle,16)
    vehicle.speed=clamp(vehicle.speed+clamp((speed-vehicle.speed)*2.12,-6.8,2.1)*STEP,0,23)
    station+=vehicle.speed*STEP
    if(rail.ride.barrier>.4){
      minGap=Math.min(minGap,at-station)
      if(vehicle.speed<.05){stopped=true;maxWait+=STEP}
    }
    if(station>at+10){passed=true;break}
  }
  report.crossings.push({id,minGap,stopped,maxWait,passed})
  assert(stopped&&passed&&minGap>9,'Crossing failed')
  rail.step(46)
  const p=road.at(at-13)
  driver.place(p);driver.speed=8
  const prior=driver.collisions
  for(let i=0;i<108;i++)driver.step({gas:0,brake:0,steer:0},0,[])
  const hit=driver.collisions>prior
  report.collision.push({id,hit,distance:dist(driver,rail.crossing)})
  assert(hit&&dist(driver,rail.crossing)>9)
}
writeFileSync('artifacts/railway.json',JSON.stringify(report,null,2))
console.log(report)
