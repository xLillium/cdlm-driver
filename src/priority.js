// Distances in metres along the actor's current route. Keep priority information
// on the ways so the signs, lines, production traffic and tour driver agree.
import {angle,clamp} from './math.js'

export function indexControls(net){
  const marks=net.map.controls??[]
  for(const w of net.map.ways){
    w.controls=[]
    for(const entry of marks){
      if(entry.kind==='crossing'||entry.kind==='mini_roundabout')continue
      const k=w.ns.indexOf(entry.id)
      if(k<0)continue
      const p=w.route.at(w.route.pts[w.idx[k]].s)
      w.controls.push({...entry,s:p.s,yaw:p.yaw})
    }
  }
  // Verified in the views at the Loire levée and the northern roundabout.
  const projected=(id,kind,x,z,rule)=>{
    const w=net.byId.get(id)
    if(!w)return
    const {s}=w.route.nearest(x,z)
    const p=w.route.at(s)
    w.controls.push({id:'local-'+id,kind,x:p.x,z:p.z,dir:1,s,yaw:p.yaw,rule})
  }
  projected(171599815,'give_way',23.99,288.49,'left')
  projected(338056550,'stop',18.5,287.62,'levée')
  for(const w of net.map.ways){
    if(!w.one||w.ring||w.controls.length)continue
    const last=net.nodes.get(w.ns.at(-1))
    if(last?.out.some(e=>e.way.ring)){
      const p=w.route.at(w.route.length-3)
      projected(w.id,'give_way',p.x,p.z,'ring')
    }
  }
}

export function crossings(path){
  const events=[],seen=new Set()
  for(const p of path.pts){
    if(!p.way||seen.has(p.way))continue
    seen.add(p.way)
    for(const m of p.way.controls??[]){
      const n=path.nearest(m.x,m.z)
      if(n.dist>3.9)continue
      const at=path.at(n.s)
      if(m.dir&&Math.cos(at.yaw-m.yaw)*m.dir<.24)continue
      if(events.some(e=>Math.abs(e.s-n.s)<2&&e.kind===m.kind))continue
      events.push({...m,s:n.s,yaw:at.yaw,x:at.x,z:at.z,y:at.y})
    }
  }
  return events.sort((a,b)=>a.s-b.s)
}
export function lightIsRed(way,time){
  // The signal at Rue de Tours / Rue du Clos de Bellètre shares a local clock.
  const phase=time%46
  return way.id===645613196?phase<30||phase>=43:phase>=27
}
const controlPoint={}
function conflict(control,q,d){
  if(q.active===false||Math.abs(q.y-control.y)>2.6)return false
  const dx=control.x-q.x,dz=control.z-q.z
  const distance2=dx*dx+dz*dz
  if(distance2>56*56)return false
  const forward=-Math.sin(q.yaw)*dx-Math.cos(q.yaw)*dz
  if(forward< -3.1)return false
  const across=Math.cos(q.yaw)*dx-Math.sin(q.yaw)*dz
  const delta=Math.abs(angle(q.yaw-control.yaw))
  if(delta<.53)return false
  const travel=forward/Math.max(1,q.speed)
  if(travel>3.2||travel<-.6)return false
  const way=q.route?.at(q.s,0,controlPoint)?.way
  const id=way?.id??q.road?.way?.id
  if(control.rule==='left'&&id===171599787)return true
  if(control.rule==='levée'&&(id===171599787||id===1297372556))return true
  if(control.rule==='ring'&&way?.ring)return true
  if(Math.abs(across)>3.3)return false
  if(delta>2.65&&Math.abs(across)>1.67)return false
  return d>2.8||forward<7
}
export function approach(path,s,actor,traffic,clock,dt,speed){
  const list=path.controls??=crossings(path)
  if(actor.signalPath!==path){
    actor.signalPath=path;actor.stopControl=null;actor.stopTime=0;actor.passed=null
  }
  for(const c of list){
    const d=c.s-s
    if(d<1.6||actor.passed===c)continue
    if(d>56)break
    if(c.kind==='traffic_signals'){
      if(lightIsRed(path.at(c.s,0,controlPoint).way,clock))speed=Math.min(speed,Math.sqrt(Math.max(0,d-3.5)*7.5))
      continue
    }
    const turn=c.rule==='left'
    const line=turn?7.4:3.2
    const gap=d-line
    if(actor.stopControl!==c){actor.stopControl=c;actor.stopTime=0}
    if(Math.abs(actor.speed)<.35&&gap<1.7)actor.stopTime+=dt
    const stop=c.kind==='stop'&&actor.stopTime<.92
    let blocked=stop
    if(!blocked&&gap<32)for(const q of traffic){
      if(q!==actor&&conflict(c,q,d)){blocked=true;break}
    }
    if(blocked){
      const target=Math.min(Math.sqrt(Math.max(0,gap-.45)*7.4),Math.max(0,gap-.15)*1.5)
      speed=Math.min(speed,target)
    }else{
      if(gap<.15)actor.passed=c
      speed=Math.min(speed,Math.sqrt(Math.max(0,gap)*6.5+(turn?17:28)))
    }
    break
  }
  return speed
}
