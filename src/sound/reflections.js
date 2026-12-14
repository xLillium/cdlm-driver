import {Noise,pole} from './dsp.js'

// A short, synthetic street impulse, with a different wall on either side.
// The measured enclosure controls how much signal enters it. The individual
// taps and the high-frequency absorption of stone are listening estimates.
export function streetResponse(data,rate,side){
  const rand=new Noise(8658+61*side)
  const damp=pole(2754,rate), scatter=pole(873,rate)
  let a=0, b=0
  for(let i=0;i<data.length;i++){
    const t=i/rate-.035
    if(t<0)continue
    a+=damp*(rand.next()-a)
    b+=scatter*(a-b)
    data[i]=(a*.41+b*.59)*Math.min(1,t*28)*Math.exp(-t*9.38)*Math.min(1,(data.length-i)/300)
  }
  let energy=0
  for(let i=0;i<data.length;i++)energy+=data[i]*data[i]
  const gain=.53/Math.sqrt(energy||1)
  for(let i=0;i<data.length;i++)data[i]*=gain
  for(const [ms,volume] of [[15.4,.51],[24.8,-.34],[35.3,.28],[48.7,.26],[70,-.16],[89,.09]]){
    const j=Math.round((ms*(side?1.13:.94)+.95*rand.next())*.001*rate)
    data[j]+=volume*.57;data[j+1]+=volume*.32;data[j+2]+=volume*.11
  }
  return data
}

export function spatialOutput(ctx,input,index,world,hrtf){
  const panner=ctx.createPanner()
  panner.panningModel=hrtf?'HRTF':'equalpower'
  panner.rolloffFactor=0
  input.connect(panner,index+3)
  panner.connect(world)
  return panner
}

export class StreetReflections {
  constructor(ctx,mix){
    const ir=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*.727),ctx.sampleRate)
    for(let i=0;i<2;i++)streetResponse(ir.getChannelData(i),ctx.sampleRate,i)
    const walls=ctx.createConvolver()
    walls.normalize=false
    walls.buffer=ir
    this.send=ctx.createGain()
    this.send.gain.value=.018
    mix.motor.connect(this.send)
    mix.tyres.connect(this.send)
    mix.world.connect(this.send)
    this.send.connect(walls)
    walls.connect(mix.master)
    this.level=-1
  }
  set(time,room){
    const amount=.022+room*.473
    if(Math.abs(this.level-amount)>.002){
      this.level=amount
      this.send.gain.setTargetAtTime(amount,time,.087)
    }
  }
}
