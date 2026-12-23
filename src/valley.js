import {DataUtils,Vector3,Vector4} from 'three'
import {Fn,cameraPosition,dot,exp,mix,output,positionWorld,renderGroup,smoothstep,uniform,vec3,vec4} from 'three/tsl'
import {smooth} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

// Read the same horizon as the sky dome. The first altitude row is the
// horizon. The horizontal axis resolves narrow angles towards the Sun.
// Decode once at load, not once per pixel, or even once per frame.
function horizon({image:{width:w,height:h,depth:n,data}},bearing){
  const u=Math.sqrt(.5-.5*bearing)*(w-1),i=Math.min(w-2,Math.floor(u))
  return Array.from({length:n},(_,k)=>{
    const at=(k*w*h+i)*4
    const a=channel=>DataUtils.fromHalfFloat(data[at+channel])
    const c=j=>a(j)+(a(j+4)-a(j))*(u-i)
    return new Vector3(c(0),c(1),c(2))
  })
}

// Interpolate airlight in linear RGB. Fit the horizon at four bearings
// with a broad backscatter term and two forward lobes. Exclude the
// direct solar disc, which the sky dome handles separately.
const wide=.82,narrow=.98
const det=wide**4*narrow**32-narrow**4*wide**32
export class ValleyLight {
  tint=new Vector3()
  back=new Vector3()
  forward=new Vector3()
  flare=new Vector3()
  sky=new Vector3()
  sun=new Vector3()
  shared=new Vector3()
  loss=new Vector3()
  constructor(lut){
    this.side=horizon(lut,0)
    this.away=horizon(lut,-1)
    this.oblique=horizon(lut,wide)
    this.grazing=horizon(lut,narrow)
  }
  update(clock,cover,rain,access,eye){
    const {hour,dusk,red,blue,fill,altitude,warm,sun,solarIndex}=clock
    const {tint,back,forward,flare,sky,shared}=this
    this.sun.set(sun.x,0,sun.z).normalize()
    const j=solarIndex*(this.side.length-1)
    const i=Math.min(this.side.length-2,Math.floor(j)),t=j-i
    tint.lerpVectors(this.side[i],this.side[i+1],t)
    back.lerpVectors(this.away[i],this.away[i+1],t).sub(tint)
    forward.lerpVectors(this.oblique[i],this.oblique[i+1],t).sub(tint).addScaledVector(back,-wide*wide)
    flare.lerpVectors(this.grazing[i],this.grazing[i+1],t).sub(tint).addScaledVector(back,-narrow*narrow)
    shared.copy(forward)
    forward.multiplyScalar(narrow**32/det).addScaledVector(flare,-(wide**32)/det)
    flare.multiplyScalar(wide**4/det).addScaledVector(shared,-(narrow**4)/det)
    // Keep twilight independent of the shadow atlas switching to the Moon.
    sky.set(8.92+7.82*warm,9.94-.11*warm,14.3-2.86*warm)
      .multiplyScalar((1+.37*red)*smooth(-13,-5,altitude)*(1-cover)*.72)
    const check=!!access&&cover<1&&altitude> -13
    const light=this.opening=check?access.toward(eye,this.sun):1
    const ridge=this.ridge=check?access.ridge(eye,this.sun,altitude):1
    back.multiply(sky).multiplyScalar(.68+.32*light)
    forward.multiply(sky).multiplyScalar((.12+.88*light)*(.47+.53*ridge))
    flare.multiply(sky).multiplyScalar((.042+.622*light)*(.12+.88*ridge))
    tint.multiply(sky).multiplyScalar(.65+.35*light)
    const dark=1-.39*cover
    tint.x+=(.134*blue+.030*hour)*dark+(.318-.046*warm)*fill*cover
    tint.y+=(.118*blue+.040*hour)*dark+(.38-.119*warm)*fill*cover
    tint.z+=(.181*blue+.074*hour)*dark+(.463-.168*warm)*fill*cover
    // Extinction per metre. A shallow damp layer strengthens at sunset
    // and in rain. A weaker air column remains above the ridge.
    this.loss.set(.000138+.00018*cover+.00024*rain+.00018*hour,
      .000693+.000784*dusk+.00113*rain+.00056*hour+.00034*cover,
      .00000026+.00000026*cover+.00000048*rain+.00000026*hour)
  }
}

const field=value=>uniform(value).setGroup(renderGroup)
export const LAYER=21

// Clip the virtual camera's ray at the water plane. The surface material
// already gets the return journey from that point to the real eye.
export function airOrigin(camera,water,out){
  const m=camera.matrixWorld.elements
  const eye=m[13]-RIVER_LEVEL-RIVER_SLOPE*m[12]
  if(camera!==water?.image.eye)return out.set(eye,0,0,0)
  const {x:zero,y:slope}=water.level.value
  return out.set(eye,Math.max(0,zero+slope*m[12]-m[13]),zero,slope)
}

export function valleyFog(stage,light){
  const origin=field(new Vector4()).onRenderUpdate(({camera},self)=>airOrigin(camera,stage.water,self.value))
  const tint=field(light.tint),back=field(light.back),forward=field(light.forward)
  const flare=field(light.flare),sun=field(light.sun),loss=field(light.loss)
  return Fn(()=>{
    const ray=positionWorld.sub(cameraPosition).toVar()
    const length=ray.length().max(.0001)
    const far=positionWorld.y.sub(positionWorld.x.mul(RIVER_SLOPE)).sub(RIVER_LEVEL)
    const surface=positionWorld.y.sub(positionWorld.x.mul(origin.w)).sub(origin.z).max(0)
    const clipped=origin.y.div(surface.add(origin.y).max(.0001))
    const near=mix(origin.x,far,clipped).max(0)
    const path=length.mul(clipped.oneMinus())
    // The line integral of (1+h/H)^-2 along a straight segment is exactly
    // length / ((1+h0/H)(1+h1/H)). No singularity for horizontal rays.
    const column=near.mul(1/LAYER).add(1).mul(far.max(0).mul(1/LAYER).add(1))
    const density=loss.x.add(loss.y.div(column)).add(loss.z.mul(path))
    // Molecular air removes blue first and returns it over distance. The
    // damp valley aerosol is almost neutral. Weight the three channels about
    // the same mean, and leave the near street to the shorter light shafts.
    const depth=density.mul(path).mul(smoothstep(24,196,path))
    const opacity=exp(depth.mul(vec3(-.87,-.99,-1.19))).oneMinus()
    const mu=dot(ray,sun).div(length).clamp(-1,1)
    const lobe=mu.max(0).pow2().pow2()
    const color=tint.add(back.mul(mu.pow2())).add(forward.mul(lobe))
      .add(flare.mul(lobe.pow2().pow2().pow2()))
    return vec4(mix(output.rgb,color,opacity),output.a)
  })()
}
