import {Matrix4,Vector4} from 'three'
import {uniform,uv,If,abs,screenSize,vec2} from 'three/tsl'

// Keep one MSAA allocation while driving. Three maps the top-left origin
// into the backend's viewport and scissor coordinates. A smaller rectangle
// lets WebGL resolve just the used samples instead of the full surface.
export class SceneViewport {
  bounds=uniform(new Vector4(1,1,1,1))
  inverse=new Matrix4()
  clip=new Matrix4()
  scale=1
  constructor(image){
    this.image=image
  }
  set(canvas,camera,scale){
    const w=Math.max(1,canvas.width),h=Math.max(1,canvas.height)
    const width=Math.max(1,Math.floor(w*scale)),height=Math.max(1,Math.floor(h*scale))
    if(width!==this.width||height!==this.height||w!==this.w||h!==this.h){
      this.width=width;this.height=height
      this.w=w;this.h=h;this.scale=scale
      this.image.setViewport(0,0,width,height)
      if(scale===1)this.image.setScissor(null)
      else this.image.setScissor(0,0,width,height)
      const sx=width/w,sy=height/h
      // Clamp bilinear taps to the last rendered texel. At full size the
      // texture's own clamp-to-edge handles filter footprints.
      this.bounds.value.set(sx,sy,scale===1?1:(width-.5)/w,scale===1?1:(height-.5)/h)
      // Neighbouring depth samples use coordinates in the original texture.
      // Return their clip positions to the camera's full field of view.
      this.clip.set(1/sx,0,0,1/sx-1, 0,1/sy,0,1-1/sy, 0,0,1,0, 0,0,0,1)
    }
    this.inverse.copy(camera.projectionMatrixInverse)
    if(scale!==1)this.inverse.multiply(this.clip)
  }
  map(q){return q.mul(this.bounds.xy).min(this.bounds.zw)}
  surface(color,q){
    const pixel=color.sample(q).toVar()
    // Limit local contrast recovery in linear light. An emissive strip
    // must not paint a dark outline on adjacent bodywork or a wet street.
    // Leave alpha untouched, as it also describes the road surface.
    If(this.bounds.x.lessThan(.999),()=>{
      const step=screenSize.mul(this.bounds.xy).reciprocal()
      const a=color.sample(q.add(vec2(step.x,0))).level(0).rgb
      const b=color.sample(q.sub(vec2(step.x,0))).level(0).rgb
      const c=color.sample(q.add(vec2(0,step.y))).level(0).rgb
      const d=color.sample(q.sub(vec2(0,step.y))).level(0).rgb
      const surround=a.add(b).add(c).add(d).mul(.25).toVar()
      const gain=this.bounds.x.oneMinus().mul(2.4).min(.72)
      const difference=pixel.rgb.sub(surround).mul(gain).toVar()
      const cap=pixel.rgb.mul(.34).add(.00001)
      pixel.rgb.addAssign(difference.mul(cap).div(cap.add(abs(difference))))
    })
    return pixel
  }
  samples(source){
    // GTAO needs a texture for size queries as well as a point and a
    // gather sampler. Keep its projection and noise in full-screen UVs.
    const node=source.sample(this.map(uv()))
    node.sample=q=>source.sample(this.map(q))
    node.gather=()=>({sample:q=>source.gather().sample(this.map(q))})
    return node
  }
}
