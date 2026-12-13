import fs from 'node:fs'
import {loadMap} from './map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {Walk} from '../src/walk.js'
import {bearing,dist,angle} from '../src/math.js'
const net=loadMap(),car=new Driver(net)
const walk=new Walk({scene:{add(){}}},net,{root:{}},car,{reset(){}},console.log)
const route=JSON.parse(fs.readFileSync('qa/landmarks/landmark_walk.json')).routeENU.map(([x,n,y])=>({x,z:-n,y}))
const start=route[0]
Object.assign(walk,{...start,speed:0,yaw:0,turn:0,active:true,heading:0,viewY:start.y})
const report={route,results:[],success:false,peak:0,time:0,distance:0}
for(let j=1;j<route.length;j++){
  const p=route[j],q=route[j-1]
  let i=0,steps=Math.ceil((dist(p,q)/1.50+6)/STEP)
  for(;i<steps;i++){
    const d=dist(p,walk)
    if(d<.145)break
    walk.heading=bearing(p.x-walk.x,p.z-walk.z)
    const {x,z,y}=walk
    const turn=Math.cos(angle(walk.yaw-walk.heading))
    const speed=Math.min(1,d*1.98)*Math.max(0,turn)
    walk.step({gas:speed,steer:0,brake:0,lookX:0,lookY:0,moveZ:0,analog:false,run:false},[])
    report.peak=Math.max(report.peak,Math.abs(walk.y-y))
    report.distance+=Math.hypot(walk.x-x,walk.z-z)
    report.time+=STEP
  }
  report.results.push({j,x:+walk.x.toFixed(2),z:+walk.z.toFixed(2),y:+walk.y.toFixed(2),expected:p.y,error:+dist(walk,p).toFixed(2),time:+report.time.toFixed(1)})
  if(i>=steps){console.log('blocked at',j,walk.x,walk.z,walk.y);break}
  report.success=j===route.length-1
}
console.table(report.results)
console.log('Success',report.success,'peak step',report.peak,'in',report.time,'metres',report.distance)
fs.writeFileSync('artifacts/castle-walk.json',JSON.stringify(report,null,2))
if(!report.success)process.exitCode=1
