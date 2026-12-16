import {HalfFloatType,StorageTexture,Vector2,Vector4} from 'three/webgpu'
import {Fn,If,Loop,Break,Return,uniform,uniformArray,uniformTexture,texture,storageTexture,textureLoad,textureStore,
  globalId,vec2,vec4,ivec2,float,int,wgslFn,sampler} from 'three/tsl'
import {RoadShutter} from './road-shutter.js'

// The HDR resolve already contains positive linear eye depth. Reconstruct
// in the current eye frame, then project through previous VP (or previous
// VP * previous object * inverse current object) relative to this eye.
const project=wgslFn(`
fn projectMotion(at: vec2f, size: vec2f, clip: vec4f, exposure: f32, layer: f32) -> vec4f {
  let before = clip.xy/max(clip.w,.01)*vec2f(.5,-.5)+.5;
  let v = (at-before)*size*(.5*exposure);
  let speed = length(v);
  // A soft knee keeps the near verge from slamming into a hard limiter.
  let cap = max(1.,size.y*(32./1080.));
  let excess = max(0.,speed-.7*cap);
  let r = min(speed,.7*cap)+excess*(.3*cap)/(.3*cap+excess);
  return vec4f(v*(r/max(speed,.0001)),r,layer);
}`)

// Only fragments actually rasterised by a vehicle enter the object path.
// The boxes associate a traffic fragment with its pose, never decide
// whether a street pixel belongs to a car. Layer -1 is the tracked subject,
// 1..12 are circulating cars, 13 marks other protected silhouettes
// (including pedestrians) and 16..67 index individual rolling hubs.
export function reprojection(shutter,count,temporal=false){
  const world=uniform(temporal?shutter.temporalWorld:shutter.worldClip)
  const frames=uniformArray(shutter.viewToBody,'mat4')
  const history=uniformArray(temporal?shutter.temporalClip:shutter.previousClip,'mat4')
  const boxes=uniformArray(shutter.bounds,'vec4')
  return (at,z,mask,intrinsics)=>{
    const ray=at.sub(.5).mul(vec2(2,-2)).add(intrinsics.zw).div(intrinsics.xy)
    const point=vec4(ray.mul(z),z.negate(),1).toVar()
    const clip=world.mul(point).toVar(),layer=float(0).toVar()
    If(mask.greaterThan(1.7),()=>{
      const player=mask.greaterThan(15)
      const slot=int(0).toVar()
      If(player.not().and(mask.greaterThan(3.25)),()=>{
        Loop({start:1,end:count,type:'int',condition:'<='},({i})=>{
          const local=frames.element(i).mul(point).xyz.toVar()
          const box=boxes.element(i)
          If(local.x.abs().lessThan(box.x).and(local.z.abs().lessThan(box.z))
            .and(local.y.greaterThan(-.06)).and(local.y.lessThan(box.y)),()=>{
            slot.assign(i)
            Break()
          })
        })
      })
      layer.assign(13)
      If(player.or(slot.greaterThan(0)),()=>{
        clip.assign(history.element(slot).mul(point))
        layer.assign(player.select(-1,float(slot)))
        const rolling=mask.greaterThan(player.select(94,8))
        if(temporal){
          If(rolling.and(boxes.element(slot).w.lessThan(0)),()=>{layer.assign(16)})
          If(boxes.element(slot).w.greaterThan(0),()=>{layer.assign(14)})
        }else{
          If(rolling,()=>{
            const local=frames.element(slot).mul(point)
            const corner=local.z.greaterThan(0).select(2,0).add(local.x.greaterThan(0).select(1,0))
            layer.assign(float(slot).mul(4).add(16).add(corner))
          })
        }
      })
    })
    return {clip,layer}
  }
}

function vectors(shutter,grid,hdr,scene,extent,intrinsics,view,count,exposure,dst){
  const previous=reprojection(shutter,count)
  return Fn(()=>{
    const p=ivec2(globalId.xy),at=vec2(p).add(.5).div(extent)
    If(vec2(p).greaterThanEqual(extent).any(),()=>{Return()})
    const z=textureLoad(hdr,p).a.clamp(.01,65504).toVar()
    const mask=textureLoad(scene,ivec2(view.texel(vec2(p),extent))).a.toVar()
    const {clip,layer}=previous(at,z,mask,intrinsics)
    const vehicle=layer.greaterThan(0).and(layer.lessThan(13)).or(layer.greaterThanEqual(16))
    textureStore(dst,p,project(at,extent,clip,vehicle.select(exposure.y,exposure.x),layer)).toWriteOnly()
  })().compute(grid,[8,8,1])
}

// Ignore intentional camera-relative movement of the tracked car when
// searching for trails. Keep its actual vector in the per-pixel field.
const tileMax=wgslFn(`
fn tileMax(tile: vec2i, src: texture_2d<f32>,
           dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(tile>=vec2i(textureDimensions(dst)))) { return; }
  let end = vec2i(textureDimensions(src))-1;
  var best = vec4f(0);
  for (var i=0; i<256; i++) {
    let v = textureLoad(src,min(tile*16+vec2i(i&15,i>>4),end),0);
    if (v.z>best.z && v.w>=0. && (v.w<16. || v.w>=20.)) { best=v; }
  }
  textureStore(dst,tile,best);
}`)

const neighborMax=wgslFn(`
fn neighborMax(p: vec2i, tiles: texture_2d<f32>,
               dst: texture_storage_2d<rgba16float, write>) -> void {
  let size = vec2i(textureDimensions(tiles));
  if (any(p>=size)) { return; }
  var best = vec4f(0);
  for (var i=0; i<9; i++) {
    let d = vec2i(i%3,i/3)-1;
    let v = textureLoad(tiles,clamp(p+d,vec2i(0),size-1),0);
    if (v.z>best.z) { best=v; }
  }
  textureStore(dst,p,best);
}`)

const finiteLight=wgslFn(`
fn finiteLight(c: vec3f) -> vec3f {
  let valid = (bitcast<vec3u>(c) & vec3u(0x7f800000u)) != vec3u(0x7f800000u);
  return select(vec3f(0),clamp(c,vec3f(0),vec3f(64)),valid);
}`)

// A paired, stratified 17-point shutter. The centre has finite coverage at
// rest. Use the local axis for detail; interleave the dominant direction
// across discontinuities so a fast foreground can cover a slower backdrop.
// Test each candidate's *own* reach along the ray before admitting it.
const gather=wgslFn(`
fn reconstruct(p: vec2i, c: vec4f, v: vec4f, hdr: texture_2d<f32>,
               vectors: texture_2d<f32>, neighbors: texture_2d<f32>,
               linearTap: sampler) -> vec4f {
  let size = vec2i(textureDimensions(hdr));
  let peak = textureLoad(neighbors,p/16,0);
  let rgb = finiteLight(c.rgb);
  if (v.w<0. || peak.z<.55) {
    return vec4f(rgb,v.w);
  }
  let at = vec2f(p)+.5;
  let noise = fract(52.982*fract(dot(vec2f(p),vec2f(.06711056,.00583715))))-.5;
  let invSize = 1./vec2f(size);
  let center = 1.+max(0.,1.65-v.z);
  var sum = vec4f(rgb,1.)*center;
  var coverage = 0.;
  let separate = peak.z>v.z*1.35+1.;
  let soft = 1./(.045+.035*c.a);
  for (var i=0; i<16; i++) {
    let band = i>>1;
    let search = separate && (band&1)==0;
    let axis = select(v.xyz,peak.xyz,search);
    let step = fract(noise+f32(band)*.618034)-.5;
    let t = ((f32(band)+.89)*select(-1.,1.,(i&1)==1)+step*.92)/8.5;
    let delta = axis.xy*t;
    let q = clamp(at+delta,vec2f(.5),vec2f(size)-.5);
    let u = textureLoad(vectors,vec2i(q),0);
    let tap = textureSampleLevel(hdr,linearTap,q*invSize,0.);
    let d = axis.z*abs(t);
    let dz = (tap.a-c.a)*soft;
    let same = saturate(1.-abs(dz));
    let along = abs(dot(axis.xy,u.xy))/max(.001,axis.z*u.z);
    let cone = saturate(1.-vec2f(d)/max(vec2f(.01),vec2f(u.z,v.z)));
    let cylinder = saturate(1.+min(u.z,v.z)-d);
    let local = saturate(1.+v.z-d);
    let spread = saturate(-dz)*cone.x*smoothstep(.86,.99,along);
    // A passing car may cover stationary scenery. Its search direction
    // must not filter stationary road texels with one another.
    let pair = select(same*(.75*cylinder+.25*local),0.,search && v.z==0.);
    // Reveal the backing through thin moving pickets, lettering and
    // foliage. Only the near sample's cone can uncover that backing.
    // Vehicles and people never admit background into their silhouettes.
    let layer = select(u.w,floor(u.w*.25)-4.,u.w>=20.);
    let reveal = select(0.,saturate(dz)*cone.y,layer==0. && v.w==0.);
    let accept = layer>=0. && layer<16. && (v.w==0. || layer==v.w);
    let w = select(0.,pair+spread+reveal,accept);
    sum += vec4f(finiteLight(tap.rgb),1.)*w;
    coverage += select(0.,spread,accept && search);
  }
  let span = max(v.z,peak.z*saturate(coverage));
  return vec4f(sum.rgb/sum.a,v.w+.5*smoothstep(4.,17.,span));
}`,[finiteLight])

// Rotate the visible point about the real steered axle in eye space. A
// circular kernel in screen UV would turn an oblique rim into an oval smear.
// Rodrigues' formula projects each arc sample with its own perspective W.
const roll=wgslFn(`
fn rollingExposure(p: vec2i, c: vec4f, v: vec4f, hub: vec4f, axle: vec4f, lens: vec4f,
                   hdr: texture_2d<f32>, vectors: texture_2d<f32>, linearTap: sampler) -> vec4f {
  let size = vec2f(textureDimensions(hdr));
  let at = vec2f(p)+.5;
  let ray = ((at/size-.5)*vec2f(2,-2)+lens.zw)/lens.xy;
  let point = vec3f(ray,-1.)*c.a;
  let arm = point-hub.xyz;
  let tangent = cross(axle.xyz,arm);
  let radius = length(tangent)/hub.w;
  let inward = cross(axle.xyz,tangent);
  let sweep = axle.w*smoothstep(.07,.22,radius)*(1.-smoothstep(.96,1.04,radius));
  let travel = select(vec2f(0),v.xy,v.w>=20.);
  if (sweep==0. && v.w<20.) { return vec4f(finiteLight(c.rgb),v.w); }
  let jitter = fract(52.982*fract(dot(vec2f(p),vec2f(.06711056,.00583715))))-.5;
  var sum = vec4f(finiteLight(c.rgb),1.);
  for (var i=0; i<16; i++) {
    let t = (f32(i>>1)+.87+.75*jitter)*select(-1.,1.,(i&1)==1)/8.5;
    let angle = .5*sweep*t;
    let a = point+tangent*sin(angle)+inward*(1.-cos(angle));
    let uv = (a.xy/max(.01,-a.z)*lens.xy-lens.zw)*vec2f(.5,-.5)+.5+travel*t/size;
    let other = textureLoad(vectors,vec2i(uv*size),0);
    let tap = textureSampleLevel(hdr,linearTap,uv,0.);
    let weight = select(0.,1.,other.w==v.w && abs(tap.a+a.z)<.22);
    sum += vec4f(finiteLight(tap.rgb),1.)*weight;
  }
  return vec4f(sum.rgb/sum.a,v.w+.5*smoothstep(4.,17.,length(travel)));
}`,[finiteLight])

// Combine independent IGN phases only where the spacing between shutter
// samples can exceed a pixel. The integer part of alpha is the surface ID,
// the fractional part is half the filter strength. Never average across
// the car, a caliper or a pedestrian boundary. Recover the exact original
// eye depth for the camera and reuse the now-dead velocity allocation.
const settle=wgslFn(`
fn settleMotion(p: vec2i, src: texture_2d<f32>, hdr: texture_2d<f32>,
                dst: texture_storage_2d<rgba16float, write>) -> void {
  let size = vec2i(textureDimensions(src));
  if (any(p>=size)) { return; }
  let c = textureLoad(src,p,0);
  let strength = fract(c.a)*2.;
  var rgb = c.rgb;
  if (strength>0.) {
    var sum = vec4f(rgb,1.)*4.;
    for (var i=0; i<9; i++) {
      if (i==4) { continue; }
      let d = vec2i(i%3,i/3)-1;
      let tap = textureLoad(src,clamp(p+d,vec2i(0),size-1),0);
      let tent = select(1.,2.,d.x==0 || d.y==0);
      sum += vec4f(tap.rgb,1.)*select(0.,tent,floor(tap.a)==floor(c.a));
    }
    rgb = mix(rgb,sum.rgb/sum.a,strength);
  }
  textureStore(dst,p,vec4f(rgb,textureLoad(hdr,p,0).a));
}`)

export class MotionCraft extends RoadShutter {
  tagSurfaces(stage,image){
    // Positive scene alpha is free above 1. Negative values remain the
    // wet-street mask. Resolve coverage with the scene's own MSAA samples,
    // leaving road, glass, additive lights and contact decals untouched.
    const context=stage.renderer.contextNode.value
    const original=context.getOutput
    this.open=uniform(new Vector2())
    context.getOutput=(color,builder)=>{
      const shaded=original(color,builder)
      const m=builder.material
      if(m.transparent||builder.renderer.getRenderTarget()!==image.renderTarget)return shaded
      let part=builder.object
      while(part&&part!==stage.player)part=part.parent
      const player=!!part
      const pedestrian=builder.geometry.hasAttribute('tailor')
      if(!player&&!m.rollingSurface&&!pedestrian)return shaded
      const base=player?64:pedestrian?3:6
      const code=m.rollingSurface?m.rollingSurface.select(2*base,base):base
      return vec4(shaded.rgb,code)
    }
  }

  connect(stage,image,hdr){
    const {renderer,camera,optics}=stage
    const resources=[]
    const target=name=>{
      const t=new StorageTexture(1,1)
      t.generateMipmaps=false
      t.type=HalfFloatType
      t.name='Shutter '+name
      resources.push(t)
      return t
    }
    const field=target('velocity / resolve'),tiles=target('tiles'),neighbors=target('neighbors'),scratch=target('gather')
    this.result=field
    const grid=[1,1,1],coarse=[1,1,1]
    const extent=uniform(new Vector2()),lens=uniform(new Vector4()),count=uniform(0,'int')
    const source=uniformTexture(hdr.value),motion=texture(field),linearTap=sampler(source)
    const hubs=uniformArray(this.hubs,'vec4'),axles=uniformArray(this.axles,'vec4')
    const write=t=>storageTexture(t).toWriteOnly()
    const resolve=Fn(()=>{
      const p=ivec2(globalId.xy)
      If(vec2(p).greaterThanEqual(extent).any(),()=>{Return()})
      const v=textureLoad(field,p).toVar(),c=textureLoad(source,p).toVar()
      const out=vec4(0).toVar()
      If(v.w.greaterThanEqual(16),()=>{
        const j=int(v.w).sub(16)
        out.assign(roll(p,c,v,hubs.element(j),axles.element(j),lens,source,motion,linearTap))
      }).Else(()=>{
        out.assign(gather(p,c,v,source,motion,texture(neighbors),linearTap))
      })
      textureStore(scratch,p,out).toWriteOnly()
    })().compute(grid,[8,8,1])
    const passes=[
      vectors(this,grid,source,image.getTexture('output'),extent,lens,optics.viewport,count,this.open,field),
      tileMax(ivec2(globalId.xy),motion,write(tiles)).compute(coarse,[8,8,1]),
      neighborMax(ivec2(globalId.xy),texture(tiles),write(neighbors)).compute(coarse,[8,8,1]),
      resolve,
      settle(ivec2(globalId.xy),texture(scratch),source,write(field)).compute(grid,[8,8,1])
    ]
    passes.name='Driving motion blur'
    this.prepare=()=>renderer.compileComputeAsync(passes)
    image.addEventListener('dispose',()=>{
      for(const node of passes)node.dispose()
      for(const t of resources)t.dispose()
    })
    return (street=hdr.value)=>{
      if(optics.lens.active||!(this.travel.value.w||this.objectExposure))return street
      this.open.value.set(this.travel.value.w,this.objectExposure)
      source.value=street
      const {width,height}=hdr.renderTarget
      const m=camera.projectionMatrix.elements
      lens.value.set(m[0],m[5],m[8],m[9])
      extent.value.set(width,height)
      count.value=this.count
      field.setSize(width,height)
      scratch.setSize(width,height)
      const x=Math.ceil(width/16),y=Math.ceil(height/16)
      tiles.setSize(x,y)
      neighbors.setSize(x,y)
      grid[0]=Math.ceil(width/8)
      grid[1]=Math.ceil(height/8)
      coarse[0]=Math.ceil(x/8)
      coarse[1]=Math.ceil(y/8)
      renderer.compute(passes)
      return field
    }
  }
}
