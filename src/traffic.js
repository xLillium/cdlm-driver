import {angle,bearing,clamp,dist,mix,random,track} from './math.js'
import {trafficFinish} from './vehicle_traffic.js'
import {STEP} from './driving.js'
import {approach,crossings,turnSignals,activeSignal} from './priority.js'
import {Crosswalk} from './crosswalk.js'

const palette=[0x8e3030,0x26374d,0xcac7b7,0x355649,0x8c979b,0x47372f,0x606974,0xdedbcf,0x667857,0x272d32,0xc09b4e,0x426078]
// Waypoints chosen on the actual map. All intermediate links are computed
// through the directed graph and retain the correct side of the road.
const centres=[
 [136,1060],[-924,596],[1310,-92],[978,-649],[-541,-339],[148,-47],
 [346,42],[-231,231],[43,-32],[586,-357],[860,-224],[-216,377],
 [-610,-625],[453,-475],[252,72],[-430,361],[299,-187]
]
const itineraries=[[0,2],[2,0],[1,2],[2,1],[0,4],[4,0],[3,7],[7,3],[6,0],[11,5],[1,4],[4,6],[3,8],[6,7],[12,3],[3,1],[16,8],[8,14],[10,15],[15,9]]
// Measure the stopped car along the approaching lane, including bends and
// roundabouts where a straight-ahead ray can see it too late. Three centres
// match the RIVE collision envelope. Do not stop a lane on another deck.
const stoppingPoint={}
function stoppingRoom(v,player){
  const dx=Math.sin(player.yaw)*1.29,dz=Math.cos(player.yaw)*1.29
  let room=Infinity
  for(let i=-1;i<=1;i++){
    const n=v.route.nearest(player.x+i*dx,player.z+i*dz,v.s,v.s+53,stoppingPoint)
    if(n.s<v.s+.1||n.dist>2.42||Math.abs(v.route.heightAt(n.s)-player.y)>2.1)continue
    // Allow passing in a narrow opposing lane, at walking speed through
    // the pinch point. The nose sweeps wider than the lane in a bend.
    const clearance=n.dist>1.91?2.45:0
    room=Math.min(room,Math.max(clearance,n.s-v.s-6.46))
  }
  // A parked car can fit beside a lane while its door swings into it.
  // Reserve the entire sweep as soon as the latch releases, so oncoming
  // drivers can stop before the occupant plants a foot in the lane.
  if(player.doorOpen>0||player.passengerDoorOpen>0){
    const reach=player.id==='clio'?1.84:2
    for(let side=-1;side<=1;side+=2){
      if(!(side<0?player.doorOpen:player.passengerDoorOpen))continue
      const x=player.x+side*reach*Math.cos(player.yaw)
      const z=player.z-side*reach*Math.sin(player.yaw)
      const n=v.route.nearest(x,z,v.s,v.s+53,stoppingPoint)
      if(n.s>v.s+.1&&n.dist<1.46&&Math.abs(v.route.heightAt(n.s)-player.y)<2.1)
        room=Math.min(room,Math.max(0,n.s-v.s-5.3))
    }
  }
  return room
}

// Cars keep the last two samples of their lane at a junction. Apply the
// same centimetre cutoff to the new trip *before* attaching that tail. We
// only need a full edge index for the combined route that will be driven.
export function joinLane(route,at,points){
  let n=1,length=0
  for(let i=1;i<points.length;i++){
    const p=points[i],d=dist(p,points[n-1])
    if(d<.01)continue
    length+=d
    points[n++]=p
  }
  if(length<260)return null
  points.length=n
  points.unshift(route.at(at),route.at(at+2))
  return track(points,true)
}

// The edge route.at would choose: the first whose end reaches d. Cars look a
// few metres either way, so walk from a known edge instead of searching.
function edgeFrom(edges,i,d){
  const last=edges.length-1
  if(!(i>=0))i=0
  else if(i>last)i=last
  while(i>0&&d<=edges[i].start)i--
  while(i<last&&edges[i].start+edges[i].len<d)i++
  return i
}
function heightFrom(path,s,i){
  const {edges,pts}=path,d=clamp(s,0,path.length),j=edgeFrom(edges,i,d),e=edges[j]
  return mix(pts[j].y,pts[j+1].y,clamp((d-e.start)/e.len,0,1))
}
const YAW_BLEND=1-Math.exp(-STEP*14)
// The arithmetic of route.at and of route.heightAt under both axles, from one
// walk along the lane. A car keeps an edge for many steps, and its heading.
export function followRoute(car){
  const path=car.route,{edges,pts}=path,d=clamp(car.s,0,path.length)
  const i=edgeFrom(edges,car.i,d),e=edges[i],p=pts[i],f=clamp((d-e.start)/e.len,0,1)
  car.x=p.x+e.dx*f-e.dz*0/e.len;car.z=p.z+e.dz*f+e.dx*0/e.len
  car.y=mix(p.y,pts[i+1].y,f);car.i=i
  if(car.edge!==e){car.edge=e;car.heading=bearing(e.dx,e.dz)}
  car.yaw+=angle(car.heading-car.yaw)*YAW_BLEND
  car.pitch=Math.atan2(heightFrom(path,car.s+1.6,i)-heightFrom(path,car.s-1.6,i),3.2)
}

function followingSpeed(car,q,dx,dz,desired){
  if(q===car||Math.abs(q.x-car.x)>32||Math.abs(q.z-car.z)>32||Math.abs(q.y-car.y)>2.6)return desired
  const x=q.x-car.x,z=q.z-car.z
  const along=x*dx+z*dz,lateral=x*dz-z*dx
  if(along<.5||along>31||Math.abs(lateral)>1.78)return desired
  const cos=Math.cos(q.yaw-car.yaw)
  if(cos<-.65&&Math.abs(lateral)>1.28||cos<.54&&along>8)return desired
  const speed=Math.max(0,cos*q.speed)
  return Math.min(desired,Math.max(0,speed+(along-6.1-car.speed*.64)*.96))
}

// The pose a car had before the latest step, for drawing between the two. A
// spawn keeps the new one, so that nothing slides across the map.
function keep(car){
  const w=car.was??={}
  w.x=car.x;w.y=car.y;w.z=car.z;w.yaw=car.yaw;w.pitch=car.pitch||0
}

export class Traffic {
  constructor(net,seed=37130){
    this.net=net
    this.rng=random(seed)
    this.position={}
    this.cars=[]
    this.near=[]
    this.routes=[]
    const nodes=this.nodes=centres.map(a=>net.closestNode(...a,n=>n.out.length&&n.incoming.length))
    for(const [a,b] of itineraries){
      const links=net.find(nodes[a],nodes[b])
      const path=net.path(links,true)
      if(!path||path.length<100)continue
      path.last=links.at(-1)
      // Resolve stop lines, give-way rules and surveyed turns during map preparation.
      // Doing all initial routes at once is expensive on the first driving tick.
      path.controls=crossings(path)
      path.turns=turnSignals(path,links,net)
      this.routes.push(path)
    }
    const add=(route,s,manual=false)=>{
      const p=route.at(s)
      if(!manual&&this.cars.some(q=>dist(p,q)<20))return
      if(!manual&&dist(p,net.getStart())<90)return
      const shade=this.rng()
      const type=shade<.21?'van':shade<.48?'city':shade<.71?'estate':'traffic'
      const row={...p,route,edge:null,heading:0,id:type,paint:type==='van'?0xe1e0d8:palette[Math.floor(this.rng()*palette.length)],
        active:true,accel:0,speed:9+this.rng()*4,steer:0,waiting:0,stop:0,brake:0,signal:0,blink:0,
        blinkOffset:(this.cars.length*.371)%1,obstacle:false,
        caution:.8+this.rng()*.19,hit(power){this.speed*=.42;this.stop=clamp(power*.12,.7,3.8)}}
      keep(row)
      this.cars.push(row)
    }
    for(const route of this.routes){
      const n=Math.max(1,Math.floor(route.length/620))
      for(let i=0;i<n;i++)add(route,(i+.23+this.rng()*.54)*route.length/n)
    }
    // A guaranteed oncoming vehicle helps establish the width of the crossing.
    const reverse=this.routes[1]
    if(reverse){const n=reverse.nearest(-176,470);add(reverse,n.s,true)}
    this.crosswalk=new Crosswalk(net)
    this.crosswalk.route.was={x:0,y:0,z:0,yaw:0,speed:0,look:0,live:false}
    this.observers=[null,...this.cars]
    this.frame=0
  }
  // Keep the next random draw in sequence even if a different car
  // arrives first, a map jump needs a respawn, or the lane is blocked.
  roll(){
    const plan=this.plan
    if(!plan)return this.rng()
    this.plan=null
    return plan.roll
  }
  prepareRoute(inbound){
    if(!this.plan){
      const roll=this.rng()
      const end=this.nodes[Math.floor(roll*this.nodes.length)]
      const links=this.net.find(inbound.end,end,inbound)
      this.plan={roll,inbound,links,points:null}
    }else if(this.plan.inbound===inbound&&!this.plan.points&&this.plan.links?.length){
      this.plan.points=this.net.pathSamples(this.plan.links,true)
    }
  }
  continueRoute(car,player){
    const route=car.route
    const inbound=route.last
    if(!inbound)return this.spawn(car,player)
    for(let i=0;i<8;i++){
      const plan=this.plan?.inbound===inbound?this.plan:null
      const destination=this.nodes[Math.floor(this.roll()*this.nodes.length)]
      const links=plan?plan.links:this.net.find(inbound.end,destination,inbound)
      if(!links?.length)continue
      const continuation=joinLane(route,car.s,plan?.points??this.net.pathSamples(links,true))
      if(!continuation)continue
      continuation.last=links.at(-1)
      continuation.controls=crossings(continuation)
      const tail=Math.max(0,route.length-car.s)
      continuation.turns=turnSignals(continuation,links,this.net,inbound,tail)
      car.route=continuation;car.s=0;car.signal=0;car.blink=0
      return
    }
    if(dist(car,player)>120)this.spawn(car,player)
    else {car.active=false;car.speed=0}
  }
  spawn(row,player){
    for(let i=0;i<32;i++){
      const route=this.routes[Math.floor(this.roll()*this.routes.length)]
      const s=this.rng()*Math.min(130,route.length*.32)
      const p=route.at(s,0,this.position)
      if(dist(p,player)<250)continue
      let blocked=false
      for(const q of this.cars)if(q!==row&&dist(q,p)<20){blocked=true;break}
      if(blocked)continue
      Object.assign(row,p)
      row.s=s;row.route=route;row.active=true
      row.stop=0;row.speed=7;row.waiting=0;row.brake=0;row.signal=0;row.blink=0
      keep(row)
      return
    }
    row.active=false
  }
  makeSpace(player,distance=12){
    // A map jump (or recovery after a collision) can otherwise put the
    // stopped car inside a moving vehicle. Respect separate deck levels.
    for(const v of this.cars){
      if(!v.active)continue
      const d=dist(v,player)
      if(Math.abs(v.y-player.y)<2.6&&d<distance){
        this.spawn(v,player)
      }else if(d<55){
        // A map jump gives a following vehicle no advance warning. Initialise
        // its speed as if the stopped player had been visible on approach.
        v.speed=Math.min(v.speed,Math.sqrt(7*stoppingRoom(v,player)))
      }
    }
    let n=0
    for(const v of this.near)if(v.active&&dist(v,player)<225)this.near[n++]=v
    this.near.length=n
    this.frame=0
  }
  step(player,wet=0,enabled=true){
    // The pedestrian on the zebra walks on this clock too.
    const walker=this.crosswalk.route
    if(walker?.was){
      const {pose,was}=walker
      was.x=pose.x;was.y=pose.y;was.z=pose.z;was.yaw=pose.yaw;was.speed=pose.speed;was.look=pose.look
      was.live=this.crosswalk.ready&&enabled&&this.crosswalk.route.active
    }
    this.crosswalk.step(player,this.cars,enabled)
    if(!enabled){this.near.length=0;return}
    const tick=this.frame++%8===0
    // Search and smooth on separate light ticks before the handoff.
    // Leave the exact splice, signal distances and controls to arrival.
    const prepare=this.frame%8===5
    let soon=null,eta=.65
    let count=0
    if(tick)this.observers[0]=player
    for(let i=0;i<this.cars.length;i++){
      const car=this.cars[i]
      if(!car.active){if(tick)this.spawn(car,player);continue}
      keep(car)
      const path=car.route
      if(car.s>path.length-4){
        this.continueRoute(car,player)
        if(tick&&dist(player,car)<225)this.near[count++]=car
        continue
      }
      if(prepare&&path.last&&car.speed>0&&path.length-car.s-4<eta*car.speed){
        soon=path.last
        eta=(path.length-car.s-4)/car.speed
      }
      if(tick){
        const distance=dist(player,car)
        const {edges}=path,at=clamp(car.s,0,path.length),here=edgeFrom(edges,car.i,at)
        const ahead=edges[edgeFrom(edges,here,clamp(car.s+Math.max(9,car.speed*1.26),0,path.length))]
        const near=edges[edgeFrom(edges,here,clamp(car.s+4.8,0,path.length))]
        const way=path.pts[here].way,yaw=bearing(edges[here].dx,edges[here].dz)
        const turn=Math.abs(angle(bearing(ahead.dx,ahead.dz)-yaw))
        const vmax=clamp(way.limit/3.6,6,21)*car.caution*(1-.18*wet)
        let desired=Math.min(vmax,Math.sqrt(4.5*Math.max(5,car.speed*1.1)/(turn+.02)))
        if(way.ring)desired=Math.min(desired,5.8)
        if(way.width<4.2)desired=Math.min(desired,8.2)
        const dx=-Math.sin(car.yaw),dz=-Math.cos(car.yaw)
        desired=followingSpeed(car,player,dx,dz,desired)
        if(distance<55&&Math.abs(player.speed)<2.5){
          const room=stoppingRoom(car,player)
          desired=Math.min(desired,Math.sqrt(7*room),Math.max(0,room-.58*car.speed))
        }
        for(let j=0;j<this.cars.length;j++){
          const q=this.cars[j]
          if(q.active)desired=followingSpeed(car,q,dx,dz,desired)
        }
        desired=approach(path,car.s,car,this.observers,this.frame*STEP,8*STEP,desired)
        if(this.net.railTraffic)desired=this.net.railTraffic.limit(car,desired)
        desired=this.crosswalk.limit(car,desired)
        if(car.stop>0)desired=0
        car.accel=clamp((desired-car.speed)*2.12,-6.8,2.1)
        const held=car.speed<.75&&(desired<.45||car.stop>0)
        car.brake=car.accel<-.75||(car.brake>0&&car.accel<-.25)||held?1:0
        car.signal=path.turns?.length?activeSignal(path.turns,car.s,car.speed):0
        car.steer=clamp(angle(bearing(near.dx,near.dz)-yaw)*.57,-.6,.6)
        if(distance<225)this.near[count++]=car
        if(car.waiting>25&&distance>245){this.spawn(car,player);continue}
      }
      if(car.signal){
        const phase=(this.frame*STEP*1.45+car.blinkOffset)%1
        car.blink=phase<.5?Math.min(1,phase*22):Math.max(0,1-(phase-.5)*18)
      }else car.blink=0
      car.stop=Math.max(0,car.stop-STEP)
      car.speed=clamp(car.speed+car.accel*STEP,0,23)
      car.waiting=car.speed<.5?car.waiting+STEP:0
      car.s+=car.speed*STEP
      followRoute(car)
    }
    if(soon)this.prepareRoute(soon)
    if(tick)this.near.length=count
  }
}

export class TrafficModels {
  list=[]
  constructor(stage,factory){
    this.stage=stage;this.factory=factory
    this.active=new Map();this.pools={}
    this.release=(model,agent)=>{
      if(this.list.includes(agent))return
      model.root.removeFromParent()
      const bin=this.pools[agent.id]??=[]
      bin.push(model);this.active.delete(agent)
    }
  }
  create(id){
    const model=this.factory(id,true)
    model.finish=trafficFinish(model,this.stage)
    if(this.batched===false)model.finish?.enable(false)
    return model
  }
  useBatches(on){
    this.batched=on
    for(const model of this.active.values())model.finish?.enable(on)
    for(const list of Object.values(this.pools))for(const model of list)model.finish?.enable(on)
  }
  prepare(){
    // Cover a crowded junction plus passing traffic. A denser queue may
    // borrow more rigs, all sharing the same warmed geometry and shaders.
    const count=this.stage.backend==='WebGPU'?6:1
    for(const id of ['traffic','city','estate','van'])for(let i=0;i<count;i++){
      const model=this.create(id)
      model.root.visible=false
      this.stage.scene.add(model.root)
      const bin=this.pools[id]??=[]
      bin.push(model)
    }
  }
  finishPreparation(){
    // Hidden descendants still participate in scene matrix propagation.
    // Keep the compiled rigs off the scene graph until they are occupied.
    for(const bin of Object.values(this.pools))for(const model of bin)model.root.removeFromParent()
  }
  // fraction is the share of the next step already due: 1 draws the latest.
  update(dt,player,traffic,extra=null,fraction=1){
    const list=this.list
    let n=0
    for(const q of traffic.near)if(q.active&&dist(q,player)<195)list[n++]=q
    if(extra)for(const q of extra)list[n++]=q
    list.length=n
    const world=this.stage.scene
    this.active.forEach(this.release)
    for(const agent of list){
      let model=this.active.get(agent)
      if(!model){
        model=this.pools[agent.id]?.pop()||this.create(agent.id)
        if(agent.paint)model.setPaint(agent.paint)
        if(model.finish&&this.stage.backend==='WebGPU'){
          agent.fleetSeed??=random(Math.imul(Math.round(agent.x*91),2713)^Math.imul(Math.round(agent.z*77),1721))()
          model.finish.batch.material.userData.fleetSeed=agent.fleetSeed
        }
        model.root.visible=true
        this.active.set(agent,model)
        if(model.root.parent!==world)world.add(model.root)
      }
      const w=agent.was
      if(w&&fraction<1){
        model.root.position.set(mix(w.x,agent.x,fraction),mix(w.y,agent.y,fraction)+.014,mix(w.z,agent.z,fraction))
        model.root.rotation.set(mix(w.pitch,agent.pitch||0,fraction),w.yaw+angle(agent.yaw-w.yaw)*fraction,0,'YXZ')
      }else{
        model.root.position.set(agent.x,agent.y+.014,agent.z)
        model.root.rotation.set(agent.pitch||0,agent.yaw,0,'YXZ')
      }
      agent.lights=this.stage.hour>.23||this.stage.rain>.42
      model.update(agent,dt)
    }
    this.stage.passing?.update(this.active)
  }
}
