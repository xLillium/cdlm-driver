import * as T from 'three/webgpu'
import {Fn,varying,uniform,vec2,vec3,vec4,dot,cross,attribute,cameraPosition,
  uv,positionGeometry,mix,smoothstep,abs} from 'three/tsl'
import {random} from './math.js'
import {STREET_LAYER} from './survey.js'

const capacity=28672

function rainGeometry(){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
  const data=new Uint16Array(capacity*4),rnd=random(3713037)
  for(let i=0;i<data.length;i++)data[i]=Math.floor(rnd()*65536)
  g.setAttribute('drop',new T.InstancedBufferAttribute(data,4,true))
  g.instanceCount=capacity
  return g
}

// The railway and the Loire crossing have separate levels. Test a drop
// against the four surveyed edges, not just the camera's current road.
export function catchment({ring,ceiling}){
  const planes=[]
  for(let i=0;i<4;i++){
    const [x,z]=ring[i],[u,v]=ring[(i+1)%4]
    const normal=new T.Vector3(v-z,0,x-u).normalize()
    normal.y=-(normal.x*x+normal.z*z)
    planes.push(normal)
  }
  return {planes,ceiling}
}

function showerMaterial(shower){
  const {stage,fall,drift,velocity,wind,fade,edges,level}=shower
  const {night,rain,dusk}=stage.optics
  const wet=stage.wetStreet
  // Keep the road mask intact in the HDR target. Colour uses ordinary
  // coverage blending. A drop in front of paving never erases a puddle.
  const mat=new T.MeshBasicNodeMaterial({name:'Loire · averse',transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const seed=attribute('drop','vec4')
  const box=vec3(54,26,54)
  const speed=seed.w.mul(113).floor().add(134).mul(26/512)
  // Wrapping relative to the camera keeps the density constant. The
  // trajectories stay fixed to Lambert coordinates as the camera moves.
  const local=Fn(()=>{
    const offset=vec3(drift.x,fall.mul(speed).negate(),drift.y)
    return seed.xyz.add(offset.sub(cameraPosition).div(box)).add(.5).fract().sub(.5).mul(box)
  })().toVar()
  const centre=local.add(cameraPosition)
  const distance=dot(local,local).max(.001).sqrt()
  const perDrop=seed.y.mul(431).fract()
  const slant=perDrop.mul(.29).add(.86)
  const travel=vec3(wind.x.mul(slant),speed.negate(),wind.y.mul(slant)).sub(velocity)
  const exposure=seed.w.mul(.009).add(.008)
  const axis=cross(local,travel)
  const right=axis.div(dot(axis,axis).max(.001).sqrt())
  mat.positionNode=Fn(()=>{
    const width=distance.mul(.00125).add(.006).mul(perDrop.mul(.73).add(.66))
    return centre.add(travel.mul(exposure).mul(positionGeometry.y))
      .add(right.mul(positionGeometry.x.mul(width)))
  })()
  const shade=varying(Fn(()=>{
    const air=mix(vec3(.48,.603,.725),vec3(.039,.063,.096),night)
      .add(vec3(.181,.032,-.057).mul(dusk))
    const y=vec3(centre.x,1,centre.z)
    let side=centre.y.sub(level)
    for(const edge of edges)side=side.max(dot(edge,y))
    const inside=smoothstep(-.12,.16,side)
    const near=smoothstep(.86,2.4,distance)
    const far=smoothstep(14,26,distance).oneMinus().mul(smoothstep(10,12.95,abs(local.y)).oneMinus())
    // Sample the same sparse irradiance as the street and RIVE. The
    // headlamp term narrows close to the car and fades before the far box.
    const energy=stage.lamps.at(centre).w.min(3)
    const toLamp=wet.lamps.xyz.sub(centre)
    const ahead=dot(toLamp,wet.back)
    const along=ahead.max(0)
    const lateral=abs(dot(toLamp,wet.side)).sub(wet.lamps.w)
    const high=toLamp.y.sub(along.mul(.019))
    const cone=smoothstep(0,.64,ahead).mul(smoothstep(5,22,ahead).oneMinus())
      .mul(smoothstep(.16,along.mul(.248).add(.51),abs(lateral)).oneMinus())
      .mul(smoothstep(.07,along.mul(.124).add(.205),abs(high)).oneMinus())
    const tint=air.add(vec3(.74,.414,.198).mul(energy))
      .add(stage.passing.scattering(centre))
      .add(vec3(1,.795,.537).mul(cone.mul(wet.gain.x).mul(1.63)))
    const alpha=inside.mul(near).mul(far).mul(rain).mul(fade)
      .mul(perDrop.mul(.138).add(.099)).mul(seed.w.mul(.48).add(.67))
    return vec4(tint,alpha)
  })())
  mat.fragmentNode=Fn(()=>{
    const x=uv().x.sub(.5).mul(2),y=uv().y
    const thread=x.mul(x).oneMinus().max(0)
    const ends=smoothstep(0,.4,y).mul(smoothstep(.73,1,y).oneMinus())
    return vec4(shade.rgb,shade.a.mul(thread).mul(ends))
  })()
  return mat
}

export class Shower {
  fall=uniform(0)
  drift=uniform(new T.Vector2())
  wind=uniform(new T.Vector2(2.46,-.97))
  velocity=uniform(new T.Vector3())
  previous=new T.Vector3()
  cameraStep=new T.Vector3()
  fade=uniform(1)
  level=uniform(-3000)
  edges=Array.from({length:4},()=>uniform(new T.Vector3()))
  constructor(stage,net){
    this.stage=stage
    this.roofs=[...new Set([...net.ceilings.buckets.values()].flat())].map(catchment)
    const mesh=this.mesh=new T.Mesh(rainGeometry(),showerMaterial(this))
    mesh.name='Averse · Langeais'
    mesh.frustumCulled=false
    mesh.matrixAutoUpdate=false
    mesh.renderOrder=4
    mesh.visible=false
    mesh.layers.set(STREET_LAYER)
    stage.scene.add(mesh)
  }
  update(dt){
    const {mesh,stage,velocity,previous,cameraStep}=this
    const eye=stage.camera.position
    cameraStep.subVectors(eye,previous)
    if(dt<=0||cameraStep.lengthSq()>(82*dt)**2)velocity.value.setScalar(0)
    else velocity.value.lerp(cameraStep.multiplyScalar(1/dt),1-Math.exp(-23*dt))
    previous.copy(eye)
    const t=stage.time
    const vx=2.58+Math.sin(t*.81)*.44+Math.sin(t*1.63)*.14
    const vz=-.92+Math.cos(t*1.16)*.28
    this.wind.value.set(vx,vz)
    this.shelter=0
    if(stage.rain<.012){
      mesh.visible=false
      return
    }
    this.drift.value.set((t*2.58-.44/.81*Math.cos(t*.81)-.14/1.63*Math.cos(t*1.63))%54,
      (-t*.92+.28/1.16*Math.sin(t*1.16))%54)
    this.fall.value=t%512
    mesh.visible=true
    const low=stage.quality==='performance',high=stage.quality==='ultra'
    mesh.geometry.instanceCount=low?7184:high?capacity:18432
    this.fade.value=(low?1.55:high?.86:1)*Math.min(1,(stage.rain-.012)*7)
    // Use the nearest portal. The approach remains exposed to rain.
    let roof=null,best=27
    for(const r of this.roofs){
      let side=-Infinity
      for(const p of r.planes)side=Math.max(side,p.x*eye.x+p.z*eye.z+p.y)
      if(side<best){best=side;roof=r}
    }
    this.level.value=roof?.ceiling??-3000
    if(roof&&eye.y<roof.ceiling)this.shelter=Math.min(1,Math.max(0,.82-best*.37))
    if(roof)for(let i=0;i<4;i++)this.edges[i].value.copy(roof.planes[i])
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
