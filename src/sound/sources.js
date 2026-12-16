import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'
import {AirGain} from './ambience.js'

// Mono signals enter individual Web Audio panners after distance filtering.
// Silent emitters don't run their oscillators, filters or random generators.
class Source {
  constructor(rate,seed){
    this.rate=rate
    this.rand=new Noise(seed)
    this.colour=Math.sqrt(rate/48000)
    this.attack=pole(9,rate)
    this.diffraction=pole(4.5,rate)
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
    if(!t||(!this.enabled&&t.gain<.00001)){
      this.enabled=false
      out.fill(0)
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
      // Sleep on the same sample regardless of the host quantum size.
      if(t.gain<.00001&&this.gain<.00001){
        this.enabled=false
        this.gain=this.filterA=this.filterB=0
        out.fill(0,i)
        break
      }
      this.gain+=this.attack*(t.gain-this.gain)
      this.pitch+=this.attack*(t.pitch-this.pitch)
      this.speed+=this.attack*(t.speed-this.speed)
      this.cutoff+=this.diffraction*(this.tone-this.cutoff)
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
  constructor(rate,seed){
    super(rate,seed)
    this.swell=new Band(131,.91,rate)
    this.breaking=new Band(671,.52,rate)
    this.lap=new Band(1428,1.72,rate)
    this.bubbles=new Band(2526,1.4,rate)
    this.wash=decay(.052,rate)
    this.burst=decay(.012,rate)
    this.a=this.rand.next()
    this.b=this.rand.next()
    this.wave=this.splash=0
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
    const swell=this.swell.tick(a*this.colour)*.25
    const white=this.breaking.tick(b*this.colour)*(.095+.034*this.timbre)
    const lap=this.lap.tick(a*this.colour*this.wave)
    const fizz=this.bubbles.tick(b*this.colour*this.splash)
    return (swell*(1-.66*this.timbre)+white)*flow + (.084+.14*this.timbre)*lap + .138*fizz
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

// Non-verbal terrace walla. Independent glottal pulses pass through two
// changing vowel formants, with softer breath between syllables and pauses
// after short groups. No recorded speech or loop boundaries.
class Murmur {
  constructor(rate,hz,seed){
    this.rate=rate
    this.hz=hz
    this.rand=new Noise(seed)
    this.first=new Band(520,2.4,rate)
    this.second=new Band(1420,3.8,rate)
    this.wait=rate*(.16+.15*this.rand.next())
    this.length=this.age=this.count=this.throat=this.phase=0
    this.note=this.lift=this.level=0
    this.pulse=decay(.00068,rate)
  }
  tick(){
    if(this.wait>0){this.wait--;return 0}
    if(this.age>=this.length){
      this.age=0
      this.length=this.rate*(.173+.083*this.rand.next())
      this.note=this.hz*(1+.19*this.rand.next())
      this.lift=this.rand.next()*.23
      this.level=.72+.27*this.rand.next()
      this.first.tune(532+198*this.rand.next(),2.4,this.rate)
      this.second.tune(1460+475*this.rand.next(),3.8,this.rate)
      if(!this.count)this.count=4+Math.floor(3.9*this.rand.next())
    }
    const t=this.age++/this.length
    if(this.age>=this.length&&--this.count===0)this.wait=this.rate*(.53+.39*this.rand.next())
    this.phase+=this.note*(1+this.lift*t+.012*this.rand.next())/this.rate
    this.throat*=this.pulse
    if(this.phase>=1){this.phase--;this.throat=1}
    const air=this.rand.next()
    const voice=this.throat+.31*air
    const syllable=this.first.tick(voice)+.53*this.second.tick(voice+air*.24)
    return syllable*this.level*4*t*(1-t)
  }
}

class Terrace extends Source {
  constructor(rate){
    super(rate,89117)
    this.talkers=[111,137,182,214,158].map((hz,i)=>new Murmur(rate,hz,823+594*i))
    this.square=new Band(336,.64,rate)
    this.room=new Band(1060,.91,rate)
    this.clink=decay(.048,rate)
    this.bed=new AirGain(rate)
    this.wait=.69*rate
    this.energy=this.phase=this.step=0
  }
  set(frame,drive){
    super.set(frame)
    this.bed.set(drive)
  }
  tick(){
    const air=this.rand.next()*this.colour
    let voices=0
    for(let i=0;i<this.talkers.length;i++)voices+=this.talkers[i].tick()
    if(--this.wait<=0){
      this.phase=0
      this.step=TAU*(2240+460*this.rand.next())/this.rate
      this.energy=.028+.009*this.rand.next()
      this.wait=this.rate*(4.7+2.9*this.rand.next())
    }
    let cup=0
    if(this.energy>.00001){
      this.phase+=this.step*this.pitch
      this.energy*=this.clink
      cup=this.energy*(Math.sin(this.phase)+.56*Math.sin(1.48*this.phase))
    }
    const airBed=.153*this.square.tick(air)+.056*this.room.tick(air)
    return this.bed.tick()*(airBed+.124*voices+cup)
  }
}

// Saint-Jean-Baptiste. Split bronze partials beat slowly against one
// another. The clapper and nominal die before the sustained hum and prime.
class Belfry extends Source {
  constructor(rate){
    super(rate,37163)
    this.wait=rate*.37
    this.hum=decay(2.04,rate)
    this.decay=decay(.91,rate)
    this.clapper=decay(.046,rate)
    this.stroke=new Band(1750,.75,rate)
    this.ring=this.bronze=this.hit=this.phase=0
  }
  restart(){this.ring=0}
  tick(){
    if(--this.wait<=0&&this.gain>.07){
      this.wait=this.rate*(87+18*this.rand.next())
      this.ring=this.bronze=this.hit=1
      this.phase=0
    }
    if(this.ring<.003)return 0
    this.ring*=this.hum
    this.bronze*=this.decay
    this.hit*=this.clapper
    this.phase+=TAU*193.6*this.pitch/this.rate
    const p=this.phase
    const body=.68*Math.sin(p)+Math.sin(2.006*p)+.33*Math.sin(2.011*p)
    const rim=.65*Math.sin(2.399*p)+.43*Math.sin(3.014*p)+.68*Math.sin(4.033*p)
    const blow=this.stroke.tick(this.rand.next())+.19*Math.sin(6.14*p)
    return .035*Math.min(1,p/9)*(this.ring*body+this.bronze*rim+this.hit*blow)
  }
}

export function spatialVoices(rate) {
  return [new ElectricTrain(rate),new Bell(rate),new Current(rate,371),new PassingCar(rate,0),
    new PassingCar(rate,1),new Terrace(rate),new Belfry(rate),new Current(rate,733)]
}
