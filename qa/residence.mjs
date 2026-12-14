// Exercise both access lanes, including the driveable apron excluded from
// route planning. The controller uses normal throttle, steering and braking.
import {loadMap} from './map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {track,project} from '../src/math.js'
import {pilot} from './pilot.mjs'
import assert from 'node:assert/strict'
const net=loadMap()
const lanes=[-4814701,-13490276,625984822,625984823].map(id=>net.byId.get(id))
assert(lanes.every(Boolean),'Missing estate access')
assert(!lanes[0].private&&lanes[1].private,'Check Fougerais access classification')
assert.equal(lanes[0].ns.at(-1),lanes[1].ns[0])
const groups=[[lanes[0],lanes[1]],[lanes[2]],[lanes[3]]]
const failures=[]
for(const roads of groups){
  const list=roads.flatMap(w=>w.route.pts.map(p=>({...p,way:w})))
  for(const direction of [1,-1]){
    const path=track(direction===1?list:[...list].reverse())
    const car=new Driver(net)
    car.place(path.at(.6))
    const control=pilot(path,car,.36)
    let off=0,steps=0,reached=0,resets=0,curbs=0,profile=0,clearance=Infinity
    car.event=type=>{if(type==='reset')resets++;if(type==='curb')curbs++}
    for(let s=.5;s<path.length;s+=.2){
      const p=path.at(s),q=net.sample(p.x,p.z,p.y)
      profile=Math.max(profile,Math.abs(q.y-p.y))
      for(const item of net.walls.at(p.x,p.z)){
        if(item.feature.top!=null&&(p.y>item.feature.top||p.y+1.23<item.feature.base))continue
        const t=project(item,p.x,p.z)
        const d=Math.hypot(p.x-item.x-item.dx*t,p.z-item.z-item.dz*t)-(item.feature.radius||0)
        clearance=Math.min(clearance,d)
      }
      for(const t of net.trees.at(p.x,p.z)){
        clearance=Math.min(clearance,Math.hypot(p.x-t.x,p.z-t.z)-t.r)
      }
    }
    for(;steps*STEP<75;steps++){
      const cmd=control()
      car.step(cmd)
      off=Math.max(off,cmd.off);reached=cmd.s
      if(cmd.s>path.length-2.7||resets||!Number.isFinite(car.y+car.x+car.z))break
    }
    const result={id:roads[0].id,direction,length:+path.length.toFixed(2),reached:+reached.toFixed(2),
      off:+off.toFixed(2),clearance:+clearance.toFixed(3),profile:+profile.toFixed(3),
      collisions:car.collisions,curbs,resets}
    console.log(JSON.stringify(result))
    if(!(reached>path.length-2.7&&off<1.6&&clearance>1.3&&profile<.15&&!resets&&!curbs&&!car.collisions))failures.push(result)
  }
}
assert.deepEqual(failures,[])
