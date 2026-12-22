import {angle, clamp, damp, mix, project, smooth} from './math.js'
import {laneOffset} from './network.js'
import {resetChassis,suspension,tyreInput,tyreSlip,wheelMotion} from './chassis-feel.js'
export const HZ=120
export const STEP=1/HZ
export const DEFAULT_CAR='rive'

// The handling profiles are original tunings, in kg, m, W and Nm. The RIVE and
// Clio dimensions come from their source models. Power, inertia and tyres are estimates.
export const CARS={
  // Chipie 1.2, 60 ch. The axle midpoint is 114.5 mm behind the body centre.
  clio:{name:'CLIO I CHIPIE',class:'Citadine 1.2',base:2.472,mass:825,track:1.358,rearTrack:1.324,front:.61,height:.485,power:44130,grip:.91,drive:1,steer:.64,red:6100,ratios:[3.73,2.05,1.32,.97,.76],diff:4.07,radius:.274,width:1.616,half:1.8545,offset:.1145,drag:.33},
  rive:{name:'RIVE 37 GT',class:'Grand tourisme',base:2.613,mass:1460,track:1.59,front:.51,height:.49,power:302000,grip:1.15,drive:.13,steer:.64,red:7550,ratios:[3.58,2.24,1.58,1.19,.96,.78],diff:3.74,radius:.344,width:1.89,half:2.22,drag:.385},
  hatch:{name:'SILEX R2',class:'Rallye',base:2.5,mass:1185,track:1.57,front:.58,height:.53,power:219000,grip:1.09,drive:.53,steer:.695,red:7900,ratios:[3.30,2.32,1.72,1.31,1.06,.899],diff:4.15,radius:.324,width:1.89,half:2.06,drag:.456},
  super:{name:'SILLAGE V10',class:'Supercar',base:2.75,mass:1512,track:1.68,front:.43,height:.41,power:478000,grip:1.29,drive:.27,steer:.602,red:8650,ratios:[3.39,2.27,1.67,1.29,1.07,.90,.76],diff:3.68,radius:.349,width:2.04,half:2.315,drag:.365}
}
const G=9.81
const ZERO={gas:0,brake:0,hand:0,steer:0}
const EMPTY=[]
const sq=x=>x*x
const axleTrack=(car,front)=>front?car.track:(car.rearTrack??car.track)

// Keep the full-lock angle and analogue pilot calibration. Unwind the wheel
// quickly after a tap, especially when catching a slide in the other direction.
export function steeringResponse(d,input,speed,dt,limit){
  const request=input.steer||0
  const pad=input.gamepadSteer&&!input.analog
  const catchSlide=d.inputSteer*request<0
  const rate=input.analog?25:pad?29:!request?24:catchSlide?21:mix(10.6,6.7,smooth(7,25,speed))
  d.inputSteer=damp(d.inputSteer,request,rate,dt)
  const rack=input.analog?21:(!request||catchSlide?32:25)
  d.steer=damp(d.steer,d.inputSteer*limit,rack,dt)
}

export class Driver {
  constructor(map,id=DEFAULT_CAR){
    this.map=map
    this.id=id;this.car=CARS[id]
    this.event=()=>{}
    this.roadHit={}
    this.elapsed=0;this.collisions=0;this.odometer=0;this.lastReset=0
    this.place(map.getStart())
  }
  change(id){
    if(!CARS[id])return
    this.id=id;this.car=CARS[id]
    this.place({x:this.x,z:this.z,yaw:this.yaw})
  }
  park(){
    this.ax=this.ay=this.pitch=this.roll=this.shift=this.shiftCut=this.shiftDir=this.skid=this.slip=this.inputSteer=0
    this.pedalBrake=this.clutch=0
    resetChassis(this)
  }
  place(p){
    this.x=p.x;this.z=p.z;this.yaw=p.yaw??0
    this.y=this.map.height(p.x,p.z,p.y)
    this.speed=0;this.v=0;this.omega=0
    this.steer=0;this.gear=1;this.rpm=this.id==='clio'?810:990;this.reverseTimer=0
    this.throttle=0;this.brake=0;this.hand=0
    this.roadPitch=0;this.roadRoll=0
    this.park()
    this.wheels=[null,null,null,null];this.lastCurb=[false,false,false,false]
    this.hitTime=0;this.damagePulse=0;this.resetTime=0;this.inWater=0
    this.lastSafe={x:p.x,z:p.z,yaw:this.yaw}
    this.stopReason=''
    this.scan(true)
    this.prev={x:this.x,z:this.z,y:this.y,yaw:this.yaw}
    this.road=this.map.nearest(this.x,this.z,null,this.y,this.roadHit)
  }
  reset(p=null,reason='reset'){
    if(!p){
      const road=this.map.nearest(this.x,this.z,{publicOnly:true},this.y)
      if(road && road.d<11){
        let dir=road.way.one||Math.cos(road.yaw-this.yaw)>0?1:-1
        const base=road.way.route.at(road.s,laneOffset(road.way)*dir)
        p={x:base.x,z:base.z,y:base.y,yaw:base.yaw+(dir<0?Math.PI:0)}
      }else p=this.lastSafe
    }
    this.place(p)
    this.lastReset=this.elapsed
    this.stopReason=reason
    this.event('reset',reason)
  }
  scan(snap=false){
    const c=this.car,sz=Math.sin(this.yaw),cz=Math.cos(this.yaw)
    const speed=Math.abs(this.speed),gate=smooth(.3,3.8,speed)
    this.grit=this.stone=0
    this.map.focus?.(this.x,this.z,this.y)
    let wet=0,rough=0,on=0,hit=0
    for(let i=0;i<4;i++){
      const half=axleTrack(c,i<2)*.5
      const a=i<2?c.base*.5:-c.base*.5, l=i%2?-half:half
      const x=this.x-sz*a-cz*l, z=this.z-cz*a+sz*l
      const w=this.map.sample(x,z,this.y,this.wheels[i])
      this.wheels[i]=w
      if(w.wet)wet++
      if(w.asphalt)on++
      else if(!w.curb)rough+=w.gravel?.53:1
      if(snap)this.lastCurb[i]=w.curb
      hit=Math.max(hit,tyreInput(this,i,w,x,z,gate,speed))
      this.lastCurb[i]=w.curb
    }
    if(hit>0){this.event('curb',hit);this.speed*=1-hit*.012}
    this.rough=rough*.25
    this.paved=on*.25
    this.water=wet>=2
    const a=this.wheels[0].y,b=this.wheels[1].y,d=this.wheels[2].y,e=this.wheels[3].y
    const center=(a+b+d+e)*.25
    const slope=clamp(Math.atan2((a+b-d-e)*.5,c.base),-.27,.27)
    const bank=clamp(Math.atan2(b+e-a-d,c.track+axleTrack(c,false)),-.15,.15)
    if(snap||!speed&&Math.abs(this.y-center)+Math.abs(this.roadPitch-slope)+Math.abs(this.roadRoll-bank)<.00001){
      this.roadPitch=slope;this.roadRoll=bank;this.y=center
    }else{
      this.roadPitch=damp(this.roadPitch,slope,24,STEP)
      this.roadRoll=damp(this.roadRoll,bank,20,STEP)
      this.y=damp(this.y,center,57,STEP)
    }
  }
  suspension(dt){
    suspension(this,dt)
  }
  powertrain(input,dt){
    const c=this.car, speed=Math.abs(this.speed)
    const gas=input.gas||0,stop=input.brake||0
    if(stop>.15&&gas<.1&&this.speed<.48&&this.gear>0){
      this.reverseTimer+=dt
      if(this.reverseTimer>.22){this.gear=-1;this.reverseTimer=0;this.shift=.135;this.shiftDir=-1}
    }else if(gas>.12&&this.gear<0&&this.speed>-.85){this.gear=1;this.reverseTimer=0;this.shift=.135;this.shiftDir=1}
    else this.reverseTimer=0
    const reverse=this.gear<0
    const previous=this.throttle
    this.throttle=damp(previous,reverse?stop:gas,19,dt)
    this.torqueRoll=this.torqueRoll*Math.exp(-dt*7)+(this.throttle-previous)*.019
    this.brake=reverse?gas:stop
    this.pedalBrake=damp(this.pedalBrake,this.brake,24,dt)
    this.hand=damp(this.hand,input.hand||0,27,dt)
    const shaft=speed*60*c.diff/(2*Math.PI*c.radius)
    let rpm=shaft*(reverse?3.45:c.ratios[this.gear-1])
    this.shift=Math.max(0,this.shift-dt)
    this.shiftCut=Math.max(0,this.shiftCut-dt)
    if(!this.shift)this.shiftDir=0
    if(!reverse&&this.shift<=0){
      if(rpm>c.red*.945&&this.gear<c.ratios.length){
        this.gear++;this.shift=this.shiftCut=.135;this.shiftDir=1
        this.shiftImpulse=this.throttle*(this.gear===2?1:.82)
        this.event('shift',1)
      }else if(this.gear>1&&rpm<(this.throttle>.72?.54:.32)*c.red&&shaft*c.ratios[this.gear-2]<c.red*.88){
        this.gear--;this.shift=this.shiftCut=.11;this.shiftDir=-1
        this.event('shift',-1)
      }
    }
    const shiftClutch=this.shift>0?Math.sin(Math.PI*clamp(this.shift/.135,0,1)):0
    const idleClutch=!this.parked?(1-smooth(.15,1.6,speed))*(1-smooth(.05,.45,this.throttle)):0
    const targetClutch=Math.max(shiftClutch,idleClutch)
    this.clutch=damp(this.clutch,targetClutch,targetClutch>this.clutch?28:16,dt)
    const clio=this.id==='clio'
    const idle=(clio?810:935)+Math.sin(this.elapsed*11)*(clio?16:24)+this.throttle*(clio?1150:1350)
    const target=Math.min(c.red+100,Math.max(idle,rpm)+this.skid*this.throttle*550)
    this.rpm=damp(this.rpm,target,this.shift?18:13,dt)
    const power=c.power*(.58+.42*Math.sin(clamp(this.rpm/c.red,0,1.1)*1.95))
    const pull=Math.min(this.id==='super'?13.2:10.4,power*.9/(c.mass*Math.max(5,speed)))
    return (reverse?-1:1)*pull*this.throttle*(this.shiftCut>.055?.18:1)*(rpm>c.red||reverse&&speed>15?0:1)
  }
  step(input=ZERO,rain=0,others=EMPTY){
    const dt=STEP,c=this.car
    const old=this.prev
    old.x=this.x;old.z=this.z;old.y=this.y;old.yaw=this.yaw
    // Drawing only (chassis-feel.js). A new or reset car has none of these.
    old.roadPitch=this.roadPitch;old.roadRoll=this.roadRoll;old.steer=this.steer;old.rimKick=this.rimKick
    old.heave=this.heave;old.pitch=this.pitch||0;old.roll=this.roll||0;old.sway=this.sway;old.odometer=this.odometer
    const hub=old.hub??=[0,0,0,0]
    for(let i=0;i<4;i++)hub[i]=this.hub[i]
    old.live=true
    this.elapsed+=dt
    this.hitTime=Math.max(0,this.hitTime-dt)
    this.damagePulse*=Math.exp(-dt*7)
    this.shiftImpulse*=Math.exp(-dt*8)
    this.jointImpulse*=Math.exp(-dt*19)
    this.curbImpulse*=Math.exp(-dt*14)
    this.absPulse=this.wheelspin=0
    this.scan()
    const speed=Math.abs(this.speed),u=this.speed,v=this.v,sign=u<0?-1:1
    const factor=1/(1+sq(speed/16.8)*.72)
    steeringResponse(this,input,speed,dt,mix(.085,c.steer,factor))
    const drive=this.powertrain(input,dt)
    // Body frame +u forward, +v left. Tyre contact loads include the previous
    // step's longitudinal and lateral transfer, pitch and wheel travel.
    const lf=c.base*(1-c.front),lr=c.base*c.front
    const fz=clamp(c.front-this.ax*c.height/(G*c.base),.22,.81)
    const latTransfer=clamp(this.ay*c.height/(G*c.track),-.35,.35)
    const s=Math.sin(this.steer),co=Math.cos(this.steer)
    let fx=0,fy=0,moment=0,slide=0
    const brake=this.brake*12.7*sign
    for(let i=0;i<4;i++){
      const front=i<2, left=i%2===0, w=this.wheels[i]
      const a=front?lf:-lr,b=(left?1:-1)*axleTrack(c,front)*.5
      const load=(front?fz:1-fz)*(.5+(left?-1:1)*latTransfer)
      const grip=w.asphalt?c.grip:w.curb?.91:w.gravel?.76:this.id==='hatch'?.82:.61
      const coefficient=grip*(1-rain*(w.asphalt?.32:.20))*(this.water?.55:1)
      const max=coefficient*G*load
      const lock=front?0:this.hand
      const traction=drive*(front?c.drive:1-c.drive)*.5
      const requestX=traction-.5*brake*(front?.63:.37)-lock*sign*3.4
      const longitudinal=clamp(requestX,-max,max)
      const wu=u-this.omega*b, wv=v+this.omega*a
      const side=front?wv*co-wu*s:wv, fwd=front?wu*co+wv*s:wu
      tyreSlip(this,i,requestX,max,fwd,lock,dt)
      const slip=Math.atan2(side,Math.max(3,Math.abs(fwd)))
      const lost=clamp(Math.abs(slip)*2.5-.32,0,.40)
      const combined=Math.sqrt(Math.max(.12,1-.80*sq(longitudinal/Math.max(.01,max))))
      const lateral=-max*Math.tanh((front?10.4:11.5)*slip)*combined*(1-lost)*(1-lock*.91)
      const x=front?longitudinal*co-lateral*s:longitudinal
      const y=front?longitudinal*s+lateral*co:lateral
      fx+=x;fy+=y;moment+=a*y-b*x
      slide=Math.max(slide,Math.abs(slip),lock*.32)
    }
    const rolling=.19+this.rough*2.7+this.hand*.83
    fx-=clamp(u*3,-1,1)*rolling+c.drag*u*speed/c.mass+Math.sin(this.roadPitch)*G
    fy+=Math.sin(this.roadRoll)*G
    if(this.water)fx-=u*2
    let nextU=u+(fx+this.omega*v)*dt
    if((this.brake>.03||this.hand>.1)&&nextU*u<=0||Math.abs(nextU)<.032&&this.throttle<.05)nextU=0
    if(speed<.34&&this.throttle<.05&&(this.brake>.05||this.hand>.05||speed<.025))nextU=0
    this.speed=clamp(nextU,-17,105)
    if(this.speed){
      this.ax=damp(this.ax,fx,12,dt);this.ay=damp(this.ay,fy,12,dt)
    }else{
      // At zero velocity the brake is a constraint, not a sustained
      // deceleration. Unload the front pair as the tyres come to rest.
      if(u&&this.brake>.1){
        const release=clamp(-this.ax*.054,-.62,.62)
        this.vel[0]-=release;this.vel[1]-=release
        this.vel[2]+=release;this.vel[3]+=release
      }
      this.ax=Math.abs(this.ax)<1e-7?0:damp(this.ax,0,26,dt)
      this.ay=Math.abs(this.ay)<.0001?0:damp(this.ay,0,17,dt)
    }
    const high=smooth(2,7,speed)
    const kinematic=this.speed*Math.tan(this.steer)/c.base
    this.omega+=dt*(moment/(sq(c.base)*.235)-this.omega*(1.55-this.hand*1.1))
    this.omega=damp(this.omega,kinematic,(1-high)*33,dt)
    // Small yaw assist limits unrecoverable spins while leaving handbrake entries free.
    const maxYaw=clamp((c.grip*G*1.55)/Math.max(4,speed),.50,2)+this.hand*.88
    this.omega=clamp(this.omega,-maxYaw,maxYaw)
    this.v=v+(fy-this.omega*u)*dt
    this.v=damp(this.v,kinematic*lr,(1-high)*32,dt)
    const stabilise=smooth(.12,.56,Math.abs(Math.atan2(this.v,Math.max(4,speed))))*(1-this.hand)
    this.v*=Math.exp(-dt*(.20+stabilise*2.8+this.rough*1.1))
    this.omega*=Math.exp(-dt*stabilise*4.8)
    // Static friction holds on a crown or a bank. Without it even the
    // bridge's tiny crossfall keeps translating a parked camera forever.
    if(!this.speed&&Math.abs(this.v)<.08&&Math.abs(this.omega)<.05)this.v=this.omega=0
    this.slip=Math.atan2(this.v,Math.max(1,speed))
    this.skid=damp(this.skid,smooth(.10,.34,slide)*smooth(2.5,8,speed),16,dt)
    if(this.omega)this.yaw=angle(this.yaw+this.omega*dt)
    const sz=Math.sin(this.yaw),cz=Math.cos(this.yaw)
    this.x+=(-sz*this.speed-cz*this.v)*dt
    this.z+=(-cz*this.speed+sz*this.v)*dt
    this.suspension(dt)
    this.collide(others)
    wheelMotion(this)
    this.odometer+=Math.hypot(this.speed,this.v)*dt
    this.road=this.map.nearest(this.x,this.z,null,this.y,this.roadHit)
    if(this.road && this.road.edge<-.5 && this.hitTime===0 && this.elapsed-this.lastReset>.8){
      const q=this.road
      const dir=q.way.one||Math.cos(q.yaw-this.yaw)>0?1:-1
      this.lastSafe.x=q.x;this.lastSafe.z=q.z;this.lastSafe.y=q.y
      this.lastSafe.yaw=q.yaw+(dir<0?Math.PI:0)
    }
    const [x0,z0,x1,z1]=this.map.map.bounds
    this.inWater=this.water?this.inWater+dt:0
    if(this.inWater>.55)this.reset(this.lastSafe,'water')
    if(this.x<x0||this.x>x1||this.z<z0||this.z>z1){
      const n=this.map.closestNode(clamp(this.x,x0+40,x1-40),clamp(this.z,z0+40,z1-40),n=>n.out.length&&n.x>x0+10&&n.x<x1-10&&n.z>z0+10&&n.z<z1-10)
      const e=n.out.find(e=>e.end.x>x0+25&&e.end.x<x1-25&&e.end.z>z0+25&&e.end.z<z1-25)??n.out[0]
      this.reset({x:n.x,z:n.z,yaw:e.yaw},'boundary')
    }
  }
  impulse(s,c,dx,dz,r,a,other=null){
    const d2=dx*dx+dz*dz
    if(d2>=r*r||d2<.0000001)return
    const d=Math.sqrt(d2),nx=dx/d,nz=dz/d
    const u=-s*nx-c*nz,v=-c*nx+s*nz
    this.x+=nx*(r-d+.002);this.z+=nz*(r-d+.002)
    const closing=-(this.speed*u+this.v*v+(other?other.speed*(Math.sin(other.yaw)*nx+Math.cos(other.yaw)*nz):0))
    if(closing<=0)return
    const kick=closing*(other?.78:1.14)
    this.speed=this.speed*.99+u*kick;this.v=this.v*.9+v*kick
    this.omega=clamp(this.omega+v*kick*a*.06,-1.7,1.7)
    if(other?.hit)other.hit(closing)
    if(closing>1.3&&this.hitTime<=0){
      this.collisions++;this.hitTime=.34;this.damagePulse=clamp(closing*.073,.1,1)
      this.event('impact',this.damagePulse)
    }
  }
  collide(others) {
    const {map,car}=this
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw)
    const radius=car.width*.48
    const reach=car.half-radius
    for(let i=-1;i<=1;i++){
      const a=i*reach+(car.offset??0),x=this.x-s*a,z=this.z-c*a
      const walls=map.walls.at(x,z),trees=map.trees.at(x,z)
      for(let j=0;j<walls.length;j++){
        const seg=walls[j]
        if(seg.feature.top!=null&&(this.y>seg.feature.top||this.y+1.25<seg.feature.base))continue
        const t=project(seg,x,z)
        this.impulse(s,c,x-seg.x-seg.dx*t,z-seg.z-seg.dz*t,radius+(seg.feature.radius||0),a)
      }
      for(let j=0;j<trees.length;j++){
        const tree=trees[j]
        if(Math.abs(tree.y-this.y)<3)this.impulse(s,c,x-tree.x,z-tree.z,radius+tree.r,a)
      }
      for(let j=0;j<others.length;j++){
        const q=others[j]
        if(!q.active||Math.abs(q.x-x)>5||Math.abs(q.z-z)>5||Math.abs(q.y-this.y)>2)continue
        const dx=x-q.x,dz=z-q.z,bx=-Math.sin(q.yaw),bz=-Math.cos(q.yaw)
        const t=clamp(dx*bx+dz*bz,-1.19,1.19)
        this.impulse(s,c,dx-bx*t,dz-bz*t,radius+.88,a,q)
      }
    }
  }
  interpolate(f,out={}){
    const p=this.prev
    out.x=mix(p.x,this.x,f);out.y=mix(p.y,this.y,f);out.z=mix(p.z,this.z,f)
    out.yaw=p.yaw+angle(this.yaw-p.yaw)*f
    return out
  }
}
