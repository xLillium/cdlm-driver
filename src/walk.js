import {residentShadow} from './shadows.js'
import {Vector3,MeshStandardMaterial} from 'three'
import {townRoutes,schedule} from './errands.js'
import {lakeRoutes} from './lakeside.js'
import {Tennis} from './tennis.js'
import {courtProps,stroke} from './court-props.js'
import {propShapes} from './street-props.js'
import {SundayMarket} from './market.js'
import {LoireStop,riverside} from './escale.js'
import {accessories,holdItem,terraceOpen} from './errand-props.js'
import {STEP} from './driving.js'
import {Footwork} from './footwork.js'
import {doorSpecs} from './vehicle_doors.js'
import {angle,bearing,clamp,damp,dist,mix,project,random,track} from './math.js'

const base=new Vector3(),view=new Vector3()
const walkerRadius=.276
// Local X, forward distance. Animated boarding leaves room for the door
// to swing past the driver's knees, so use only its rearward landing.
export const driverStepZ=car=>car.id==='clio'?.48:.74
const exits=[[-1.42,.12],[1.42,.12],[-1.42,-.8],[1.42,-.8],[0,-3.05]]
function normalContact(x,z,r,net,y,out={}){
  for(const s of net.walls.at(x,z)){
    if(s.feature.top!=null&&(s.feature.top<y+.08||s.feature.base>y+1.68))continue
    const t=project(s,x,z)
    const dx=x-s.x-t*s.dx,dz=z-s.z-t*s.dz
    const d=Math.hypot(dx,dz)
    const full=r+(s.feature.radius||0)
    if(d<full&&d>.001){
      x+=dx*(full-d)/d;z+=dz*(full-d)/d
    }
  }
  for(const p of net.trees.at(x,z)){
    const d=Math.hypot(x-p.x,z-p.z),radius=p.r+r
    if(d<radius&&d>.001&&Math.abs(y-p.y)<2.7){
      x+=(x-p.x)*(radius-d)/d;z+=(z-p.z)*(radius-d)/d
    }
  }
  out.x=x;out.z=z
  return out
}
function separation(p,car,r=1.19){
  const u=-Math.sin(car.yaw),v=-Math.cos(car.yaw)
  const dx=p.x-car.x,dz=p.z-car.z,t=clamp(dx*u+dz*v,-1.34,1.34)
  const n=dx-t*u,m=dz-t*v,d=Math.hypot(n,m)
  if(d<r&&d>.001&&Math.abs(p.y-car.y)<2){
    p.x+=n*(r-d)/d;p.z+=m*(r-d)/d
  }
}
// Boarding owns the driver's door until it latches. The passenger door can
// stay open after the driver gets out. Leave the space on either side of
// the moving panel walkable, including the space behind the latch.
function passengerContact(p,walk,bodyClearance){
  const {car}=walk,spec=doorSpecs[car.id]
  if(!spec||p.y+.08>car.y+spec.top||p.y+1.68<car.y+.20)return
  const dx=p.x-car.x,dz=p.z-car.z
  if(dx*dx+dz*dz>7)return
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const x=dx*c-dz*s,z=dx*s+dz*c
  if(x<=0)return
  // The door card and the outer skin rotate together around the hinge.
  // Use their midpoint and include half their thickness in the capsule.
  const angle=spec.angle*clamp(car.passengerDoorOpen,0,1)
  const a=Math.sin(angle),b=Math.cos(angle)
  const half=(spec.handle[0]-spec.pull[0])*.5
  const offset=spec.handle[0]-half-spec.hingeX,length=spec.rear-spec.hingeZ
  const u=length*a+offset*b,v=length*b-offset*a
  const t=clamp(((x-spec.hingeX)*u+(z-spec.hingeZ)*v)/(u*u+v*v),0,1)
  const nx=x-spec.hingeX-t*u,nz=z-spec.hingeZ-t*v
  const radius=walkerRadius+half,d=Math.hypot(nx,nz)
  if(d>=radius-1e-8)return
  // At the acute angle between sill and door, a normal push may cross
  // the sill. Keep the last clear position instead of popping through it.
  const push=d>.00001?radius/d-1:radius/Math.hypot(u,v)
  const px=x+(d>.00001?nx:v)*push,pz=z+(d>.00001?nz:-u)*push
  if(px<bodyClearance){p.x=walk.x;p.z=walk.z;return}
  const nextX=car.x+c*px+s*pz,nextZ=car.z-s*px+c*pz
  normalContact(nextX,nextZ,walkerRadius,walk.net,p.y,p)
  if(Math.abs(p.x-nextX)+Math.abs(p.z-nextZ)>.0001){p.x=walk.x;p.z=walk.z}
}
// Everything of the gait that the figure and the first person lens read.
const gaitKeys=['stride','activity','run','lean','rise']
const footKeys=['x','z','ground','lift','yaw','roll','sole','pitch']
function gaitStore(){return {phase:0,left:{},right:{}}}
function footHeight(net,f,p,s,c){
  return clamp(net.height(p.x+f.x*c+f.z*s,p.z+f.z*c-f.x*s,p.y)-p.y,-.21,.21)
}
function footHeights(net,actor,p,out){
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw)
  out.groundL=footHeight(net,actor.feet[0],p,s,c)
  out.groundR=footHeight(net,actor.feet[1],p,s,c)
  return out
}
export class Walk {
  contact={}
  surface={}
  pose={}
  roadHit={}
  gait=new Footwork()
  // The state before the latest step and where that step left us.
  was={gait:gaitStore(),live:false}
  between={gait:gaitStore()}
  pace=0
  effort=0
  constructor(stage,net,figure,car,rig,notify){
    this.stage=stage;this.net=net;this.figure=figure;this.car=car
    this.rig=rig;this.notify=notify
    stage.scene.add(figure.root)
    figure.root.visible=false
    this.active=false;this.first=false;this.pitch=.16
  }
  stop(){
    this.was.live=false
    this.speed=this.turn=this.pace=this.effort=0
    this.reversing=false
    this.gait.reset()
  }
  exit(driverOnly=false){
    const d=this.car
    if(Math.abs(d.speed)>.75){this.notify('Stop to get out');return false}
    const s=Math.sin(d.yaw),c=Math.cos(d.yaw)
    for(const [side,ahead] of driverOnly?[[-1.42,-driverStepZ(d)]]:exits){
      const x=d.x+side*c-ahead*s,z=d.z-side*s-ahead*c
      const q=this.net.sample(x,z,d.y,this.surface)
      const adjusted=normalContact(x,z,.31,this.net,q.y,this.contact)
      if(Math.hypot(adjusted.x-x,adjusted.z-z)>.10||q.wet||Math.abs(q.y-d.y)>.54)continue
      this.active=true;d.parked=true
      d.speed=d.v=d.omega=0;d.throttle=d.hand=d.steer=d.brake=d.pedalBrake=d.clutch=d.shiftDir=0;d.rpm=0
      this.x=x;this.z=z;this.y=q.y;this.yaw=this.heading=d.yaw;this.viewY=this.y
      this.stop();this.road=q.road&&Object.assign(this.roadHit,q.road);this.phase=0;this.first=false;this.pitch=.16
      this.figure.root.visible=true;this.rig.reset()
      return true
    }
    this.notify('Move away from the wall first')
    return false
  }
  enter(force=false){
    if(!this.active)return
    if(!force&&dist(this,this.car)>4.4){this.notify('Move closer to the car or press R to return');return}
    this.car.parked=false;this.car.rpm=this.car.id==='clio'?810:942
    this.car.prev={x:this.car.x,z:this.car.z,y:this.car.y,yaw:this.car.yaw}
    this.active=false;this.figure.root.visible=false;this.rig.reset()
  }
  look(dx,dy){
    this.heading=angle(this.heading-dx*.005)
    this.pitch=clamp(this.pitch+dy*.004,-.82,1.18)
  }
  keep(){
    const w=this.was,g=this.gait,out=w.gait
    w.x=this.x;w.y=this.y;w.z=this.z;w.viewY=this.viewY;w.yaw=this.yaw
    w.heading=this.heading;w.pitch=this.pitch;w.speed=this.speed;w.turn=this.turn
    w.live=g.ready
    if(!g.ready)return
    out.phase=g.phase
    for(const k of gaitKeys)out[k]=g[k]
    for(const k of footKeys){out.left[k]=g.left[k];out.right[k]=g.right[k]}
  }
  // What to draw when a share f of the next step is due. Only what is left of
  // the last step is taken back, so a turn of the mouse since then stays in
  // full. A walker who was moved by anything else is drawn where they are.
  shown(f){
    const w=this.was
    if(!(f<1)||!w.live||this.x!==w.endX||this.y!==w.endY||this.z!==w.endZ||this.yaw!==w.endYaw)return this
    const k=1-f,out=this.between,g=this.gait,q=out.gait,p=w.gait
    out.x=this.x-(w.endX-w.x)*k;out.y=this.y-(w.endY-w.y)*k;out.z=this.z-(w.endZ-w.z)*k
    out.viewY=this.viewY-(w.endView-w.viewY)*k
    out.yaw=this.yaw-angle(w.endYaw-w.yaw)*k
    out.heading=this.heading-angle(w.endHeading-w.heading)*k
    out.pitch=this.pitch-(w.endPitch-w.pitch)*k
    out.speed=this.speed-(this.speed-w.speed)*k;out.turn=this.turn-(this.turn-w.turn)*k
    const cycle=g.phase-p.phase
    q.phase=(g.phase-(cycle-Math.round(cycle))*k+1)%1
    for(const key of gaitKeys)q[key]=g[key]-(g[key]-p[key])*k
    for(const key of footKeys){
      q.left[key]=g.left[key]-(g.left[key]-p.left[key])*k
      q.right[key]=g.right[key]-(g.right[key]-p.right[key])*k
    }
    return out
  }
  step(input,near){
    const dt=STEP
    this.keep()
    const longitudinal=input.gas-input.brake-input.moveZ
    const sideways=input.steer
    this.heading=angle(this.heading+dt*(input.lookX*2.83+(!input.analog?sideways*2.34:0)))
    this.pitch=clamp(this.pitch+input.lookY*dt*1.9,-.82,1.18)
    const axis=input.analog?sideways:0
    // Keep the driver's chest facing the road when backing away from the
    // car. At a reversal the planted leg absorbs the old momentum first.
    // Hysteresis keeps a thumbstick near the backward diagonal from
    // repeatedly changing the leading foot and requesting half-turns.
    const reverse=this.reversing=longitudinal<-(this.reversing?.38:.62)*Math.abs(axis)
    const intent=clamp(Math.hypot(longitudinal,axis),0,1)
    const offset=reverse?Math.atan2(-axis,-longitudinal):Math.atan2(axis,longitudinal)
    const error=angle(this.heading+(intent>.04?offset:0)-this.yaw)
    this.turn=damp(this.turn,clamp(12*error,-4.8,4.8),39,dt)
    this.yaw=angle(this.yaw+this.turn*dt)
    const limit=reverse?(input.run?-1.84:-1.14):(input.run?4.65:1.75)
    const desired=limit*intent*clamp(1.15*Math.cos(error),0,1)
    // Keep effort separate from distance so a glancing hit can slide along
    // a wall. Release pressure immediately when the control is released.
    if(desired*this.effort<=0||Math.abs(desired)<Math.abs(this.effort))this.effort=this.pace
    const braking=this.effort*(desired-this.effort)<0
    const change=damp(this.effort,desired,braking?17:10,dt)-this.effort
    const maxChange=(braking?17:11)*dt
    this.effort+=clamp(change,-maxChange,maxChange)
    if(!intent&&Math.abs(this.effort)<.006)this.effort=0
    const startX=this.x,startZ=this.z
    let x=this.x-Math.sin(this.yaw)*this.effort*dt,z=this.z-Math.cos(this.yaw)*this.effort*dt
    const bodyClearance=this.car.id==='clio'?1.08:1.245
    const p=normalContact(x,z,walkerRadius,this.net,this.y,this.contact)
    p.y=this.y
    separation(p,this.car,bodyClearance)
    for(const vehicle of near)if(vehicle.active)separation(p,vehicle,1.25)
    // Give people space on foot. Slide along the outside of their stance
    // and re-check the nearest wall before accepting the step.
    if(this.neighbours){
      for(const actor of this.neighbours.values()){
        if(!actor.root.visible)continue
        const a=actor.root.position,dx=p.x-a.x,dz=p.z-a.z
        const d2=dx*dx+dz*dz
        if(d2>=.25||d2<.000001||Math.abs(p.y-a.y)>1.65)continue
        const k=.5/Math.sqrt(d2)-1
        normalContact(p.x+dx*k,p.z+dz*k,walkerRadius,this.net,this.y,p)
      }
    }
    if(this.car.passengerDoorOpen>0)passengerContact(p,this,bodyClearance)
    const [x0,z0,x1,z1]=this.net.map.bounds
    x=clamp(p.x,x0,x1);z=clamp(p.z,z0,z1)
    const q=this.net.sample(x,z,this.y,this.surface)
    if(!q.wet&&Math.abs(q.y-this.y)<.45){
      this.x=x;this.z=z;this.y=q.y;this.road=q.road&&Object.assign(this.roadHit,q.road)
    }
    // Drive the gait with the distance actually travelled. Pushing against
    // a wall must not keep the legs running or play repeated footfalls.
    this.speed=Math.min(Math.abs(this.effort),Math.hypot(this.x-startX,this.z-startZ)/dt)
    this.pace=Math.sign(this.effort)*this.speed
    this.gait.step(this,dt)
    this.viewY=damp(this.viewY,this.y,13,dt)
    const w=this.was
    w.endX=this.x;w.endY=this.y;w.endZ=this.z;w.endView=this.viewY;w.endYaw=this.yaw
    w.endHeading=this.heading;w.endPitch=this.pitch
  }
  draw(dt,moveCamera=true,fraction=1){
    const {rig,figure,stage}=this
    if(!this.gait.ready)this.gait.step(this,0)
    const at=this.shown(fraction),gait=at.gait
    const pose=this.pose
    pose.gait=gait
    pose.groundL=gait.left.ground
    pose.groundR=gait.right.ground
    figure.root.visible=!this.first||!moveCamera
    figure.root.position.set(at.x,at.y+.008,at.z)
    figure.root.rotation.y=at.yaw
    pose.speed=at.speed;pose.turn=at.turn;pose.look=angle(at.heading-at.yaw)
    figure.update(pose,dt)
    if(!moveCamera)return
    const cam=stage.camera,yaw=at.heading
    if(this.first){
      const rise=rig.dynamic===false?0:gait.rise
      cam.position.set(at.x,at.viewY+1.66+rise,at.z)
      cam.rotation.set(-at.pitch,yaw,0,'YXZ')
      cam.near=.04;cam.fov=71
    }else{
      const s=Math.sin(yaw),c=Math.cos(yaw)
      base.set(at.x,at.viewY+1.39,at.z)
      const reach=cam.aspect<1?5:3.64
      view.set(s*Math.cos(at.pitch),Math.sin(at.pitch),c*Math.cos(at.pitch)).multiplyScalar(reach).add(base)
      view.x+=c*.35;view.z-=s*.35
      rig.avoid(base,view,dt,null,true)
      cam.position.copy(view)
      cam.lookAt(base.x-s,base.y-Math.sin(at.pitch),base.z-c)
      cam.fov=57;cam.near=.07
    }
    cam.updateProjectionMatrix()
  }
}

// Keep only the nearest visible actors. Fill the same lists in increasing
// distance order and retain map order at ties so clothes, seats and the
// walking animation stay with the same characters.
function closestActors(rows,focus,range,capacity,list,scores,seated){
  let count=0
  for(let i=0;i<rows.length;i++){
    const row=rows[i]
    if(row.active===false)continue
    const p=seated?row.seat:row.visit?row.pose:row.mid
    const limit=seated||row.visit?range:range+row.path.length*.48
    const dx=p.x-focus.x,dz=p.z-focus.z
    if(Math.abs(dx)>=limit||Math.abs(dz)>=limit)continue
    // Squares settle most of a full list without a root. The margin is far
    // wider than rounding, so close calls still go to hypot below.
    const square=dx*dx+dz*dz
    if(count===capacity){
      const last=scores[capacity-1]
      if(row.visit!=='crossing'&&row.visit!=='tennis'&&(last<0||square>last*last*1.000001))continue
    }
    const d=Math.hypot(dx,dz)
    if(d>=limit)continue
    // Keep an active crossing visible even on a busy square.
    const rank=row.visit==='crossing'||row.visit==='tennis'?-1:d
    if(count===capacity&&rank>=scores[capacity-1])continue
    let j=count<capacity?count++:capacity-1
    while(j>0&&scores[j-1]>rank){
      list[j]=list[j-1];scores[j]=scores[j-1]
      j--
    }
    list[j]=row;scores[j]=rank
  }
  list.length=count
}
export class Residents {
  patrons=[]
  candidates=[]
  scores=new Float64Array(14)
  stepPoint={}
  crossing={}
  stride={speed:0,turn:0,groundL:0,groundR:0}
  seated={pose:'seated',seatHeight:.46,tableHeight:.74,look:0,sip:0}
  sounds={serial:0,kind:'',x:0,y:0,z:0,power:1}
  emit(kind,p,power){
    const sound=this.sounds
    sound.x=p.x;sound.y=p.y;sound.z=p.z
    sound.kind=kind;sound.power=power;sound.serial++
  }
  districtLife(car,traffic,goods){
    const {stage,net}=this
    const material=new MeshStandardMaterial({vertexColors:true,roughness:.76})
    this.escale=new LoireStop(net,stage,material,propShapes(goods[1]))
    if(stage.backend!=='WebGPU'){
      if(traffic.crosswalk)traffic.crosswalk.ready=false
      return
    }
    const parts=propShapes(goods[0])
    this.market=new SundayMarket(net,stage,material,parts)
    this.env={car,near:traffic.near,night:false,dusk:false,market:false,rain:0}
    this.tennis=new Tennis(net)
    this.ball=courtProps(stage.scene,material,this.tennis)
    this.visits=[...townRoutes(net),...lakeRoutes(net),...this.tennis.rows]
    if(traffic.crosswalk?.ready)this.visits.push(traffic.crosswalk.route)
    this.routes.push(...this.visits)
    accessories(this.visits,this.guests,stage.scene,material,parts)
  }
  constructor(stage,net,player){
    this.stage=stage;this.net=net;this.player=player
    this.routes=[];this.pool=[];this.live=new Map()
    this.guests=(net.map.terraces?.seats??[]).map(seat=>({seat,actor:null}))
    riverside(net,this.guests)
    const rand=random(8354)
    for(const way of net.map.ways){
      if(!way.route||way.private||way.ring||way.kind==='service'||way.kind==='primary')continue
      const length=way.route.length
      if(length<23)continue
      const center=way.route.at(length/2)
      if(!net.hasWalk(way,center.x,center.z))continue
      const busy=Math.abs(center.x)<365&&Math.abs(center.z)<230
      const count=Math.ceil(length/(busy?36:116))
      for(let j=0;j<count;j++){
        if(rand()>(busy?.88:.51))continue
        const sign=rand()>.5?1:-1
        const side=sign*(way.width*.5+.81)
        const slice=length/count, start=j*slice+4
        let pts=[]
        const flush=()=>{
          if(pts.length>8){
            const route=track(pts)
            this.routes.push({path:route,mid:route.at(route.length/2),speed:1.05+rand()*.45,delay:rand()*90})
          }
          pts=[]
        }
        for(let i=start;i<(j+1)*slice-4;i+=1.35){
          const p=way.route.at(i,side)
          const q=net.sample(p.x,p.z,p.y)
          const adjusted=normalContact(p.x,p.z,.47,net,q.y)
          if(!q.curb||dist(adjusted,p)>.02||q.wet||pts.length&&Math.abs(q.y-pts.at(-1).y)>.29){
            flush();continue
          }
          pts.push({...p,y:q.y})
        }
        flush()
      }
    }
  }
  prepare(){
    // Pool in reverse order so a fresh walk still receives seeds 121…134.
    for(let i=13;i>=0;i--){
      const actor=this.player.createLocal(121+i)
      if(actor.lod)residentShadow(actor.lod)
      actor.root.visible=false
      this.stage.scene.add(actor.root)
      this.pool.push(actor)
    }
    for(const g of this.guests){
      const actor=g.actor=this.player.createLocal(g.seat.seed)
      if(actor.lod)residentShadow(actor.lod)
      actor.root.visible=false
      actor.root.position.set(g.seat.x,g.seat.y,g.seat.z)
      actor.root.rotation.y=g.seat.yaw
      this.stage.scene.add(actor.root)
    }
  }
  // t is the display time. fraction belongs to the zebra's pedestrian, who
  // walks on the traffic's steps.
  update(focus,t,dt,traffic=true,fraction=1){
    const range=this.stage.quality==='performance'?60:100
    // The local placement of each occupied chair is part of the Blender
    // export. Keep the same clothes and face when a guest re-enters view.
    const {patrons,candidates,scores,stride}=this
    const {env,stage}=this
    this.escale?.update(t,stage)
    for(const row of this.guests)row.active=terraceOpen(row.seat.seed,stage.hour>.62,stage.rain)
    if(env){
      env.rain=stage.rain
      env.night=stage.hour>.62
      env.dusk=stage.dusk>.44
      env.market=this.market.active
      if(traffic)schedule(this.visits,focus,dt,env)
      const tennis=this.tennis
      // Allow for the fenced half-diagonal. Keep both players, the ball
      // and the sounds inside the same crowd radius at every quality.
      const dry=env.rain<.22&&stage.wetness<.42
      tennis.update(focus,dt,traffic&&dry&&!env.night&&!env.dusk,this.sounds,range-19)
      this.ball.visible=tennis.ready&&tennis.ball.visible
      if(this.ball.visible)this.ball.position.copy(tennis.ball)
    }
    if(traffic){
      closestActors(this.guests,focus,range*.48,range>65?6:3,patrons,scores,true)
      closestActors(this.routes,focus,range,14,candidates,scores,false)
    }else patrons.length=candidates.length=0
    for(const g of this.guests){
      const active=patrons.includes(g)
      if(!active){
        if(g.actor)g.actor.root.visible=false
        if(g.item)g.item.visible=false
        g.sip=0
        continue
      }
      const {seat}=g
      g.actor.root.visible=true
      const state=this.seated
      const phase=(t+seat.seed)%(11+seat.seed%5)
      state.sip=g.item?smoothTurn((phase-1.6)/1.05)*smoothTurn((4.55-phase)/1.15):0
      state.look=Math.sin(t*.6+seat.seed)*(g.item ? .22 : .071)*(1-state.sip)
      g.actor.update(state,dt)
      if(g.item){
        holdItem(g,g.actor,state.sip)
        // Keep the last played sip while paused: the display time steps back
        // there by the unplayed share of a step.
        if(dt>0){
          if(g.sip>0&&state.sip===0)this.emit('cup',g.item.position,.76)
          g.sip=state.sip
        }
      }
    }
    for(const [r,a] of this.live)if(!candidates.includes(r)){
      if(r.item)r.item.visible=false
      this.live.delete(r);this.pool.push(a);a.root.visible=false
    }
    for(const route of candidates){
      const {path,speed,delay}=route
      const span=path.length/speed
      const f=(t+delay)%(2*(span+2.7))
      const back=f>span+2.7
      const time=back?f-span-2.7:f
      let p=route.visit?route.pose:path.at((back?span-time:time)*speed,0,this.stepPoint)
      const w=route.was
      if(w?.live&&fraction<1){
        const q=this.crossing
        q.x=mix(w.x,p.x,fraction);q.y=mix(w.y,p.y,fraction);q.z=mix(w.z,p.z,fraction)
        q.yaw=w.yaw+angle(p.yaw-w.yaw)*fraction
        q.speed=mix(w.speed,p.speed,fraction);q.look=mix(w.look,p.look,fraction)
        p=q
      }
      let actor=this.live.get(route)
      if(!actor){
        actor=this.pool.pop()||this.player.createLocal(121+this.live.size)
        this.stage.scene.add(actor.root)
        this.live.set(route,actor)
        actor.root.rotation.y=p.yaw+(!route.visit&&back?Math.PI:0)
      }
      actor.root.visible=dist(p,focus)<range
      if(!actor.root.visible){if(route.item)route.item.visible=false;continue}
      const turning=smoothTurn((time-span-1.25)/1.21)
      const v=route.visit?p.speed:time<span?speed:0
      const yaw=route.visit?p.yaw:p.yaw+(back?Math.PI:0)+turning*Math.PI
      const turn=angle(yaw-actor.root.rotation.y)
      actor.root.rotation.y+=turn*(1-Math.exp(-dt*12))
      actor.root.position.set(p.x,p.y+.006,p.z)
      stride.speed=v;stride.turn=turn*9
      stride.gesture=p.gesture||0;stride.look=p.look||0;stride.carry=route.empty?null:route.carry
      actor.update(footHeights(this.net,actor,p,stride),dt)
      if(p.reach){
        // Keep the hand at the door for the transfer, then draw the
        // empty arm back before the shopper turns to face the store.
        const arm=actor.arms[1]
        actor.spine.rotation.x-=.21*p.reach
        actor.chest.rotation.y+=.16*p.reach
        arm.upper.rotation.x+=.77*p.reach
        arm.fore.rotation.x+=.54*p.reach
      }
      if(route.visit==='tennis')stroke(actor,p,route.item)
      else if(route.item){
        if(route.empty)route.item.visible=false
        else holdItem(route,actor)
      }
      if(route.visit==='vendor'){
        if(dt>0&&route.handUp&&stride.gesture<=.05)this.emit('crate',p,.5)
        route.handUp=stride.gesture>.05
      }
    }
    this.contacts?.(this.player,patrons,this.live)
  }
}
function smoothTurn(x){x=clamp(x,0,1);return x*x*(3-2*x)}
