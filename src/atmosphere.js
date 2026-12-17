import * as T from 'three/webgpu'
import {Fn,Loop,uniform,texture,texture3DLevel,equirectDirection,equirectUV,vec2,vec3,vec4,
  float,uv,exp,dot,max,mix,smoothstep,pow,normalWorldGeometry} from 'three/tsl'
import {cloudPaths,CloudLight} from './cloud-light.js'
import {starMap,Celestial} from './night-sky.js'
import {compressed} from './assets.js'
import {cloudQuad,physicalSky} from './sky-craft.js'

function field(data,w,h,d,format,name){
  const t=new T.Data3DTexture(data,w,h,d)
  t.name=name;t.format=format
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.wrapR=format===T.RedFormat?T.RepeatWrapping:T.ClampToEdgeWrapping
  t.magFilter=t.minFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}

export async function cloudField(){
  const [raw,vault,air,paths]=await Promise.all([
    compressed('nuages.bin',false,'textures/'),starMap(),compressed('diffusion.bin',false,'textures/'),cloudPaths()
  ])
  const [signature,a,b,c]=new Uint32Array(air,0,4)
  if(signature!==0x314d5441||air.byteLength!==16+8*a*b*c)throw Error('Invalid clear-sky radiance')
  const lut=field(new Uint16Array(air,16),a,b,c,T.RGBAFormat,'Loire · diffusion')
  lut.type=T.HalfFloatType
  lut.wrapS=lut.wrapT=T.ClampToEdgeWrapping
  const [w,d,n,unit]=new Uint32Array(raw,0,4)
  const size=4*w*w*d
  if(raw.byteLength!==16+size+n**3)throw new Error('Invalid weather field')
  const cloud=field(new Uint8Array(raw,16,size),w,w,d,T.RGBAFormat,'Loire · cumulus')
  const noise=field(new Uint8Array(raw,16+size),n,n,n,T.RedFormat,'Loire · turbulence')
  return {cloud,noise,width:w*unit,height:d*unit,vault,lut,paths}
}

// Raymarch the 3D water content and two solar transmittance fields into
// a distant hemisphere. The cache stores illumination and opacity, never
// final colour. Exposure, solar direction and the rain front change live.
function volumeQuad({cloud,noise,width,height},start,offset,drift,steps){
  const mat=new T.NodeMaterial()
  mat.name='Nuages · integration'
  mat.depthWrite=false;mat.depthTest=false;mat.toneMapped=false
  mat.blending=T.NoBlending
  mat.fragmentNode=Fn(()=>{
    const at=uv()
    const u=at.x.mul(start.y).add(start.x)
    const dir=equirectDirection(vec2(u,at.y.mul(-.5).add(1))).toVar()
    // Curvature limits the ray length at a grazing angle over the floodplain.
    const slope=dir.xz.div(dir.y.pow2().add(.0035).sqrt())
    const level=height/steps
    const ds=dir.y.max(.118).reciprocal().mul(level/48)
    const jitter=texture3DLevel(noise,vec3(u.mul(57),at.y.mul(19),.527),0).r.mul(.63).add(.18)
    const pt=offset.add(slope.mul(jitter.mul(level).add(1240))).toVar()
    const step=slope.mul(level)
    const h=jitter.div(steps).toVar()
    const clear=float(1).toVar(),light=vec2(0).toVar(),squall=float(1).toVar()
    Loop(steps,()=>{
      const eddy=texture3DLevel(noise,vec3(pt.div(1480).add(drift),h.mul(1.34)),0).r.sub(.5)
      const wave=texture3DLevel(noise,vec3(pt.yx.div(653).sub(drift),h.mul(3.2)),0).r.sub(.5)
      const shift=vec3(eddy.mul(.0093),wave.mul(.0078),wave.mul(.056).sub(eddy.mul(.062)))
      const sample=texture3DLevel(cloud,vec3(pt.div(width),h).add(shift),0)
      const content=sample.r.mul(eddy.mul(1.542).add(.9)).add(eddy.mul(.21).min(0)).max(0)
      const loss=exp(content.mul(ds).mul(-.846)).oneMinus().mul(clear)
      light.addAssign(sample.gb.mul(loss))
      clear.subAssign(loss)
      squall.mulAssign(exp(sample.a.add(eddy.mul(.125)).sub(.095).max(0).mul(ds).mul(-.119)))
      h.addAssign(1/steps);pt.addAssign(step)
    })
    return vec4(clear.oneMinus(),light,squall)
  })()
  return new T.QuadMesh(mat)
}

const scratch=new T.Vector2()
export class Atmosphere {
  constructor(stage,volume,lighting){
    this.stage=stage
    const low=stage.quality==='performance'
    const gpu=stage.backend==='WebGPU'
    const size=this.size=low?1536:stage.quality==='ultra'?4608:gpu?3456:2880
    this.stripes=96
    const target=()=>{
      const t=new T.RenderTarget(size,size/4,{depthBuffer:false,stencilBuffer:false,count:gpu?2:1,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping})
      t.texture.name='Volume · hémisphère'
      if(gpu){
        t.beam=stage.sunVector.clone()
        t.texture.type=T.HalfFloatType
        t.textures[1].name='Volume · lumière et glace'
      }
      return t
    }
    this.maps=[target(),target(),target()]
    stage.renderer.initRenderTarget(this.maps[1])
    this.stripe=uniform(new T.Vector2(0,1))
    this.eye=uniform(new T.Vector2())
    this.drift=uniform(new T.Vector2())
    this.phase=uniform(0)
    this.cover=uniform(1)
    if(gpu){
      this.beam=uniform(stage.sunVector.clone())
      this.baseHeight=uniform(1240)
      this.lastSun=stage.sunVector.clone()
      this.lastEye=stage.camera.position.clone()
      this.lastCover=stage.overcast
      this.lastRain=stage.rain
      this.detail=this.maps.slice(0,2).map(t=>texture(t.textures[1]))
      this.quad=cloudQuad(this,volume,low?84:stage.quality==='ultra'?184:136)
    }else{
      this.quad=volumeQuad(volume,this.stripe,this.eye,this.drift,low?47:stage.quality==='ultra'?88:69)
    }
    this.progress=-1
    this.stale=0
    this.focus=new T.Vector2(1e6,1e6)
    this.lighting=lighting
    this.older=texture(this.maps[0].texture)
    this.newer=texture(this.maps[1].texture)
    this.elapsed=uniform(0)
    this.clouds=new CloudLight(stage,volume.paths)
    this.celestial=new Celestial(volume.vault)
    this.celestial.update(stage.daylight)
    this.sky=this.scattering(volume.noise,volume.lut)
    if(gpu)this.capture=this.scattering(volume.noise,volume.lut,true)
    stage.scene.backgroundNode=this.sky(normalWorldGeometry.normalize())
  }
  scattering(noise,lut,capture=false){
    const {width:w,height:h,depth:n}=lut.image
    const {overcast:rain,night}=this.lighting
    const {celestial}=this
    const {sun:sunDir,light,air:airlight}=celestial
    const dusk=light.y
    const {older,newer,phase,elapsed}=this
    return Fn(([d])=>{
      const elev=d.y.max(.00001)
      const projected=equirectUV(d)
      const st=vec2(projected.x,projected.y.oneMinus().mul(2).clamp(0,1))
      const read=t=>capture?t.sample(st).level(0):t.sample(st)
      const columns=mix(read(older),read(newer),phase)
      const visibility=smoothstep(.032,.199,elev).mul(this.cover)
      const optical=columns.r.mul(visibility)
      const throughput=mix(columns.g,columns.b,dusk.mul(night.oneMinus())).mul(visibility)
      // Inverse of the angular parameterisation in scripts/scattering.py.
      // Angle about the local vertical is irrelevant straight overhead.
      const distance=d.xz.length().mul(sunDir.xz.length()).max(.00001)
      const bearing=dot(d.xz,sunDir.xz).div(distance).clamp(-1,1)
      const coords=vec3(bearing.oneMinus().mul(.5).sqrt(),elev.sqrt(),airlight.x)
      const at=coords.mul(vec3(w-1,h-1,n-1)).add(.5).div(vec3(w,h,n))
      const spectrum=texture3DLevel(lut,at,0)
      const white=mix(vec3(9.37,10.05,13.8),vec3(16.74,9.83,11.44),dusk)
      // Keep the horizon joined to valley airlight, deepen the upper sky.
      const zenith=mix(vec3(.507,.878,1.049),vec3(.99,.901,.885),dusk)
      const dome=mix(vec3(1),zenith,smoothstep(.011,.248,elev))
      const radiance=spectrum.rgb.mul(white).mul(dome).mul(light.z.mul(.37).add(1)).mul(airlight.z)
      const sunColor=mix(vec3(1,.882,.719),vec3(1,.493,.214),dusk)
        .mul(mix(vec3(1),vec3(1,.54,.371),light.z))
      const haze=exp(elev.mul(-8.355))
      const dark=mix(vec3(.002,.006,.02),vec3(.035,.045,.080),haze)
        .mul(optical.mul(.382).add(.732)).add(vec3(.01,.014,.025).mul(throughput))
      const afterglow=mix(vec3(.009,.031,.087),vec3(.134,.118,.181),haze)
        .mul(light.w).mul(optical.mul(.38).oneMinus())
      const twilight=afterglow.add(dark.mul(night)).mul(rain.mul(-.39).add(1))
      if(this.detail)return physicalSky(this,d,read,columns,visibility,radiance,sunColor,twilight,capture)

      // Single-target WebGL2 sky.
      const stars=celestial.radiance(d,optical,rain)
      const sun=dot(d,sunDir).max(.000001)
      const wind=elapsed.mul(.00031)
      const zen=d.xz.div(elev.add(.081))
      const high=texture3DLevel(noise,vec3(zen.x.mul(.193).add(wind),zen.y.mul(.573).sub(wind),.716),0).r
      const cirrus=smoothstep(.568,.979,high).mul(visibility).mul(.155)
      const edge=pow(sun,9).mul(1.21).add(.92)
      const bounced=mix(vec3(.162,.272,.423),vec3(.233,.184,.259),dusk)
      const cloudBeam=smoothstep(-.044,.089,sunDir.y)
      const lit=bounced.mul(optical).mul(airlight.y).add(sunColor.mul(throughput).mul(edge).mul(1.723).mul(cloudBeam))
      const glare=pow(sun,128).mul(.489).add(pow(sun,1209).mul(1.36))
      const disc=celestial.disc(d).mul(28)
      const direct=sunColor.mul(glare.add(disc)).mul(light.x)
      const fair=radiance.add(sunColor.mul(cirrus).mul(smoothstep(-.078,.124,sunDir.y)))
      const sunny=fair.add(direct).mul(optical.oneMinus()).add(lit)
      const shower=columns.a.mul(.55).add(throughput.mul(.21)).add(.18)
      const storm=mix(vec3(.324,.38,.454),vec3(.578,.674,.813).mul(shower),visibility)
        .mul(mix(vec3(1),vec3(.87,.64,.59),dusk)).mul(airlight.y)
      return mix(sunny,storm,rain).add(twilight).add(stars)
    })
  }
  renderClouds(job){
    const {renderer}=this.stage
    const prev=renderer.getRenderTarget(),clear=renderer.autoClear
    try{
      renderer.autoClear=false
      renderer.setRenderTarget(job)
      this.quad.render(renderer)
    }finally{
      renderer.setRenderTarget(prev);renderer.autoClear=clear
    }
  }
  update(){
    const {stage,maps,stripes,size}=this
    const {time,camera,skyIBL}=stage
    const dt=time-this.elapsed.value
    this.celestial.update(stage.daylight)
    const eye=scratch.set(camera.position.x,camera.position.z)
    // Freeze the ray direction for all 96 stripes. A lighting or weather cut
    // invalidates both endpoints immediately; during live driving, a pure
    // spatial teleport keeps streaming the current sky and catches up on the
    // next stripe cycle instead of raymarching all 96 stripes in one frame.
    let moved=eye.distanceToSquared(this.focus)>265**2
    let skyReset=this.progress<0
    if(this.beam){
      // Compare successive frames for cuts, not the accumulated change
      // during a smooth preset transition. Refresh once when it settles.
      const turn=this.lastSun.distanceToSquared(stage.sunVector)
      const settled=turn===0&&maps[0].beam.distanceToSquared(stage.sunVector)>.035**2
      moved||=this.lastEye.distanceToSquared(camera.position)>32**2
      skyReset||=turn>.064**2||settled||
        Math.abs(stage.overcast-this.lastCover)>.24||Math.abs(stage.rain-this.lastRain)>.24
      this.lastEye.copy(camera.position)
      this.lastSun.copy(stage.sunVector)
      this.lastCover=stage.overcast;this.lastRain=stage.rain
    }
    const live=!!this.beam&&stage.streaming&&dt>0
    if(live&&moved&&!skyReset)this.stale=3
    const reset=skyReset||(!live&&(moved||this.stale>0))
    if(this.beam&&!reset&&dt===0){
      // Repeated still frames must not advance the interpolation between
      // two earlier wind positions, even if a stripe was in progress.
      this.clouds.update(stage,this.flowTime,this.cover.value)
      skyIBL?.update(0)
      return
    }
    const width=size/stripes
    const job=reset?maps[0]:maps[2]
    this.elapsed.value=time
    if(reset||this.progress===0){
      this.focus.copy(eye)
      if(reset)this.stale=0
      else if(this.stale>0)this.stale--
      if(this.beam){
        job.beam.copy(stage.sunVector)
        this.beam.value.copy(job.beam)
        this.baseHeight.value=1240+45-camera.position.y
      }
      job.flowTime=time
      this.eye.value.copy(this.clouds.origin).add(eye).addScaledVector(this.clouds.wind,time)
      this.drift.value.set(-time*.0037,time*.00139)
    }
    if(reset){
      this.stripe.value.set(0,1)
      job.viewport.set(0,0,size,size/4)
    }else{
      this.stripe.value.set(this.progress/stripes,1/stripes)
      job.viewport.set(width*this.progress,0,width,size/4)
    }
    // Cuts require the full new hemisphere before any receiver can use it.
    // In flight the stripe belongs to the NEXT pair. Do not serialize
    // the probe behind the independent volume march on the graphics queue.
    if(reset||!skyIBL)this.renderClouds(job)
    if(reset){
      this.progress=0;this.valid=false
      this.revision=(this.revision??0)+1
      this.phase.value=0
    }else{
      if(++this.progress>=stripes){
        this.progress=0
        if(this.valid)maps.push(maps.shift())
        else [maps[1],maps[2]]=[maps[2],maps[1]]
        this.valid=true
      }
      this.phase.value=this.valid?this.progress/stripes:0
    }
    if(this.progress===0){
      this.older.value=maps[0].texture;this.newer.value=maps[1].texture
      if(this.detail){
        this.detail[0].value=maps[0].textures[1]
        this.detail[1].value=maps[1].textures[1]
      }
    }
    const a=maps[0].flowTime,b=maps[1].flowTime??a
    this.flowTime=a+(b-a)*this.phase.value
    this.clouds.update(stage,this.flowTime,this.cover.value)
    skyIBL?.update(dt)
    // At a rotation the last stripe belongs to maps[1] at exactly zero
    // weight. It completes before the next interpolation step or sky draw.
    if(!reset&&skyIBL)this.renderClouds(job)
  }
}
