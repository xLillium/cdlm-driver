import * as T from 'three/webgpu'
import {Fn,If,Loop,mix,smoothstep,uniform,uniformArray,rtt,uv,screenSize,float,vec2,vec4} from 'three/tsl'
import {balance,infinityRadius,stops} from './photography.js'
import {clamp} from './math.js'

// The drive retains its original single output pass. Only the still camera
// records graded HDR radiance plus linear scene distance for focus picking
// and lens blur. No screen readback is needed to orbit or turn the dials.
const count=48
const disk=Array.from({length:count},(_,i)=>{
  const radius=Math.sqrt((i+.5)/count)
  const angle=i*2.39996323
  return new T.Vector3(radius*Math.cos(angle),radius*Math.sin(angle),radius)
})

export class PhotoLens {
  radius=uniform(0)
  focus=uniform(7)
  tint=uniform(new T.Vector3(1,1,1))
  active=false
  connect(renderer,frame){
    const pre=this.pre=rtt(frame,null,null,{depthBuffer:false})
    pre.renderTarget.texture.name='Photo · irradiance and distance'
    const pipeline=this.pipeline=new T.RenderPipeline(renderer)
    const points=uniformArray(disk,'vec3')
    const {radius,focus,tint}=this
    const signed=z=>radius.mul(focus.div(z.max(.05)).oneMinus())
    pipeline.outputNode=Fn(()=>{
      const at=uv()
      const centre=pre.sample(at).level(0).toVar()
      const rgb=centre.rgb.toVar()
      If(radius.greaterThan(0),()=>{
        const coc=signed(centre.a).toVar()
        const cap=screenSize.y.mul(.018).max(8)
        const span=coc.abs().toVar()
        // Grow the blur on the near side across a silhouette. Background
        // samples cannot spread over a sharply focused foreground edge.
        for(const [x,y] of [[-.67,-.23],[.23,-.67],[.67,.23],[-.23,.67]]){
          const q=at.add(vec2(x,y).mul(cap).div(screenSize))
          const near=signed(pre.sample(q).level(0).a).negate()
          span.assign(span.max(near))
        }
        span.assign(span.min(cap))
        If(span.greaterThan(.39),()=>{
          const unit=span.div(screenSize)
          const light=centre.rgb.toVar()
          const weight=float(1).toVar()
          Loop(count,({i})=>{
            const point=points.element(i).toVar()
            const q=at.add(point.xy.mul(unit))
            const tap=pre.sample(q).level(0).toVar()
            const r=signed(tap.a).toVar()
            // Only admit rays within the projected pupil of the source.
            const extent=r.max(0).min(coc.max(0)).max(r.negate()).min(cap)
            const d=point.z.mul(span)
            const coverage=smoothstep(-.67,.67,extent.sub(d))
            light.addAssign(tap.rgb.mul(coverage))
            weight.addAssign(coverage)
          })
          rgb.assign(mix(rgb,light.div(weight),smoothstep(.39,1.08,span)))
        })
      })
      return vec4(rgb.mul(tint),1)
    })()
  }
  set(stage,shot,distance){
    const {camera,canvas}=stage
    const focus=shot.focus||Math.max(.4,distance)
    this.focus.value=focus
    this.radius.value=infinityRadius(canvas.height,camera.aspect,shot.mm,stops[shot.stop],focus)
    this.tint.value.fromArray(balance(shot.kelvin,shot.ev))
  }
  async measure(renderer,x,y){
    if(!this.active||!this.pre)return null
    const target=this.pre.renderTarget
    const px=clamp(Math.floor(x*target.width),0,target.width-1)
    const py=clamp(Math.floor(y*target.height),0,target.height-1)
    const row=renderer.backend.isWebGPUBackend?py:target.height-1-py
    const read=await renderer.readRenderTargetPixelsAsync(target,px,row,1,1)
    const z=read instanceof Float32Array?read[3]:T.DataUtils.fromHalfFloat(read[3])
    return Number.isFinite(z)&&z>0?clamp(z,.35,3800):null
  }
}
