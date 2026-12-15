import * as T from 'three/webgpu'
import {Fn,If,uniform,texture,vec3,dot,smoothstep,pow,screenSize,cameraProjectionMatrix} from 'three/tsl'
import {compressed} from './assets.js'
import {smooth} from './math.js'

export async function starMap(){
  const raw=await compressed('voute.bin',false,'textures/')
  const [signature,size,count]=new Uint32Array(raw,0,3)
  const radius=new Float32Array(raw,12,1)[0]
  if(signature!==0x31525453||!count||raw.byteLength!==16+size*size*2)throw Error('Invalid stellar sky')
  const stars=new T.DataTexture(new Uint8Array(raw,16),size,size,T.RGFormat)
  stars.name='Ciel · Touraine'
  stars.magFilter=T.LinearFilter
  stars.minFilter=T.LinearMipmapLinearFilter
  stars.generateMipmaps=true
  stars.needsUpdate=true
  return {stars,radius}
}

// Radii are angular, even when changing lenses. Integrate the narrow limb
// over about one pixel in the current camera, including tiny mirror views.
function pixelRadius(){
  return cameraProjectionMatrix.element(1).y.abs().mul(screenSize.y).max(1).reciprocal()
}
export class Celestial {
  sun=uniform(new T.Vector3())
  moon=uniform(new T.Vector3())
  vault=uniform(new T.Matrix3())
  // Apparent solar and lunar radii, star exposure and lunar exposure.
  size=uniform(new T.Vector4())
  // Solar beam, cloud warmth, low sun colour and civil twilight.
  air=uniform(new T.Vector3())
  light=uniform(new T.Vector4())
  constructor({stars,radius}){
    this.radius=radius
    this.stars=texture(stars)
  }
  update(clock){
    const {altitude:h}=clock
    this.sun.value.copy(clock.sun)
    this.moon.value.copy(clock.moon)
    this.vault.value.copy(clock.vault)
    this.size.value.set(clock.sunRadius,clock.moonRadius,
      smooth(-3,-14,h),smooth(.005,.15,clock.moon.y)*smooth(5,-8,h))
    this.light.value.set(smooth(-.86,3,h),clock.warm,clock.red,clock.blue)
    this.air.value.set(clock.solarIndex,clock.fill,smooth(-13,-5,h))
  }
  disc(d){
    const delta=d.sub(this.sun).length()
    const r=this.size.x,aa=pixelRadius()
    return smoothstep(r.sub(aa),r.add(aa),delta).oneMinus().mul(r.div(aa).min(1).pow2())
  }
  radiance(dir,opacity,rain,night=null){
    const {size,stars,vault,moon,sun,radius}=this
    return Fn(()=>{
      const out=vec3(0).toVar()
      If(size.w.greaterThan(.0001).and(rain.lessThan(.9999)),()=>{
        // The atlas stores total energy and the warm share of that energy.
        // Only the query direction rotates. Cloud cover and haze are local.
        const q=vault.mul(dir)
        const uv=q.xz.mul(.5/radius).div(q.y.add(1).max(.08).sqrt()).add(.5)
        // The two channels are premultiplied energies, not a temperature
        // index. Bias by less than a mip so mirror views still integrate
        // the PSF while native pixels retain the peak of a faint star.
        const field=night?stars.sample(uv).bias(night.mul(-.61)).rg:stars.sample(uv).rg
        const hue=vec3(.671,.823,1).mul(field.x).add(vec3(.501,.008,-.566).mul(field.y))
        let sparkle=hue.mul(.469).mul(size.z).mul(smoothstep(.04,.37,dir.y))
        if(night){
          const spectral=vec3(.61,.79,1).mul(field.x).add(vec3(.69,.018,-.68).mul(field.y))
          const extinction=smoothstep(.045,.29,dir.y).mul(size.z)
          sparkle=sparkle.add(spectral.mul(extinction).mul(night).mul(1.86))
        }
        const v=dir.sub(moon)
        const delta=v.length()
        const r=size.y,aa=pixelRadius()
        const disk=smoothstep(r.sub(aa),r.add(aa),delta).oneMinus().mul(r.div(aa).min(1).pow2())
        const local=v.div(r)
        const normal=local.sub(moon.mul(dot(local,local).oneMinus().max(0).sqrt()))
        const beam=dot(normal,sun).max(0)
        const face=vec3(1,.936,.781).mul(beam.mul(2.16).add(.039)).mul(disk)
        const cosine=dot(dir,moon).clamp(0,1)
        const bloom=pow(cosine,36).mul(.014).add(pow(cosine,628).mul(.056)).add(pow(cosine,6650).mul(.123))
        const diffuse=vec3(.59,.744,1).mul(bloom)
        const moonlight=face.mul(opacity.oneMinus()).add(diffuse.mul(opacity.mul(.784).oneMinus()))
          .mul(size.w).mul(smoothstep(0,.071,dir.y))
        const weather=rain.oneMinus().pow2()
        out.assign(sparkle.mul(opacity.oneMinus()).add(moonlight).mul(weather))
      })
      return out
    })()
  }
}
