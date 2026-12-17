import {GOLD,NIGHT} from './daylight.js'
import {clamp,damp,mix,smooth} from './math.js'

// Accelerated drainage for the game clock. A fresh shower fills the road
// film progressively, then shallow water dries quicker in full sun. Grip,
// speculars, sound and spray use the same film even after the sky clears.
export function roadWater(film,rain,night,dusk,dt){
  if(dt<=0)return film
  if(rain>film)return damp(film,rain,1.08,dt)
  const sunshine=clamp(1-night-.64*dusk,0,1)
  const rate=(.016+.022*sunshine)*(1-.72*rain)
  return Math.max(rain,film-rate*dt)
}


// A continuous arc along the very same ephemeris as the three presets.
// Advance with play time. Photographing a sunset or opening the map should
// never cost the driver the last few seconds of light.
export const EVENING_SECONDS=155
export function summerMinute(utc){
  return Math.round(60*(utc+2))
}
export function summerTime(utc){
  const minute=summerMinute(utc)
  return String(Math.floor(minute/60)%24).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
}
export class EveningDrive {
  active=false
  held=false
  begin(weather,utc){
    this.active=true
    this.held=this.manual=false
    this.from=utc
    this.rain=weather.rain
    this.cover=weather.overcast??this.rain
    this.elapsed=utc===GOLD&&!this.cover&&!this.rain?0:-3.2
    this.step(weather,0)
  }
  toggle(weather,utc){
    if(!this.active)this.begin(weather,utc)
    else this.held=!this.held
  }
  end(weather){
    this.active=this.held=false
    weather.utc=weather.overcast=undefined
  }
  overrideRain(weather){
    this.manual=true
    weather.rain=weather.rain>=.5?0:1
    weather.overcast=undefined
  }
  step(weather,dt){
    if(!this.active||this.held)return
    const t=this.elapsed=Math.min(EVENING_SECONDS,this.elapsed+dt)
    const reach=smooth(-3.2,0,t)
    const x=Math.max(0,t/EVENING_SECONDS)
    // Linger in the low sun before accelerating through the blue hour.
    weather.utc=mix(this.from,GOLD,reach)+(NIGHT-GOLD)*(.71*x+.29*x**4)
    weather.night=weather.utc>=19.62
    weather.dusk=!weather.night
    if(!this.manual){
      // A grey front moves in before the first drops reach the road.
      weather.overcast=this.cover*(1-reach)+smooth(57,106,t)
      weather.rain=this.rain*(1-reach)+smooth(79,110,t)*(1-.29*smooth(110,123,t)*(1-smooth(123,145,t)))
    }
    if(t===EVENING_SECONDS)this.end(weather)
  }
}
