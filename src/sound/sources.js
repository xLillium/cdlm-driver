import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'

// Mono signals enter individual Web Audio panners after distance filtering.
// Silent emitters don't run their oscillators, filters or random generators.
class Source {
  constructor(rate,seed){
    this.rate=rate
    this.rand=new Noise(seed)
    this.colour=Math.sqrt(rate/48000)
    this.attack=pole(9,rate)
    this.gain=this.timbre=this.speed=this.power=0
    this.pitch=this.cutoff=1
    this.filterA=this.filterB=0
    this.enabled=false
    this.target=null
  }
  set(frame){
    this.target=frame
    this.tone=pole(9200*frame.cutoff,this.rate)
  }
  render(out){
    const t=this.target
    if(!t)return
    if(t.gain<.00001&&this.gain<.00001){
      this.enabled=false
      return
    }
    if(!this.enabled){
      this.speed=t.speed
      this.pitch=t.pitch
      this.power=t.power
      this.timbre=t.variant
      this.cutoff=this.tone
      this.enabled=true
      this.restart?.(t)
    }
    for(let i=0;i<out.length;i++){
      this.gain+=this.attack*(t.gain-this.gain)
      this.pitch+=this.attack*(t.pitch-this.pitch)
      this.speed+=this.attack*(t.speed-this.speed)
      this.cutoff+=this.attack*(this.tone-this.cutoff)
      this.power+=this.attack*(t.power-this.power)
      this.timbre+=this.attack*(t.variant-this.timbre)
      const sample=this.tick()*this.gain
      this.filterA+=this.cutoff*(sample-this.filterA)
      this.filterB+=this.cutoff*(this.filterA-this.filterB)
      out[i]=this.filterB
    }
  }
}

class ElectricTrain extends Source {
  constructor(rate) {
    super(rate,217)
    this.rollers=new Band(111,.91,rate)
    this.wheel=new Band(579,1.82,rate)
    this.joint=new Band(820,2.1,rate)
    this.air=new Band(1860,.79,rate)
    this.brake=new Band(1723,10,rate)
    this.phase=this.spin=this.tight=this.fan=0
    this.distance=this.hit=this.hiss=this.bell=0
    this.knock=decay(.033,rate)
    this.escape=decay(.22,rate)
    this.beep=decay(.18,rate)
  }
  restart(t){this.doors=t.active;this.hiss=this.hit=this.bell=0}
  tick(){
    if(this.doors!==this.target.active){
      this.doors=this.target.active
      this.bell=this.doors?.19:1
      this.hiss=1
    }
    const noise=this.rand.next()*this.colour
    const s=this.speed, dt=this.pitch/this.rate, run=clamp01(s/24)
    // The model has 2.6 m between the paired axles of a bogie. Use that
    // interval for double knocks over uneven rail, with estimated joint spacing.
    const d=this.distance
    this.distance+=s*dt
    if(this.distance>17.9){this.distance-=17.9;this.hit=.82+.17*this.rand.next()}
    else if(d<2.6&&this.distance>=2.6)this.hit=.59+.21*this.rand.next()
    this.hit*=this.knock
    this.hiss*=this.escape
    this.bell*=this.beep
    this.phase=(this.phase+dt*(92+21.4*s))%1
    this.spin=(this.spin+dt*(320+31.7*s))%1
    this.tight=(this.tight+dt*1284)%1
    this.fan=(this.fan+dt*69.34)%1
    const body=.67*this.rollers.tick(noise)+.19*this.wheel.tick(noise)
    const clack=this.joint.tick(noise*this.hit)
    const air=this.air.tick(noise)
    const motor=Math.sin(this.phase*TAU)+.52*Math.sin(this.spin*TAU)
    const braking=Math.max(-this.power,0)*clamp01((15-s)/10)*clamp01(s/1.4)
    const steel=.32*this.brake.tick(noise)*braking
    const tone=motor*Math.min(s*.3,1)*(.005+Math.abs(this.power)*.012)
    const fan=.003*Math.sin(this.fan*TAU)+body*.057
    return drive(fan+tone+steel+body*run+clack*clamp01(s/5)*.88+air*(.25*this.hiss+.152*run*run)
      +.032*this.bell*Math.sin(TAU*this.tight))
  }
}

class Bell extends Source {
  constructor(rate) {
    super(rate,196)
    this.ring=decay(.103,rate)
    this.chime=this.timer=0
    this.edge=new Band(2900,1.26,rate)
  }
  restart(){this.timer=0}
  tick(){
    const t=this.timer
    if(t===0)this.chime=1
    this.timer+=this.pitch/this.rate
    if(this.timer>=.292)this.timer=0
    this.chime*=this.ring
    const clank=this.edge.tick(this.rand.next())*this.chime**8
    return .039*this.chime*(Math.sin(TAU*921*t)+.77*Math.sin(TAU*944*t)+.58*Math.sin(TAU*1625*t)
      +.41*Math.sin(TAU*2457*t)*this.chime)+.121*clank
  }
}

class Current extends Source {
  constructor(rate){
    super(rate,371)
    this.swell=new Band(131,.91,rate)
    this.breaking=new Band(671,.52,rate)
    this.lap=new Band(1428,1.72,rate)
    this.bubbles=new Band(2526,1.4,rate)
    this.wash=decay(.052,rate)
    this.burst=decay(.012,rate)
    this.a=this.b=this.wave=this.splash=0
  }
  tick(){
    const a=this.rand.next(),b=this.rand.next()
    const dt=this.pitch/this.rate
    this.a=(this.a+dt*.348)%1
    this.b=(this.b+dt*.71)%1
    const flow=.76+.12*Math.sin(TAU*this.a)+.11*Math.sin(TAU*this.b)
    if(a>1-22*dt)this.wave=.59+b*.36
    if(b>1-78*dt)this.splash=.5+a*.48
    this.wave*=this.wash
    this.splash*=this.burst
    const swell=this.swell.tick(a*this.colour)*.28
    const white=this.breaking.tick(b*this.colour)*.117
    const lap=this.lap.tick(a*this.colour*this.wave)
    const fizz=this.bubbles.tick(b*this.colour*this.splash)
    return (swell*(1-.66*this.timbre)+white)*flow + (.069+.11*this.timbre)*lap + .125*fizz
  }
}

class PassingCar extends Source {
  constructor(rate,index){
    super(rate,2113+index*1007)
    this.bore=new Band(142+index*13,.98,rate)
    this.road=new Band(560,1.13,rate)
    this.air=new Band(1853,.82,rate)
    this.charge=decay(.0013,rate)
    this.phase=this.exhaust=this.mean=0
    this.base=pole(39,rate)
  }
  tick(){
    const noise=this.rand.next()*this.colour
    const speed=this.speed, roll=clamp01(speed/17)
    const pitch=(29+speed*3.58+this.power*15)*this.timbre
    this.phase+=pitch*this.pitch/this.rate
    if(this.phase>=1){this.phase-=1;this.phase+=this.rand.next()*.038;this.exhaust=.81+this.rand.next()*.205}
    this.exhaust*=this.charge
    const h=this.exhaust*(1+noise*.28)
    this.mean+=this.base*(h-this.mean)
    const engine=(h-this.mean+1.15*this.bore.tick(h))*(.072+this.power*.084)
    const tyre=this.road.tick(noise)*.192+this.air.tick(noise)*(.046+.057*roll)
    return drive(engine+tyre*roll)
  }
}

export function spatialVoices(rate) {
  return [new ElectricTrain(rate),new Bell(rate),new Current(rate),new PassingCar(rate,0),new PassingCar(rate,1)]
}
