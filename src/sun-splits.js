import {DirectionalLight,Vector3} from 'three'
import {Fn,If,shadow,positionWorld,dot,uniform,renderGroup,vec3,smoothstep,mix} from 'three/tsl'
import {alignSun,SUN_LAYER} from './shadows.js'

function setMap(light,span,size,bias,slope,radius){
  const s=light.shadow,c=s.camera
  s.mapSize.setScalar(size)
  Object.assign(c,{left:-span,right:span,bottom:-span,top:span,near:3,far:300})
  c.layers.set(SUN_LAYER)
  c.updateProjectionMatrix()
  s.bias=bias;s.normalBias=slope;s.radius=radius
}

// A second depth camera, not a second diffuse light. Snap each cascade to
// its own light-space texels. Render the overlap only on receivers in the
// transition region. Both use the same caster lists and moving sun vector.
export function sunSplits(stage){
  const {sun,transport:flags}=stage
  if(flags.fine)setMap(sun,64,4096,-.00011,.014,1.8)
  if(!flags.span)return null
  const far=new DirectionalLight()
  far.name='Valley';far.castShadow=true
  setMap(sun,23,stage.quality==='ultra'?3072:2048,-.000075,.011,1.7)
  setMap(far,157,2048,-.00045,.055,1.4)
  // The planar river and mirror deliberately reuse the main camera's maps.
  let refresh=true,last=-Infinity
  const centre=new Vector3(),source=new Vector3()
  Object.defineProperty(far.shadow,'autoUpdate',{get:()=>refresh&&sun.shadow.autoUpdate,configurable:true})
  const focus=uniform(new Vector3()).setGroup(renderGroup)
  const detail=shadow(sun),valley=shadow(far)
  sun.shadow.shadowNode=Fn(()=>{
    const delta=positionWorld.sub(focus),r2=dot(delta,delta).toVar()
    const result=vec3(1).toVar()
    If(r2.lessThan(17*17),()=>{
      result.assign(vec3(detail))
    }).ElseIf(r2.lessThan(22*22),()=>{
      result.assign(mix(vec3(detail),vec3(valley),smoothstep(17*17,22*22,r2)))
    }).ElseIf(r2.lessThan(139*139),()=>{
      result.assign(mix(vec3(valley),vec3(1),smoothstep(113*113,139*139,r2)))
    })
    return result
  })()
  return {far,update(dir,point,capture=false){
    focus.value.copy(point)
    // Only the distant map may be reused. Keep its matrix and depth together.
    // Invalidate on a cut, weather scrub or an animation reset even at rest.
    const elapsed=stage.time-last
    // A rear view or river reflection already drew the street. Defer a
    // refresh by one high-rate frame on those ticks, never beyond 33 ms.
    const interval=flags.stagger&&capture?1/30:1/60
    refresh=!flags.reuse||!Number.isFinite(elapsed)||elapsed<0||elapsed>=interval-1e-6||
      centre.distanceToSquared(point)>.64||source.distanceToSquared(dir)>4e-7
    if(!refresh)return
    last=stage.time
    centre.copy(point);source.copy(dir)
    alignSun(far,dir,point)
    far.updateMatrixWorld();far.target.updateMatrixWorld()
  }}
}
