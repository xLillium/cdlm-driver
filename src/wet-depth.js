import {StorageTexture,FloatType,RedFormat,NearestFilter,Vector2} from 'three/webgpu'
import {Fn,If,Loop,Break,uniform,step,texture,textureLoad,textureSize,textureStore,
  ivec2,vec2,vec4,min,max,globalId,int,float,abs,reference,
  perspectiveDepthToViewZ,logarithmicDepthToViewZ} from 'three/tsl'

// Two levels of conservative device Z. Each invocation writes one 4×4
// footprint. The second dispatch reads the first, reducing 16×16 pixels.
// Round the edge footprints up and clamp each texel before the reduction.
function reduce4(source,reversed,name){
  const dst=new StorageTexture(1,1)
  dst.name=name;dst.format=RedFormat;dst.type=FloatType
  dst.minFilter=dst.magFilter=NearestFilter
  const near=reversed?max:min
  const kernel=Fn(()=>{
    const cell=ivec2(globalId.xy),base=cell.mul(4)
    const limit=ivec2(textureSize(texture(source),0)).sub(1)
    let depth
    for(let i=0;i<16;i++){
      const d=textureLoad(source,base.add(ivec2(i%4,i>>2)).min(limit)).r
      depth=i?near(depth,d):d
    }
    textureStore(dst,cell,vec4(depth,0,0,1))
  })().computeKernel([8,8,1]).setName(name)
  const dispatch=[0,0,1]
  function update(renderer,w,h){
    const x=Math.ceil(w/4),y=Math.ceil(h/4)
    dst.setSize(x,y)
    dispatch[0]=Math.ceil(x/8);dispatch[1]=Math.ceil(y/8)
    renderer.compute(kernel,dispatch)
  }
  return {dst,update}
}

export class WetDepth{
  constructor(stage,image,view){
    const {renderer,camera}=stage
    const reversed=renderer.reversedDepthBuffer
    const a=reduce4(image.renderTarget.depthTexture,reversed,'HiZ 4')
    const b=reduce4(a.dst,reversed,'HiZ 16')
    this.a=a.dst;this.b=b.dst
    this.size=uniform(new Vector2())
    this.near=reference('near','float',camera);this.far=reference('far','float',camera)
    this.z=renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
    const draw=image.updateBefore.bind(image)
    image.updateBefore=frame=>{
      draw(frame)
      if(stage.wetness<=.0005)return
      const {width:w,height:h}=image.renderTarget
      this.size.value.set(view.width,view.height)
      a.update(renderer,w,h)
      b.update(renderer,a.dst.image.width,a.dst.image.height)
    }
  }

  march(at,z,delta,depthAt,sceneAt,low,high){
    const extent=delta.mul(this.size)
    const speed=abs(extent.x).max(abs(extent.y)).max(1)
    const eps=float(.025).div(speed)
    const forward=step(0,extent)
    const inv=forward.mul(2).sub(1).div(abs(extent).max(.0001))
    const t=float(1.7).div(speed).toVar()
    const level=int(1).toVar()
    Loop({start:int(0),end:int(54),condition:'<'},()=>{
      const q=at.add(delta.mul(t)).toVar()
      If(abs(q.x.sub(.5)).max(abs(q.y.sub(.5))).greaterThan(.5).or(t.greaterThan(1)),()=>{Break()})
      const pitch=level.equal(2).select(16,level.equal(1).select(4,1))
      const here=q.mul(this.size)
      const cell=here.div(pitch).floor()
      const exit=cell.add(forward).mul(pitch).sub(here).mul(inv)
      const next=t.add(exit.x.min(exit.y).max(0)).add(eps).min(1.00001).toVar()
      const refine=float(0).toVar()
      If(level.greaterThan(0),()=>{
        const front=float(0).toVar()
        If(level.equal(2),()=>{front.assign(textureLoad(this.b,ivec2(cell)).r)})
          .Else(()=>{front.assign(textureLoad(this.a,ivec2(cell)).r)})
        const closest=this.z(front,this.near,this.far).negate()
        If(depthAt(next).greaterThan(closest),()=>{refine.assign(1)})
      }).Else(()=>{
        const dist=sceneAt(q)
        If(depthAt(next).greaterThan(dist).and(dist.greaterThan(z.add(.036))),()=>{
          high.assign(next.sub(eps))
          Break()
        })
      })
      If(refine.greaterThan(0),()=>{level.subAssign(1)}).Else(()=>{
        low.assign(t);t.assign(next);level.assign(level.add(1).min(2))
      })
    })
  }
}
