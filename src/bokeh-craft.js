import {DataTexture,HalfFloatType,FloatType,StorageTexture} from 'three/webgpu'
import {globalId,ivec2,sampler,storageTexture,texture,uv,wgslFn} from 'three/tsl'

// Keep coverage separate from radiance all the way through reconstruction.
// Split BEFORE the box resolve. A thin focused rail must not tint the sky
// behind it, even when the two surfaces occupy the same half-res texel.
const separate=wgslFn(`
fn separate(p: vec2i, radius: f32, focus: f32, hdr: texture_2d<f32>,
            front: texture_storage_2d<rgba16float, write>,
            back: texture_storage_2d<rgba16float, write>,
            plate: texture_storage_2d<rgba16float, write>,
            guide: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p>=vec2i(textureDimensions(front)))) { return; }
  let size = vec2i(textureDimensions(hdr));
  let cap = max(8.,.036*f32(size.y));
  var n = vec4f(0);
  var f = vec4f(0);
  var bg = vec4f(0);
  var bounds = vec2f(0);
  var moment = vec2f(0);
  for (var i=0; i<4; i++) {
    let c = textureLoad(hdr,min(p*2+vec2i(i&1,i>>1),size-1),0);
    let coc = clamp(radius*(1.-focus/max(c.a,.05)),-cap,cap);
    let r = max(vec2f(-coc,coc),vec2f(0))*.5;
    let w = smoothstep(vec2f(.3),vec2f(1.2),r);
    let light = vec4f(c.rgb,1.);
    n += light*w.x;
    f += light*w.y;
    bg += light*(1.-w.x);
    bounds = max(bounds,r);
    moment += w*r;
  }
  textureStore(front,p,n*.25);
  textureStore(back,p,f*.25);
  // Give mixed MSAA silhouette texels less influence on the hidden plate.
  textureStore(plate,p,bg*(.25*smoothstep(0.,4.,bg.a)));
  textureStore(guide,p,vec4f(bounds,moment*.25));
}`)

// Radii from here on are in half-resolution pixels. Reduce the signed
// extrema in 16x16 sensor tiles, then spread each by its own support.
// Include a tile of guard space for interpolating the search envelope.
const reduce=wgslFn(`
fn extrema(p: vec2i, guide: texture_2d<f32>,
           tiles: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p>=vec2i(textureDimensions(tiles)))) { return; }
  let end = vec2i(textureDimensions(guide))-1;
  var r = vec2f(0);
  var floorR = vec2f(65504.);
  for (var i=0; i<64; i++) {
    let g = textureLoad(guide,min(p*8+vec2i(i&7,i>>3),end),0);
    r = max(r,g.xy);
    floorR = min(floorR,g.zw);
  }
  textureStore(tiles,p,vec4f(r,floorR));
}`)

const dilate=wgslFn(`
fn dilate(p: vec2i, hdr: texture_2d<f32>, tiles: texture_2d<f32>,
          extent: texture_storage_2d<rgba16float, write>) -> void {
  let size = vec2i(textureDimensions(tiles));
  if (any(p>=size)) { return; }
  let limit = i32(ceil(.018*f32(textureDimensions(hdr).y)/8.))+1;
  var r = vec2f(0);
  var floorR = vec2f(65504.);
  for (var y=-limit; y<=limit; y++) {
    for (var x=-limit; x<=limit; x++) {
      let d = vec2i(x,y);
      let q = clamp(p+d,vec2i(0),size-1);
      let tile = textureLoad(tiles,q,0);
      let reach = tile.xy;
      floorR = min(floorR,tile.zw);
      let gap = length(max(vec2f(abs(d))*8.-12.,vec2f(0)));
      r = max(r,select(vec2f(0),reach,reach>=vec2f(gap)));
    }
  }
  textureStore(extent,p,vec4f(r,floorR));
}`)

// Area-proportional ray counts, seven sectors per ring. Tabulate positions
// once, in ring units. Bow each flat iris blade 18% towards a circle.
// The first 1 + 7*n*(n+1)/2 entries form a complete n-ring diaphragm.
// Eight rings at 1080p (253 taps). At larger output sizes allow extra
// rings so adjacent footprints stay within the reconstruction filter.
const maxRings=16
function diaphragm(){
  const rays=[0,0,0,.9]
  const sector=2*Math.PI/7
  for(let i=1;i<=maxRings;i++)for(let j=0;j<7*i;j++){
    const angle=(j+.5*(i%2))*sector/i
    const theta=angle%sector-sector*.5
    const scale=.18+.82*Math.cos(sector*.5)/Math.cos(theta)
    const radius=i*scale
    // The area Jacobian cancels crowding at the middle of a blade.
    rays.push(radius*Math.cos(angle),radius*Math.sin(angle),i,scale*scale)
  }
  const pupil=new DataTexture(new Float32Array(rays),rays.length/4,1,undefined,FloatType)
  pupil.name='Photo · seven-blade pupil'
  pupil.needsUpdate=true
  return pupil
}

// An off-axis pupil loses radial width fastest near its tangential tips.
// Map the complete quadrature into the opening, avoiding rejected-ray
// noise at the corners. The weak outer caustic is normalized with the RGB.
const pupilRay=wgslFn(`
fn pupilRay(ray: vec4f, pitch: f32, axis: vec2f, clip: f32) -> vec4f {
  let q = ray.xy*pitch;
  let radial = dot(axis,q);
  let tangent2 = max(0.,dot(q,q)-radial*radial);
  let width = 1.-clip*(1.+1.45*tangent2);
  let xy = q+axis*radial*(width-1.);
  return vec4f(xy,ray.z*pitch,width*ray.w);
}`)

const rim=wgslFn(`
fn rim(r: f32) -> f32 {
  return 1.+.22*smoothstep(.72,1.,r);
}`)

const ringCount=wgslFn(`
fn ringCount(span: f32) -> i32 {
  let rings = clamp(ceil(span*.8),4.,8.);
  return i32(min(${maxRings}.,max(rings,ceil(span*.4))));
}`)

// Separate destinations for the two depths. A far pixel gathers only
// from the far layer. On the near side the search radius belongs to the
// tile neighbourhood, but acceptance and 1/area belong to the SOURCE.
// Thus coverage can extend across even an exactly focused background.
const gather=wgslFn(`
fn gather(p: vec2i, aperture: f32, rays: texture_2d<f32>, linearTap: sampler,
          front: texture_2d<f32>, back: texture_2d<f32>,
          guide: texture_2d<f32>, extent: texture_2d<f32>,
          foreground: texture_storage_2d<rgba16float, write>,
          background: texture_storage_2d<rgba16float, write>) -> void {
  let size = vec2f(textureDimensions(front));
  if (any(p>=vec2i(size))) { return; }
  let at = vec2f(p)+.5;
  let field = (at*2.-size)/length(size);
  let axis = field*inverseSqrt(max(.000001,dot(field,field)));
  let clip = .145*dot(field,field)*aperture;
  let coord = at/(8.*vec2f(textureDimensions(extent)));
  let search = textureSampleLevel(extent,linearTap,coord,0.).xy;
  // The minimum premultiplied radius bounds every interpolated tap from
  // below. Across a flat, fully defocused region (especially at the cap)
  // all rays land inside the pupil. Skip the per-ray guide fetch there.
  let bounds = textureLoad(extent,p/8,0);
  let local = textureLoad(guide,p,0);
  var farSum = vec4f(0);
  if (search.y>.3 && local.y>.3) {
    let span = local.y;
    let rings = ringCount(span);
    let pitch = 1./(f32(rings)+.5);
    let count = 1+7*rings*(rings+1)/2;
    let full = bounds.w>=span && span*pitch>=.8;
    for (var i=0; i<count; i++) {
      let ray = pupilRay(textureLoad(rays,vec2i(i,0),0),pitch,axis,clip);
      let q = (at+ray.xy*span)/size;
      let tap = textureSampleLevel(back,linearTap,q,0.);
      var accept = 1.;
      if (!full) {
        let reach = textureSampleLevel(guide,linearTap,q,0.).w;
        accept = saturate(.5+(reach/max(.0001,tap.a)-span*ray.z)*1.25);
      }
      farSum += tap*(accept*ray.w*rim(ray.z));
    }
    farSum /= f32(count);
  }
  var nearSum = vec4f(0);
  if (search.x>.3) {
    let span = search.x;
    let rings = ringCount(span);
    let pitch = 1./(f32(rings)+.5);
    let count = 1+7*rings*(rings+1)/2;
    let full = bounds.z>=span;
    var total = 0.;
    for (var i=0; i<count; i++) {
      let ray = pupilRay(textureLoad(rays,vec2i(i,0),0),pitch,axis,clip);
      let q = (at-ray.xy*span)/size;
      let tap = textureSampleLevel(front,linearTap,q,0.);
      let w = ray.w*rim(ray.z);
      var weight = w;
      if (!full) {
        let reach = textureSampleLevel(guide,linearTap,q,0.).z;
        let r = clamp(reach/max(.0001,tap.a*span),pitch*.55,1.);
        let accept = saturate(.5+(r-ray.z)/pitch);
        weight = accept*ray.w*rim(ray.z/r)/(r*r);
      }
      nearSum += tap*weight;
      total += w;
    }
    nearSum /= max(total,nearSum.a);
  }
  textureStore(foreground,p,nearSum);
  textureStore(background,p,farSum);
}`,[pupilRay,rim,ringCount])

// Push unoccluded light up a small pyramid. The coverage channel tells
// the subsequent pull which scale has reliable support behind an edge.
const push=wgslFn(`
fn push(p: vec2i, src: texture_2d<f32>,
        dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p>=vec2i(textureDimensions(dst)))) { return; }
  let end = vec2i(textureDimensions(src))-1;
  var sum = vec4f(0);
  for (var i=0; i<16; i++) {
    sum += textureLoad(src,min(p*4+vec2i(i&3,i>>2),end),0);
  }
  textureStore(dst,p,sum*.0625);
}`)

// A 3x3 tent closes the space between neighbouring ray footprints.
// At long focal lengths widen to a 5x5 binomial via bilinear taps.
// Filter premultiplied sums, never straight RGB beside an empty texel.
const flood=wgslFn(`
fn flood(p: vec2i, foreground: texture_2d<f32>, background: texture_2d<f32>,
         guide: texture_2d<f32>, extent: texture_2d<f32>, linearTap: sampler,
         fine: texture_2d<f32>, coarse: texture_2d<f32>, broad: texture_2d<f32>,
         front: texture_storage_2d<rgba16float, write>,
         back: texture_storage_2d<rgba16float, write>,
         hidden: texture_storage_2d<rgba16float, write>) -> void {
  let size = vec2i(textureDimensions(front));
  if (any(p>=size)) { return; }
  var n = vec4f(0);
  var f = vec4f(0);
  var reach = 0.;
  let at = vec2f(p)+.5;
  let coord = at/(8.*vec2f(textureDimensions(extent)));
  let r = textureSampleLevel(extent,linearTap,coord,0.).x;
  let blur = vec2f(r,textureLoad(guide,p,0).y);
  let wide = smoothstep(vec2f(10.),vec2f(19.),blur);
  let offset = 1.+wide*.2;
  for (var i=0; i<9; i++) {
    let d = vec2i(i%3,i/3)-1;
    let q = clamp(p+d,vec2i(0),size-1);
    let side = .25+wide*.0625;
    let w = select(side,1.-2.*side,d.x==0)*select(side,1.-2.*side,d.y==0);
    n += textureSampleLevel(foreground,linearTap,(at+vec2f(d)*offset.x)/vec2f(size),0.)*w.x;
    f += textureSampleLevel(background,linearTap,(at+vec2f(d)*offset.y)/vec2f(size),0.)*w.y;
    reach = max(reach,textureLoad(guide,q,0).x);
  }
  // Extend the unoccluded plate under the near field. Weight closer
  // support more heavily. Include the outer pixel of the edge as well:
  // resolved MSAA colour there can contain the foreground even when the
  // depth sample belongs to the background.
  var base = n.rgb/max(n.a,.00001);
  if (reach>.85 && n.a<.9999) {
    let a = textureSampleLevel(fine,linearTap,at/(4.*vec2f(textureDimensions(fine))),0.);
    let b = textureSampleLevel(coarse,linearTap,at/(16.*vec2f(textureDimensions(coarse))),0.);
    let c = textureSampleLevel(broad,linearTap,at/(64.*vec2f(textureDimensions(broad))),0.);
    base = mix(base,c.rgb/max(c.a,.00001),smoothstep(.02,.25,c.a));
    base = mix(base,b.rgb/max(b.a,.00001),smoothstep(.01,.16,b.a));
    base = mix(base,a.rgb/max(a.a,.00001),smoothstep(.01,.28,a.a));
    base = mix(base,f.rgb/max(f.a,.00001),smoothstep(.01,.25,f.a));
  }
  // Subpixel defocus still has its own sharp backing. Only substitute
  // the plate as the foreground becomes fully separated.
  let mask = smoothstep(.85,1.2,reach);
  textureStore(hidden,p,vec4f(base*mask,mask));
  textureStore(front,p,n);
  textureStore(back,p,f);
}`)

const composite=wgslFn(`
fn composite(at: vec2f, radius: f32, focus: f32, k: f32, tint: vec3f, hdr: texture_2d<f32>,
             front: texture_2d<f32>, back: texture_2d<f32>, hidden: texture_2d<f32>,
             linearTap: sampler) -> vec4f {
  let size = vec2f(textureDimensions(hdr));
  let ray = (at*2.-1.)*size;
  let r2 = dot(ray,ray)/dot(size,size);
  let q = .5+(at-.5)*((1.+k*r2)/(1.+max(0.,k)));
  let centre = textureLoad(hdr,vec2i(q*size),0);
  var rgb = centre.rgb;
  if (k!=0.) { rgb = textureSampleLevel(hdr,linearTap,q,0.).rgb; }
  if (radius>0.) {
    let coord = q*size/(2.*vec2f(textureDimensions(front)));
    let coc = radius*(1.-focus/max(.05,centre.a));
    let f = textureSampleLevel(back,linearTap,coord,0.);
    let n = textureSampleLevel(front,linearTap,coord,0.);
    let blurred = f.rgb/max(f.a,.00001);
    let behind = textureSampleLevel(hidden,linearTap,coord,0.);
    let farLight = mix(rgb,blurred,smoothstep(.6,2.4,coc)*smoothstep(0.,.004,f.a));
    let sharp = farLight*(1.-behind.a)+behind.rgb;
    rgb = sharp*(1.-n.a)+n.rgb;
  }
  return vec4f(rgb*tint,1.);
}`)

export function bokeh(renderer,image,lens){
  const {pre,radius,focus,pupil,distortion,tint}=lens
  const rays=diaphragm()
  const resources=[],passes=[]
  passes.name='Photo · diaphragm'
  function target(label,scale=2){
    const t=new StorageTexture(1,1)
    t.generateMipmaps=false
    t.type=HalfFloatType
    t.name='Photo · '+label
    resources.push([t,scale])
    return t
  }
  const front=target('near'),back=target('far'),plate=target('unoccluded')
  const guide=target('radii'),tiles=target('tiles',16),extent=target('dilation',16)
  const foreground=target('foreground'),background=target('background')
  const fine=target('plate /8',8),coarse=target('plate /32',32),broad=target('plate /128',128)
  const grids=new Map()
  const write=t=>storageTexture(t).toWriteOnly()
  const add=(scale,kernel,...args)=>{
    if(!grids.has(scale))grids.set(scale,[1,1,1])
    passes.push(kernel(ivec2(globalId.xy),...args).compute(grids.get(scale),[8,8,1]))
  }
  const hdr=texture(pre.value)
  const linearTap=sampler(texture(front))
  add(2,separate,radius,focus,hdr,write(front),write(back),write(plate),write(guide))
  add(16,reduce,texture(guide),write(tiles))
  add(16,dilate,hdr,texture(tiles),write(extent))
  add(8,push,texture(plate),write(fine))
  add(32,push,texture(fine),write(coarse))
  add(128,push,texture(coarse),write(broad))
  add(2,gather,pupil,texture(rays),linearTap,texture(front),texture(back),
    texture(guide),texture(extent),write(foreground),write(background))
  add(2,flood,texture(foreground),texture(background),texture(guide),texture(extent),
    sampler(texture(fine)),texture(fine),texture(coarse),texture(broad),write(front),write(back),write(plate))

  lens.kernels=passes
  // Only the photo RTT schedules this chain. Reuse the three input layers
  // as the filtered outputs in the last dispatch of the same compute pass.
  const draw=pre.updateBefore.bind(pre)
  pre.updateBefore=frame=>{
    draw(frame)
    if(!radius.value)return
    const {width,height}=pre.renderTarget
    for(const [t,scale] of resources)t.setSize(Math.ceil(width/scale),Math.ceil(height/scale))
    for(const [scale,grid] of grids){
      grid[0]=Math.ceil(width/(8*scale))
      grid[1]=Math.ceil(height/(8*scale))
    }
    renderer.compute(passes)
  }
  image.addEventListener('dispose',()=>{
    for(const node of passes)node.dispose()
    for(const [t] of resources)t.dispose()
    rays.dispose()
  })
  return composite(uv(),radius,focus,distortion,tint,pre,texture(front),texture(back),texture(plate),linearTap)
}
