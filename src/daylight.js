import {Matrix3,Matrix4,Vector3} from 'three'
import data from './ephemeris.json' with {type:'json'}
import irradiance from './irradiance.json' with {type:'json'}
import {clamp,mix,smooth} from './math.js'

// UT hours on the same August day, at the origin of the map. The preset
// buttons scrub the same arc used by the continuous evening drive.
export const DAY=9+20/60, GOLD=17+40/60, NIGHT=21.5
const rad=Math.PI/180
const preset=weather=>weather.night?NIGHT:weather.dusk?GOLD:DAY
function direction(out,az,h){
  return out.set(Math.sin(az)*Math.cos(h),Math.sin(h),-Math.cos(az)*Math.cos(h))
}
const axis=direction(new Vector3(),data.north,data.site[1]*rad)
const rotation=new Matrix4()
export class Daylight {
  sun=new Vector3()
  moon=new Vector3()
  direct=new Vector3()
  diffuse=new Vector3()
  // Rotate a ray in grid coordinates back to the epoch of the star atlas.
  vault=new Matrix3()
  constructor(){
    this.reset({})
  }
  reset(weather){
    this.target=preset(weather)
    this.duration=this.elapsed=0
    return this.at(weather.utc??this.target)
  }
  step(dt,weather){
    if(Number.isFinite(weather.utc)){
      this.target=null
      return this.at(weather.utc)
    }
    const target=preset(weather)
    if(this.target!==target){
      this.start=this.utc
      this.elapsed=0
      this.target=target
      // The continuous drive hands back control within one frame of
      // night. Finish that last fraction directly, rather than starting
      // another multi-second preset transition.
      if(Math.abs(target-this.start)<.005){
        this.duration=0
        return this.at(target)
      }
      this.duration=2.4+Math.abs(target-this.start)*.07
    }
    if(this.elapsed<this.duration){
      this.elapsed=Math.min(this.duration,this.elapsed+dt)
      const t=smooth(0,this.duration,this.elapsed)
      this.at(mix(this.start,target,t))
    }
    return this
  }
  at(utc){
    const {samples,start,step}=data
    this.utc=clamp(utc,start,start+(samples.length-1)*step/60)
    const index=(this.utc-start)*60/step,i=Math.min(Math.floor(index),samples.length-2)
    const a=samples[i],b=samples[i+1],f=index-i
    const read=k=>mix(a[k],b[k],f)
    const altitude=read(1)
    direction(this.sun,read(0),altitude)
    direction(this.moon,read(2),read(3))
    this.vault.setFromMatrix4(rotation.makeRotationAxis(axis,read(4)-data.reference))
    this.sunRadius=read(5)
    this.moonRadius=read(6)
    this.illumination=read(7)
    // Keep twilight independent from the direct beam. The map can use
    // one stabilized shadow atlas because both beams are dark at handoff.
    const h=this.altitude=altitude/rad
    this.warm=smooth(30,11.3,h)
    this.hour=smooth(7,-12,h)
    this.dusk=this.warm*(1-this.hour)
    this.red=smooth(10,1,h)*(1-smooth(-.6,-7.5,h))
    this.blue=smooth(4,-4.5,h)*(1-smooth(-5,-15,h))
    // The scattering bake dedicates 50 of the 80 intervals to low Sun.
    const s=this.sun.y
    const u=this.solarIndex=clamp(s<.22?(s+.22)/.704:(s-.22)/1.68+.625,0,1)
    const x=u*(irradiance.length-1),k=Math.min(Math.floor(x),irradiance.length-2)
    const p=irradiance[k],q=irradiance[k+1]
    const sample=j=>mix(p[j],q[j],x-k)
    this.direct.set(sample(0),sample(1),sample(2))
    this.diffuse.set(sample(3),sample(4),sample(5))
    const rgb=this.diffuse
    this.fill=Math.min(1.09,Math.sqrt((.2126*rgb.x+.7152*rgb.y+.0722*rgb.z)/.0595))
    this.lunar=h< -1.5
    this.beam=this.lunar?smooth(-1.65,-9,h)*smooth(0,.15,this.moon.y):smooth(-.82,1,h)
    return this
  }
}
