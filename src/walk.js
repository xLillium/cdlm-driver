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
import {angle,bearing,clamp,damp,dist,mix,project,random,track} from './math.js'

const base=new Vector3(),view=new Vector3()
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
  constructor(stage,net,figure,car,rig,notify){
    this.stage=stage;this.net=net;this.figure=figure;this.car=car
    this.rig=rig;this.notify=notify
    stage.scene.add(figure.root)
    figure.root.visible=false
    this.active=false;this.first=false;this.pitch=.16
  }
  exit(){
    const d=this.car
    if(Math.abs(d.speed)>.75){this.notify('Stop to get out');return false}
    const s=Math.sin(d.yaw),c=Math.cos(d.yaw)
    for(const [side,ahead] of [[-1.42,.12],[1.42,.12],[-1.42,-.8],[1.42,-.8],[0,-3.05]]){
      const x=d.x+side*c-ahead*s,z=d.z-side*s-ahead*c
      const q=this.net.sample(x,z,d.y,this.surface)
      const adjusted=normalContact(x,z,.31,this.net,q.y,this.contact)
      if(Math.hypot(adjusted.x-x,adjusted.z-z)>.10||q.wet||Math.abs(q.y-d.y)>.54)continue
      this.active=true;d.parked=true
      d.speed=d.v=d.omega=0;d.throttle=d.hand=d.steer=d.brake=d.pedalBrake=d.clutch=d.shiftDir=0;d.rpm=0
      this.x=x;this.z=z;this.y=q.y;this.yaw=this.heading=d.yaw;this.viewY=this.y
      this.speed=this.turn=0;this.road=q.road&&Object.assign(this.roadHit,q.road);this.phase=0;this.first=false;this.pitch=.16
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
  step(input,near){
    const dt=STEP
    const longitudinal=input.gas-input.brake-input.moveZ
    const sideways=input.steer
    this.heading=angle(this.heading+dt*(input.lookX*2.83+(!input.analog?sideways*2.34:0)))
    this.pitch=clamp(this.pitch+input.lookY*dt*1.9,-.82,1.18)
    const axis=input.analog?sideways:0
    const velocity=clamp(Math.hypot(longitudinal,axis),0,1)*(input.run?4.65:1.75)
    const theta=this.heading+Math.atan2(axis,longitudinal)
    this.speed=damp(this.speed,velocity,velocity>this.speed?9:16,dt)
    this.turn=angle((velocity>.09?theta:this.heading)-this.yaw)*12
    this.yaw=angle(this.yaw+this.turn*dt)
    let x=this.x-Math.sin(this.yaw)*this.speed*dt,z=this.z-Math.cos(this.yaw)*this.speed*dt
    const p=normalContact(x,z,.276,this.net,this.y,this.contact)
    p.y=this.y
    separation(p,this.car,this.car.id==='clio'?1.08:1.245)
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
        normalContact(p.x+dx*k,p.z+dz*k,.276,this.net,this.y,p)
      }
    }
    const [x0,z0,x1,z1]=this.net.map.bounds
    x=clamp(p.x,x0,x1);z=clamp(p.z,z0,z1)
    const q=this.net.sample(x,z,this.y,this.surface)
    if(!q.wet&&Math.abs(q.y-this.y)<.45){
      this.x=x;this.z=z;this.y=q.y;this.road=q.road&&Object.assign(this.roadHit,q.road)
    }else this.speed*=.65
    this.viewY=damp(this.viewY,this.y,18,dt)
  }
  draw(dt,moveCamera=true){
    const {rig,figure,stage}=this
    const pose=footHeights(this.net,figure,this,this.pose)
    figure.root.visible=!this.first||!moveCamera
    figure.root.position.set(this.x,this.y+.008,this.z)
    figure.root.rotation.y=this.yaw
    pose.speed=this.speed;pose.turn=this.turn;pose.look=angle(this.heading-this.yaw)
    figure.update(pose,dt)
    if(!moveCamera)return
    const cam=stage.camera,yaw=this.heading
    if(this.first){
      cam.position.set(this.x,this.viewY+1.66+.013*Math.sin(figure.phase*Math.PI*4)*Math.min(1,this.speed),this.z)
      cam.rotation.set(-this.pitch,yaw,0,'YXZ')
      cam.near=.04;cam.fov=71
    }else{
      const s=Math.sin(yaw),c=Math.cos(yaw)
      base.set(this.x,this.viewY+1.39,this.z)
      const reach=cam.aspect<1?5:3.64
      view.set(s*Math.cos(this.pitch),Math.sin(this.pitch),c*Math.cos(this.pitch)).multiplyScalar(reach).add(base)
      view.x+=c*.35;view.z-=s*.35
      rig.avoid(base,view,dt,null,true)
      cam.position.copy(view)
      cam.lookAt(base.x-s,base.y-Math.sin(this.pitch),base.z-c)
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
    if(stage.backend!=='WebGPU'){
      if(traffic.crosswalk)traffic.crosswalk.ready=false
      return
    }
    const material=new MeshStandardMaterial({vertexColors:true,roughness:.76})
    const parts=propShapes(goods[0])
    this.escale=new LoireStop(net,stage,material,propShapes(goods[1]))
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
    if(stage.backend==='WebGPU')riverside(net,this.guests)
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
  update(focus,t,dt,traffic=true){
    const range=this.stage.quality==='performance'?60:100
    // The local placement of each occupied chair is part of the Blender
    // export. Keep the same clothes and face when a guest re-enters view.
    const {patrons,candidates,scores,stride}=this
    const {env,stage}=this
    if(env){
      env.rain=stage.rain
      env.night=stage.hour>.62
      env.dusk=stage.dusk>.44
      env.market=this.market.active
      this.escale.update(t,stage)
      for(const row of this.guests){
        row.active=terraceOpen(row.seat.seed,env.night,env.rain)
      }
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
        if(dt>0&&g.sip>0&&state.sip===0)this.emit('cup',g.item.position,.76)
        g.sip=state.sip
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
      const p=route.visit?route.pose:path.at((back?span-time:time)*speed,0,this.stepPoint)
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
