import {Node,StorageTexture,NearestFilter,HalfFloatType,UnsignedByteType,Vector2,Vector3} from 'three/webgpu'
import {wgslFn,uniform,texture,storageTexture,globalId,ivec2,vec2,vec3,vec4,
  smoothstep,dot,cross,dFdx,dFdy,metalness,roughness,emissive,mix} from 'three/tsl'
import {addGTAO,microContact,skyVisibility,multiBounce,cavitySheen} from './gtao-craft.js'

// Keep the diffuse accumulator (including the probe field) intact. Qualify
// its coverage while the actual per-fragment PBR finish is still available.
// In particular, paint and chrome can share a draw with tyres and rubber.
class DiffuseGate extends Node {
  constructor(light){super('vec4');this.light=light}
  setup(builder){
    const m=builder.material,light=this.light
    // Only the transmitted interior may lose diffuse light through a pane.
    // The attachment blends sqrt(radiance), so use sqrt(transmittance).
    // The main glass colour, Fresnel reflection and opacity stay intact.
    if(m.transparent)return m.envNode&&m.opacityNode?
      vec4(0,0,0,m.opacityNode.oneMinus().saturate().sqrt().oneMinus()):light
    if(m.alphaTest||m.alphaToCoverage)return vec4(light.rgb,light.a.mul(.805))
    if(m.roughness===undefined)return light
    // The top quarter of UNORM8 is above 3/4 MSAA coverage. Encode
    // lights at .78 and the smooth diffuse response between .82 and 1.
    const body=m.userData.polishedPaint||m.userData.fleetSeed!==undefined||m.clearcoatNode
    if(body)return vec4(light.rgb,light.a.mul(.82))
    const matte=smoothstep(.30,.58,roughness).mul(smoothstep(.12,.48,metalness).oneMinus())
    const alpha=matte.mul(.18).add(.82)
    const lamp=dot(emissive,emissive).greaterThan(.0025)
    return vec4(light.rgb,light.a.mul(lamp.select(.78,alpha)))
  }
}

// RGBA16F holds outgoing diffuse radiance and positive linear eye depth.
// RGBA8 stores view normal and sqrt(diffuse luma) for the bilateral guide.
// Derive the slopes *before* rounding Z to half precision. A 2x2 quad on
// a smooth wall would otherwise turn into stripes of stair-step normals.
function seed(logDepth,msaa){
  return wgslFn(`
fn giSeed(cell: vec2i, extent: vec2f, focal: vec2f, clip: vec2f, night: f32,
          hdr: texture_2d<f32>, depth: ${msaa?'texture_depth_multisampled_2d':'texture_depth_2d'}, bounce: texture_2d<f32>,
          light: texture_storage_2d<rgba16float, write>, guide: texture_storage_2d<rgba8unorm, write>) -> void {
  let base = cell * 2;
  if (any(base >= vec2i(extent))) { return; }
  var depths: vec4f;
  var flux: array<vec4f, 4>;
  for (var i = 0; i < 4; i++) {
    let p = min(base + vec2i(i & 1, i >> 1), vec2i(extent)-1);
    let d = textureLoad(depth,p,0);
    let z = ${logDepth?'clip.x * pow(clip.y/clip.x,d)':'clip.x * clip.y / (clip.x + d * (clip.y - clip.x))'};
    depths[i] = z;
    let material = textureLoad(bounce,p,0);
    let response = 4.0 * material.rgb * material.rgb;
    let y = dot(response,vec3f(.2126,.7152,.0722));
    let gate = saturate((material.a-.82)/.18);
    let lamp = step(.766,material.a)*(1.0-step(.797,material.a));
    var color = vec3f(0);
    if (gate+lamp > 0.) { color = max(textureLoad(hdr,p,0).rgb,vec3f(0)); }
    // Transport the excess over the low-frequency fill already supplied
    // by the survey. Only a small fraction of that fill can re-scatter.
    // A hue-preserving shoulder limits highlights *before* the reduction.
    let source = max(color - response * mix(.91,.42,night),vec3f(0));
    let peak = max(max(source.r,source.g),source.b);
    let ceiling = min(1.32, y * 8.0 + .045 + night * .39);
    let soft = ceiling / (ceiling + max(peak - ceiling*.63,0.0));
    let valid = 1.0 - smoothstep(86.0,126.0,z);
    flux[i] = vec4f(source * soft * (gate+lamp), sqrt(y)*(.42+.58*gate)) * valid;
  }
  let z0 = min(min(depths.x,depths.y),min(depths.z,depths.w));
  let w = 1.0 - smoothstep(vec4f(.016),vec4f(.047),(depths-z0)/z0);
  let inv = 1.0 / dot(w,vec4f(1));
  let z = dot(depths,w) * inv;
  let sum = (flux[0]*w.x+flux[1]*w.y+flux[2]*w.z+flux[3]*w.w) * inv;
  let slope = vec2f(dot(depths,vec4f(-1,1,-1,1)),dot(depths,vec4f(1,1,-1,-1)));
  let xy = slope * .25 * extent * focal / z;
  let ray = ((vec2f(base)+1.0)/extent-.5)*vec2f(2,-2)/focal;
  let normal = normalize(vec3f(xy,1.0+dot(xy,ray)));
  let continuity = smoothstep(1.5,3.8,1.0/inv);
  textureStore(light,cell,vec4f(sum.rgb * continuity,z));
  textureStore(guide,cell,vec4f(normal*.5+.5,sum.a * continuity));
}`)
}

const reduce=wgslFn(`
fn giReduce(cell: vec2i, size: vec2f, tolerance: f32,
            src: texture_2d<f32>, normals: texture_2d<f32>,
            light: texture_storage_2d<rgba16float, write>, guide: texture_storage_2d<rgba8unorm, write>) -> void {
  if (any(cell*2 >= vec2i(size))) { return; }
  var radiance: array<vec4f,4>;
  var surface: array<vec4f,4>;
  var nearest = 65504.0;
  for (var i=0; i<4; i++) {
    let p = min(cell*2+vec2i(i&1,i>>1),vec2i(size)-1);
    radiance[i] = textureLoad(src,p,0);
    surface[i] = textureLoad(normals,p,0);
    nearest = min(nearest,radiance[i].a);
  }
  // Reduce only the front layer. Never average a distant sunlit facade
  // into the linear depth or colour of a nearby dark post.
  var a = vec4f(0);
  var b = vec4f(0);
  var count = 0.0;
  for (var i=0; i<4; i++) {
    let w = 1.0-smoothstep(.33,1.0,(radiance[i].a-nearest)/(nearest*tolerance));
    a += radiance[i]*w;
    b += surface[i]*w;
    count += w;
  }
  textureStore(light,cell,vec4f(a.rgb*smoothstep(.7,1.98,count),a.a)/count);
  textureStore(guide,cell,b/count);
}`)

// One bit per equal-solid-angle interval in cos(theta) about the eye.
// Contiguous sectors between the front and back of a finite slab are
// reserved even for black or back-facing emitters. A later hit can only
// contribute in the still-visible sectors, not through an opaque hit.
const horizon=wgslFn(`
fn giHorizon(cell: vec2i, extent: vec2f, focal: vec2f, up: vec3f,
             l0: texture_2d<f32>, n0: texture_2d<f32>, l1: texture_2d<f32>, n1: texture_2d<f32>,
             l2: texture_2d<f32>, n2: texture_2d<f32>, l3: texture_2d<f32>, n3: texture_2d<f32>,
             result: texture_storage_2d<rgba16float, write>, links: texture_storage_2d<rgba16float, write>) -> void {
  let pixel = vec2f(cell)+.5;
  let size = .5 * extent;
  if (any(vec2f(cell) >= size)) { return; }
  let z = textureLoad(l0,cell,0).a;
  let surface = textureLoad(n0,cell,0);
  if (z>100.0 || surface.a<.004) {
    textureStore(result,cell,vec4f(0));
    textureStore(links,cell,vec4f(0));
    return;
  }
  let N = surface.rgb*2.0-1.0;
  let step = vec2f(2,-2)/(size*focal);
  let ray = vec3f((pixel-size*.5)*step,-1);
  let eye = -normalize(ray);
  let origin = ray*z;
  // Two bidirectional slices. Rotate the first azimuth and jitter the
  // logarithmic radii independently, without a frame-dependent phase.
  let noise = fract(52.982 * fract(dot(pixel,vec2f(.06711056,.00583715))));
  let radial = 52.982 * fract(dot(pixel.yx,vec2f(.06711056,.00583715)));
  const directions = 4;
  let phi = 1.57079633 * noise;
  var axis = vec2f(cos(phi),sin(phi));
  var incoming = vec3f(0);
  var obscured = 0.0;
  var moment = vec3f(0);
  var link = vec4f(0);
  for (var side=0; side<directions; side++) {
    let jitter = fract(radial + f32(side)*.381966);
    var radius = 1.14 + jitter*.56;
    var mask = 0u;
    for (var j=0; j<16; j++) {
      let p = pixel+axis*radius;
      if (any(p<vec2f(0)) || any(p>=size)) { break; }
      // Start on adjacent half-resolution texels. Double the footprint
      // every two steps as the radius grows, ending across the viewport.
      // The metric cutoff below applies to actual reconstructed distance.
      let level = clamp((j-3)/2,0,3);
      let scale = f32(1u<<u32(level));
      let q = vec2i(p/scale);
      var source: vec4f;
      switch level {
        case 0: { source=textureLoad(l0,q,0); }
        case 1: { source=textureLoad(l1,q,0); }
        case 2: { source=textureLoad(l2,q,0); }
        default: { source=textureLoad(l3,q,0); }
      }
      radius *= 1.57;
      let centre = (vec2f(q)+.5)*scale;
      let sampleRay = vec3f((centre-size*.5)*step,-1);
      let delta = sampleRay*source.a-origin;
      let r2 = max(dot(delta,delta),1e-8);
      let invR = inverseSqrt(r2);
      let L = delta * invR;
      let distance = r2*invR;
      let ndl = max(0.0,dot(N,L)-.035 - z*.00048*invR);
      let top = dot(L,eye);
      let thickness = min(12.0,.066 + distance*.84);
      let back = delta - eye*thickness;
      let bottom = dot(back,eye)*inverseSqrt(max(dot(back,back),1e-8));
      let bits = vec2u(clamp(vec2f(bottom,top)*16.0+16.5,vec2f(0),vec2f(32)));
      // Handle a full hemisphere explicitly. WGSL shifts wrap at 32.
      let runs = select((vec2u(1)<<min(bits,vec2u(31)))-1u,vec2u(0xffffffffu),bits==vec2u(32));
      let sector = runs.y & ~runs.x;
      let newlyVisible = countOneBits(sector & ~mask);
      mask |= sector;
      let border = min(p,size-p);
      let edge = smoothstep(0.0,.047,min(border.x/size.x,border.y/size.y));
      let area = f32(newlyVisible) * (2.0/32.0) * (2.0/f32(directions));
      let weight = area * ndl * edge * (1.0-smoothstep(21.0,38.0,distance));
      // Coplanar and already hidden samples add nothing from here on.
      if (weight <= 0.) { continue; }
      var face: vec4f;
      switch level {
        case 0: { face=textureLoad(n0,q,0); }
        case 1: { face=textureLoad(n1,q,0); }
        case 2: { face=textureLoad(n2,q,0); }
        default: { face=textureLoad(n3,q,0); }
      }
      let emitting = smoothstep(.01,.43,dot(face.rgb*2.0-1.0,-L));
      let transfer = weight * emitting;
      incoming += source.rgb * transfer;
      if (transfer > link.z && face.a>.025) {
        link = vec4f(centre,transfer,source.a);
      }
      // Only local obstruction modulates the already occluded survey.
      // The first moment bends the surviving sky lobe away from a soffit.
      let local = weight * (.74 + .26*dot(L,up)) / (1.0 + r2*.88);
      obscured += local;
      moment += L*local;
    }
    axis = vec2f(-axis.y,axis.x);
  }
  let bent = normalize(N - moment*.72);
  let skyVis = saturate(1.0-obscured + .36*dot(bent-N,up));
  textureStore(result,cell,vec4f(incoming,1.0-skyVis));
  textureStore(links,cell,link);
}`)

// Redistribute the filtered first bounce once along the strongest visible
// link. Revalidate the coarse hit against its fine depth before using the
// actual diffuse response there. No reprojection, previous frame or feedback.
const scatter=wgslFn(`
fn giScatter(cell: vec2i, extent: vec2f, night: f32, src: texture_2d<f32>,
             links: texture_2d<f32>, depth: texture_2d<f32>, bounce: texture_2d<f32>,
             dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(cell*2 >= vec2i(extent))) { return; }
  let link = textureLoad(links,cell,0);
  if (link.z == 0.) { textureStore(dst,cell,textureLoad(src,cell,0)); return; }
  let p = min(vec2i(link.xy),vec2i(extent-1.0)/2);
  let z = textureLoad(depth,p,0).a;
  let valid = 1.0-smoothstep(.008,.045,abs(z-link.w)/z);
  let tap = textureLoad(bounce,p*2,0);
  let response = 4.0*tap.rgb*tap.rgb;
  let y = dot(response,vec3f(.2126,.7152,.0722));
  let albedo = min(response/(mix(.135,.035,night)+.83*y),vec3f(.82));
  let second = textureLoad(src,p,0).rgb * albedo * (link.z*valid*saturate((tap.a-.82)/.18));
  textureStore(dst,cell,textureLoad(src,cell,0)+vec4f(second,0));
}`)

// Dilate the spatial kernel by two between passes. Plane distance
// instead of axial depth allows wide kernels on receding cobbles. Keep a
// narrower filter on the sky term so it retains contact-scale structure.
const atrous=wgslFn(`
fn giFilter(cell: vec2i, extent: vec2f, focal: vec2f, stride: i32,
            src: texture_2d<f32>, light: texture_2d<f32>, guide: texture_2d<f32>,
            dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(cell*2 >= vec2i(extent))) { return; }
  let z = textureLoad(light,cell,0).a;
  let surface = textureLoad(guide,cell,0);
  let N = surface.rgb*2.0-1.0;
  let centre = textureLoad(src,cell,0);
  if (z>100.0 || surface.a<.004) {
    textureStore(dst,cell,vec4f(0));
    return;
  }
  let pitch = vec2f(4,-4)/(extent*focal);
  let ray = vec3f((vec2f(cell)+.5-extent*.25)*pitch,-1);
  let maxCell = (vec2i(extent)-1)/2;
  let scale = 1.0 / (.008 + z * (.0011 + .00046*f32(stride)));
  var total = vec2f(1, f32(stride*stride));
  var sum = centre * total.xxxy;
  for (var k=0; k<25; k++) {
    if (k==12) { continue; }
    let offset = vec2i(k%5-2,k/5-2);
    let p = clamp(cell + offset*stride,vec2i(0),maxCell);
    let other = textureLoad(guide,p,0);
    let d = textureLoad(light,p,0).a;
    let delta = ray*(d-z) + vec3f(vec2f(p-cell)*pitch*d,0);
    let plane = dot(N,delta)*scale;
    let alignment = saturate(4.0*dot(N,other.rgb*2.0-1.0)-3.0);
    let diffuse = (other.a-surface.a)*7.0;
    let layer = 1.0-smoothstep(.04,.11,abs(d-z)/(z*f32(stride)));
    let weight = layer * alignment * exp2(-.65*f32(dot(offset,offset))-plane*plane-diffuse*diffuse)
      * saturate(other.a*80.0);
    total += weight;
    sum += textureLoad(src,p,0)*weight;
  }
  textureStore(dst,cell,sum/total.xxxy);
}`)

// Full resolution joint bilateral reconstruction. Normalise only when
// at least one sample belongs to this layer, otherwise use the probe.
const reconstruct=wgslFn(`
fn giResolve(uv: vec2f, z: f32, normal: vec3f, extent: vec2f, focal: vec2f,
             src: texture_2d<f32>, light: texture_2d<f32>, guide: texture_2d<f32>) -> vec4f {
  let point = uv * extent * .5 - .5;
  let base = vec2i(floor(point));
  let f = fract(point);
  let ray = vec3f((uv-.5)*vec2f(2,-2)/focal,-1);
  let pitch = vec2f(4,-4)/(extent*focal);
  var sum = vec4f(0);
  var total = 0.0;
  for (var i=0; i<4; i++) {
    let offset = vec2i(i&1,i>>1);
    let p = clamp(base+offset,vec2i(0),(vec2i(extent)-1)/2);
    let d = textureLoad(light,p,0).a;
    let face = textureLoad(guide,p,0).rgb*2.0-1.0;
    let delta = ray*(d-z)+vec3f((vec2f(p)-point)*pitch*d,0);
    let error = dot(face,delta)/(.009+z*.0014);
    let tent = select(1.0-f,f,offset==vec2i(1));
    let w = tent.x*tent.y * saturate(3.0*dot(normal,face)-2.0) *
      exp2(-error*error) * (1.0-smoothstep(.013,.052,abs(z-d)/z));
    sum += textureLoad(src,p,0)*w;
    total += w;
  }
  return sum/max(total,.14);
}`)

function target(name,type=HalfFloatType){
  const t=new StorageTexture(1,1)
  // Level-zero compute intermediates. Each automatic chain costs another queue submission.
  t.generateMipmaps=false
  t.name='GI '+name;t.type=type
  t.minFilter=t.magFilter=NearestFilter
  return t
}
const read=t=>texture(t)
const write=t=>storageTexture(t).toWriteOnly()

export class StreetGI {
  constructor(stage,image,view){
    const {renderer,camera,wetStreet:{focal},optics:{night}}=stage
    const up=uniform(new Vector3())
    const mrt=image.getMRT()
    stage.skylight.streetMRT=mrt
    mrt.outputNodes.bounce=new DiffuseGate(mrt.get('bounce'))
    const hdr=image.getTexture('output'),depth=image.renderTarget.depthTexture,bounce=image.getTexture('bounce')
    const extent=this.extent=uniform(new Vector2()),clip=uniform(new Vector2())
    const contact=microContact(renderer.logarithmicDepthBuffer,renderer.samples>1)
    this.contact=(at,z,n,edge)=>contact(at,z,n,edge,extent,focal,clip,read(depth))
    const levels=[2,4,8,16].map(s=>[target('radiance /'+s),target('guide /'+s,UnsignedByteType)])
    const [light,guide]=levels[0]
    this.light=light;this.guide=guide
    const scratch=[target('indirect'),target('filtered'),target('visible links')]
    const [a,b,links]=scratch
    // Dispatches have distinct usage scopes, so a storage write can be
    // sampled by the next kernel in the same WebGPU compute pass. Share
    // four live dispatch grids and submit the whole chain once.
    const grids=levels.map(()=>[1,1,1])
    const passes=[]
    this.kernels=passes
    passes.name='GI transport'
    function add(name,kernel,args,level=0){
      passes.push(kernel(ivec2(globalId.xy),...args).compute(grids[level],[8,8,1]).setName('GI '+name))
    }
    add('seed',seed(renderer.logarithmicDepthBuffer,renderer.samples>1),
      [extent,focal,clip,night,read(hdr),read(depth),read(bounce),write(light),write(guide)])
    for(let i=1;i<4;i++){
      const size=extent.div(1<<i).ceil()
      add('reduce '+i,reduce,[size,.028*(1<<i),...levels[i-1].map(read),...levels[i].map(write)],i)
    }
    add('horizon',horizon,[extent,focal,up,...levels.flat().map(read),write(a),write(links)])
    const filter=(src,dst,step)=>add('filter '+step,atrous,[extent,focal,step,read(src),read(light),read(guide),write(dst)])
    filter(a,b,1)
    add('scatter',scatter,[extent,night,read(b),read(links),read(light),read(bounce),write(a)])
    filter(a,b,2)
    filter(b,a,4)
    addGTAO(add,extent,focal,light,guide,links,a,b)
    this.result=b

    // Same resolved scene as wet reflections. Allocate to canvas size but
    // dispatch only the live viewport, including the last odd row/column.
    const draw=image.updateBefore.bind(image)
    image.updateBefore=frame=>{
      draw(frame)
      const {width,height}=image.renderTarget
      up.value.set(0,1,0).transformDirection(camera.matrixWorldInverse)
      clip.value.set(camera.near,camera.far)
      extent.value.set(view.width,view.height)
      for(let i=0;i<4;i++){
        const scale=2<<i
        for(const t of levels[i])t.setSize(Math.ceil(width/scale),Math.ceil(height/scale))
        grids[i][0]=Math.ceil(view.width/(8*scale))
        grids[i][1]=Math.ceil(view.height/(8*scale))
      }
      for(const t of scratch)t.setSize(light.image.width,light.image.height)
      renderer.compute(passes)
    }
    image.addEventListener('dispose',()=>{
      for(const node of passes)node.dispose()
      for(const t of [...levels.flat(),...scratch])t.dispose()
    })
  }

  // Solar contact consumes coverage alone, independent of surface gloss.
  coverage(bounce){
    return {sample:q=>({level:l=>vec4(0,0,0,smoothstep(.752,.775,bounce.sample(q).level(l).a))})}
  }

  lighting(stage,at,z,color,bounce,irradiance){
    const {focal}=stage.wetStreet,{night}=stage.optics
    const p=vec3(at.sub(.5).mul(vec2(2,-2)).div(focal),-1).mul(z)
    const dx=dFdx(p),dy=dFdy(p)
    const face=cross(dx,dy)
    const normal=face.div(dot(face,face).max(1e-20).sqrt())
    const gi=reconstruct(at,z,normal,this.extent,focal,read(this.result),read(this.light),read(this.guide)).toVar()
    const luma=vec3(.2126,.7152,.0722)
    const y=dot(irradiance,luma)
    const neutral=irradiance.r.min(irradiance.g).min(irradiance.b).div(y.max(.001))
    const leaf=smoothstep(.92,1.28,irradiance.g.div(irradiance.r.max(irradiance.b).max(.001)))
    const material=bounce.sample(at).level(0).a
    const gate=material.sub(.82).div(.18).saturate()
      .mul(mix(smoothstep(.011,.056,y),smoothstep(.002,.012,y),night))
      .mul(smoothstep(.08,.31,neutral).max(leaf))
      .mul(smoothstep(58,96,z).oneMinus()).mul(smoothstep(.52,1.3,z))
    const direct=dot(color.sample(at).level(0).rgb,luma).sub(y).max(0)
    const shade=smoothstep(.02,.30,direct).mul(-.96).add(1)
    // The accumulator is outgoing diffuse light, not raw pigment. Undo
    // the colour of the skylight before applying the measured return.
    const sky=stage.skylight.sky
    const diffuse=irradiance.div(sky.mul(.40).add(.009).add(y.mul(.71))).min(.82)
    const energy=dot(gi.rgb,luma)
    const incident=gi.rgb.mul(diffuse).mul(mix(6.7,2.1,night)).div(energy.mul(mix(14.5,16,night)).add(1))
    // Exchange a portion of the survey's fill for visible sources. When
    // they leave the frame their confidence and the debit both go to zero.
    const confidence=energy.div(energy.add(.035)).mul(night.oneMinus())
    const prior=irradiance.mul(sky.div(dot(sky,luma).max(.08))).mul(confidence).mul(.21)
    const micro=this.contact(at,z,normal,dx.z.abs().max(dy.z.abs()))
    const visibility=skyVisibility(gi.a,micro,material,z).toVar()
    // A crevice sees less of the street, but light entering it scatters off
    // its own stone. Tint one factor of the visibility by that pigment.
    const interreflection=multiBounce(visibility,diffuse).toVar()
    const exchange=incident.sub(prior).mul(shade).mul(visibility).mul(interreflection)
    const loss=interreflection.oneMinus()
    const skyLoss=irradiance.min(color.sample(at).level(0).rgb.max(0)).mul(loss)
    const sheen=(sky,nv,rough,pool)=>cavitySheen(sky,nv,visibility,rough,pool)
    return {light:exchange.mul(gate).sub(skyLoss).toVar(),sheen}
  }
}
