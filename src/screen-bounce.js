import {Node,NodeMaterial,QuadMesh,RenderTarget,HalfFloatType,Vector2,RendererUtils} from 'three/webgpu'
import {NodeUpdateType,uv,Fn,vec2,vec3,vec4,dot,mix,smoothstep,abs,clamp,passTexture,texture,
  context,reference,perspectiveDepthToViewZ,logarithmicDepthToViewZ,uniform} from 'three/tsl'
import {ssgi} from 'three/addons/tsl/display/SSGINode.js'

// Experimental half-size diffuse transport. Only the residual irradiance is
// accumulated. No history is applied to the vehicle, signs or final colour.
export class ScreenBounce extends Node{
  constructor(stage,beauty,depth,surface,motion){
    super('vec4')
    this.stage=stage;this.depth=depth;this.motion=motion
    const normal={sample:q=>surface.sample(q).rgb.mul(2).sub(1)}
    this.gi=ssgi(beauty,depth,normal,stage.camera)
    this.gi.resolutionScale=.5
    this.gi.sliceCount.value=2
    this.gi.stepCount.value=7
    this.gi.giIntensity.value=2.2
    this.gi.radius.value=4.8
    this.gi.thickness.value=.27
    this.gi.useScreenSpaceSampling.value=false
    this.gi.useTemporalFiltering=true
    this.updateBeforeType=NodeUpdateType.FRAME
    this.size=new Vector2()
    const history=()=>{
      const rt=new RenderTarget(1,1,{depthBuffer:false,type:HalfFloatType})
      rt.texture.name='Diffuse history'
      return rt
    }
    this.write=history();this.read=history()
    this.previous=texture(this.read.texture)
    this.result=passTexture(this,this.write.texture)
    this.quad=new QuadMesh(new NodeMaterial())
    this.quad.name=this.quad.material.name='Reproject diffuse bounce'
    this.pitch=uniform(new Vector2())
    this.valid=uniform(0)
    this.frame=-1
  }
  setup(builder){
    const c=this.stage.camera
    const near=reference('near','float',c),far=reference('far','float',c)
    const viewZ=builder.renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
    const now=this.gi.getGINode()
    const dist=q=>viewZ(this.depth.sample(q).r,near,far).negate()
    const mat=this.quad.material
    mat.contextNode=context(builder.getSharedContext())
    mat.fragmentNode=Fn(()=>{
      const at=uv(),z=dist(at).toVar()
      const delta=this.motion.sample(at).xy.mul(vec2(.5,-.5))
      const q=at.sub(delta)
      const history=this.previous.sample(q)
      const error=abs(history.a.sub(z)).div(z.max(1))
      const bounds=abs(q.sub(.5))
      const valid=smoothstep(.013,.053,error).oneMinus().mul(this.valid)
        .mul(bounds.x.max(bounds.y).lessThan(.5).select(1,0))
      const center=now.sample(at).rgb.max(0).toVar()
      const low=center.toVar(),high=center.toVar(),avg=center.toVar()
      const weight=uniform(1).toVar()
      for(const [x,y] of [[-1,0],[1,0],[0,1],[0,-1]]){
        const p=at.add(this.pitch.mul(vec2(x,y)))
        const trust=smoothstep(.04,.31,abs(dist(p).sub(z))).oneMinus()
        const v=now.sample(p).rgb.max(0)
        const within=mix(center,v,trust)
        low.assign(low.min(within));high.assign(high.max(within))
        avg.addAssign(v.mul(trust));weight.addAssign(trust)
      }
      const accepted=clamp(history.rgb,low.sub(.006),high.add(.006))
      return vec4(mix(avg.div(weight),accepted,valid.mul(.82)),z)
    })()
    mat.needsUpdate=true
    return this.result
  }
  updateBefore(frame){
    const {renderer}=frame
    this.state=RendererUtils.resetRendererState(renderer,this.state)
    const size=renderer.getDrawingBufferSize(this.size)
    const w=Math.round(size.x*.5),h=Math.round(size.y*.5)
    this.valid.value=+(this.read.width===w&&this.read.height===h&&frame.frameId===this.frame+1)
    this.frame=frame.frameId
    this.pitch.value.set(1/w,1/h)
    this.write.setSize(w,h);this.read.setSize(w,h)
    this.previous.value=this.read.texture;this.result.value=this.write.texture
    try{
      renderer.setRenderTarget(this.write)
      this.quad.render(renderer)
      const prev=this.read;this.read=this.write;this.write=prev
    }finally{RendererUtils.restoreRendererState(renderer,this.state)}
  }
  incident(at,z,irradiance){
    const sample=this.result.sample(at)
    const visible=smoothstep(.06,.46,abs(z.sub(sample.a))).oneMinus().mul(smoothstep(18,44,z).oneMinus())
    // Use the receiver's diffuse response for colour bleeding. Protect
    // metal, the sky and emitters, which have little/no diffuse response.
    const diffuse=irradiance.div(dot(irradiance,vec3(.2126,.7152,.0722)).max(.12))
    return sample.rgb.min(.52).mul(diffuse).mul(visible).mul(.43)
  }
  dispose(){
    super.dispose()
    this.gi.dispose();this.quad.material.dispose();this.read.dispose();this.write.dispose()
  }
}
