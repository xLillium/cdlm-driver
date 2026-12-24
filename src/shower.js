import * as T from 'three/webgpu'
import {Fn,varying,uniform,vec2,vec3,vec4,dot,cross,attribute,cameraPosition,cameraWorldMatrix,instanceIndex,
  uv,positionGeometry,mix,smoothstep,abs} from 'three/tsl'
import {clamp,random} from './math.js'
import {STREET_LAYER} from './survey.js'
import {RainImpacts} from './vfx-craft.js'

const capacity=28672,beamSlices=32,beamStep=.29

// Midpoints on a symmetric smoothstep integrate to half the slice count
// per lamp. Bound the total even when both beams project onto one pixel.
export function beamSliceWeight(night,dusk){
  const darkness=clamp(night+(1-night)*.38*dusk,0,1)
  return (.006+.174*darkness)/beamSlices
}

// Keep the centre far enough inside the cell for the whole wave train.
// The two grids use different periods and impact times. Their normals
// overlap freely, without requiring a nine-cell neighbour search.
function dropTrain(xz,time,footprint,eye,frequency,rate){
  const p=xz.mul(frequency)
  const cell=p.floor()
  const h=vec3(cell.xyx).mul(vec3(.1031,.103,.0973)).fract().toVar()
  h.addAssign(dot(h,h.yzx.add(33.33)))
  const seed=h.xxy.add(h.yzz).mul(h.zyx).fract().toVar()
  const phase=time.mul(rate).add(seed.z).fract().toVar()
  const d=p.fract().sub(.5).sub(seed.xy.sub(.5).mul(.39)).div(frequency)
  const r=dot(d,d).max(.000001).sqrt().toVar()
  const width=footprint.mul(.42).add(.00155)
  const radius=phase.mul(.245/frequency).mul(seed.y.mul(.18).add(.87)).add(.003)
  const band=r.sub(radius).div(width)
  const pulse=x=>smoothstep(0,1.22,abs(x)).oneMinus()
  const fade=smoothstep(.34,1,phase).oneMinus().mul(smoothstep(.006,.021,footprint).oneMinus())
    .mul(seed.x.mul(.61).add(.59))
  const slope=pulse(band).sub(pulse(band.add(1.42)).mul(.72))
    .add(pulse(band.add(2.94)).mul(.34)).mul(fade).mul(smoothstep(.001,.007,r))
  const normal=d.div(r).mul(slope)
  if(!eye)return {normal}
  // Project a short ballistic splash onto the receiving plane, toward
  // the eye's far side. Split the rising circular rim into little jets.
  const age=phase.mul(6.6).clamp()
  const rise=age.mul(age.oneMinus()).mul(.037)
  const q=d.add(eye.xz.mul(rise.div(eye.y.max(.24))))
  const length=dot(q,q).max(.000001).sqrt()
  const axis=q.div(length)
  const lobes=axis.x.mul(axis.y).mul(2),petals=lobes.mul(lobes)
  const crown=pulse(length.sub(age.mul(.008).add(.002)).div(width))
    .mul(petals.mul(.8).add(.2)).mul(age.oneMinus()).mul(fade)
  return {normal,crown}
}

export function impacts(xz,time,footprint,eye){
  const a=dropTrain(xz,time,footprint,eye,5.13,1.32)
  const b=dropTrain(xz.add(vec2(7.23,-3.19)),time,footprint,null,8.34,1.85)
  return {normal:a.normal.add(b.normal.mul(.72)),crown:a.crown}
}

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
  const {stage,fall,drift,velocity,wind,fade}=shower
  const {night,rain,dusk}=stage.optics
  const wet=stage.wetStreet
  const gpu=stage.backend==='WebGPU'
  // Keep the road mask intact. Premultiply on WebGPU so the beam can
  // add light with zero extinction in the same draw as ordinary rain.
  const mat=new T.MeshBasicNodeMaterial({name:'Loire · averse',transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false,
    blending:T.CustomBlending,blendSrc:gpu?T.OneFactor:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const seed=attribute('drop','vec4')
  const sheet=gpu?seed.x.mul(139).fract().lessThan(.29):null
  const box=gpu?sheet.select(vec3(78,26,78),vec3(47,26,47)):vec3(54,26,54)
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
  const exposure=gpu?seed.w.mul(.014).add(.012).mul(sheet.select(1.53,1)):seed.w.mul(.009).add(.008)
  const axis=cross(local,travel)
  const right=axis.div(dot(axis,axis).max(.001).sqrt())
  // Reserve the first 32 pairs in the same transparent batch for a
  // stratified integral of forward scatter along the two dipped beams.
  const haze=gpu?instanceIndex.lessThan(2*beamSlices):null
  const alongBeam=instanceIndex.toFloat().mul(.5).floor().add(.5).mul(beamStep)
  const socket=instanceIndex.mod(2).equal(0).select(wet.lamps.w,wet.lamps.w.negate())
  const beamCentre=wet.lamps.xyz.add(wet.side.mul(socket)).sub(wet.back.mul(alongBeam))
    .sub(vec3(0,alongBeam.mul(.024),0))
  mat.positionNode=Fn(()=>{
    let width=distance.mul(.00125).add(.006).mul(perDrop.mul(.73).add(.66))
    if(gpu)width=width.mul(sheet.select(.83,.56))
    const drop=centre.add(travel.mul(exposure).mul(positionGeometry.y))
      .add(right.mul(positionGeometry.x.mul(width)))
    if(!gpu)return drop
    const spread=vec2(.55,.29).mul(alongBeam).add(.43)
    const disc=cameraWorldMatrix.mul(vec4(positionGeometry.xy.mul(spread),0,0)).xyz
    return haze.select(beamCentre.add(disc),drop)
  })()
  const shade=varying(Fn(()=>{
    const air=mix(vec3(.48,.603,.725),vec3(.039,.063,.096),night)
      .add(vec3(.181,.032,-.057).mul(dusk))
    const inside=smoothstep(-.12,.16,shower.clearance(centre))
    const near=gpu?smoothstep(1.75,3.8,distance):smoothstep(.86,2.4,distance)
    const range=gpu?sheet.select(smoothstep(23,38,distance),smoothstep(14,23,distance)):smoothstep(14,26,distance)
    const far=range.oneMinus().mul(smoothstep(10,12.95,abs(local.y)).oneMinus())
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
    let alpha=inside.mul(near).mul(far).mul(rain).mul(fade)
      .mul(perDrop.mul(.138).add(.099)).mul(seed.w.mul(.48).add(.67))
    if(gpu){
      const gust=dot(centre.xz.sub(drift),vec2(.31,.17)).sin().mul(.23).add(1)
      const scatter=cone.mul(wet.gain.x).add(energy.mul(.22)).min(1)
      alpha=alpha.mul(sheet.select(.86,1.31)).mul(gust).mul(scatter.mul(.42).add(1))
      const mist=rain.mul(wet.gain.x.div(.56).clamp()).mul(smoothstep(.1,.45,shower.clearance(beamCentre)))
        .mul(smoothstep(0,beamSlices*beamStep,alongBeam).oneMinus()).mul(shower.beamWeight)
      return haze.select(vec4(.20,.176,.142,mist),vec4(tint.min(1.42),alpha))
    }
    return vec4(tint,alpha)
  })())
  mat.fragmentNode=Fn(()=>{
    const x=uv().x.sub(.5).mul(2),y=uv().y
    const thread=x.mul(x).oneMinus().max(0)
    const ends=smoothstep(0,.4,y).mul(smoothstep(.73,1,y).oneMinus())
    const streak=thread.mul(ends)
    if(!gpu)return vec4(shade.rgb,shade.a.mul(streak))
    const q=uv().sub(.5).mul(2)
    const glow=dot(q,q).oneMinus().max(0).pow(3)
    const beam=varying(haze.select(1,0)).greaterThan(.5)
    const coverage=shade.a.mul(beam.select(glow,streak))
    return vec4(shade.rgb.mul(coverage),beam.select(0,coverage))
  })()
  return mat
}

export class Shower {
  fall=uniform(0)
  beamWeight=uniform(0)
  drift=uniform(new T.Vector2())
  wind=uniform(new T.Vector2(2.46,-.97))
  velocity=uniform(new T.Vector3())
  previous=new T.Vector3()
  cameraStep=new T.Vector3()
  fade=uniform(1)
  level=uniform(-3000)
  edges=Array.from({length:4},()=>uniform(new T.Vector3()))
  portalVersion=0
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
    if(stage.backend==='WebGPU')this.impacts=new RainImpacts(this,net)
  }
  clearance(p){
    const y=vec3(p.x,1,p.z)
    let side=p.y.sub(this.level)
    for(const edge of this.edges)side=side.max(dot(edge,y))
    return side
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
    mesh.visible=stage.rain>=.012
    this.beamWeight.value=beamSliceWeight(stage.hour,stage.dusk)
    this.impacts?.update(mesh.visible)
    if(!mesh.visible&&(stage.backend!=='WebGPU'||stage.wetness<=.0005))return
    const period=stage.backend==='WebGPU'?47*78:54
    this.drift.value.set((t*2.58-.44/.81*Math.cos(t*.81)-.14/1.63*Math.cos(t*1.63))%period,
      (-t*.92+.28/1.16*Math.sin(t*1.16))%period)
    this.fall.value=t%512
    const low=stage.quality==='performance',high=stage.quality==='ultra'
    mesh.geometry.instanceCount=low?7184:high?capacity:18432
    this.fade.value=(low?1.55:high?.86:1)*Math.min(1,Math.max(0,(stage.rain-.012)*7))
    // Use the nearest portal. The approach remains exposed to rain.
    let roof=null,best=stage.backend==='WebGPU'?39:27
    for(const r of this.roofs){
      let side=-Infinity
      for(const p of r.planes)side=Math.max(side,p.x*eye.x+p.z*eye.z+p.y)
      if(side<best){best=side;roof=r}
    }
    // The roof records are immutable. Its identity covers all five
    // clearance uniforms, even for adjacent portals at the same height.
    if(this.portal!==roof){
      this.portal=roof
      this.portalVersion++
    }
    this.level.value=roof?.ceiling??-3000
    if(mesh.visible&&roof&&eye.y<roof.ceiling)this.shelter=Math.min(1,Math.max(0,.82-best*.37))
    if(roof)for(let i=0;i<4;i++)this.edges[i].value.copy(roof.planes[i])
  }
  dispose(){
    this.impacts?.dispose()
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
