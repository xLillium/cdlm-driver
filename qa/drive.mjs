import {Driver, STEP} from '../src/driving.js'
import {loadMap} from './map.mjs'
import {angle, bearing, clamp} from '../src/math.js'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'

export function navigator(net,path,car,pace=1){
  let s=0
  const samples=[]
  for(let i=0;i<path.length+1;i++){
    const p=path.at(i-4),q=path.at(i),r=path.at(i+4)
    const k=Math.abs(angle(bearing(r.x-q.x,r.z-q.z)-bearing(q.x-p.x,q.z-p.z)))/4
    samples.push(Math.min(24*pace,Math.sqrt((4.3*pace)/Math.max(.0001,k)),Math.sqrt(Math.max(0,path.length-i-1)*6)))
  }
  for(let i=samples.length-2;i>=0;i--)samples[i]=Math.min(samples[i],Math.sqrt(samples[i+1]**2+9.3))
  return ()=>{
    const n=path.nearest(car.x,car.z,Math.max(0,s-4),s+25)
    s=Math.max(s,n.s)
    const targetSpeed=samples[Math.floor(s)]
    const look=clamp(2.65+car.speed*.38,3.8,14)
    const p=path.at(s+look)
    const a=angle(bearing(p.x-car.x,p.z-car.z)-car.yaw)
    const limit=.085+(car.car.steer-.085)/(1+(car.speed/16.8)**2*.72)
    const turn=Math.atan2(2*car.car.base*Math.sin(a),look)
    const steer=clamp((turn*1.03+.14*a-.035*car.omega)/limit,-1,1)
    return {steer,gas:clamp((targetSpeed-car.speed)*.43+.06,0,1),brake:clamp((car.speed-targetSpeed)*.36,0,1),analog:true,s,off:n.dist,targetSpeed}
  }
}
export function run(net,id='rive',rain=0,pace=1,verbose=false){
  const d=new Driver(net,id)
  const route=net.getIntro(true)
  const control=navigator(net,route,d,pace)
  let cmd,peak=0,maxOff=0,curbs=0,last=0,finish=false,skid=0
  const recording=[]
  d.event=(type,v)=>{if(type==='curb')curbs++;if(['impact','reset'].includes(type)&&verbose)console.log(type,v,d.x,d.z)}
  for(let i=0;i<120*220;i++){
    if(i%3===0)cmd=control()
    d.step(cmd,rain)
    if(!Number.isFinite(d.x+d.z+d.y+d.speed+d.rpm))throw new Error('Diverged')
    peak=Math.max(peak,d.speed*3.6)
    maxOff=Math.max(maxOff,cmd.off)
    skid+=d.skid*STEP
    if(i%6===0)recording.push([i*STEP,d.x,d.y,d.z,d.yaw,d.speed,d.v,d.steer,d.rpm,d.gear,d.roll,d.pitch,d.roadPitch,d.roadRoll,d.brake,...d.compression].map(x=>+x.toFixed(5)))
    if(verbose&&cmd.s-last>40){
      last=cmd.s
      console.log(i*STEP|0,Math.round(cmd.s),Math.round(d.speed*3.6),d.x.toFixed(1),d.z.toFixed(1),cmd.off.toFixed(2),cmd.steer.toFixed(2),d.road?.way.name)
    }
    if(cmd.s>route.length-3){finish=true;break}
    if(cmd.off>20)break
  }
  const summary={id,rain,pace,finish,s:+cmd.s.toFixed(1),time:+d.elapsed.toFixed(2),peak:+peak.toFixed(2),maxOff:+maxOff.toFixed(3),collisions:d.collisions,curbs,skid:+skid.toFixed(2)}
  return {recording,summary}
}
if(pathToFileURL(process.argv[1]).href===import.meta.url){
  const net=loadMap()
  for(const [id,rain,pace] of [['rive',0,1],['rive',1,.84],['hatch',0,1],['super',0,1]]) {
    const {summary,recording}=run(net,id,rain,pace,!!process.env.VERBOSE&&id==='rive'&&!rain)
    console.log(JSON.stringify(summary))
    if(id==='rive'&&!rain&&summary.finish)fs.writeFileSync('qa/tour.json',JSON.stringify(recording))
  }
}
