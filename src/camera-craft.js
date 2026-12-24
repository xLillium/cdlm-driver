import {Data3DTexture,DataUtils,HalfFloatType,LinearFilter,NodeUpdateType,StorageBufferAttribute,StorageTexture,Vector2} from 'three/webgpu'
import {TemporalAA} from './taa-craft.js'
import {Fn,If,uniform,wgslFn,workgroupArray,workgroupBarrier,invocationLocalIndex,storage,
  sampler,texture,storageTexture,texture3DLevel,globalId,ivec2,vec4,
  exp2,log2,rtt,uv,screenSize} from 'three/tsl'

// RGB carries scattered light, alpha carries log2 scene luminance. Extract
// energy BEFORE the first box filter, so a subpixel glint survives. White
// paint and the body of a cloud stay below the daylight threshold. Only
// its sunward crests, the aureole and true specular glints seed glare.
const negative=wgslFn(`
fn negative(p: vec2i, extent: vec2f, night: f32, hdr: texture_2d<f32>,
            dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p >= vec2i(textureDimensions(dst)))) { return; }
  var sum = vec4f(0);
  for (var i=0; i<16; i++) {
    let q = min(p*4 + vec2i(i&3,i>>2),vec2i(extent)-1);
    let c = clamp(textureLoad(hdr,q,0).rgb,vec3f(0),vec3f(64));
    let y = dot(c,vec3f(.2126,.7152,.0722));
    // At night a hot tungsten filament can saturate the red photosites
    // first. Threshold linear sensor energy in either case.
    let onset = mix(1.7,1.35,night);
    let energy = max(y,night*.92*c.r*smoothstep(.72,1.14,y));
    let excess = max(energy-onset,0.);
    let scatter = excess * smoothstep(0.,mix(1.58,.53,night),excess) / (1.+excess*.10);
    sum += vec4f(c * (scatter/max(onset,energy)),log2(max(.001,y)));
  }
  textureStore(dst,p,sum*.0625);
}`)

const reduce=wgslFn(`
fn cameraReduce(p: vec2i, extent: vec2f, src: texture_2d<f32>,
                dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p >= vec2i(textureDimensions(dst)))) { return; }
  var sum = vec4f(0);
  for (var i=0; i<16; i++) {
    sum += textureLoad(src,min(p*4 + vec2i(i&3,i>>2),vec2i(extent)-1),0);
  }
  textureStore(dst,p,sum*.0625);
}`)

// The scene uses relative lighting units. Express the reflected-light
// meter (K=12.5) relative to a calibrated middle grey under each sky.
// The absolute EV100 offset cancels when taking the difference in stops.
const meter=wgslFn(`
fn meter(lane: u32, extent: vec2f, source: texture_2d<f32>) -> vec2f {
  let size = vec2u(extent);
  var sum = vec2f(0);
  for (var i=lane; i<size.x*size.y; i+=128u) {
    let p = vec2u(i%size.x,i/size.x);
    let l = textureLoad(source,p,0).a;
    let d = ((vec2f(p)+.5)/extent - vec2f(.5,.58))*vec2f(2.9,3.8);
    let w = (.07+exp2(-dot(d,d))) * smoothstep(-9.,-5.8,l) * (1.-smoothstep(-.85,.32,l));
    sum += vec2f(l,1.)*w;
  }
  return sum;
}`)

const adapt=wgslFn(`
fn adapt(moments: vec2f, history: f32, dt: f32, night: f32, dusk: f32, cover: f32) -> f32 {
  let grey = mix(.084+.002*dusk+.014*cover,.023,night);
  let error = log2(grey)-moments.x/max(.0001,moments.y);
  let limit = mix(.36-.09*cover,.105,night);
  // Quantize the target, never the integrator. A few half-float roundoff
  // differences in moving glass cannot perturb the whole display ramp.
  let targetEV = limit*tanh(error*.69)*smoothstep(0.,1.,moments.y);
  let goal = round(targetEV*2048.)/2048.;
  let rate = select(1.42,4.6,goal<history);
  let ev = select(goal,mix(history,goal,1.-exp(-dt*rate)),dt>0.);
  return clamp(ev,-limit,limit);
}`)

function eye(source,extent,dt,optics,state){
  const {night,dusk,overcast}=optics
  const history=storage(state,'float',1).element(0)
  // One workgroup, one writer, fixed addition order even across camera cuts.
  return Fn(()=>{
    const lane=invocationLocalIndex
    const bins=workgroupArray('vec2',128)
    bins.element(lane).assign(meter(lane,extent,texture(source)))
    for(let stride=64;stride>0;stride>>=1){
      workgroupBarrier()
      If(lane.lessThan(stride),()=>{
        bins.element(lane).addAssign(bins.element(lane.add(stride)))
      })
    }
    If(lane.equal(0),()=>{
      history.assign(adapt(bins.element(lane),history,dt,night,dusk,overcast))
    })
  })().compute([1,1,1],[128,1,1]).setName('Camera eye')
}

// Low-frequency cross-bilateral base. Every octave compares with the
// SAME fine-scale guide. Long-range taps cannot bridge a shadow boundary.
// Carry a broad, nearly isotropic veil in the spare RGB channels.
const base=wgslFn(`
fn cameraBase(p: vec2i, extent: vec2f, fine: texture_2d<f32>, mid: texture_2d<f32>,
              far: texture_2d<f32>, linearTap: sampler, dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p >= vec2i(textureDimensions(dst)))) { return; }
  let guide = textureLoad(fine,p,0).a;
  var accum = vec2f(guide,1.);
  var veil = vec3f(0);
  for (var i=0; i<9; i++) {
    let off = vec2i(i%3,i/3)-1;
    let tent = exp2(-dot(vec2f(off),vec2f(off)));
    let a = textureLoad(fine,clamp(p+off,vec2i(0),vec2i(extent)-1),0);
    let m = min((vec2f(p)+.5)*.25+vec2f(off),ceil(extent*.25)-.5);
    let f = min((vec2f(p)+.5)*.0625+vec2f(off),ceil(extent*.0625)-.5);
    let b = textureSampleLevel(mid,linearTap,m/vec2f(textureDimensions(mid)),0.);
    let c = textureSampleLevel(far,linearTap,f/vec2f(textureDimensions(far)),0.);
    let l = vec3f(a.a,b.a,c.a);
    let diff = l-guide;
    let w = tent*vec3f(.5,1.3,1.)*exp2(-.61*diff*diff);
    accum += vec2f(dot(l,w),dot(vec3f(1),w));
    veil += (b.rgb*.38+c.rgb*.62)*tent;
  }
  textureStore(dst,p,vec4f(veil*.25,accum.x/accum.y));
}`)

// Convolve the diaphragm's six short rays, then spread the horizontal
// pair with a wider cylindrical element. Successive kernels overlap so
// an isolated point makes a continuous line, even at grazing incidence.
const rays=wgslFn(`
fn cameraRays(p: vec2i, extent: vec2f, src: texture_2d<f32>,
              line: texture_storage_2d<rgba16float, write>,
              star: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p >= vec2i(textureDimensions(line)))) { return; }
  var h = vec3f(0);
  var cross = vec3f(0);
  for (var i=-6; i<=6; i++) {
    let w = exp2(-.48*abs(f32(i)));
    let x = p+vec2i(i,0);
    let a = p+vec2i(i,i);
    let b = p+vec2i(i,-i);
    if (all(x>=vec2i(0)) && all(x<vec2i(extent))) { h += textureLoad(src,x,0).rgb*w; }
    if (all(a>=vec2i(0)) && all(a<vec2i(extent))) { cross += textureLoad(src,a,0).rgb*w; }
    if (all(b>=vec2i(0)) && all(b<vec2i(extent))) { cross += textureLoad(src,b,0).rgb*w; }
  }
  textureStore(line,p,vec4f(h*.186,0));
  textureStore(star,p,vec4f((cross+h)*.062,0));
}`)

const print=wgslFn(`
fn cameraPrint(p: vec2i, extent: vec2f, night: f32, line: texture_2d<f32>, star: texture_2d<f32>,
               base: texture_2d<f32>, dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p >= vec2i(textureDimensions(dst)))) { return; }
  var streak = vec3f(0);
  for (var i=-6; i<=6; i++) {
    let q = p+vec2i(i*4,0);
    if (all(q>=vec2i(0)) && all(q<vec2i(extent))) {
      streak += textureLoad(line,q,0).rgb*exp2(-.4*abs(f32(i)));
    }
  }
  let field = textureLoad(base,p,0);
  let rays = textureLoad(star,p,0).rgb*.21 + streak*.041;
  let glow = field.rgb*mix(vec3f(.112,.1,.083),vec3f(.078,.071,.061),night) + rays*(1.-night*.71);
  textureStore(dst,p,vec4f(glow,field.a));
}`)

// Store both domain and range in log(1 + 64 x). Trilinear interpolation
// then reproduces a neutral ramp without the convex bias of linear RGB
// outputs on an exponentially spaced lattice. Black has its own vertex.
const span=Math.log2(1+64*32)

// The print. A straight section steeper than the negative, a long toe, and
// extra density range above diffuse white so ACES receives enough energy to
// leave paper white on a cloud rim. This is the only highlight rolloff in
// the chain. Linear in, linear out.
export const GREY=.23
function density(y){
  const stops=Math.log2(Math.max(y,1e-6)/GREY)
  const white=Math.max(0,Math.min((stops-.9)/1.75,1))
  const push=stops<0?-.62*(1-Math.exp(.34*stops)):
    Math.min(.19*stops,.6)+.95*white*white*(3-2*white)
  return y*2**push
}
// Base fog opens the deepest tones. It is light added equally to all three
// dye layers, never a gain on their colour. Unexposed black stays black.
const fog=dense=>.008*Math.exp(-dense/.012)*(1-Math.exp(-dense/.0008))
export function filmCurve(y){
  const dense=density(y)
  return dense+fog(dense)
}
export function stock(){
  const data=new Uint16Array(32**3*4)
  const axis=Array.from({length:32},(_,i)=>(2**(span*i/31)-1)/64)
  const code=x=>Math.log2(1+64*Math.max(x,0))
  const encode=x=>DataUtils.toHalfFloat(code(x))
  const ramp=x=>{
    const t=Math.max(0,Math.min(x,1))
    return t*t*(3-2*t)
  }
  let i=0
  for(const b of axis)for(const g of axis)for(const r of axis){
    const peak=Math.max(r,g,b,.0001)
    const sky=ramp((b-g)/peak*2.7)*ramp((g-r)/peak*3.1)
    const leaf=ramp((g-b)/peak*2.5)*ramp((g-r)/peak*3.8)
    const enamel=ramp((Math.min(g,b)-r)/peak*1.6)*(1-sky)
    // Work along opponent axes. Keep the olive component in greenery,
    // move cyan enamel gently toward peacock blue and temper electric blues.
    const red=r+leaf*.062*g+sky*.014*b
    const green=g*(1-.038*leaf+.032*sky-.016*enamel)
    const blue=b*(1-.125*sky+.044*enamel)+leaf*.025*g
    const negative=.2126*red+.7152*green+.0722*blue
    const dense=density(negative),grey=dense+fog(dense)
    // Scale colour by the density alone. A neutral sample in the first cell
    // also reads its tinted corners, so those vertices carry no dye and
    // interpolation brings the colour in across the second cell.
    const print=negative>0?dense/negative:0
    const dye=peak>axis[1]?1:0
    // AgX-inspired inset and outset around the neutral axis. Fade the
    // outset with exposure, avoiding independent channel shoulders that
    // turn amber into lemon or erase the hue of saturated tail lights.
    const inset=x=>grey+(x*print-dense)*.78
    const shoulder=ramp((Math.log2(inset(peak)*.34+grey*.66+.01)+1.2)/4.6)
    const chroma=1-.044*sky-.118*leaf
    // Warm stone and cloud rims keep their hue well into the shoulder.
    // Only the last stops, where every dye layer is dense, go to white.
    const paper=ramp((Math.log2(grey+.01)-.2)/2.4)
    const outset=chroma*(1-.36*shoulder-.17*shoulder*shoulder)*(1-.62*paper)/.78
    const channel=x=>encode(grey+(inset(x)-grey)*outset*dye)
    data[i++]=channel(red);data[i++]=channel(green);data[i++]=channel(blue)
    // Alpha holds the base fog alone, in the same log domain. Taking it out
    // after dark restores the neutral, monotone ramp of the dense print.
    data[i++]=DataUtils.toHalfFloat(code(grey)-code(dense))
  }
  const lut=new Data3DTexture(data,32,32,32)
  lut.name='Touraine 35 mm'
  lut.type=HalfFloatType
  lut.minFilter=lut.magFilter=LinearFilter
  lut.needsUpdate=true
  return lut
}

// Let pale tuffeau keep its own warmth. Only a strong yellow bounce
// needs the full sky correction, tapering out again on saturated dyes.
export const stoneCooling=wgslFn(`
fn stoneCooling(yellow: f32) -> f32 {
  return smoothstep(.2,.5,yellow)*(1.-smoothstep(.62,.88,yellow));
}`)

const expose=wgslFn(`
fn expose(rgb: vec3f, field: vec4f, ev: f32, night: f32, dusk: f32, cover: f32,
          z: f32, shade: vec3f, key: vec3f, look: vec2f, ray: vec2f) -> vec3f {
  let y = max(dot(rgb,vec3f(.2126,.7152,.0722)),.00001);
  let l = log2(y);
  let diff = field.a-l;
  // Joint upsampling falls back to the pixel's own zone at a silhouette.
  // Compress only the base. Make no lift at the black point or in the sky.
  let base = l+diff*exp2(-.64*diff*diff);
  let sky = smoothstep(820.,1850.,z);
  let anchor = smoothstep(-8.1,-5.45,l);
  // Under a clear sun, let cast shadows fall where the light leaves them
  // and open only the deepest tones. Low sun and night keep a longer toe.
  let lift = mix(.12,.34,max(dusk,night));
  let shadow = (lift*(1.-smoothstep(-5.3,-2.36,base))+.1*(1.-smoothstep(-6.6,-4.7,base)))*anchor;
  let bright = smoothstep(-1.96,.14,base);
  // Print the open shade of a sunlit street down a third of a stop. The
  // window closes before the deep tones, so it can never crush the toe.
  let fall = .32*smoothstep(-4.3,-3.,base)*(1.-smoothstep(-2.3,-1.,base))*(1.-dusk);
  let shoulder = mix(.27,.42,dusk)*bright*(1.-smoothstep(.7,3.8,l));
  // Return stone courses and cloud billows lost to the base shoulder.
  let textureEV = clamp(.39*bright*(l-base),-.42,.3);
  let local = (shadow-shoulder-fall+textureEV)*(1.-sky)*(1.-night*.91)*(1.-cover*.72);
  // Hold the evening sky back like a graduated filter, so its cobalt
  // stays on the straight part of the print above the warm horizon.
  let global = ev*anchor*(1.-sky*.73)*(1.-.77*bright)-.55*sky*dusk*(1.-cover);
  let detail = smoothstep(32.,228.,z)*(1.-sky);
  let sat = min(look.x-detail*.25,y/max(y-min(min(rgb.r,rgb.g),rgb.b),.00001));
  let chroma = mix(vec3f(y),rgb,sat);
  // Preserve the key/fill relationship from ColourScript. Ease blue
  // spill on dark neutral stone and suppress rose haze at low sun.
  let split = mix(shade,key,smoothstep(.037,.593,y));
  // The last sun reaches cloud after the ground has lost it. Part the
  // lit rims from the clear upper sky without another tint on the street.
  let dome = mix(vec3f(.87,.97,1.09),vec3f(1.12,1.,.77),smoothstep(.27,.61,y));
  let wb = mix(split,vec3f(1.),.24-.12*dusk)*mix(vec3f(1.),dome,sky*dusk*(1.-cover));
  let violet = max(0.,min(chroma.r,chroma.b)-chroma.g);
  let gold = max(0.,chroma.r-chroma.b)*smoothstep(.15,.55,chroma.g/max(chroma.r,.001));
  let blue = max(0.,chroma.b-chroma.g);
  // On stone, rose haze falls back to skylight. In the clouds the same
  // rose is beam light, so take the excess from blue and leave apricot.
  let rose = violet*mix(vec3f(-.46,.39,0.),vec3f(.24,.13,-.78),sky);
  let balance = (rose+vec3f(-.14*blue,.081*gold+.085*blue,-.032*gold))*dusk;
  // Pale stone in open shade answers to the sky, not to the lit street it
  // faces. Take back the yellow of that bounce in the middle tones only.
  // Timber, brick and leather are too saturated to be stone, and asphalt
  // is too dark, so both keep the light they have.
  let yellow = (chroma.r-chroma.b)/max(chroma.r,.001);
  let shaded = smoothstep(-4.5,-3.3,base)*(1.-smoothstep(-2.,-1.,base));
  let open = shaded*(1.-dusk)*(1.-night)*(1.-cover)*(1.-sky);
  let cool = stoneCooling(yellow);
  let skylit = mix(vec3f(1.),vec3f(.86,1.01,1.32),open*cool);
  // Give back part of the street's exposure fall on pale warm stone.
  let pale = smoothstep(.06,.2,yellow)*(1.-smoothstep(.26,.46,yellow));
  let bounce = .21*open*pale;
  let cos2 = 1./(1.+.068*dot(ray,ray));
  let light = (chroma+balance)*wb*skylit*exp2(global+local+bounce) + field.rgb;
  return clamp(light*(look.y*cos2*cos2),vec3f(0),vec3f(32));
}`,[stoneCooling])

// Five-tap FidelityFX CAS in display space. Shared luma weights keep
// coloured lettering registered. Limit the negative lobe at silhouettes
// and constrain the result to the original local channel envelope.
const resolve=wgslFn(`
fn cameraResolve(at: vec2f, size: vec2f, src: texture_2d<f32>, linearTap: sampler) -> vec4f {
  let p = vec2i(at*size);
  let end = vec2i(size)-1;
  let c = textureLoad(src,p,0).rgb;
  let n = textureLoad(src,max(vec2i(0),p-vec2i(0,1)),0).rgb;
  let s = textureLoad(src,min(end,p+vec2i(0,1)),0).rgb;
  let e = textureLoad(src,min(end,p+vec2i(1,0)),0).rgb;
  let w = textureLoad(src,max(vec2i(0),p-vec2i(1,0)),0).rgb;
  let low = min(c,min(min(n,s),min(e,w)));
  let high = max(c,max(max(n,s),max(e,w)));
  let y = vec3f(.2126,.7152,.0722);
  let lo = dot(low,y);
  let hi = dot(high,y);
  let amp = sqrt(saturate(min(lo,1.-hi)/max(.001,hi)));
  // Recover the low-contrast detail attenuated by temporal integration.
  // Turn the lobe off earlier at bright sky and lettering boundaries.
  let weight = -.158*amp*(1.-smoothstep(.118,.36,hi-lo));
  var result = clamp((c+(n+s+e+w)*weight)/(1.+4.*weight),low,high);
  let radius = at*2.-1.;
  let r2 = dot(radius,radius);
  // Keep the central 70% achromatic. At the corner the red-to-blue
  // separation is .64 display pixel, independent of resolution.
  if (r2>.98) {
    let delta = normalize(radius*size)*(.32*smoothstep(.98,2.,r2))/size;
    result.r += textureSampleLevel(src,linearTap,at+delta,0.).r-c.r;
    result.b += textureSampleLevel(src,linearTap,at-delta,0.).b-c.b;
  }
  // Static interleaved gradient dither in units of one display code.
  let a = fract(52.982*fract(dot(vec2f(p),vec2f(.06711056,.00583715))));
  let b = fract(47.231*fract(dot(vec2f(p),vec2f(-.009395,.073759))));
  let grain = a+b-1.;
  result += grain*(1.03-.25*smoothstep(.02,.43,dot(c,y)))/255.;
  return vec4f(saturate(result),1.);
}`)

export class CameraCraft {
  constructor(stage,image,sceneLight){
    const {renderer,optics,camera}=stage
    // Measure the resolved image including the wet street, shutter and
    // participating media. Its grid is always the output grid, even when
    // the MSAA street occupies a smaller viewport during a drive.
    const hdr=this.hdr=rtt(sceneLight,null,null,{depthBuffer:false,count:optics.inspector?2:1})
    hdr.renderTarget.texture.name='Camera HDR resolve'
    // Keep the RTT as the scheduling dependency. Only the linear street
    // enters temporal history, never shutter blur, wet glass or glare.
    const taa=optics.taa=new TemporalAA(stage,image,hdr)
    const exposeFrame=optics.shutter.connect(stage,image,hdr)
    const glazing=optics.rainGlass
    glazing?.connect(stage,image,hdr)
    const processed=this.processed=texture(optics.shutter.result)
    const resolved=this.resolved=uniform(0)
    const source=texture(hdr.value)
    const resources=[],passes=[]
    const allocate=(name,scale=4)=>{
      const t=new StorageTexture(1,1)
      t.generateMipmaps=false
      t.type=HalfFloatType;t.name='Camera '+name
      t.magFilter=t.minFilter=LinearFilter
      resources.push([t,scale])
      return t
    }
    const fine=allocate('negative'),mid=allocate('street',16),far=allocate('block',64)
    const field=allocate('base'),star=allocate('rays'),line=allocate('streak')
    const result=allocate('optics')
    const extent=this.extent=uniform(new Vector2())
    const dt=uniform(0),state=new StorageBufferAttribute(1,1)
    const sizes=[4,16,64].map(scale=>extent.div(scale).ceil())
    const grids=sizes.map(()=>[1,1,1])
    const write=t=>storageTexture(t).toWriteOnly()
    const add=(name,level,kernel,...args)=>{
      const node=kernel(ivec2(globalId.xy),...args)
      passes.push(node.compute(grids[level],[8,8,1]).setName('Camera '+name))
    }
    add('negative',0,negative,extent,optics.night,source,write(fine))
    add('street',1,reduce,sizes[0],texture(fine),write(mid))
    add('block',2,reduce,sizes[1],texture(mid),write(far))
    passes.push(eye(mid,sizes[1],dt,optics,state))
    const middle=texture(mid)
    add('bilateral',0,base,sizes[0],texture(fine),middle,texture(far),sampler(middle),write(field))
    add('diffraction',0,rays,sizes[0],texture(fine),write(line),write(star))
    add('anamorphic',0,print,sizes[0],optics.night,texture(line),texture(star),texture(field),write(result))
    passes.name='Camera metering and glare'
    optics.kernels.push(...passes)
    this.ev=storage(state,'float',1).toReadOnly().element(0)
    this.result=texture(result)
    this.grid=uniform(new Vector2())
    this.lut=stock()
    this.outputs=[hdr]

    // r187 isolates bindings by render nesting depth. A street pass below
    // the grade RTT, and one below the extra photo RTT, each rebuild every
    // object-specific instancing graph. Submit the same PassNode at depth
    // zero as in prepareDrive, keeping all its MRT and post-resolve hooks.
    image.updateBeforeType=NodeUpdateType.NONE
    let elapsed,glass,exposure,objects
    this.begin=()=>{
      elapsed=stage.time-taa.time
      taa.begin(stage)
      if(taa.locked)return
      try{
        optics.nightAir?.update()
        image.updateBefore(stage)
      }catch(error){
        optics.viewport.restore(camera)
        throw error
      }
    }
    const draw=hdr.updateBefore.bind(hdr)
    hdr.updateBefore=frame=>{
      // Reuse the converged negative, including wet cockpit glass. The
      // still lens, pupil, focus and white balance remain live downstream.
      const shutter=optics.lens.active?0:optics.shutter.travel.value.w
      const traffic=optics.lens.active?0:optics.shutter.objectExposure
      if(taa.locked&&glass===glazing?.active&&exposure===shutter&&objects===traffic)return
      if(!taa.locked){
        try{
          draw(frame)
        }finally{
          optics.viewport.restore(camera)
        }
        taa.render()
      }
      // Refract the exposed world, never drag a stationary bead through
      // the street's motion vectors. Meter and grade the same wet negative.
      glass=glazing?.active
      exposure=shutter
      objects=traffic
      const street=exposeFrame(taa.result)
      source.value=glass?glazing.render(street):street
      resolved.value=source.value===hdr.value?0:1
      if(resolved.value)processed.value=source.value
      // Simulation time, never wall time. Replaying a frozen tick, entering
      // photo mode, teleporting or switching cameras discards history.
      dt.value=taa.sampleCount===1?0:elapsed
      const {width,height}=hdr.renderTarget
      extent.value.set(width,height)
      for(const [t,scale] of resources)t.setSize(Math.ceil(width/scale),Math.ceil(height/scale))
      this.grid.value.set(result.image.width,result.image.height)
      for(let i=0;i<3;i++){
        const pitch=8*4**(i+1)
        grids[i][0]=Math.ceil(width/pitch)
        grids[i][1]=Math.ceil(height/pitch)
      }
      renderer.compute(passes)
    }
    image.addEventListener('dispose',()=>{
      for(const node of passes)node.dispose()
      for(const [t] of resources)t.dispose()
      for(const output of this.outputs)output.dispose()
      state.dispose()
      this.lut.dispose()
    })
  }
  grade(optics){
    const {night,dusk,overcast,shade,key,look}=optics
    const at=uv(),sample=vec4(0).toVar()
    If(this.resolved.greaterThan(0),()=>{
      sample.assign(this.processed.sample(at))
    }).Else(()=>{sample.assign(this.hdr)})
    const size=this.extent.mul(.25)
    const q=at.mul(size).min(size.ceil().sub(.5)).div(this.grid)
    const field=this.result.sample(q).level(0)
    const ray=at.mul(2).sub(1).div(optics.stage.wetStreet.focal)
    const linear=expose(sample.rgb,field,this.ev,night,dusk,overcast,sample.a,shade,key,look,ray)
    const coord=log2(linear.mul(64).add(1)).mul(31/span).add(.5).div(32)
    const film=texture3DLevel(this.lut,coord,0)
    // A night street needs its blacks. Fade the fog, never the dyes.
    const dense=film.rgb.sub(film.a.mul(night)).max(0)
    return vec4(exp2(dense).sub(1).div(64),sample.a)
  }
  finish(display){
    const pre=rtt(display,null,null,{depthBuffer:false})
    pre.renderTarget.texture.name='Camera grade and ACES'
    this.outputs.push(pre)
    return resolve(uv(),screenSize,pre,sampler(pre))
  }
}
