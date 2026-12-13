import {loadMap} from './map.mjs'
import {Driver} from '../src/driving.js'
import {Exploration} from '../src/navigation.js'
import {pilot} from './pilot.mjs'
import {Traffic} from '../src/traffic.js'
const net=loadMap()
for(const seed of [37130,42,19,345,972,1024]){
 const d=new Driver(net), e=new Exploration(net,d), t=new Traffic(net,seed)
 e.go(e.places[0])
 const navigate=pilot(e.route,d,.85)
 const rain=seed%2
 for(let i=0;i<240*120&&e.route;i++){
   t.step(d,rain)
   d.step(navigate(rain,t.near),rain,t.near)
   e.step(1/120)
 }
 console.log(JSON.stringify({seed,rain,arrival:!e.route,time:e.totalTime.toFixed(2),progress:e.progress.toFixed(1),off:e.off?.toFixed(2),x:d.x.toFixed(1),z:d.z.toFixed(1),hits:d.collisions}))
 if(e.route){
   process.exitCode=1
   for(const q of t.near)if(Math.hypot(q.x-d.x,q.z-d.z)<25)
     console.log(q.x.toFixed(1),q.z.toFixed(1),q.speed.toFixed(1),q.yaw.toFixed(2),q.waiting.toFixed(2),(q.route.length-q.s).toFixed(1),q.route.at(q.s).way.name)
 }
}
