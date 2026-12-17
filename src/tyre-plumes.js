import {clamp,damp,mix,smooth,TAU} from './math.js'

export const SPRAY=0,SMOKE=1,DUST=2
const ownLimit=336,otherLimit=96
export const maxPuffs=ownLimit+otherLimit
const emitters=4
class Puff {
  constructor(ages,slot){
    this.ages=ages
    this.slot=slot
    this.x=this.y=this.z=this.u=this.v=this.w=this.life=0
    this.radius=this.spin=this.theta=this.amount=this.kind=this.side=this.yaw=this.speed=0
    this.outX=this.outZ=this.wake=0
    this.strength=1
  }
  get age(){return this.ages[this.slot]}
}

// Fixed-capacity particles in world coordinates. Reconstruct the wheel's
// path between presented frames, so the plume follows each side through a
// slide instead of snapping to the latest orientation of the car.
export class TyrePlumes {
  // Only ages change on every tick. Use doubles so expiry, motion and
  // opacity agree exactly with the original simulation at any frame rate.
  ages=new Float64Array(maxPuffs)
  particles=Array.from({length:maxPuffs},(_,i)=>new Puff(this.ages,i))
  emit=Array.from({length:emitters},()=>({x:0,y:0,z:0,over:0,heat:0,ready:false}))
  count=0
  own=0
  distant=0
  seed=37130
  elapsed=0
  random(){
    this.seed=Math.imul(this.seed,1664525)+1013904223>>>0
    return this.seed/4294967296
  }
  reset(){
    this.ages.fill(0)
    for(const p of this.particles)p.life=0
    for(const w of this.emit){w.ready=false;w.over=w.heat=0}
    this.count=this.own=this.distant=this.elapsed=0
    this.seed=37130
  }
  create(kind,x,y,z,yaw,speed,side,amount,age,distant=false,rear=true,strength=1){
    const slot=distant?ownLimit+this.distant++%otherLimit:this.own++%ownLimit
    const p=this.particles[slot]
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    const wet=kind===SPRAY
    const force=Math.min(1,Math.abs(speed)/28)
    const kick=side*(wet?.34+this.random()*(.56+force*1.35):.13+this.random()*.42)
    const ahead=speed*(wet?.038+this.random()*.2:.031+this.random()*.13)
    const trailing=Math.sign(speed)*(.05+.11*this.random())
    p.x=x+sn*trailing+cs*side*.043
    p.y=y+.054
    p.z=z+cs*trailing-sn*side*.043
    p.u=cs*kick-sn*ahead
    p.v=wet?.69+this.random()*(.72+force*1.49):.38+this.random()*.61
    p.w=-sn*kick-cs*ahead
    p.kind=kind;p.strength=strength;this.ages[slot]=age
    p.yaw=yaw;p.speed=speed;p.side=side
    p.outX=cs*side;p.outZ=-sn*side
    p.wake=side*(rear?1:.42)*(.37+.63*force)
    p.life=wet?.30+this.random()*.28+force*.16:kind===SMOKE?1.12+this.random()*.69:.66+this.random()*.47
    p.radius=(wet?.66+.45*force:kind===SMOKE?1.84:1.27)*(.72+this.random()*.67)
    p.spin=(this.random()-.5)*2.34
    p.theta=this.random()*TAU
    p.amount=amount*(.71+.52*this.random())
  }
  step(dt,driver,wheels,water,traffic=[]){
    if(dt<=0)return
    const {ages,particles}=this
    if(this.count)for(let i=0;i<maxPuffs;i++)ages[i]+=dt
    const speed=Math.hypot(driver.speed,driver.v)
    const shower=smooth(.04,.77,water)*smooth(2.4,11,speed)
    const drying=1-smooth(.03,.46,water)
    const dry=driver.skid*smooth(4,10,speed)*drying
    const gravel=smooth(3,14,speed)*drying
    for(let i=0;i<emitters;i++){
      const wheel=wheels[i],a=wheel.contact,previous=this.emit[i]
      const valid=previous.ready&&!driver.parked&&Math.abs(wheel.gap)<.042&&
        (a.x-previous.x)**2+(a.z-previous.z)**2<=Math.max(1.3,1.52*speed*dt)**2
      const rear=i>1
      const offroad=driver.wheels[i]&&!driver.wheels[i].asphalt&&!driver.wheels[i].curb
      const dust=offroad?gravel:0
      const smoke=offroad?0:dry*(rear?1:.27)
      const kind=shower>Math.max(smoke,dust)?SPRAY:dust>smoke?DUST:SMOKE
      const power=Math.max(shower,dust,smoke)
      // Short corrections barely warm the tread. Keep each wheel's slip
      // history local to a continuous patch of dry road.
      if(!valid||offroad||kind!==SMOKE||(!smoke&&previous.heat<.001))previous.heat=0
      else previous.heat=damp(previous.heat,smoke,7,dt)
      if(!valid||power<.02)previous.over=0
      else{
        const wet=kind===SPRAY
        const rate=(wet?Math.min(83,18+speed*2.15):37)*(rear?1:.68)*(.59+.41*power)
        const alpha=power*(wet?.082:.15)*(rear?1:.68)
        const strength=kind===SMOKE?.10+.90*smooth(.04,.82,previous.heat):1
        const n=previous.over+dt*rate
        for(let j=1;j<=n;j++){
          const age=(n-j)/rate,f=1-age/dt
          this.create(kind,mix(previous.x,a.x,f),mix(previous.y,a.y,f),mix(previous.z,a.z,f),
            driver.yaw,driver.speed,i%2?1:-1,alpha,age,false,rear,strength)
        }
        previous.over=n%1
      }
      previous.x=a.x;previous.y=a.y;previous.z=a.z;previous.ready=true
    }
    const now=this.elapsed+dt
    if(traffic&&water>.16)for(let i=0;i<traffic.length;i++){
      const v=traffic[i]
      if(!v.active||v.speed<3)continue
      const range=(driver.x-v.x)**2+(driver.z-v.z)**2
      if(range>52*52)continue
      const opacity=water*smooth(3,11,v.speed)*(1-smooth(24**2,52**2,range))*.087
      const sn=Math.sin(v.yaw),cs=Math.cos(v.yaw)
      // Budget for the rear axle of nearby traffic. The simplified traffic
      // rigs have no moving hub sockets. The offset is estimated by class.
      const offset=v.id==='van'?1.56:1.22
      for(let j=Math.floor(this.elapsed*24)+1;j<=now*24;j++){
        const age=now-j/24
        const lag=offset+age*v.speed
        for(let side=-1;side<=1;side+=2)this.create(SPRAY,v.x+lag*sn+cs*side*.72,v.y,
          v.z+lag*cs-sn*side*.72,v.yaw,v.speed,side,opacity,age,true)
      }
    }
    this.elapsed=now
    this.count=0
    for(let i=0;i<maxPuffs;i++)if(ages[i]<particles[i].life)this.count++
  }

  // Closed-form linear drag with fallout for water and a gentler updraft
  // for dust and rubber. Pack only live puffs, in birth order within a pool.
  pack(points,props,windX,windZ,wakes){
    let n=0
    if(!this.count)return n
    for(let i=0;i<maxPuffs;i++){
      const slot=i<ownLimit?(i+this.own)%ownLimit:ownLimit+(i-ownLimit+this.distant)%otherLimit
      const p=this.particles[slot],t=this.ages[slot]
      if(t>=p.life)continue
      const x=clamp(t/p.life,0,1)
      const wet=p.kind===SPRAY
      const drag=wet?3.7:2.48,travel=(1-Math.exp(-drag*t))/drag
      const g=wet?4.7:0
      const height=(p.v+g/drag)*travel-g*t/drag
      const size=(.132+p.radius*(1-(1-x)**1.53))
      const diffusion=(t-travel)*(wet?.34:.793)
      const k=n++*4
      points[k]=p.x+p.u*travel+windX*diffusion
      points[k+1]=p.y+Math.max(height,.02)+size*(wet?.13:.247)
      points[k+2]=p.z+p.w*travel+windZ*diffusion
      points[k+3]=size
      props[k]=p.theta+p.spin*t
      props[k+1]=p.amount*smooth(0,.09,x)*(1-smooth(.123,1,x))
      props[k+2]=p.kind
      props[k+3]=x
      if(wakes){
        // Only the WebGPU wake shader uses the heat at emission.
        if(p.kind===SMOKE)props[k+1]*=p.strength
        // The distant rigs emit from the rear axle alone. Give their
        // mist a little more coverage without increasing the fan count.
        if(slot>=ownLimit)props[k+1]*=1.28
        wakes[k]=p.outX;wakes[k+1]=p.outZ
        wakes[k+2]=t;wakes[k+3]=p.wake
      }
    }
    return n
  }
}
