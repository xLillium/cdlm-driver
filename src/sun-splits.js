import {VALLEY} from './frame-budget.js'
import {DirectionalLight,Vector3} from 'three'
import {Fn,If,shadow,positionWorld,dot,uniform,renderGroup,vec2,vec3,smoothstep,mix,
  screenCoordinate,interleavedGradientNoise,cos,sin,texture,samplerComparison,wgslFn,normalWorldGeometry,vec4,lightShadowMatrix} from 'three/tsl'
import {alignSun,SUN_LAYER} from './shadows.js'
import {sunlit} from './shader-demand.js'

function setMap(light,span,size,bias,slope,radius){
  const s=light.shadow,c=s.camera
  s.mapSize.setScalar(size)
  Object.assign(c,{left:-span,right:span,bottom:-span,top:span,near:3,far:300})
  c.layers.set(SUN_LAYER)
  c.updateProjectionMatrix()
  s.bias=bias;s.normalBias=slope;s.radius=radius
}

// Generate the Vogel coordinates once, in double precision, just as for
// the former TSL literals. The shader rotates both disks with a single
// sin/cos pair. Emit literal calls so DXC can schedule independent
// depth reads together without dynamically indexing a per-lane array.
function disk(count,offset=0){
  return Array.from({length:count},(_,i)=>{
    const a=i*2.39996323+offset,r=Math.sqrt((i+.5)/count)
    return `vec2f(${r*Math.cos(a)},${r*Math.sin(a)})`
  })
}

// Each cascade occurs twice in the distance blend. Share the entire
// filter, including its rotated disk, across both control-flow branches.
function filter(span,size,range,cutout){
  const detail=span<100,texel=span/size
  const probes=cutout?3:detail?7:5,taps=cutout?4:detail?16:10
  const search=Math.max(.122,texel*1.8)
  const name=detail?'contactSun':'valleySun'
  const blocker=wgslFn(`
fn ${name}Block(d:texture_depth_2d,q:vec2f,z:f32,b:mat2x2f,s:vec2f,p:vec2f)->vec2f{
  let at=q+(b*p)*${search/span};
  let receiver=${cutout?'z':'z+dot(s,at-q)'};
  let gap=(textureLoad(d,vec2i(at*${size}.),0)-receiver)*${range}.;
  return select(vec2f(0),vec2f(gap,1),gap>${search*1.15});
}`)
  const sample=wgslFn(`
fn ${name}Tap(d:texture_depth_2d,c:sampler_comparison,q:vec2f,z:f32,b:mat2x2f,s:vec2f,r:f32,p:vec2f)->f32{
  let shift=(b*p)*r;
  return textureSampleCompare(d,c,q+shift,${cutout?'z':'z+dot(s,shift)'});
}`)
  // With no blocker in reach the disk is at its smallest, and all sixteen
  // taps with their bilinear footprints fall inside one 4 x 4 block. Four
  // gathers settle the block. If every texel is lit at the depth hardest to
  // light, each tap would return exactly 1. Otherwise take the taps.
  const reach=.85*Math.sqrt((taps-.5)/taps)*1.001
  const open=detail&&!cutout?`
  if(hits.y==0.){
    let block=floor(q*${size}.-${.5+reach})+1.;
    let hard=z-${Math.sign(range)*reach/size}*length(slope);
    let lit=min(
      min(textureGatherCompare(depth,cmp,block/${size}.,hard),
          textureGatherCompare(depth,cmp,(block+vec2f(2,0))/${size}.,hard)),
      min(textureGatherCompare(depth,cmp,(block+vec2f(0,2))/${size}.,hard),
          textureGatherCompare(depth,cmp,(block+vec2f(2,2))/${size}.,hard)));
    if(all(lit==vec4f(1))){return 1.;}
  }`:''
  const searchDisk=disk(probes-1).map(p=>`hits+=${name}Block(depth,q,z,b,slope,${p});`).join('\n  ')
  const filterDisk=disk(taps,1.57).map(p=>`total+=${name}Tap(depth,cmp,q,z,b,slope,radius,${p});`).join('\n  ')
  return wgslFn(`
fn ${name}(depth:texture_depth_2d,cmp:sampler_comparison,coord:vec3f,axis:vec2f,slope:vec2f)->f32{
  let b=mat2x2f(axis,vec2f(-axis.y,axis.x));
  let q=coord.xy;
  let z=coord.z;
  let centre=(textureLoad(depth,vec2i(q*${size}.),0)-z)*${range}.;
  var hits=select(vec2f(0),vec2f(centre,1),centre>${texel*.5});
  ${searchDisk}${open}
  let gap=hits.x/max(hits.y,1.);
  let radius=min(gap*.011+${texel*(detail?.85:1.15)},${Math.max(.118,texel*2.5)})/${span}.;
  var total=0.;
  ${filterDisk}
  return total*${1/taps};
}`,[blocker,sample])
}

function penumbra(light){
  const filters=new Map()
  return Fn(({depthTexture,shadowCoord,shadow},builder)=>{
    const {camera,mapSize}=shadow
    const span=camera.right-camera.left
    const range=(camera.far-camera.near)*(builder.renderer.reversedDepthBuffer?1:-1)
    const cutout=builder.material.alphaTest>0
    if(!filters.has(cutout))filters.set(cutout,filter(span,mapSize.x,range,cutout))
    const angle=interleavedGradientNoise(screenCoordinate.xy).mul(2*Math.PI)
    const axis=vec2(cos(angle),sin(angle))
    // Follow the receiver plane except on folded leaf cards.
    const n=lightShadowMatrix(light).mul(vec4(normalWorldGeometry,0)).xyz.mul(vec3(span,span,range))
    const gradient=vec2(n.x.negate(),n.y).mul(n.z.sign().div(n.z.abs().max(.24))).mul(span/range)
    const map=texture(depthTexture)
    return filters.get(cutout)(map,samplerComparison(map),shadowCoord,axis,cutout?vec2(0):gradient)
  })
}

// On fast panels let the nearest map cover one additional short tick
// under load. Keep the matrix and depth together. A sunny car has a
// sharp contact edge, so use a tighter displacement limit in daylight.
export class ContactShadow {
  origin=new Vector3()
  light=new Vector3()
  time=-Infinity
  reuse(stage){
    const {budget,sun,sunVector,focus,time,frame}=stage
    const elapsed=time-this.time
    const reach=stage.hour>.9?.18:.048
    if(budget.live&&stage.fastDrive&&stage.optics.sceneScale<1&&
       !stage.splits.far.shadow.autoUpdate&&sun.shadow.autoUpdate&&!sun.shadow.needsUpdate&&
       frame===this.frame+1&&this.map&&this.map===sun.shadow.map?.depthTexture&&
       elapsed>0&&elapsed<.012&&this.origin.distanceToSquared(focus)<reach*reach&&
       this.light.distanceToSquared(sunVector)<1e-8)return true
    this.origin.copy(focus)
    this.light.copy(sunVector)
    this.map=sun.shadow.map?.depthTexture
    this.frame=frame
    this.time=time
    return false
  }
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
  sun.shadow.shadowNode=Fn(builder=>{
    const delta=positionWorld.sub(focus),r2=dot(delta,delta).toVar()
    // Evaluate each cascade in a single place. All overlap pixels still
    // use exactly the two original samples and smoothstep endpoints.
    const result=vec3(1).toVar()
    const cast=()=>{
      If(r2.lessThan(22*22),()=>{result.assign(vec3(detail))})
      If(r2.greaterThan(113*113),()=>{result.assign(vec3(stage.skylight.horizon))})
      If(r2.greaterThanEqual(17*17).and(r2.lessThan(139*139)),()=>{
        const remote=vec3(valley).toVar()
        If(r2.lessThan(22*22),()=>{
          result.assign(mix(result,remote,smoothstep(17*17,22*22,r2)))
        }).Else(()=>{
          result.assign(mix(remote,result,smoothstep(113*113,139*139,r2)))
        })
      })
      if(!builder.material.alphaTest&&!builder.material.alphaToCoverage)stage.canopy?.shade(result,r2)
    }
    // A face turned away from the sun multiplies all of this by zero.
    const lit=stage.backend==='WebGPU'&&sunlit(builder.context.lightingModel,sun)
    if(lit)If(lit,cast)
    else cast()
    return result
  })()
  return {far,focus,contact:new ContactShadow(),update(dir,point,capture=false){
    focus.value.copy(point)
    // Keep the distant matrix and depth together.
    // Invalidate on a cut, weather scrub or an animation reset even at rest.
    const elapsed=stage.time-last
    const {budget}=stage
    // At 314 m the outer map has an 18 m guard band beyond the last
    // shaded receiver. The 46 m contact cascade has its own motion limits.
    // In a wet moonlit scene the distant penumbra is much fainter.
    // Allow one more 60 Hz tick there. Motion and sun changes still
    // invalidate this map at the same spatial thresholds.
    const interval=budget?.live?(stage.hour>.9&&stage.rain>.7?5/60:4/60):flags.stagger&&capture?1/30:1/60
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
