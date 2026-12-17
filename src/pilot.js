import {angle,bearing,clamp} from './math.js'
import {approach} from './priority.js'

const nearHit={},atHit={},qAt={}
const CROSS_T=[.4,.9,1.5,2.2]

// The guided drive and road tests share the same fixed-step steering and
// speed planner. The planner supplies ordinary pedals and steering to the
// driver. It never writes a position or bypasses collision checks.
export function pilot(path,car,pace=1,startS=0,limitAt=null){
  let s=startS
  const samples=new Float32Array(Math.ceil(path.length)+1)
  for(let i=0;i<samples.length;i++){
    const p=path.at(i-4),q=path.at(i),r=path.at(i+4)
    const k4=Math.abs(angle(bearing(r.x-q.x,r.z-q.z)-bearing(q.x-p.x,q.z-p.z)))/4
    const p2=path.at(i-2),r2=path.at(i+2)
    const k2=Math.abs(angle(bearing(r2.x-q.x,r2.z-q.z)-bearing(q.x-p2.x,q.z-p2.z)))/2
    const k=Math.max(k4,k2*.72)
    samples[i]=Math.min(26*pace,limitAt?limitAt(i):Infinity,Math.sqrt((4.3*pace)/Math.max(.0001,k)),Math.sqrt(Math.max(0,path.length-i-1)*6))
  }
  for(let i=samples.length-2;i>=0;i--)samples[i]=Math.min(samples[i],Math.sqrt(samples[i+1]**2+9.3))
  const guide=(rain=0,blockers=[],passing=false)=>{
    const searchAhead=Math.max(4.5,car.speed*.65+2.5)
    const n=path.nearest(car.x,car.z,Math.max(0,s-4),Math.min(path.length,s+searchAhead))
    s=Math.max(s,n.s)
    const idx=Math.floor(s)
    const baseSample=Math.min(samples[idx],samples[Math.min(samples.length-1,idx+1)])
    const gripScale=1-rain*.22
    let targetSpeed=baseSample*gripScale
    let offset=0
    const here=path.at(s)
    const sinY=Math.sin(car.yaw),cosY=Math.cos(car.yaw)
    const aheadEnd=Math.min(path.length,s+30)
    // Detect an acute turn (>75 deg) within the next 16 m where the car's
    // minimum turning circle sweeps wider than its own lane onto the exit mouth.
    let acuteS=-1
    for(let ds=1;ds<=16;ds+=2){
      if(s+ds+3>path.length)break
      const a0=path.at(Math.max(0,s+ds-3),0,atHit).yaw
      const a1=path.at(s+ds+3,0,qAt).yaw
      if(Math.abs(angle(a1-a0))>1.3){acuteS=s+ds;break}
    }
    let nearest=Infinity
    for(const q of blockers){
      if(q===car||!q.active)continue
      if(Math.abs(q.y-car.y)>3.2)continue
      const x=q.x-car.x,z=q.z-car.z
      if(x*x+z*z>36*36)continue
      const along=-sinY*x-cosY*z
      const side=cosY*x-sinY*z
      // Evaluate blocker relative to our upcoming curved path once (zero allocations)
      let hitDist=Infinity,hitAhead=-1,oppositeLane=false
      if(aheadEnd>s+.5){
        const hit=path.nearest(q.x,q.z,s,aheadEnd,nearHit)
        hitAhead=hit.s-s;hitDist=hit.dist
        if(hitAhead>.5&&hitAhead<28){
          const at=path.at(hit.s,offset,atHit)
          const cosRel=Math.cos(q.yaw-at.yaw)
          oppositeLane=cosRel<=-.35&&hitDist>=2.15
          if(cosRel>-.25&&hitDist<2.05){
            targetSpeed=Math.min(targetSpeed,Math.max(0,q.speed+Math.min(9,(hitAhead-7)*1.15)))
          }else if(cosRel<=-.25&&hitDist<1.85&&hitAhead<18){
            targetSpeed=Math.min(targetSpeed,Math.max(0,(hitAhead-6.5)*1.1))
          }
          // Before an acute turn, wait clear of the mouth while oncoming traffic
          // approaches/exits the corner so we don't sweep into its lane or deadlock.
          if(acuteS>s&&cosRel<=-.35&&hitDist<3.6&&hitAhead>0&&hitAhead<acuteS-s+22){
            const stopBefore=acuteS-s-4.5
            targetSpeed=Math.min(targetSpeed,stopBefore<=0?0:Math.sqrt(stopBefore*6.5))
          }
        }
      }
      // 1. Direct forward corridor in car frame (skip false deadlocks on stopped oncoming cars cleanly in their own lane)
      if(along>=-.7&&along<=35&&Math.abs(side)<=3.2){
        if(passing&&here.way.width>=5.4&&along<26){
          const half=here.way.width*.5-1.11
          offset=clamp(side<-.15?half:-half,-1.62,1.62)
        }
        if(Math.abs(side-offset)<1.9&&along<nearest&&!(oppositeLane&&along>4.2)){
          nearest=along
          targetSpeed=Math.min(targetSpeed,Math.max(0,q.speed+Math.min(9,(along-7)*1.15)))
        }
      }
      // 3. Uncontrolled-junction crossing / merging conflict check (priorite a droite + committed traffic)
      if(q.speed>.6&&Math.abs(Math.cos(q.yaw-here.yaw))<.82&&aheadEnd>s+1){
        const qSin=Math.sin(q.yaw),qCos=Math.cos(q.yaw)
        const qEnd=Math.min(path.length,s+26)
        const vEst=Math.max(car.speed,3)
        for(let j=0;j<CROSS_T.length;j++){
          const tau=CROSS_T[j]
          let qx,qz
          if(q.route&&q.s!=null){
            const qp=q.route.at(Math.min(q.route.length,q.s+q.speed*tau),0,qAt)
            qx=qp.x;qz=qp.z
          }else{
            qx=q.x-qSin*q.speed*tau;qz=q.z-qCos*q.speed*tau
          }
          const hit=path.nearest(qx,qz,s,qEnd,nearHit)
          const ahead=hit.s-s
          if(hit.dist<2.25&&ahead>.8){
            const tUs=ahead/vEst
            if(Math.abs(tUs-tau)<1.35&&(side>0||tau<=tUs+.4)){
              const stopGap=ahead-5.6
              targetSpeed=Math.min(targetSpeed,stopGap<=0?0:Math.sqrt(stopGap*6.5))
              break
            }
          }
        }
      }
    }
    targetSpeed=approach(path,s,car,blockers,car.elapsed,1/120,targetSpeed)
    const lookSpeed=Math.min(car.speed,targetSpeed+2.2)
    const look=clamp(2.4+lookSpeed*.38,3.1,14)
    const p=path.at(s+look,offset)
    const a=angle(bearing(p.x-car.x,p.z-car.z)-car.yaw)
    const limit=.085+(car.car.steer-.085)/(1+(car.speed/16.8)**2*.72)
    const turn=Math.atan2(2*car.car.base*Math.sin(a),look)
    const steer=clamp((turn*1.03+.14*a-.035*car.omega)/limit,-1,1)
    // Closed-loop cornering & recovery speed caps: never floor throttle at full lock
    // or while still misaligned/recovering off-line from a sharp acute turn.
    const kReq=Math.abs(2*Math.sin(a))/look
    if(kReq>.015)targetSpeed=Math.min(targetSpeed,Math.sqrt((4.3*pace*gripScale)/kReq))
    const headErr=Math.abs(angle(here.yaw-car.yaw))
    if(headErr>.32)targetSpeed=Math.min(targetSpeed,Math.max(2.3,4.6/headErr))
    if(n.dist>.55)targetSpeed=Math.min(targetSpeed,Math.max(3.4,9.5/n.dist))
    const hold=targetSpeed<.04&&car.speed<.56
    let brake=hold?.12:clamp((car.speed-targetSpeed)*.55,0,1)
    // Never hold brake >= 0.15 below 0.52 m/s, which triggers reverse gear in Driver.powertrain().
    if(car.speed<.52&&brake>.14)brake=.14
    return {steer,gas:hold?0:clamp((targetSpeed-car.speed)*.43+.06,0,1),brake,analog:true,s,off:n.dist,targetSpeed}
  }
  guide.restart=()=>{s=startS}
  return guide
}
