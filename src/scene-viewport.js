import {Matrix4,Vector4} from 'three'
import {uniform,uv,If,abs,dot,screenSize,vec2,ivec2,textureLoad} from 'three/tsl'

// On a receding road a full-resolution pixel can lie between coarse
// samples and reject all four. Allow only the smaller depth gap supported
// on both sides, capped at a steep slope. A one-sided silhouette gets zero.
export function depthBracket(depth,samples){
  let front=depth,back=depth
  for(const z of samples){
    front=front.min(z)
    back=back.max(z)
  }
  return depth.sub(front).min(back.sub(depth)).min(depth.mul(.08)).toVar()
}

// Keep one MSAA allocation while driving. Three maps the top-left origin
// into the backend's viewport and scissor coordinates. A smaller rectangle
// lets WebGL resolve just the used samples instead of the full surface.
export class SceneViewport {
  bounds=uniform(new Vector4(1,1,1,1))
  inverse=new Matrix4()
  clip=new Matrix4()
  scale=1
  constructor(image,temporal=false){
    this.image=image
    if(temporal){
      this.jitter=uniform(new Vector4())
      this.projection=new Matrix4()
      this.unjitteredInverse=new Matrix4()
    }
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
    this.updateInverse(camera)
  }
  updateInverse(camera){
    this.inverse.copy(camera.projectionMatrixInverse)
    if(this.scale!==1)this.inverse.multiply(this.clip)
  }
  // XY is the ray offset in screen UV. At reduced resolution ZW shifts
  // the reconstruction footprint back onto the native output pixel.
  offset(camera,x,y){
    const u=x/this.width,v=y/this.height
    this.jitter.value.set(u,v,this.scale===1?0:u,this.scale===1?0:v)
    this.projection.copy(camera.projectionMatrix)
    this.unjitteredInverse.copy(camera.projectionMatrixInverse)
    const m=camera.projectionMatrix.elements
    m[8]+=2*u
    m[9]-=2*v
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    this.updateInverse(camera)
  }
  restore(camera){
    camera.projectionMatrix.copy(this.projection)
    camera.projectionMatrixInverse.copy(this.unjitteredInverse)
  }
  texel(p,size){
    const scale=this.bounds.xy
    return p.add(.5).sub(this.jitter.zw.mul(size)).mul(scale).floor().clamp(0,size.mul(scale).round().sub(1))
  }
  // At fractional scale adjacent output rows can share a depth texel.
  // Differentiating that staircase makes alternating contact-shadow bands.
  // Evaluate the local inverse-depth plane at each lighting ray instead,
  // retaining the observed depth for reprojection and the photographic lens.
  lightingDepth(at,z,depthAt){
    const result=z.toVar()
    If(this.bounds.x.lessThan(1),()=>{
      const size=screenSize.mul(this.bounds.xy)
      const p=at.mul(size).clamp(.5,size.sub(.5))
      const center=p.floor().add(.5)
      const d=p.sub(center).toVar()
      const x=depthAt(center.add(vec2(d.x.sign(),0)).div(size))
      const y=depthAt(center.add(vec2(0,d.y.sign())).div(size))
      const slope=vec2(z).div(vec2(x,y)).sub(1).toVar()
      // Discard slopes across silhouettes independently on each axis.
      const valid=slope.abs().lessThan(.025).select(slope,vec2(0))
      result.assign(z.div(dot(d.abs(),valid).add(1)))
    })
    return result
  }
  map(q){return q.mul(this.bounds.xy).min(this.bounds.zw)}
  observation(q){
    return this.map(q.sub(this.jitter.xy)).max(0).mul(screenSize)
  }
  surface(color,q){
    if(this.jitter){
      // Take the actual subpixel observation, without a bilinear tent or
      // pre-sharpening. The temporal filter weights it on the output grid.
      return textureLoad(this.image.getTexture('output'),ivec2(this.observation(q))).toVar()
    }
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
