import {angle,bearing,clamp} from './math.js'
import {approach} from './priority.js'

// The guided drive and road tests share the same fixed-step steering and
// speed planner. The planner supplies ordinary pedals and steering to the
// driver. It never writes a position or bypasses collision checks.
export function pilot(path,car,pace=1,startS=0,limitAt=null){
  let s=startS
  const samples=new Float32Array(Math.ceil(path.length)+1)
  for(let i=0;i<samples.length;i++){
    const p=path.at(i-4),q=path.at(i),r=path.at(i+4)
    const k=Math.abs(angle(bearing(r.x-q.x,r.z-q.z)-bearing(q.x-p.x,q.z-p.z)))/4
    samples[i]=Math.min(26*pace,limitAt?limitAt(i):Infinity,Math.sqrt((4.3*pace)/Math.max(.0001,k)),Math.sqrt(Math.max(0,path.length-i-1)*6))
  }
  for(let i=samples.length-2;i>=0;i--)samples[i]=Math.min(samples[i],Math.sqrt(samples[i+1]**2+9.3))
  const guide=(rain=0,blockers=[],passing=false)=>{
    const n=path.nearest(car.x,car.z,Math.max(0,s-5),s+25)
    s=Math.max(s,n.s)
    let targetSpeed=samples[Math.floor(s)]*(1-rain*.22)
    let offset=0
    const here=path.at(s)
    let nearest=Infinity
    for(const q of blockers){
      if(q===car||!q.active)continue
      const x=q.x-car.x,z=q.z-car.z,along=-Math.sin(car.yaw)*x-Math.cos(car.yaw)*z
      if(along<-.7||along>35||Math.abs(q.y-car.y)>3.2)continue
      const side=Math.cos(car.yaw)*x-Math.sin(car.yaw)*z
      if(Math.abs(side)>3.2)continue
      if(passing&&here.way.width>=5.4&&along<26){
        const half=here.way.width*.5-1.11
        offset=clamp(side<-.15?half:-half,-1.62,1.62)
      }
      if(Math.abs(side-offset)<1.9&&along<nearest){
        nearest=along
        targetSpeed=Math.min(targetSpeed,Math.max(0,q.speed+Math.min(9,(along-7)*1.15)))
      }
    }
    targetSpeed=approach(path,s,car,blockers,car.elapsed,1/120,targetSpeed)
    const look=clamp(2.65+car.speed*.38,3.8,14)
    const p=path.at(s+look,offset)
    const a=angle(bearing(p.x-car.x,p.z-car.z)-car.yaw)
    const limit=.085+(car.car.steer-.085)/(1+(car.speed/16.8)**2*.72)
    const turn=Math.atan2(2*car.car.base*Math.sin(a),look)
    const steer=clamp((turn*1.03+.14*a-.035*car.omega)/limit,-1,1)
    const hold=targetSpeed<.04&&car.speed<.56
    return {steer,gas:hold?0:clamp((targetSpeed-car.speed)*.43+.06,0,1),brake:hold?.12:clamp((car.speed-targetSpeed)*.36,0,1),analog:true,s,off:n.dist,targetSpeed}
  }
  guide.restart=()=>{s=startS}
  return guide
}
