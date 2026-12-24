import {Vector3} from 'three'
import {mix,smooth} from './math.js'

// Linear scene colours. From left to right, high sun, low sun, the blue
// hour, moonlight and the overcast daylight alternative. The beam and the
// sky still follow the spectral tables for Langeais. These are art controls
// for the key, the reflected light and the way the lens records each one.
const cues={
  overhead:[[.56,.74,1.02],[.57,.686,1.052],[.27,.45,1.07],[.334,.54,1],[.598,.81,1.014]],
  underfoot:[[.52,.409,.324],[.664,.431,.322],[.42,.34,.47],[.289,.344,.431],[.503,.49,.489]],
  vault:[[.445,.59,.944],[.615,.661,.978],[.48,.65,1.118],[.54,.675,1],[.725,.834,.99]],
  // Skylit stone must never record warmer than the same stone in the sun.
  shade:[[.865,.97,1.09],[.82,.955,1.145],[.776,.92,1.206],[.94,.991,1.062],[.88,.985,1.055]],
  key:[[1.152,1.012,.852],[1.142,1.003,.862],[1.119,1,.954],[1.03,1.007,.99],[1.046,1.024,.973]],
  asphalt:[[.0105,.0102,.0094],[.0144,.0124,.0149],[.0042,.0061,.0093],[.0005,.0011,.0019],[.007,.009,.011]],
  shoulder:[[.177,.327,.402],[.363,.309,.338],[.187,.243,.39],[.118,.154,.257],[.173,.291,.331]],
  // A soft return across the RIVE's original peacock enamel. The
  // livery carries the same sky break over its own ivory, gold and ink.
  enamel:[[.0017,.042,.034],[.0025,.039,.028],[.0013,.027,.024],[.0006,.009,.009],[.0021,.034,.029]]
}

export class ColourScript {
  constructor(){
    for(const name in cues)this[name]=new Vector3()
  }
  at(sky,cover){
    const {hour,dusk,fill,warm,beam,direct,altitude}=sky
    const toBlue=smooth(5,-3,altitude),toNight=smooth(-4,-14,altitude)
    const grey=cover*(1-toBlue)
    const high=(1-warm)*(1-toBlue)*(1-cover)
    const low=warm*(1-toBlue)*(1-cover)
    const blue=toBlue*(1-toNight)
    const night=toBlue*toNight
    for(const name in cues){
      const colors=cues[name],out=this[name]
      for(let j=0;j<3;j++){
        out.setComponent(j,colors[0][j]*high+colors[1][j]*low+colors[2][j]*blue+
          colors[3][j]*night+colors[4][j]*grey)
      }
    }
    const solar=1.1*direct.x
    const scale=1/Math.max(.0001,solar)
    // The warm boost and the spectral falloff overlap as the Sun
    // passes 16 degrees. Roll off the peak with unit slope at the join,
    // preserving the authored morning and golden-hour endpoints.
    const level=4.65*beam*(1-cover*.924)*(1+warm*.295)*solar
    const excess=Math.max(0,level-4.88)
    this.beam=sky.lunar?.26*beam*(1-cover*.62):level-excess*excess/(.12+excess)
    this.green=sky.lunar?.63:direct.y*mix(1.007,.856,warm)*scale
    this.blue=sky.lunar?1:direct.z*mix(.931,.723,warm)*scale
    this.red=sky.lunar?.39:1
    // Clear air leaves the shade to the zenith alone. Return the energy
    // under cloud, where the whole vault becomes the source.
    this.fill=.112+.059*cover+(.268+.05*dusk+cover*.5)*fill
    this.environment=.12+.026*cover+(.34+.07*dusk+cover*.218)*fill
    this.shoulder.multiplyScalar(.91-.211*cover-.519*hour)
    this.saturation=1.144-.054*warm-.084*cover-.025*hour
    // Expose for the sunlit stone. The open shade falls more than two stops.
    // After dark, print up for the lamps. The film has no base fog there, so
    // unlit asphalt stays black.
    this.exposure=1.046+.27*high+.081*dusk+.682*hour+.45*night+.025*cover
    return this
  }
  apply(sun,hemisphere,gain){
    sun.intensity=this.beam
    sun.color.setRGB(this.red,this.green,this.blue)
    hemisphere.intensity=this.fill
    hemisphere.color.setRGB(this.overhead.x,this.overhead.y,this.overhead.z)
    hemisphere.groundColor.setRGB(this.underfoot.x,this.underfoot.y,this.underfoot.z)
    gain.value=this.environment
  }
}
