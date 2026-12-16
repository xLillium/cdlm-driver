import {HalfFloatType,StorageTexture,Quaternion,Vector2,Vector3,Vector4} from 'three/webgpu'
import {Fn,If,Return,uniform,uniformTexture,storageTexture,textureLoad,textureStore,
  globalId,vec2,vec3,ivec2,wgslFn,sampler} from 'three/tsl'
import {reprojection} from './motion-craft.js'

function radical(i,base){
  let x=0
  for(let f=1/base;i>0;f/=base,i=Math.floor(i/base))x+=(i%base)*f
  return x-.5
}
const halton=Array.from({length:16},(_,i)=>[radical(i+1,2),radical(i+1,3)])

// Bounded Karis domain. YCoCg's Y is also the luminance used for the
// reversible shoulder. It stays linear in each temporal sample's weight.
const encode=wgslFn(`
fn taaEncode(rgb: vec3f) -> vec3f {
  let c = clamp(rgb,vec3f(0),vec3f(65504));
  let y = dot(c,vec3f(.25,.5,.25));
  return vec3f(y,.5*(c.r-c.b),c.g-y)/(1.+y);
}`)

// Combine the positive middle lobes into a hardware bilinear tap. Omit
// the four corner products, renormalise the remaining cross, then limit
// undershoot/overshoot relative to the central footprint in linear HDR.
const historySample=wgslFn(`
fn taaHistory(q: vec2f, inv: vec2f, src: texture_2d<f32>, tap: sampler) -> vec3f {
  let base = floor(q-.5)+.5;
  let f = q-base;
  let a = -.5*f*(1.-f)*(1.-f);
  let d = -.5*f*f*(1.-f);
  let c = f*(.5+f*(2.-1.5*f));
  let mid = 1.-a-d;
  let uv = (base+c/mid)*inv;
  let lo = (base-1.)*inv;
  let hi = (base+2.)*inv;
  let center = textureSampleLevel(src,tap,uv,0.).rgb;
  let left = textureSampleLevel(src,tap,vec2f(lo.x,uv.y),0.).rgb;
  let right = textureSampleLevel(src,tap,vec2f(hi.x,uv.y),0.).rgb;
  let top = textureSampleLevel(src,tap,vec2f(uv.x,lo.y),0.).rgb;
  let bottom = textureSampleLevel(src,tap,vec2f(uv.x,hi.y),0.).rgb;
  let lobes = ((left-center)*a.x+(right-center)*d.x)*mid.y +
              ((top-center)*a.y+(bottom-center)*d.y)*mid.x;
  let limit = .32*center+.001;
  return center + clamp(lobes/(1.-(a.x+d.x)*(a.y+d.y)),-limit,limit);
}`)

const resolve=wgslFn(`
fn taaResolve(p: vec2i, size: vec2f, c: vec4f, center: vec3f, sum: vec3f, square: vec3f,
              low: vec3f, high: vec3f, farthest: f32,
              at: vec2f, clip: vec4f, layer: f32, nearest: f32, phase: vec4f, offset: vec2f,
              src: texture_2d<f32>, tap: sampler) -> vec4f {
  // History is always on the unjittered native grid. Subtract the motion
  // of the closest sample from the *output* centre, never project the
  // jitter itself or slide every pixel onto the foreground neighbour.
  let here = vec2f(p)+.5;
  let before = clip.xy/max(clip.w,.01)*vec2f(.5,-.5)+.5;
  let motion = (at-before)*size;
  let speed = length(motion);
  let fixed = phase.y>0.;
  let still = fixed || speed<.005;
  let q = select(here-motion,here,still);
  if (phase.x>=1. || (!fixed && (clip.w<=0. || layer==14. || any(q<vec2f(0)) || any(q>=size)))) {
    return c;
  }
  let prev = textureLoad(src,vec2i(q),0);
  var old = prev.rgb;
  if (!still) { old = taaHistory(q,1./size,src,tap); }
  var history = taaEncode(old);
  var alpha = phase.x;
  var confidence = 1.;
  // At fractional scale the nearest raster centre can fall well outside
  // the output pixel. Favour the phases that land close to its centre.
  if (phase.z<1.) {
    confidence = 1.85*exp2(-4.3*dot(offset,offset));
    alpha = alpha*confidence/(1.+alpha*(confidence-1.));
  }
  if (!fixed) {
    let mean = sum/9.;
    let sigma = sqrt(max(square/9.-mean*mean,vec3f(0)));
    let moving = smoothstep(.035,.95,speed);
    let travel = smoothstep(.35,.85,speed);
    let fast = smoothstep(2.,11.,speed);
    // Test the footprint, not an interpolated range. A cable against
    // the sky may occupy just one of these four previous depth samples.
    let depths = textureGather(3,src,tap,q/size);
    let dz = abs(depths-clip.w);
    let zError = min(min(dz.x,dz.y),min(dz.z,dz.w))/(.023+.012*nearest);
    // Detect both sides of a thin moving silhouette. A single matching
    // depth in the gather does not make the rest of that footprint valid.
    let edge = smoothstep(.025,.12,(farthest-nearest)/nearest);
    let mixed = smoothstep(.035,.16,max(max(dz.x,dz.y),max(dz.z,dz.w))/nearest);
    // A subpixel cable can change the MSAA depth sample on a static
    // camera. Its neighbourhood still supports it. A moving foreground
    // or a newly exposed plain wall has no such correspondence.
    let contrast = abs(center.x-history.x);
    let residual = abs(history.x-mean.x);
    let unsupported = smoothstep(1.6,3.8,residual/(sigma.x+.004));
    let disoccluded = smoothstep(.65,2.,zError*(1.+travel));
    let reject = disoccluded*max(moving,unsupported);
    let change = smoothstep(.008,.066,contrast);
    // Fine moving leaves and particles can have the correct camera
    // velocity but an incorrect lighting history, even on a parked car.
    let leaf = smoothstep(.001,.012,center.z)*smoothstep(.012,.062,sigma.x);
    let reactive = change*max(max(phase.w,.34*leaf),unsupported);
    let dynamic = select(0.,.81,layer>=13.);
    let traffic = select(0.,.31+.25*travel,layer>0. && layer<13.);
    let boundary = travel*max(edge*(.56+.38*change),mixed*(.42+.5*change));
    let risk = max(max(dynamic,traffic),max(reactive,boundary));
    let gamma = mix(mix(mix(2.78,1.34,moving),.98,travel),.79,risk);
    // Clip along a ray in opponent space to preserve the hue of lamps.
    let radius = sigma*gamma+vec3f(.002,.0016,.0016);
    let diff = history-mean;
    // Intersect the variance box with actual observations in the
    // direction of the history ray. Retain the wide stationary window.
    let bound = select(mean-low,high-mean,diff>vec3f(0));
    let r = abs(diff)/mix(radius,min(radius,max(bound,vec3f(.00001))),travel);
    history = mean+diff/max(1.,max(r.x,max(r.y,r.z)));
    let response = mix(.0625,.19,moving)+.54*fast;
    alpha = max(alpha,min(.46+.32*fast,response*confidence));
    alpha = mix(alpha,1.,max(reject,risk));
  }
  let v = mix(history,center,alpha);
  let rgb = vec3f(v.x+v.y-v.z,v.x+v.z,v.x-v.y-v.z);
  // Preserve the actual positive range sample for motion and focus.
  return vec4f(clamp(rgb/max(.00001,1.-v.x),vec3f(0),vec3f(65504)),c.a);
}`,[encode,historySample])

function kernel(stage,image,hdr,size,lens,count,phase,history,dst,grid){
  const {viewport,shutter}=stage.optics
  const scale=viewport.bounds.xy,jitter=viewport.jitter
  const previous=reprojection(shutter,count,true)
  const scene=image.getTexture('output')
  const raster=p=>viewport.texel(p,size)
  return Fn(()=>{
    const p=ivec2(globalId.xy),pixel=vec2(p)
    If(pixel.greaterThanEqual(size).any(),()=>{Return()})
    const c=textureLoad(hdr.value,p).toVar()
    const center=encode(c.rgb).toVar()
    const sum=center.toVar(),square=center.mul(center).toVar()
    const low=center.toVar(),high=center.toVar(),farthest=c.a.toVar()
    const closest=vec3(pixel,c.a).toVar()
    // Share nine HDR reads for depth dilation and both colour moments.
    // Keep ties at the centre, important for flat signs and the horizon.
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      if(!x&&!y)continue
      const q=p.add(ivec2(x,y)).clamp(ivec2(0),ivec2(size).sub(1)).toVar()
      const s=textureLoad(hdr.value,q).toVar()
      const v=encode(s.rgb).toVar()
      sum.addAssign(v)
      square.addAssign(v.mul(v))
      low.assign(low.min(v))
      high.assign(high.max(v))
      farthest.assign(farthest.max(s.a))
      closest.assign(s.a.lessThan(closest.z).select(vec3(vec2(q),s.a),closest))
    }
    // At a continuous slope the centre's own depth is a better velocity
    // estimate. Only dilate across an actual foreground discontinuity.
    const front=c.a.sub(closest.z).greaterThan(closest.z.mul(.004).add(.005))
    const guide=front.select(closest,vec3(pixel,c.a)).toVar()
    const texel=raster(guide.xy).toVar()
    const at=texel.add(.5).div(scale.mul(size)).add(jitter.xy).toVar()
    const mask=textureLoad(scene,ivec2(texel)).a.toVar()
    const {clip,layer}=previous(at,guide.z.max(.01),mask,lens)
    const offset=raster(pixel).add(.5).div(scale).add(jitter.xy.mul(size)).sub(pixel.add(.5))
    const result=resolve(p,size,c,center,sum,square,low,high,farthest,
      at,clip,layer,guide.z,phase,offset,history,sampler(history))
    textureStore(dst,p,result).toWriteOnly()
  })().compute(grid,[8,8,1]).setName('Temporal AA')
}

export class TemporalAA {
  position=new Vector3()
  rotation=new Quaternion()
  constructor(stage,image,hdr){
    const {renderer,camera,optics}=stage
    const history=[0,1].map(i=>{
      const t=new StorageTexture(1,1)
      t.name='Temporal HDR '+i
      t.type=HalfFloatType
      return t
    })
    const src=uniformTexture(history[0]),dst=storageTexture(history[1]).toWriteOnly()
    const size=uniform(new Vector2()),lens=uniform(new Vector4())
    const count=uniform(0,'int'),phase=uniform(new Vector4()),grid=[1,1,1]
    const pass=kernel(stage,image,hdr,size,lens,count,phase,src,dst,grid)
    this.reset()
    this.render=()=>{
      const {width,height}=hdr.renderTarget
      for(const t of history)t.setSize(width,height)
      size.value.set(width,height)
      grid[0]=Math.ceil(width/8)
      grid[1]=Math.ceil(height/8)
      const m=camera.projectionMatrix.elements
      lens.value.set(m[0],m[5],m[8],m[9])
      count.value=optics.shutter.count
      this.sampleCount=Math.min(16,this.sampleCount+1)
      phase.value.set(1/this.sampleCount,this.fixed?1:0,optics.viewport.scale,stage.rain*.73)
      renderer.compute(pass)
      const result=dst.value
      dst.value=src.value
      src.value=result
      this.index=(this.index+1)%16
      this.result=result
    }
    image.addEventListener('dispose',()=>{
      pass.dispose()
      for(const t of history)t.dispose()
    })
  }
  reset(){
    this.sampleCount=this.index=0
    this.locked=this.fixed=false
    this.printFrame=undefined
  }
  begin(stage){
    const {camera,optics,time,frame,quality,rain,hour,wetness,shower,paintRain}=stage
    const {viewport:view,shutter}=optics
    const {position,quaternion,fov,near,aspect}=camera
    const dist=this.position.distanceToSquared(position)
    const turn=Math.abs(this.rotation.dot(quaternion))
    const same=dist<1e-14&&turn>1-1e-14&&this.fov===fov
    const elapsed=time-this.time
    const cut=!this.sampleCount||elapsed<0||elapsed>=.25||dist>25||turn<.96||
      this.mode!==shutter.mode||this.near!==near||this.aspect!==aspect||
      (this.fov!==fov&&(fov!==optics.driveFov||Math.abs(this.fov-fov)>1))||
      this.width!==view.w||this.height!==view.h||this.scale!==view.scale||this.quality!==quality||
      Math.abs(rain-this.rain)>.18||Math.abs(hour-this.hour)>.12||Math.abs(wetness-this.wetness)>.18
    // Between simulation updates a manual change to the water layers
    // invalidates the negative. Use one common phase for such edits and
    // keep the resulting print stable until the next world update.
    const film=stage.wetStreet.enabled.value
    const edited=frame===this.frame&&(this.film!==film||this.paint!==paintRain?.enabled||
      this.raining!==shower.mesh.visible||this.fall!==shower.fall.value||this.roof!==shower.level.value)
    const fixed=elapsed===0&&same
    if(cut||edited||fixed&&!this.fixed)this.reset()
    if(edited)this.printFrame=frame
    this.fixed=fixed
    this.locked=fixed&&(this.sampleCount===16||this.printFrame===frame&&this.sampleCount>0)
    this.time=time;this.frame=frame;this.mode=shutter.mode
    this.width=view.w;this.height=view.h;this.scale=view.scale;this.quality=quality
    this.fov=fov;this.near=near;this.aspect=aspect
    this.position.copy(position);this.rotation.copy(quaternion)
    this.rain=rain;this.hour=hour;this.wetness=wetness
    this.film=film;this.paint=paintRain?.enabled;this.raining=shower.mesh.visible
    this.fall=shower.fall.value;this.roof=shower.level.value
    if(!this.locked)view.offset(camera,...halton[this.index])
  }
}
