import {Node} from 'three/webgpu'
import {Fn,getNormalFromDepth,getViewPosition,uniform,vec2,min,max,textureSize,uv,dot,mix,smoothstep} from 'three/tsl'

// GTAO integrates from the nearest depth of a 2 x 2 footprint. Fetching a
// normal at the centre instead mixes a foreground point with a background
// normal at a silhouette. Select the same source texel in both passes.
export class ContactNormal extends Node {
  constructor(depth,camera,reverse,view,attributes=null){
    super('vec3')
    const inverse=uniform(camera.projectionMatrixInverse),cropped=uniform(view.inverse)
    const closer=reverse?max:min
    this.sample=Fn(([q])=>{
      const g=depth.gather().sample(q).toVar()
      const a=closer(g.w,g.z),b=closer(g.x,g.y)
      const best=closer(a,b).toVar()
      // In texture-gather order w,z are the upper row and x,y the lower.
      // Resolve ties on the same row, including a one-pixel diagonal rail.
      const topRow=best.equal(a)
      const y=topRow.select(0,1)
      const x=best.equal(topRow.select(g.w,g.x)).select(0,1)
      const size=vec2(textureSize(depth,0)).toVar()
      const top=view.map(q).mul(size).sub(.5).floor()
      const centre=top.add(vec2(x,y)).clamp(0,size.sub(1)).add(.5).div(size).toVar()
      const normal=getNormalFromDepth(centre,depth.value,cropped).toVar()
      if(attributes){
        const encoded=attributes.sample(centre.div(view.bounds.xy)).level(0).toVar()
        const actual=encoded.rgb.mul(2).sub(1)
        const valid=encoded.a.greaterThan(.025).and(dot(actual,actual).greaterThan(.65))
        normal.assign(valid.select(actual.normalize(),normal))
      }
      // A subpixel railing against the sky has no valid tangent across
      // its edge. Fade out edge-on derivatives before horizon integration.
      const eye=getViewPosition(q,best,inverse).negate().normalize().toVar()
      const reliable=smoothstep(.018,.058,dot(normal,eye))
      return mix(eye,normal,reliable)
    })
  }
  setup(){return this.sample(uv())}
}
