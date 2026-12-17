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
  const ringYield=(w,station,dir)=>{
    const existing=w.controls.find(c=>(c.kind==='give_way'||c.kind==='stop')&&(c.dir===dir||!c.dir)&&Math.abs(c.s-station)<14)
    if(existing){
      if(existing.kind==='give_way'&&!existing.rule)existing.rule='ring'
      return
    }
    const p=w.route.at(clamp(station,0,w.route.length))
    w.controls.push({id:'local-'+w.id+(dir<0?'-rev':''),kind:'give_way',x:p.x,z:p.z,dir,s:p.s,yaw:p.yaw,rule:'ring'})
  }
  for(const w of net.map.ways){
    if(w.ring||!w.route)continue
    const last=net.nodes.get(w.ns.at(-1))
    if(last?.out.some(e=>e.way.ring))ringYield(w,Math.max(0,w.route.length-3),1)
    if(!w.one){
      const first=net.nodes.get(w.ns[0])
      if(first?.out.some(e=>e.way.ring))ringYield(w,Math.min(3,w.route.length),-1)
    }
  }
}

const yawA={},yawB={},nearScratch={},atScratch={}
function linkYaw(link,atEnd){
  const route=link.way?.route
  if(!route)return link.yaw
  const span=Math.min(8,Math.max(.5,link.len))
  const a=atEnd?route.at(link.to-link.direction*span,0,yawA):route.at(link.from,0,yawA)
  const b=atEnd?route.at(link.to,0,yawB):route.at(link.from+link.direction*span,0,yawB)
  const dx=b.x-a.x,dz=b.z-a.z
  return dx*dx+dz*dz>.0025?Math.atan2(-dx,-dz):link.yaw
}

// Resolve genuine surveyed turns and roundabout exits along a routed link list.
// Single-continuation curves (one legal exit) never trigger false turn signals.
export function turnSignals(path,links,net,inbound=null,inboundLen=0){
  if(!path||!links?.length)return []
  const events=[]
  let cumS=inbound?inboundLen:0
  const start=inbound?-1:0
  for(let i=start;i<links.length-1;i++){
    const e=i<0?inbound:links[i],q=links[i+1]
    if(i>=0)cumS+=e.len
    const node=e.end
    if(!node||q.start!==node||q.end===e.start)continue
    let choices=0
    for(let j=0;j<node.out.length;j++){
      const c=node.out[j]
      if(c.end!==e.start&&(!net?.allowed||net.allowed(e,c)))choices++
    }
    if(choices<=1)continue
    let side=0
    const ring=!!e.way.ring
    if(ring&&!q.way.ring){
      side=1
    }else if(!ring&&!q.way.ring){
      const inYaw=linkYaw(e,true),outYaw=linkYaw(q,false)
      const delta=angle(outYaw-inYaw),absD=Math.abs(delta)
      if(absD>=.42){
        let minOther=Infinity
        for(let j=0;j<node.out.length;j++){
          const c=node.out[j]
          if(c===q||c.end===e.start||(net?.allowed&&!net.allowed(e,c)))continue
          const otherD=Math.abs(angle(linkYaw(c,false)-inYaw))
          if(otherD<minOther)minOther=otherD
        }
        const throughBend=absD<.62&&absD<=minOther+.12
        const namedThrough=!!(e.way.name&&e.way.name===q.way.name&&absD<.72&&absD<minOther-.15)
        if(!throughBend&&!namedThrough)side=delta>0?-1:1
      }
    }
    if(!side)continue
    const lo=Math.max(0,cumS-22),hi=Math.min(path.length,cumS+22)
    const hit=path.nearest(node.x,node.z,lo,hi,nearScratch)
    if(!hit||hit.dist>10||hit.s<1)continue
    const prev=events.at(-1)
    if(prev&&Math.abs(hit.s-prev.s)<6){
      prev.side=side;prev.s=hit.s;prev.ring=ring
    }else{
      events.push({s:hit.s,side,ring})
    }
  }
  return events
}

export function activeSignal(turns,s,speed){
  if(!turns||!turns.length)return 0
  let active=0
  for(let i=0;i<turns.length;i++){
    const t=turns[i]
    if(s>t.s+7.5)continue
    const lead=t.ring?Math.min(20,12+speed*.9):clamp(24+speed*1.45,24,42)
    if(s>=t.s-lead){
      active=t.side
      if(s<=t.s+2)return active
    }else break
  }
  return active
}

export function crossings(path){
  const events=[],seen=new Set()
  for(const p of path.pts){
    if(!p.way||seen.has(p.way))continue
    seen.add(p.way)
    for(const m of p.way.controls??[]){
      const n=path.nearest(m.x,m.z,0,path.length,nearScratch)
      if(n.dist>3.9)continue
      const at=path.at(n.s,0,atScratch)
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
  const movingBack=q.speed<-.25
  const vx=movingBack?Math.sin(q.yaw):-Math.sin(q.yaw)
  const vz=movingBack?Math.cos(q.yaw):-Math.cos(q.yaw)
  const forward=vx*dx+vz*dz
  if(forward< -3.1)return false
  const across=-vz*dx+vx*dz
  const heading=movingBack?angle(q.yaw+Math.PI):q.yaw
  const delta=Math.abs(angle(heading-control.yaw))
  if(delta<.53)return false
  const travel=forward/Math.max(1,Math.abs(q.speed))
  if(travel>3.2||travel<-.6)return false
  const way=q.route?.at(q.s,0,controlPoint)?.way??q.road?.way
  const id=way?.id
  if(control.rule==='left'&&id===171599787)return true
  if(control.rule==='levée'&&(id===171599787||id===1297372556))return true
  if(control.rule==='ring'&&way?.ring)return true
  // At a stop, a car rounding a bend can cross our path even when its
  // current heading points clear of the junction. Use the same time horizon.
  if(control.kind==='stop'&&d<5&&q.route&&q.speed>1){
    const end=q.s+q.speed*3.2
    const n=q.route.nearest(control.x,control.z,q.s,end,nearScratch)
    if(n.dist<3.3&&n.s>q.s&&n.s<=end)return true
  }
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
