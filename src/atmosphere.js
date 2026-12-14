import * as T from 'three/webgpu'
import {Fn,Loop,uniform,texture,texture3DLevel,equirectDirection,equirectUV,vec2,vec3,vec4,
  float,uv,exp,dot,max,mix,smoothstep,pow,normalWorldGeometry} from 'three/tsl'
import {starMap,Celestial} from './night-sky.js'
import {compressed} from './assets.js'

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
  const [raw,vault]=await Promise.all([compressed('nuages.bin',false,'textures/'),starMap()])
  const [w,d,n,unit]=new Uint32Array(raw,0,4)
  const size=4*w*w*d
  if(raw.byteLength!==16+size+n**3)throw new Error('Invalid weather field')
  const cloud=field(new Uint8Array(raw,16,size),w,w,d,T.RGBAFormat,'Loire · cumulus')
  const noise=field(new Uint8Array(raw,16+size),n,n,n,T.RedFormat,'Loire · turbulence')
  return {cloud,noise,width:w*unit,height:d*unit,vault}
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
    const size=this.size=low?1536:stage.quality==='ultra'?4608:2880
    this.stripes=96
    const target=()=>{
      const t=new T.RenderTarget(size,size/4,{depthBuffer:false,stencilBuffer:false,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping})
      t.texture.name='Volume · hémisphère'
      return t
    }
    this.maps=[target(),target(),target()]
    stage.renderer.initRenderTarget(this.maps[1])
    this.stripe=uniform(new T.Vector2(0,1))
    this.eye=uniform(new T.Vector2())
    this.drift=uniform(new T.Vector2())
    this.phase=uniform(0)
    this.cover=uniform(1)
    this.quad=volumeQuad(volume,this.stripe,this.eye,this.drift,low?47:stage.quality==='ultra'?88:69)
    this.progress=-1
    this.focus=new T.Vector2(1e6,1e6)
    this.lighting=lighting
    this.older=texture(this.maps[0].texture)
    this.newer=texture(this.maps[1].texture)
    this.elapsed=uniform(0)
    this.celestial=new Celestial(volume.vault)
    this.celestial.update(stage.daylight)
    this.sky=this.scattering(volume.noise)
    stage.scene.backgroundNode=this.sky(normalWorldGeometry.normalize())
  }
  scattering(noise){
    const {rain,night}=this.lighting
    const {celestial}=this
    const {sun:sunDir,light}=celestial
    const dusk=light.y
    const {older,newer,phase,elapsed}=this
    return Fn(([d])=>{
      const elev=d.y.max(.00001)
      const sun=dot(d,sunDir).max(.000001)
      const projected=equirectUV(d)
      const st=vec2(projected.x,projected.y.oneMinus().mul(2).clamp(0,1))
      const columns=mix(older.sample(st),newer.sample(st),phase)
      const visibility=smoothstep(.032,.199,elev).mul(this.cover)
      const optical=columns.r.mul(visibility)
      const throughput=mix(columns.g,columns.b,dusk).mul(visibility)
      // Thin, high-altitude ice filaments shear faster than the lower layer.
      const wind=elapsed.mul(.00031)
      const zen=d.xz.div(elev.add(.081))
      const high=texture3DLevel(noise,vec3(zen.x.mul(.193).add(wind),zen.y.mul(.573).sub(wind),.716),0).r
      const cirrus=smoothstep(.568,.979,high).mul(visibility).mul(.155)
      const air=exp(elev.mul(-8.355))
      const base=mix(vec3(.028,.137,.508),vec3(.618,.728,.846),air)
      const forward=pow(sun,6).mul(.225).add(pow(sun,42).mul(.448))
      const blue=base.add(vec3(.85,.913,1).mul(forward))
      const sunset=mix(vec3(.049,.111,.319),vec3(.996,.446,.173),exp(elev.mul(-4.4)))
        .add(vec3(1,.338,.095).mul(pow(sun,5)).mul(1.32))
      const fair=mix(blue,sunset,dusk).add(vec3(1,.918,.871).mul(cirrus))
      const sunColor=mix(vec3(1,.943,.862),vec3(1,.455,.166),dusk)
      const edge=pow(sun,9).mul(1.21).add(.92)
      const bounced=mix(vec3(.273,.332,.419),vec3(.176,.148,.192),dusk)
      const lit=bounced.mul(optical).add(sunColor.mul(throughput).mul(edge).mul(1.542))
      const glare=pow(sun,133).mul(1.019).add(pow(sun,1209).mul(1.36))
      const disc=celestial.disc(d).mul(28)
      const direct=sunColor.mul(glare.add(disc)).mul(optical.oneMinus()).mul(light.x)
      const sunny=fair.mul(optical.oneMinus()).add(lit).add(direct)
      const shower=columns.a.mul(.55).add(throughput.mul(.21)).add(.18)
      const storm=mix(vec3(.324,.38,.454),vec3(.578,.674,.813).mul(shower),visibility)
        .mul(mix(vec3(1),vec3(.87,.64,.59),dusk))
      const dark=mix(vec3(.002,.006,.02),vec3(.035,.045,.080),air)
        .mul(optical.mul(.382).add(.732)).add(vec3(.01,.014,.025).mul(throughput))
      const sky=mix(mix(sunny,storm,rain),dark.mul(rain.mul(-.39).add(1)),night)
      return sky.add(celestial.radiance(d,optical,rain))
    })
  }
  update(){
    const {stage,maps,stripes,size,quad}=this
    const {renderer,time,camera}=stage
    this.celestial.update(stage.daylight)
    const eye=scratch.set(camera.position.x,camera.position.z)
    const reset=this.progress<0||eye.distanceToSquared(this.focus)>265**2
    const width=size/stripes
    const job=reset?maps[0]:maps[2]
    this.elapsed.value=time
    if(reset||this.progress===0){
      this.focus.copy(eye)
      this.eye.value.set(6481+eye.x-time*7.84,7503+eye.y+time*2.83)
      this.drift.value.set(-time*.0037,time*.00139)
    }
    if(reset){
      this.stripe.value.set(0,1)
      job.viewport.set(0,0,size,size/4)
    }else{
      this.stripe.value.set(this.progress/stripes,1/stripes)
      job.viewport.set(width*this.progress,0,width,size/4)
    }
    const prev=renderer.getRenderTarget(),clear=renderer.autoClear
    try{
      renderer.autoClear=false
      renderer.setRenderTarget(job)
      quad.render(renderer)
    }finally{
      renderer.setRenderTarget(prev);renderer.autoClear=clear
    }
    if(reset){
      this.progress=0;this.valid=false
      this.older.value=maps[0].texture;this.newer.value=maps[1].texture
      this.phase.value=0
    }else{
      if(++this.progress>=stripes){
        this.progress=0
        if(this.valid)maps.push(maps.shift())
        else [maps[1],maps[2]]=[maps[2],maps[1]]
        this.older.value=maps[0].texture;this.newer.value=maps[1].texture
        this.valid=true
      }
      this.phase.value=this.valid?this.progress/stripes:0
    }
  }
}
