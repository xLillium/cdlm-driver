import { angle, clamp, damp, mix, smooth, TAU } from './math.js'

// The controller moves the root at 120 Hz. Keep each support point in world
// space until toe-off, independent of render rate, body yaw and steering.
// During swing, predict the other end of the step along the current arc.
class Foot {
  constructor(side) { this.side=side }

  support(p,x,z,yaw) {
    const s=Math.sin(yaw),c=Math.cos(yaw),net=p.net
    const centre=net.height(x,z,p.y)
    const toe=net.height(x-.178*s,z-.178*c,p.y)
    const heel=net.height(x+.086*s,z+.086*c,p.y)
    // At a kerb, let the sole bridge the lip instead of inheriting the
    // nearly vertical riser as a ground normal.
    const slope=clamp((toe-heel)/.264,-.36,.36)
    this.gradient=slope
    return clamp(Math.max(centre,Math.min(centre+.074,heel+.086*slope),
      Math.min(centre+.074,toe-.178*slope)),p.y-.21,p.y+.21)
  }

  land(p,x,z,yaw) {
    this.anchorX=x
    this.anchorZ=z
    this.anchorYaw=yaw
    this.level=this.support(p,x,z,yaw)
    this.slope=Math.atan(this.gradient)
    const s=Math.sin(yaw),c=Math.cos(yaw)
    const outer=p.net.height(x+.065*c,z-.065*s,p.y)
    const inner=p.net.height(x-.065*c,z+.065*s,p.y)
    this.bank=Math.atan(clamp((outer-inner)/.13,-.25,.25))
    this.swing=false
  }

  update(p,gait,t,s,c,dt) {
    const {rate,stance,run,activity}=gait
    const side=this.side
    // Plant the outside foot wider when cornering. The arc of the root
    // sweeps towards that heel at both ends of the stance interval.
    const supportTime=stance/rate
    const outside=clamp(side*p.turn*p.pace*supportTime*supportTime*.08,0,.066)
    const spacing=side*(mix(.123,mix(.089,.068,run),activity)+outside)
    const toeOut=-side*mix(.122,.036,activity)
    const bias=mix(.032*side,mix(.024,.085,run)*Math.sign(p.pace),activity)
    if(!gait.ready) {
      this.land(p,p.x+spacing*c+bias*s,p.z-spacing*s+bias*c,p.yaw+toeOut)
      this.last=t
      this.pitch=0
      this.aimed=false
    }

    // An acceleration can shorten the support interval. A deceleration
    // must never rewind a swing that's already left the ground.
    const strike=t<this.last
    const reach=(this.anchorX-p.x)*s+(this.anchorZ-p.z)*c
    const trailing=reach*Math.sign(p.pace)>.32+.123*run
    if(!this.swing&&gait.moving&&!strike&&(t>=stance||trailing)) {
      this.swing=true
      this.release=this.last
      this.push=this.pitch
    }
    this.last=t
    let x=this.anchorX,zWorld=this.anchorZ,yaw=this.anchorYaw
    let h=this.level,lift=0
    const heel=mix(.175,.073,run),toe=mix(.34,.58,run)
    const takeoff=p.pace<0?heel:-toe,landing=p.pace<0?-toe:heel
    let pitch=0,x1,z1,yaw1
    if(this.swing){
      // Centre the stance over the projected arc, so an inside foot does
      // not cross through the outside foot while rounding a tight corner.
      const travel=((strike?0:1)-t+stance*.5)/rate
      const turn=p.turn*travel
      const mid=p.yaw+turn*.5
      const arc=Math.abs(turn)<.001?1:Math.sin(turn*.5)/(turn*.5)
      const end=p.yaw+turn
      const gap=p.pace*travel*arc
      x1=p.x-Math.sin(mid)*gap+spacing*Math.cos(end)+bias*Math.sin(end)
      z1=p.z-Math.cos(mid)*gap-spacing*Math.sin(end)+bias*Math.cos(end)
      yaw1=end+toeOut
      // The ground contact may disappear in a single tick at a wall. Give
      // the airborne foot time to recover before committing a new plant.
      if(this.aimed){
        const dx=x1-this.aimX,dz=z1-this.aimZ
        const ratio=Math.min(1,dt*4.8/Math.max(.0001,Math.hypot(dx,dz)))
        x1=this.aimX+dx*ratio
        z1=this.aimZ+dz*ratio
      }
      this.aimed=true
      this.aimX=x1
      this.aimZ=z1
      if(strike){
        this.land(p,x1,z1,yaw1)
        x=x1;zWorld=z1;yaw=yaw1;h=this.level
      }
    }
    if(this.swing){
      const progress=clamp((t-this.release)/(1-this.release),0,1)
      const f=smooth(0,1,progress),arcHeight=Math.sin(Math.PI*progress)
      x=mix(x,x1,f)
      zWorld=mix(zWorld,z1,f)
      yaw+=angle(yaw1-yaw)*f
      const floor=p.net.height(x,zWorld,p.y)
      const next=this.support(p,x1,z1,yaw1)
      h=mix(h,next,f)
      // Pick the toe up early on a rising step, keep it clear on descent.
      lift=arcHeight**1.21*mix(.092,.285,run)*mix(.34,1,activity)
      lift+=arcHeight*Math.max(0,clamp(floor-h,0,.18),clamp(next-h,0,.18)*.72)
      pitch=mix(takeoff,landing,smooth(.18,.86,progress))-(.055+.64*run)*arcHeight
      pitch=mix(this.push,pitch*smooth(.11,1,p.speed),smooth(0,.16,progress))
    }else{
      this.aimed=false
      const f=t/stance
      pitch=(landing*(1-smooth(0,.22,f))+takeoff*smooth(.706,1,f))*smooth(.11,1,p.speed)
    }
    const dx=x-p.x,dz=zWorld-p.z
    this.x=side*clamp(side*(dx*c-dz*s),.041,.31)
    // A blocked stride or sharp reversal must not pull the pelvis beyond
    // the length of the supporting leg.
    this.z=clamp(dx*s+dz*c,-.39-.4*lift,.37+.12*run+.5*lift)
    this.ground=clamp(h-p.y,-.24,.24)
    this.lift=lift
    this.yaw=clamp(angle(yaw-p.yaw),-.8,.8)
    this.roll=this.bank*(1-smooth(0,.06,lift))
    this.sole=this.slope*(1-smooth(0,.06,lift))
    this.pitch=pitch
  }
}

export class Footwork {
  left=new Foot(-1)
  right=new Foot(1)
  constructor(){this.reset()}
  reset(){
    this.ready=false
    this.phase=.245
    this.activity=this.run=this.rise=this.lean=this.previous=0
    this.settle=0
  }
  step(p,dt){
    const {speed,pace}=p
    const pivot=Math.abs(p.turn)
    this.activity=damp(this.activity,Math.max(smooth(.015,.66,speed),.35*smooth(.07,1.3,pivot)),17,dt)
    this.run=damp(this.run,smooth(1.86,3.43,speed),9,dt)
    this.lean=damp(this.lean,clamp((pace-this.previous)/Math.max(dt,.001)*.009,-.092,.083),10,dt)
    this.previous=pace
    const length=mix(.86+.299*speed,1.64+.221*speed,this.run)
    this.rate=Math.max(.87,speed/length,pivot*.48)
    this.stride=speed/this.rate
    this.stance=Math.min(mix(.57,.337,this.run),mix(.677,.73,this.run)/Math.max(.01,this.stride))
    // Finish the recovery step, leaving both feet down before pausing.
    if(speed>.005||pivot>.045)this.settle=.46
    else this.settle=Math.max(0,this.settle-dt*this.rate)
    this.moving=this.settle>0
    if(this.moving||this.left.swing||this.right.swing)this.phase=(this.phase+dt*this.rate)%1
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw)
    this.left.update(p,this,this.phase,s,c,dt)
    this.right.update(p,this,(this.phase+.5)%1,s,c,dt)
    this.ready=true
    const bob=-Math.cos(this.phase*2*TAU)*(.008+.004*this.run)*smooth(0,1.3,speed)
    this.rise=damp(this.rise,bob,24,dt)
  }
}
