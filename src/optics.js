import * as T from 'three/webgpu'
import {renderOutput,If,pass,uniform,renderGroup,vec2,vec3,vec4,dot,mix,smoothstep,uv,screenSize,float,Fn,exp,abs,logarithmicDepthToViewZ,perspectiveDepthToViewZ,reference,clamp} from 'three/tsl'
import {solarContact} from './sun-contact.js'
import {volumetricLight} from './volumetric-light.js'
import {NightAir} from './night-air.js'
import {WetDepth} from './wet-depth.js'
import {ScreenBounce} from './screen-bounce.js'
import {transportBuffers,bounceAt} from './transport.js'
import {ContactNormal} from './contact-light.js'
import {SceneViewport} from './scene-viewport.js'
import {PhotoLens} from './photo-lens.js'
import {Atmosphere} from './atmosphere.js'
import {ao} from 'three/addons/tsl/display/GTAONode.js'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
import {applyPhotoreal} from './photoreal-registry.js'

// Scene lighting and lens effects stay linear through the stills capture.
// Both paths tone map once. WebGPU then sharpens and dithers display RGB.
export class Optics {
  constructor(stage,volume,sun){
    this.stage=stage
    const light=value=>uniform(value).setGroup(renderGroup)
    this.overcast=light(0);this.rain=light(0);this.wetness=light(0);this.dusk=light(0);this.night=light(0)
    this.sunDir=light(sun.clone())
    this.shade=light(stage.colour.shade)
    this.key=light(stage.colour.key)
    this.look=light(new T.Vector2())
    this.atmosphere=new Atmosphere(stage,volume,this)
    this.noise=volume.noise
    stage.scene.backgroundIntensity=1
    this.renderPipeline=null
    this.lens=new PhotoLens()
    this.fx=true
    this.sceneScale=1
  }
  async prepare(){
    // Load the WebGPU camera kernels together, outside the WebGL bundle.
    const [craft,glass,motion,rain,mist,transport]=await Promise.all([
      this.stage.transport.show?null:import('./camera-craft.js'),
      import('./bokeh-craft.js'),
      this.stage.transport.show?null:import('./motion-craft.js'),
      this.stage.transport.show?null:import('./rain-glass.js'),import('./valley-mist.js'),
      import('./gi-craft.js')
    ])
    this.CameraCraft=craft?.CameraCraft
    this.StreetGI=transport.StreetGI
    this.RainGlass=rain?.RainGlass
    this.ValleyMist=mist.ValleyMist
    if(motion)this.shutter=new motion.MotionCraft()
    this.lens.bokeh=glass.bokeh
    if(this.stage.transport.wetView){
      const {WetInspector}=await import('./debug.js')
      this.inspector=new WetInspector(this.stage.transport.wetView)
    }
  }
  setup(){
    const {stage,shade,key,look}=this
    const {renderer,scene,camera}=stage
    this.kernels=[]
    const image=this.image=pass(scene,camera)
    const view=this.viewport=new SceneViewport(image,!!this.CameraCraft)
    const color=view.samples(image.getTextureNode('output'))
    const depth=view.samples(image.getTextureNode('depth'))
    this.shutter?.tagSurfaces(stage,image)
    const {surface:attributes,bounce,motion,direct}=transportBuffers(stage,image,view)
    const screenBounce=stage.transport.gi?new ScreenBounce(stage,color,depth,attributes,motion):null
    stage.mist.connect(image,view)
    if(stage.backend==='WebGPU')stage.wetStreet.hierarchy=new WetDepth(stage,image,view)
    const gi=stage.backend==='WebGPU'&&bounce&&!screenBounce&&!stage.transport.none&&!stage.transport.show?
      new this.StreetGI(stage,image,view):null
    if(gi)this.kernels.push(...gi.kernels)
    const coverage=gi?gi.coverage(bounce):bounce
    if(!gi){
      const gtao=this.gtao=ao(depth,new ContactNormal(depth,camera,renderer.reversedDepthBuffer,view,attributes),camera)
      gtao.resolutionScale=this.ambientScale()
      gtao.radius.value=1.48
      gtao.thickness.value=1.35
      gtao.scale.value=1.16
      gtao.samples.value=15
    }
    const {CameraCraft}=this
    const glow=this.glow=CameraCraft?null:bloom(color,.25,.28,1.10)
    glow?.setResolutionScale(.34)
    const pipeline=this.renderPipeline=new T.RenderPipeline(renderer)
    const near=reference('near','float',camera),far=reference('far','float',camera)
    const toViewZ=renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
    const depthAt=q=>toViewZ(depth.sample(q).level(0).r,near,far).negate()
    const sunlight=stage.backend==='WebGPU'&&stage.splits?volumetricLight(stage,this.noise,depthAt):null
    const basin=this.basin=this.ValleyMist?new this.ValleyMist(stage,depthAt):null
    if(stage.backend==='WebGPU')this.nightAir=new NightAir(stage,depthAt)
    // Pinhole ray math uses the unshifted principal point. Raster lookups
    // (including the SSR march) convert back to the jittered viewport.
    // The volume and night passes already use the full camera inverse.
    const offset=view.jitter?.xy
    const projected=node=>offset&&node?{sample:q=>node.sample(q.sub(offset))}:node
    const radiance=projected(color),sun=projected(direct),mask=projected(coverage)
    const distance=offset?q=>depthAt(q.sub(offset)):depthAt
    const sceneLight=Fn(()=>{
      const at=offset?uv().sub(view.jitter.zw).toVar():uv()
      const ray=offset?at.add(offset).toVar():at
      const worldZ=q=>toViewZ(depth.sample(q).r,near,far)
      const z=worldZ(at).negate().toVar()
      const surfaceZ=offset?view.lightingDepth(at,z,depthAt):z
      const visibility=gi?null:this.visibility(at,z,worldZ)
      const irradiance=bounce?bounceAt(bounce,at):null
      const occluded=visibility&&bounce&&!stage.transport.none?irradiance.mul(visibility.oneMinus()):null
      const lost=screenBounce?occluded.sub(screenBounce.incident(at,z,irradiance)):occluded
      const contact=stage.backend==='WebGPU'&&(direct||bounce)?
        solarContact(stage,sun,radiance,mask,irradiance,ray,surfaceZ,z,distance):null
      const attenuation=lost&&contact?lost.add(contact):lost??contact
      // Reflections sit on top of diffusely lit paving. Complete the whole
      // linear light path before exposing the camera's HDR resolve.
      const {light,sheen}=gi?gi.lighting(stage,at,surfaceZ,color,bounce,irradiance):{}
      // Use the wet pass's exact observation. Filtering alpha can blend
      // a positive motion ID into the negative film at a silhouette.
      const pixel=view.surface(radiance,ray)
      const film=gi?pixel.a.lessThan(-.035).and(this.wetness.greaterThan(.0005)):null
      const underFilm=gi?attenuation.sub(film.select(light,vec3(0))):attenuation
      const evidence=this.inspector?.evidence
      if(evidence)evidence.assign(vec4(-1,0,0,0))
      const wet=stage.wetStreet.compose(pixel,radiance,ray,surfaceZ,distance,underFilm,sheen,evidence)
      const surface=gi?wet.add(film.select(vec3(0),light)).max(0):wet
      const street=stage.mist.compose(stage.transport.none||bounce?surface:surface.mul(visibility),at,z,depthAt)
      const shafts=sunlight?sunlight(street,at,z):street
      const incident=basin?basin.resolve(shafts,at,z):shafts
      const lit=glow?incident.add(glow.rgb):incident
      const raw=this.nightAir?lit.add(this.nightAir.resolve(at,z)):lit
      if(stage.transport.show){
        if(bounce)return vec4(bounceAt(bounce,at),z)
        if(attributes)return vec4(attributes.sample(at).rgb,z)
        return vec4(vec3(visibility),z)
      }
      if(CameraCraft)return vec4(raw,z)
      const luminance=dot(raw,vec3(.2126,.7152,.0722)).max(.00001)
      // Keep local colour and specular contrast near the car. Compress
      // saturation gradually on the far bank, without greying the sky.
      const detail=smoothstep(32,228,z).mul(smoothstep(820,1850,z).oneMinus())
      const low=raw.r.min(raw.g).min(raw.b)
      const gamut=luminance.div(luminance.sub(low).max(.00001))
      const chroma=mix(vec3(luminance),raw,look.x.sub(detail.mul(.25)).min(gamut))
      const split=mix(shade,key,smoothstep(.037,.593,luminance))
      const vignette=dot(at.sub(.5),at.sub(.5)).mul(.38).oneMinus()
      const graded=chroma.mul(split).mul(vignette).mul(look.y)
      return vec4(graded.max(0).min(32),z)
    })
    const craft=this.craft=CameraCraft?new CameraCraft(stage,image,
      this.inspector?this.inspector.output(sceneLight()):sceneLight()):null
    // Share an identical grade shader with the stills buffer. Separately
    // compiled tone-mapping variants can round depth derivatives differently
    // at a thin painted line on ANGLE. Keep HDR and eye depth for the lens,
    // or apply the output transform here before display sharpening.
    const capture=this.capture=uniform(0)
    const {toneMapping,outputColorSpace}=renderer
    const combined=Fn(()=>{
      const sample=(craft?craft.grade(this):sceneLight()).toVar()
      If(capture.lessThan(.5),()=>{
        sample.assign(renderOutput(vec4(sample.rgb,1),toneMapping,outputColorSpace))
      })
      return sample
    })()
    pipeline.outputColorTransform=false
    pipeline.outputNode=craft?craft.finish(combined):combined
    if(this.inspector)pipeline.outputNode=this.inspector.display(pipeline.outputNode,craft.hdr.renderTarget)
    this.lens.connect(renderer,combined,image)
    if(craft){
      // The still lens consumes graded HDR + distance. Apply display
      // sharpening only after defocus, manual exposure and white balance.
      const photo=this.lens.pipeline
      photo.outputColorTransform=false
      photo.outputNode=craft.finish(renderOutput(photo.outputNode,toneMapping,outputColorSpace))
    }
    applyPhotoreal('optics:setup',{stage:this.stage,optics:this})
  }
  visibility(at,z,worldZ){
    const obscurance=this.gtao.getTextureNode()
    const aoScale=reference('resolutionScale','float',this.gtao)
    const ambient=obscurance.sample(at).r.toVar()
    const total=float(1).toVar()
    // Preserve silhouettes and fine rails when reconstructing contact shadows.
    const spacing=aoScale.max(.125).reciprocal().mul(.43).max(1).div(screenSize)
    for(const [x,y] of [[-1.6,.6],[.6,1.6],[1.6,-.6],[-.6,-1.6]]){
      const off=at.add(vec2(x,y).mul(spacing))
      const tap=exp(abs(worldZ(off).add(z)).mul(-4.3)).mul(.65)
      ambient.addAssign(obscurance.sample(off).r.mul(tap))
      total.addAssign(tap)
    }
    return mix(float(1),clamp(ambient.div(total),.29,1.0),smoothstep(.15,1.1,z).mul(.77))
  }
  ambientScale(){
    // Keep five radial steps in each direction for the close shadow under
    // the car. Above 1080p the full-resolution depth-aware filter can
    // reconstruct from the same angular grid.
    const {stage}=this
    const cap=stage.quality==='ultra'?864:464
    return Math.min(stage.quality==='ultra'?.82:.55,cap/stage.canvas.height)
  }
  update(){
    const {stage}=this
    this.night.value=stage.hour;this.dusk.value=stage.dusk;this.rain.value=stage.rain
    this.overcast.value=stage.overcast
    this.wetness.value=stage.wetness
    this.sunDir.value.copy(stage.sunVector)
    this.look.value.set(stage.colour.saturation,stage.colour.exposure)
    this.atmosphere.update()
    if(this.gtao)this.gtao.resolutionScale=this.ambientScale()
    if(this.glow)this.glow.strength.value=.25+stage.hour*.19
  }
  render(){
    const {stage}=this
    if((stage.quality==='performance'&&!this.lens.active&&!this.rainGlass?.active)||!this.fx){
      this.taa?.reset()
      stage.renderer.render(stage.scene,stage.camera)
      return
    }
    try{
      if(!this.renderPipeline)this.setup()
      // Only the 3D scene changes size. The output transform, contact
      // reconstruction, lens and instrument overlays retain their own grids.
      const scale=this.lens.active||stage.quality!=='high'?1:this.sceneScale
      this.viewport.set(stage.canvas,stage.camera,scale)
      this.basin?.update(stage)
      if(!this.taa)this.nightAir?.update()
      this.craft?.begin()
      if(this.lens.active&&!this.lens.fault){
        try{
          this.capture.value=1
          this.lens.pipeline.render()
          return
        }catch(error){
          this.lens.fault=error.message
          console.warn('Photo lens unavailable',error.message,error.stack)
        }
      }
      this.capture.value=0
      this.renderPipeline.render()
    }catch(error){
      console.warn('Post-processing unavailable',error.message,error.stack)
      this.fx=false
      stage.renderer.render(stage.scene,stage.camera)
    }
  }
}
