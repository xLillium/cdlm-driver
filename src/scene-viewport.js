import {Matrix4,Vector4} from 'three'
import {uniform,uv} from 'three/tsl'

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
    const w=canvas.width,h=canvas.height
    const width=Math.max(1,Math.floor(w*scale)),height=Math.max(1,Math.floor(h*scale))
    if(width!==this.width||height!==this.height||w!==this.w||h!==this.h){
      this.width=width;this.height=height
      this.w=w;this.h=h;this.scale=scale
      this.image.setViewport(0,0,width,height)
      if(scale===1)this.image.setScissor(null)
      else this.image.setScissor(0,0,width,height)
      const sx=width/Math.max(1,w),sy=height/Math.max(1,h)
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
  samples(source){
    // GTAO needs a texture for size queries as well as a point and a
    // gather sampler. Keep its projection and noise in full-screen UVs.
    const node=source.sample(this.map(uv()))
    node.sample=q=>source.sample(this.map(q))
    node.gather=()=>({sample:q=>source.gather().sample(this.map(q))})
    return node
  }
}
