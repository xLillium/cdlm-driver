import {VALLEY} from './frame-budget.js'
import {DirectionalLight,Vector3} from 'three'
import {Fn,If,shadow,positionWorld,dot,uniform,renderGroup,vec2,vec3,float,smoothstep,mix,
  screenCoordinate,interleavedGradientNoise,cos,sin,texture,textureLoad,normalWorldGeometry,vec4,lightShadowMatrix} from 'three/tsl'
import {alignSun,SUN_LAYER} from './shadows.js'

function setMap(light,span,size,bias,slope,radius){
  const s=light.shadow,c=s.camera
  s.mapSize.setScalar(size)
  Object.assign(c,{left:-span,right:span,bottom:-span,top:span,near:3,far:300})
  c.layers.set(SUN_LAYER)
  c.updateProjectionMatrix()
  s.bias=bias;s.normalBias=slope;s.radius=radius
}

// Rotate a constant Vogel disk with one sin/cos pair per fragment. The
// search and filter have independent orientations but share the same IGN.
function disk(axis,i,count,offset=0){
  const a=i*2.39996323+offset,r=Math.sqrt((i+.5)/count)
  return axis.mul(r*Math.cos(a)).add(vec2(axis.y.negate(),axis.x).mul(r*Math.sin(a)))
}

// Orthographic light space is linear. Measure the blocker gap in metres
// before converting the angular penumbra back into each cascade's UVs.
const penumbra=light=>Fn(({depthTexture,shadowCoord,shadow},builder)=>{
  const {camera,mapSize}=shadow
  const span=camera.right-camera.left,texel=span/mapSize.x
  const range=(camera.far-camera.near)*(builder.renderer.reversedDepthBuffer?1:-1)
  const angle=interleavedGradientNoise(screenCoordinate.xy).mul(2*Math.PI)
  const axis=vec2(cos(angle),sin(angle)).toVar()
  const q=shadowCoord.xy.toVar(),z=shadowCoord.z.toVar()
  const sum=float(0).toVar(),count=float(0).toVar()
  const cutout=builder.material.alphaTest>0
  // Use the densest disk for nearby solid surfaces. Subpixel leaf cards
  // already break up the penumbra and account for most of the overdraw.
  const detail=span<100
  const probes=cutout?3:detail?7:5,taps=cutout?4:detail?16:10
  const search=Math.max(.122,texel*1.8)
  // Follow the receiver plane as the disk grows. Bound the slope near
  // grazing incidence, and keep the original bias for folded leaf cards.
  const n=lightShadowMatrix(light).mul(vec4(normalWorldGeometry,0)).xyz.mul(vec3(span,span,range))
  const gradient=vec2(n.x.negate(),n.y).mul(n.z.sign().div(n.z.abs().max(.24))).mul(span/range)
  for(let i=0;i<probes;i++){
    const at=i===0?q:q.add(disk(axis,i-1,probes-1).mul(search/span))
    const depth=textureLoad(depthTexture,at.mul(mapSize.x)).r
    const receiver=cutout||i===0?z:z.add(dot(gradient,at.sub(q)))
    const gap=depth.sub(receiver).mul(range).toVar()
    // Exclude the receiver itself, especially on shallow, grazing faces.
    const hit=gap.greaterThan(i===0?texel*.5:search*1.15)
    sum.addAssign(hit.select(gap,0))
    count.addAssign(hit.select(1,0))
  }
  const gap=sum.div(count.max(1))
  const radius=gap.mul(.011).add(texel*(detail?.85:1.15)).min(Math.max(.118,texel*2.5)).div(span)
  const total=float(0).toVar()
  for(let i=0;i<taps;i++){
    const shift=disk(axis,i,taps,1.57).mul(radius)
    const receiver=cutout?z:z.add(dot(gradient,shift))
    total.addAssign(texture(depthTexture,q.add(shift)).compare(receiver))
  }
  return total.mul(1/taps)
})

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
  if(stage.backend==='WebGPU'){
    sun.shadow.filterNode=penumbra(sun)
    far.shadow.filterNode=penumbra(far)
  }
  // The planar river and mirror deliberately reuse the main camera's maps.
  let refresh=true,last=-Infinity
  const centre=new Vector3(),source=new Vector3()
  Object.defineProperty(far.shadow,'autoUpdate',{get:()=>refresh&&sun.shadow.autoUpdate,configurable:true})
  const focus=uniform(new Vector3()).setGroup(renderGroup)
  const detail=shadow(sun),valley=shadow(far)
  sun.shadow.shadowNode=Fn(()=>{
    const delta=positionWorld.sub(focus),r2=dot(delta,delta).toVar()
    // Skylight is installed after the split cameras, before shader build.
    // Only the overlap needs both the second map and the surveyed horizon.
    const result=vec3(1).toVar()
    If(r2.lessThan(17*17),()=>{
      result.assign(vec3(detail))
    }).ElseIf(r2.lessThan(22*22),()=>{
      result.assign(mix(vec3(detail),vec3(valley),smoothstep(17*17,22*22,r2)))
    }).Else(()=>{
      If(r2.greaterThan(113*113),()=>{result.assign(vec3(stage.skylight.horizon))})
      If(r2.lessThan(139*139),()=>{
        result.assign(mix(vec3(valley),result,smoothstep(113*113,139*139,r2)))
      })
    })
    return result
  })()
  return {far,focus,update(dir,point,capture=false){
    focus.value.copy(point)
    // Only the distant map may be reused. Keep its matrix and depth together.
    // Invalidate on a cut, weather scrub or an animation reset even at rest.
    const elapsed=stage.time-last
    const {budget}=stage
    // At 314 m the outer map has an 18 m guard band beyond the last
    // shaded receiver. Keep the 46 m contact cascade live every frame.
    // A three-metre move or 67 ms of moving casters requests a new map.
    const interval=budget?.live?1/15:flags.stagger&&capture?1/30:1/60
    const due=budget?.cut||!flags.reuse||!Number.isFinite(elapsed)||elapsed<0||elapsed>=interval-1e-6||
      centre.distanceToSquared(point)>(budget?.live?9:.64)||source.distanceToSquared(dir)>4e-7
    refresh=due&&(!budget||budget.claim(VALLEY))
    if(!refresh)return
    last=stage.time
    centre.copy(point);source.copy(dir)
    alignSun(far,dir,point)
    far.updateMatrixWorld();far.target.updateMatrixWorld()
  }}
}
