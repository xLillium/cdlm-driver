import * as T from 'three/webgpu'
import {pass,uniform,vec2,vec3,vec4,dot,pow,max,mix,smoothstep,texture,normalWorldGeometry,equirectUV,uv,screenUV,screenSize,float,Fn,exp,abs,logarithmicDepthToViewZ,reference,clamp} from 'three/tsl'
import {ao} from 'three/addons/tsl/display/GTAONode.js'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'

// The sky and all optical passes are evaluated in linear, scene-referred colour.
// The game uses one tone mapping transform (in RenderPipeline) on both backends.
export class Optics {
  constructor(stage,sky,sun){
    this.stage=stage
    const rain=this.rain=uniform(0),dusk=this.dusk=uniform(0),night=this.night=uniform(0)
    const sunDir=this.sunDir=uniform(sun.clone())
    const drift=this.drift=uniform(0)
    const skyFn=Fn(()=>{
      const d=normalWorldGeometry.normalize()
      const altitude=max(.00001,d.y)
      const elev=pow(altitude,.53)
      const alignment=dot(d,sunDir).max(.00001)
      const sunlight=mix(vec3(1,.92,.72),vec3(1,.48,.192),dusk)
      const uvw=equirectUV(d)
      const clouds=texture(sky,uvw.add(vec2(drift,0))).rgb
      const horizon=vec3(.69,.75,.80)
      const high=vec3(.073,.25,.585)
      const blue=mix(horizon,high,elev)
      const cloudAmount=smoothstep(.04,.44,clouds.r.sub(clouds.b.mul(.53)).add(.16))
      const daylight=mix(blue.mul(.85).add(clouds.mul(.275)),clouds.mul(1.34),cloudAmount)
      const golden=mix(vec3(.94,.48,.25),vec3(.045,.15,.39),elev)
        .mul(clouds.mul(.61).add(.6)).add(vec3(.52,.22,.11).mul(cloudAmount).mul(pow(alignment,3)))
      const storm=dot(clouds,vec3(.242,.662,.096)).mul(vec3(.46,.555,.68)).add(vec3(.08,.10,.118))
      const glare=pow(alignment,8).mul(.245).add(pow(alignment,136).mul(.78)).add(pow(alignment,3750).mul(1.48))
      const disc=smoothstep(.999973,.999991,alignment).mul(12)
      const glow=sunlight.mul(glare.add(disc)).mul(rain.oneMinus())
      const color=mix(mix(daylight,golden,dusk),storm,rain).add(glow)
      const blueHour=mix(vec3(.035,.045,.076),vec3(.0017,.0049,.017),elev)
        .mul(clouds.mul(.87).add(.38))
      return mix(color,blueHour,night)
    })
    stage.scene.backgroundNode=skyFn()
    stage.scene.backgroundIntensity=1
    this.renderPipeline=null
    this.fx=true
  }
  setup(){
    const {stage,rain,dusk,night}=this
    const {renderer,scene,camera}=stage
    const image=this.image=pass(scene,camera)
    const color=image.getTextureNode('output')
    const depth=image.getTextureNode('depth')
    const gtao=this.gtao=ao(depth,null,camera)
    gtao.resolutionScale=.58
    gtao.radius.value=1.48
    gtao.thickness.value=1.35
    gtao.scale.value=1.16
    gtao.samples.value=15
    const obscurance=gtao.getTextureNode()
    const glow=this.glow=bloom(color,.25,.28,1.10)
    glow.setResolutionScale(.34)
    const pipeline=this.renderPipeline=new T.RenderPipeline(renderer)
    const near=reference('near','float',camera),far=reference('far','float',camera)
    const grade=Fn(()=>{
      const at=uv()
      const worldZ=q=>logarithmicDepthToViewZ(depth.sample(q).r,near,far)
      const z=worldZ(at).negate().toVar()
      const ambient=obscurance.sample(at).r.toVar()
      const total=float(1).toVar()
      // Preserve silhouettes and fine rails while filtering the half-res AO.
      for(const [x,y] of [[-1.6,.6],[.6,1.6],[1.6,-.6],[-.6,-1.6]]){
        const off=at.add(vec2(x,y).div(screenSize))
        const tap=exp(abs(worldZ(off).add(z)).mul(-4.3)).mul(.65)
        ambient.addAssign(obscurance.sample(off).r.mul(tap))
        total.addAssign(tap)
      }
      const visibility=mix(float(1),clamp(ambient.div(total),.29,1.0),smoothstep(.15,1.1,z).mul(.77))
      const raw=color.sample(at).rgb.mul(visibility).add(glow.rgb)
      const luminance=dot(raw,vec3(.2126,.7152,.0722)).max(.00001)
      const chroma=mix(raw,vec3(luminance),rain.mul(.20).add(.025))
      const shadow=vec3(.91,.982,1.044)
      const sun=vec3(1.057,1.015,.973)
      const split=mix(shadow,sun,smoothstep(.016,.68,luminance))
      const vignette=dot(at.sub(.5),at.sub(.5)).mul(.255).oneMinus()
      const graded=chroma.mul(split).mul(vignette).mul(night.mul(.14).add(dusk.mul(.03)).add(1.06))
      return vec4(graded.max(0).min(32),1)
    })
    pipeline.outputNode=grade()
  }
  update(){
    const {stage}=this
    this.night.value=stage.hour;this.dusk.value=stage.dusk;this.rain.value=stage.rain
    this.sunDir.value.copy(stage.sunVector)
    this.drift.value=(stage.time*.00032)%1
    if(this.gtao){
      this.gtao.resolutionScale=stage.quality==='ultra'?.82:.55
      this.glow.strength.value=.25+stage.hour*.19
    }
  }
  render(){
    const {stage}=this
    if(stage.quality==='performance'||!this.fx){
      stage.renderer.render(stage.scene,stage.camera)
      return
    }
    try{
      if(!this.renderPipeline)this.setup()
      this.renderPipeline.render()
    }catch(error){
      console.warn('Post-processing unavailable',error.message,error.stack)
      this.fx=false
      stage.renderer.render(stage.scene,stage.camera)
    }
  }
}
