import {angle,clamp,smooth,track} from './math.js'
import {hall} from './market.js'

// These paths are pedestrian-scale links across the surveyed aprons. Sample
// the same sloping deck, paving and kerbs used by the player's feet.
export function outing(net,visit,points,options={}){
  const vertices=[]
  for(let i=0;i<points.length;i++){
    const [x,z]=points[i], [u,v]=points[i+1]??points[i]
    const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)/.42))
    for(let k=0;k<n;k++){
      const a=x+(u-x)*k/n,b=z+(v-z)*k/n
      vertices.push({x:a,z:b,y:net.height(a,b)})
    }
  }
  const path=track(vertices,true)
  const speed=options.speed??1.19
  const pose=path.at(0)
  return {visit,path,pose,mid:path.at(path.length/2),speed,delay:0,active:false,
    clock:options.offset??0,wait:options.wait??5,...options}
}

export function townRoutes(net){
  const rows=[]
  const add=(...args)=>rows.push(outing(net,...args))
  // Face the counter at the far end of each browsing trip. Keep the
  // cross-aisle at the public fountain and both ramp landings clear.
  add('hall',[hall(15.7,-2.36),hall(11,-2.29),hall(8.7,-1.6),hall(2,-1.5),hall(-4,-.9),hall(-8.3,.17)],
    {speed:1.13,offset:6,wait:6.5,end:-.75,shelter:true})
  add('square',[[153.7,46.6],[150.7,43],[147.8,40.5],hall(17.6,1.35),hall(13.1,2.1),hall(10.3,1.3),hall(2,1.45),hall(-4.4,1.71)],
    {speed:1.31,offset:14,wait:4.7,shelter:true,carry:'bag'})
  add('library',[[177.52,24.66],[178.01,23.86],[179.2,21.5],[179,18.3],[177,15.2],[173.1,10.8],[172.18,10.7],[170.7,8.05],[169.28,7.5],[167.3,5.1],[167.45,3.8],[167.1,1.3],[168.2,-.49],[171.8,-.47],[174.63,-.23],[176.91,-2.05],[178.7,-4.6],[184.3,-9.25],[188.3,-11.63],[189.97,-11.45]],
    {early:true,offset:2,wait:5.9,start:2.24,end:-2.36,carry:'book'})
  add('mairie',[[191.5,-11.1],[189.1,-13.6],[185.5,-17.5],[182.1,-20],[179,-23.4],[175.4,-27.9],[171.2,-33.5],[167.6,-38.5]],
    {speed:1.29,offset:12,wait:4.2})
  add('esplanade',[[204.3,-4.7],[200.5,-4.4],[197.7,-6.9],[195.1,-10.48],[193.6,-12.1]],
    {early:true,speed:1.14,offset:3.2,wait:5.3,carry:'bag'})
  add('arcade',[hall(-9.8,-6.14),hall(-6.9,-5.38),hall(-2,-5.7),hall(1.7,-5.7),hall(5.3,-5.74)],
    {weekday:true,offset:4.1,speed:1.06,wait:3.4})
  // These short routes remain inside the working side of a stall.
  for(const [i,u,v] of [[0,-4.6,-4.7],[1,6.1,4.6],[2,17.6,-5.7],[3,21.5,4.25]]){
    const sign=Math.sign(v)
    add('vendor',[hall(u-.46,v+sign*1.04),hall(u+.54,v+sign*1.04)],
      {market:true,speed:.58,offset:i*2.6,wait:9.1+i,face:sign>0?-.867:2.274})
  }
  for(const [i,u,v] of [[0,-4.6,-4.7],[1,6.1,4.6],[2,17.6,-5.7],[3,21.5,4.25]]){
    const sign=Math.sign(v),k=sign<0?1:-1
    add('browse',[hall(u+k*3.9,v-sign*1.6),hall(u+k*2.1,v-sign*1.53),hall(u+.07,v-sign*1.29)],
      {market:true,offset:i*3.6+3,wait:8.3+i,speed:.86,end:sign<0?-.867:2.274,carry:i%2?'bag':null})
  }
  return rows
}

function nearVehicle(p,v){
  if(!v||Math.abs(p.x-v.x)>4||Math.abs(p.z-v.z)>4||Math.abs(p.y-v.y)>2.1)return false
  const s=Math.sin(v.yaw),c=Math.cos(v.yaw),x=p.x-v.x,z=p.z-v.z
  return Math.abs(x*c-z*s)<1.46&&Math.abs(x*s+z*c)<2.95
}

// Timing belongs to the outing, not a recycled character. The far end is
// the sheltered end. Hold there when rain begins, then leave on the next beat.
export function stepOuting(r,dt,env){
  const {path,pose:p,speed,wait}=r
  const duration=path.length/speed,period=duration+wait
  // If rain catches someone on the return leg, reverse in place. The
  // walker still turns through the normal damped yaw before heading in.
  if(r.shelter&&env.rain>.36&&r.clock>=period){
    r.clock=Math.max(0,duration-(r.clock-period))
  }
  const f=r.clock%(period*2),back=f>=period
  const time=back?f-period:f
  const walking=time<duration
  // Set down the groceries beside the parked car, then return empty-handed.
  if(r.unload){
    const t=time-duration-wait*(back?.42:.38)
    r.empty=back?t<0:t>=0
    p.reach=smooth(-1.16,-.13,t)*(1-smooth(.11,.93,t))
  }
  const travel=clamp(time*speed,0,path.length)
  path.at(back?path.length-travel:travel,0,p)
  const paused=r.shelter&&env.rain>.36&&!back&&!walking&&time>=duration+wait*.42
  let blocked=nearVehicle(p,env.car)
  if(!blocked&&env.near)for(const car of env.near)if(nearVehicle(p,car)){blocked=true;break}
  const rate=blocked?0:env.rain>.36&&r.shelter&&!back?1.26:1
  if(paused)r.clock=duration+wait*.42
  else r.clock=(f+dt*rate)%(2*period)
  const turn=smooth(duration+wait*.62,duration+wait*.97,time)
  const yaw=p.yaw+(back?Math.PI:0)
  const target=back?r.start:r.end
  const stop=smooth(duration-.34,duration+.4,time)*(1-turn)
  p.yaw=r.face??(yaw+turn*Math.PI+(target==null?0:angle(target-yaw)*stop))
  p.look=target==null?0:stop*.22*Math.sin(r.clock*1.4)
  p.speed=walking?speed*rate:0
  p.gesture=r.visit==='vendor'||r.visit==='browse'&&!walking?
    smooth(.32,.93,Math.sin(r.clock*1.69))*(1-turn):0
}

export function schedule(rows,focus,dt,env){
  for(const r of rows){
    if(!r.visit||r.visit==='crossing'||r.visit==='tennis')continue
    r.active=(!r.market||env.market)&&(!r.weekday||!env.market)&&
      (!env.night||!!r.late)&&(!env.dusk||!r.early)&&(!r.dayOnly||!env.dusk)&&
      Math.abs(r.mid.x-focus.x)<132&&Math.abs(r.mid.z-focus.z)<132
    if(r.active)stepOuting(r,dt,env)
  }
}
