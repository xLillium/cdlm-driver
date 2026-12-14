import {Vector3,Vector4} from 'three'
import {uniform,renderGroup,Fn,If,vec2,vec3,float,dot,abs,screenSize,smoothstep,mix} from 'three/tsl'
import {clamp,smooth} from './math.js'

// A short virtual exposure referenced to the RIVE. The local velocity field
// is independent of panel refresh rate and survives a missed presentation.
export class RoadShutter {
  constructor(){
    const field=v=>uniform(v).setGroup(renderGroup)
    this.travel=field(new Vector4())
    this.origin=field(new Vector3())
    this.axes=field(new Vector3())
  }
  track(camera,pose,d,enabled,mode){
    const t=this.travel.value
    if(!enabled||Math.abs(d.speed)<5.5){t.set(0,0,0,0);return}
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw)
    const exposure=smooth(5.5,17,Math.abs(d.speed))*(mode===2?.007:.011)
    this.origin.value.set(pose.x,pose.y,pose.z)
    this.axes.value.set(s,c,mode===2||mode===1?1:0)
    const u=d.speed,v=d.v||0
    // Rotation only. Applying the camera translation to velocity would
    // make a distant part of town streak even when the car is stationary.
    const m=camera.matrixWorld.elements
    const x=-s*u-c*v,y=u*d.roadPitch,z=-c*u+s*v
    t.set((x*m[0]+y*m[1]+z*m[2])*exposure,(x*m[4]+y*m[5]+z*m[6])*exposure,
      (x*m[8]+y*m[9]+z*m[10])*exposure,clamp(d.omega,-1.25,1.25)*exposure)
  }
  resolve(base,at,z,color,depthAt,street){
    const {travel:t,origin,axes:a}=this
    const {focal,viewToWorld,eye}=street
    return Fn(()=>{
      const result=base.toVar()
      If(t.z.abs().add(t.x.abs()).greaterThan(.0001),()=>{
        const ray=at.sub(.5).mul(vec2(2,-2)).div(focal)
        const point=viewToWorld.mul(vec3(ray,-1).mul(z)).add(eye).sub(origin)
        const lateral=dot(point.xz,vec2(a.y,a.x.negate()))
        const along=dot(point.xz,a.xy)
        const body=abs(lateral).lessThan(1.13).and(abs(along).lessThan(2.62))
          .and(point.y.greaterThan(-.16)).and(point.y.lessThan(1.73))
        const nearCabin=a.z.greaterThan(0).and(z.lessThan(2.28))
        // Perspective velocity of a stationary world point. The near
        // verge travels faster than a tower on the horizon.
        const yaw=vec2(ray.x.mul(ray.x).add(1),ray.x.mul(ray.y)).mul(t.w)
        const motion=t.xy.add(ray.mul(t.z)).div(z.max(1.8)).sub(yaw)
        const edge=smoothstep(.094,.455,at.sub(.5).length())
        const delta=motion.mul(focal).mul(vec2(.5,-.5)).mul(edge).toVar()
        const len=delta.mul(screenSize).length()
        If(body.or(nearCabin).not().and(len.greaterThan(.85)).and(z.lessThan(116)),()=>{
          const blur=delta.mul(float(22).div(len).min(1)).toVar()
          const sum=result.mul(1.5).toVar(),weight=float(1.5).toVar()
          for(const j of [-.5,-.25,.25,.5]){
            const q=at.add(blur.mul(j)).clamp(0,1)
            const diff=abs(depthAt(q).sub(z)).div(z.max(1))
            const w=smoothstep(.044,.17,diff).oneMinus().mul(Math.abs(j)===.5?.71:1.04)
            sum.addAssign(color.sample(q).level(0).rgb.mul(w))
            weight.addAssign(w)
          }
          result.assign(mix(result,sum.div(weight),smoothstep(.85,3.55,len).mul(.93)))
        })
      })
      return result
    })()
  }
}
