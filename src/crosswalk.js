import {angle,bearing,clamp,damp,track} from './math.js'
import {STEP} from './driving.js'

// Surveyed Rue Thiers zebra crossing (OSM node 3524341581, 10 m from Office de
// Tourisme, ~52 m from Rue Gambetta & Mairie). Verified 234 painted stripe
// vertices in roadwork.bin.gz (along [-1.87, +1.87] m, across [-2.60, +2.60] m),
// both-way 30 km/h traffic (6 initial routes), wide continuous sidewalks on both
// sides (>=1.95 m wall clearance), zero parked cars, zero café seats, zero
// street-furniture conflict.
export const CROSSWALK_ID=3524341581

const BASE_SPEED=1.24
const URGENT_SPEED=1.65
const KERB_MARGIN=.9
const STOP_OFFSET=5.6      // car centre stops 5.6 m before zebra centre (~1.3 m ahead of stripes)
const OCCUPIED_HALF=4.5    // zebra half-length (1.87 m) + vehicle half-length (~2.45 m) + margin
const MIN_WAIT=.85         // kerb head-check time before stepping out
const MAX_WAIT=12          // back down if a vehicle stays parked on the zebra (no deadlock)
const TURN_TIME=1.3
const IDLE_FIRST=2.4
const IDLE_NEXT=4.6

function smoothTurn(x){
  x=clamp(x,0,1)
  return x*x*(3-2*x)
}

export class Crosswalk {
  scratchPoint={x:0,y:0,z:0,yaw:0,way:null,s:0,i:0}
  scratchNearest={s:0,dist:0,i:0}
  constructor(net,controlId=CROSSWALK_ID){
    this.net=net
    this.controlId=controlId
    this.ready=false
    this.yielding=false
    this.state='idle'
    this.dir=1
    this.s=0
    this.length=0
    this.timer=IDLE_FIRST
    this.clock=0
    this.walkSpeed=0
    this.turnFrom=0
    this.cx=0;this.cy=0;this.cz=0
    this.rx=1;this.rz=0;this.nx=0;this.nz=1
    this.halfWidth=2.75
    this.yawPos=0;this.yawNeg=Math.PI
    const pose={x:0,y:0,z:0,yaw:0,speed:0,look:0}
    this.route={path:null,mid:null,speed:BASE_SPEED,delay:0,visit:'crossing',pose,active:false}

    const control=net?.map?.controls?.find(c=>c.id===controlId)
    if(!control)return
    const seg=net.nearestSegment?.(control.x,control.z)
    if(!seg||!seg.len)return

    this.cx=control.x
    this.cz=control.z
    this.cy=net.sample(control.x,control.z,net.groundAt(control.x,control.z)).y
    this.rx=seg.dx/seg.len
    this.rz=seg.dz/seg.len
    this.nx=-this.rz
    this.nz=this.rx
    this.halfWidth=seg.halfWidth??(seg.way?.width?seg.way.width*.5:2.75)

    const span=this.halfWidth+KERB_MARGIN
    const steps=16
    const samples=[]
    for(let i=0;i<=steps;i++){
      const across=-span+2*span*i/steps
      const x=this.cx+this.nx*across
      const z=this.cz+this.nz*across
      const y=net.sample(x,z,net.groundAt(x,z)).y
      samples.push({x,y,z,way:seg.way})
    }
    const path=track(samples,true)
    if(!path)return

    this.length=path.length
    this.yawPos=bearing(this.nx,this.nz)
    this.yawNeg=bearing(-this.nx,-this.nz)
    this.route.path=path
    this.route.mid=path.at(path.length/2)
    this.ready=true
    this.syncPose(0,this.yawPos,0)
  }

  syncPose(speed,yaw,look){
    const p=this.route.path.at(this.s,0,this.scratchPoint)
    const pose=this.route.pose
    pose.x=p.x;pose.y=p.y;pose.z=p.z
    pose.yaw=yaw;pose.speed=speed;pose.look=look
  }

  // Returns true if vehicle v makes stepping onto the asphalt unsafe right now.
  // Hysteresis (strict=true when starting from wait, false for kerb-edge abort)
  // prevents wait/cross oscillation as an approaching car decelerates to a halt.
  vehicleBlocksStep(v,strict=true){
    if(!v||Math.abs(v.y-this.cy)>2.2)return false
    const dx=v.x-this.cx,dz=v.z-this.cz
    const along=dx*this.rx+dz*this.rz
    if(Math.abs(along)>46)return false
    const across=dx*this.nx+dz*this.nz
    if(Math.abs(across)>this.halfWidth+1.5)return false
    // Any vehicle overlapping the painted zebra bars blocks stepping out.
    if(Math.abs(along)<OCCUPIED_HALF)return true
    const spd=v.speed??0
    const vx=-Math.sin(v.yaw)*spd,vz=-Math.cos(v.yaw)*spd
    const vAlong=vx*this.rx+vz*this.rz
    const closing=along>0?-vAlong:vAlong
    if(closing<=.65)return false
    const gap=Math.abs(along)-4.32
    const need=strict
      ?closing*.55+(closing*closing)/5.2+3.0
      :closing*.35+(closing*closing)/6.5+1.5
    return gap<need
  }

  safeToStep(player,cars,strict=true){
    if(this.vehicleBlocksStep(player,strict))return false
    if(cars){
      for(let i=0;i<cars.length;i++){
        const c=cars[i]
        if(c.active&&this.vehicleBlocksStep(c,strict))return false
      }
    }
    return true
  }

  // Check whether a fast oncoming vehicle is closing on the pedestrian while on the road.
  vehicleUrgent(v){
    if(!v||Math.abs(v.y-this.cy)>2.2)return false
    const dx=v.x-this.cx,dz=v.z-this.cz
    const along=dx*this.rx+dz*this.rz
    if(Math.abs(along)>18||Math.abs(along)<1.2)return false
    const across=dx*this.nx+dz*this.nz
    if(Math.abs(across)>this.halfWidth+1.2)return false
    const spd=v.speed??0
    const vx=-Math.sin(v.yaw)*spd,vz=-Math.cos(v.yaw)*spd
    const vAlong=vx*this.rx+vz*this.rz
    const closing=along>0?-vAlong:vAlong
    return closing>2.5&&Math.abs(along)<closing*2.4+4.5
  }

  urgentClear(player,cars){
    if(this.vehicleUrgent(player))return true
    if(cars){
      for(let i=0;i<cars.length;i++){
        const c=cars[i]
        if(c.active&&this.vehicleUrgent(c))return true
      }
    }
    return false
  }

  // Called every 120 Hz simulation tick from Traffic.step(). Zero per-tick allocations.
  step(player,cars,enabled=true){
    if(!this.ready||!enabled){
      this.route.active=false
      this.yielding=false
      this.route.pose.speed=0
      return
    }
    this.route.active=true
    this.clock+=STEP
    const L=this.length
    const heading=this.dir>0?this.yawPos:this.yawNeg
    const pose=this.route.pose

    if(this.state==='idle'){
      this.yielding=false
      this.walkSpeed=0
      this.s=this.dir>0?0:L
      this.timer-=STEP
      if(this.timer<=0){
        this.state='wait'
        this.timer=0
      }
      this.syncPose(0,heading,Math.sin(this.clock*.65)*.08)
      return
    }

    if(this.state==='wait'){
      this.timer+=STEP
      this.walkSpeed=0
      this.s=this.dir>0?0:L
      // Signal intent to both-way traffic once settled at the kerb, up to MAX_WAIT.
      this.yielding=this.timer>=.12&&this.timer<MAX_WAIT
      const scan=Math.sin(this.timer*2.3)*.56
      if(this.timer>=MIN_WAIT&&this.safeToStep(player,cars)){
        this.state='cross'
        this.timer=0
      }else if(this.timer>=MAX_WAIT){
        // Prevent deadlock if a vehicle stays stopped on top of the zebra.
        this.state='idle'
        this.yielding=false
        this.timer=5
      }
      this.syncPose(0,heading,damp(pose.look,scan,8,STEP))
      return
    }

    if(this.state==='cross'){
      this.yielding=true
      const fromStart=this.dir>0?this.s:L-this.s
      const toEnd=L-fromStart
      // Still on the departure kerb: abort cleanly if a moving vehicle rushes in.
      if(fromStart<KERB_MARGIN-.18&&!this.safeToStep(player,cars,false)){
        this.state='wait'
        this.timer=MIN_WAIT
        this.walkSpeed=0
        this.syncPose(0,heading,pose.look)
        return
      }
      const onRoad=fromStart>=KERB_MARGIN-.18&&toEnd>KERB_MARGIN-.18
      const targetSpeed=onRoad&&this.urgentClear(player,cars)?URGENT_SPEED:BASE_SPEED
      const rate=targetSpeed>this.walkSpeed?2.8:4.2
      this.walkSpeed+=clamp(targetSpeed-this.walkSpeed,-rate*STEP,rate*STEP)
      this.s=clamp(this.s+this.dir*this.walkSpeed*STEP,0,L)
      const look=onRoad&&toEnd>L*.45?Math.sin(this.clock*1.4)*.14:0
      if((this.dir>0&&this.s>=L)||(this.dir<0&&this.s<=0)){
        this.s=this.dir>0?L:0
        this.state='turn'
        this.timer=0
        this.yielding=false
        this.turnFrom=heading
        this.dir=-this.dir
      }
      this.syncPose(this.walkSpeed,heading,damp(pose.look,look,6,STEP))
      return
    }

    // state === 'turn': release traffic immediately and rotate 180 deg on the far kerb.
    this.yielding=false
    this.timer+=STEP
    this.walkSpeed=Math.max(0,this.walkSpeed-4.5*STEP)
    const u=smoothTurn(this.timer/TURN_TIME)
    const targetHeading=this.dir>0?this.yawPos:this.yawNeg
    const delta=angle(targetHeading-this.turnFrom)
    const yaw=this.turnFrom+(Math.abs(delta)<.01?Math.PI:Math.sign(delta)*Math.PI)*u
    if(this.timer>=TURN_TIME){
      this.state='idle'
      this.timer=IDLE_NEXT
      this.syncPose(0,targetHeading,0)
      return
    }
    this.syncPose(this.walkSpeed,yaw,damp(pose.look,0,8,STEP))
  }

  // Progressive both-way traffic speed cap integrated into Traffic.step().
  // Stops vehicles cleanly before the painted zebra without slamming brakes on
  // top of the stripes. Zero allocations.
  limit(car,desired){
    if(!this.ready||!this.yielding||!car?.route)return desired
    if(Math.abs(car.x-this.cx)>42||Math.abs(car.z-this.cz)>42||Math.abs(car.y-this.cy)>2.4)return desired
    const n=car.route.nearest(this.cx,this.cz,car.s,car.s+40,this.scratchNearest)
    if(n.s<=car.s+.05||n.dist>2.6||Math.abs(car.route.heightAt(n.s)-this.cy)>2.2)return desired
    const gap=(n.s-car.s)-STOP_OFFSET
    if(gap>=34)return desired
    // Past the stop line: do not slam to a halt on top of the painted stripes.
    if(gap<-.5){
      if(car.speed>1.2)return desired
      return gap>-1.2?0:desired
    }
    // While pedestrian is still safely on the kerb, only let an unbraked car
    // already past comfortable stopping distance clear the zebra smoothly.
    if(this.state==='wait'&&!car.brake&&car.speed>2&&gap<(car.speed*car.speed)/11)return desired
    const cap=gap<=.15?0:Math.min(Math.sqrt(4.2*gap),Math.max(0,(gap-.55*car.speed)*1.4))
    return Math.min(desired,cap)
  }
}
