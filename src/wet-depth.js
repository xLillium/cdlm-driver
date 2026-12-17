import {StorageTexture,FloatType,RGFormat,NearestFilter,Vector2} from 'three/webgpu'
import {Fn,If,Loop,Break,uniform,step,texture,textureLoad,textureSize,textureStore,
  ivec2,vec2,vec4,min,max,globalId,int,float,abs,reference,smoothstep,
  perspectiveDepthToViewZ,logarithmicDepthToViewZ} from 'three/tsl'

// Two levels of conservative eye depth. Each invocation writes one 4×4
// footprint. The second dispatch reads the first, reducing 16×16 pixels.
// Round the edge footprints up and clamp each texel before the reduction.
function reduce4(source,reversed,name,linear){
  const dst=new StorageTexture(1,1)
  dst.generateMipmaps=false
  dst.name=name;dst.format=RGFormat;dst.type=FloatType
  dst.minFilter=dst.magFilter=NearestFilter
  const near=reversed?max:min,far=reversed?min:max
  const dispatch=[1,1,1]
  const kernel=Fn(()=>{
    const cell=ivec2(globalId.xy),base=cell.mul(4)
    const limit=ivec2(textureSize(texture(source),0)).sub(1)
    let front,back
    for(let i=0;i<16;i++){
      const d=textureLoad(source,base.add(ivec2(i%4,i>>2)).min(limit))
      const last=source.isDepthTexture?d.r:d.g
      front=i?near(front,d.r):d.r
      back=i?far(back,last):last
    }
    // Decode extrema once per tile, outside the per-pixel SSR traversal.
    // The second level reduces these FP32 metre bounds directly.
    const bounds=linear?vec2(linear(front),linear(back)):vec2(front,back)
    textureStore(dst,cell,vec4(bounds,0,1))
  })().compute(dispatch,[8,8,1]).setName(name)
  function update(w,h){
    const x=Math.ceil(w/4),y=Math.ceil(h/4)
    dst.setSize(x,y)
    dispatch[0]=Math.ceil(x/8);dispatch[1]=Math.ceil(y/8)
  }
  return {dst,update,kernel}
}

export class WetDepth{
  constructor(stage,image,view){
    const {renderer,camera}=stage
    const reversed=renderer.reversedDepthBuffer
    const near=reference('near','float',camera),far=reference('far','float',camera)
    const z=renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
    const a=reduce4(image.renderTarget.depthTexture,reversed,'HiZ 4',d=>z(d,near,far).negate())
    const b=reduce4(a.dst,false,'HiZ 16')
    const passes=[a.kernel,b.kernel]
    passes.name='Wet depth'
    this.a=a.dst;this.b=b.dst
    stage.optics.kernels.push(a.kernel,b.kernel)
    this.size=uniform(new Vector2())
    this.offset=view.jitter?.xy
    const draw=image.updateBefore.bind(image)
    image.updateBefore=frame=>{
      draw(frame)
      // Populate both levels on the first loading frame. The first shower
      // should only update them, never compile or allocate the hierarchy.
      if(this.ready&&stage.wetness<=.0005)return
      // Keep allocations stable while adaptive resolution changes the
      // viewport within this target. March only the live rectangle.
      const {width:w,height:h}=image.renderTarget
      this.size.value.set(view.width,view.height)
      a.update(w,h)
      b.update(a.dst.image.width,a.dst.image.height)
      renderer.compute(passes)
      this.ready=true
    }
    image.addEventListener('dispose',()=>{
      for(const node of passes)node.dispose()
      a.dst.dispose()
      b.dst.dispose()
    })
  }

  march(at,z,delta,depthAt,sceneAt,low,high,facing){
    const extent=delta.mul(this.size)
    const speed=abs(extent.x).max(abs(extent.y)).max(1)
    const eps=float(.025).div(speed)
    // At grazing angles a cell exit can cross the depth of the paving
    // the ray just left. Allow for that footprint only at the start of
    // the walk, leaving close detail and subsequent hits unbiased.
    const start=float(3.75).div(speed).toVar()
    const bias=z.sub(6).max(0).mul(.019).mul(smoothstep(.10,.28,facing).oneMinus()).toVar()
    const forward=step(0,extent)
    const inv=forward.mul(2).sub(1).div(abs(extent).max(.0001))
    // Interleaved gradient noise is stable across stationary frames.
    // Jitter only the first footprint. Later steps land at exact cell exits.
    const pixel=at.mul(this.size).floor()
    const jitter=pixel.x.mul(.06711056).add(pixel.y.mul(.00583715)).fract().mul(52.982).fract()
    const t=jitter.mul(1.45).add(1.25).div(speed).toVar()
    const level=int(1).toVar()
    Loop({start:int(0),end:int(64),condition:'<'},()=>{
      const q=at.add(delta.mul(t)).toVar()
      // sceneAt samples q minus the camera offset. Cross exactly those
      // raster cells, in the live viewport, while keeping the ray in q.
      const raster=this.offset?q.sub(this.offset):q
      If(raster.lessThan(0).any().or(raster.greaterThanEqual(1).any()).or(t.greaterThan(1)),()=>{Break()})
      const pitch=level.equal(2).select(16,level.equal(1).select(4,1))
      const here=raster.mul(this.size)
      const cell=here.div(pitch).floor()
      const exit=cell.add(forward).mul(pitch).sub(here).mul(inv)
      const next=t.add(exit.x.min(exit.y).max(0)).add(eps).min(1.00001).toVar()
      const refine=float(0).toVar()
      If(level.greaterThan(0),()=>{
        // Skip a tile entirely in front of the ray origin, too. Otherwise
        // a foreground silhouette consumes the budget one pixel at a time.
        const bounds=vec2(0).toVar()
        If(level.equal(2),()=>{bounds.assign(textureLoad(this.b,ivec2(cell)).rg)})
          .Else(()=>{bounds.assign(textureLoad(this.a,ivec2(cell)).rg)})
        If(depthAt(next).greaterThan(bounds.x).and(bounds.y.greaterThan(z.add(.036))),()=>{refine.assign(1)})
      }).Else(()=>{
        const dist=sceneAt(q)
        const crossing=dist.add(t.lessThan(start).select(bias,0))
        If(depthAt(next).greaterThan(crossing).and(dist.greaterThan(z.add(.036))),()=>{
          low.assign(t.sub(eps).max(0))
          high.assign(next.sub(eps).max(t))
          Break()
        })
      })
      If(refine.greaterThan(0),()=>{level.subAssign(1)}).Else(()=>{
        t.assign(next);level.assign(level.add(1).min(2))
      })
    })
  }
}
