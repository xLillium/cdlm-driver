import {wgslFn,texture,storageTexture} from 'three/tsl'

// Integrate each half-slice from the view vector to its horizon. The
// negative side uses a negative angle. Clipping to the projected normal's
// hemisphere matters especially on the road, which is almost edge-on.
export const arc=wgslFn(`
fn gtaoArc(h:f32,n:f32)->f32{
  let a=clamp(h,n-1.570796327,n+1.570796327);
  return .25*(-cos(2.*a-n)+cos(n)+2.*a*sin(n));
}`)

// A nearby pole occupies a finite depth interval. A large axial jump
// with very little transverse separation is a silhouette, not a wall.
export const reach=wgslFn(`
fn gtaoReach(r2:f32,dz:f32,width:f32)->f32{
  let thin=1.-smoothstep(.105+.62*width,.38+1.52*width,abs(dz));
  return thin*(1.-smoothstep(.24,4.84,r2));
}`)

const horizons=wgslFn(`
fn gtaoHorizon(cell:vec2i,extent:vec2f,focal:vec2f,
               depth:texture_2d<f32>,guide:texture_2d<f32>,
               dst:texture_storage_2d<rgba16float, write>)->void{
  let limit=(vec2i(extent)-1)/2;
  if(any(cell>limit)){return;}
  let z=textureLoad(depth,cell,0).a;
  let surface=textureLoad(guide,cell,0);
  if(z>95. || surface.a<.004){
    textureStore(dst,cell,vec4f(0));
    return;
  }
  let pitch=vec2f(4,-4)/(extent*focal);
  let pixel=vec2f(cell)+.5;
  let ray=vec3f((pixel-extent*.25)*pitch,-1);
  let eye=-normalize(ray);
  let N=surface.rgb*2.-1.;
  let nv=max(dot(N,eye),.001);
  // Two independent spatial IGN sequences. Neither changes on a camera
  // cut, a new simulation tick or a fresh exposure of a still photograph.
  let phi=1.047197551*fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
  let jitter=52.982*fract(dot(pixel,vec2f(-.00583715,.06711056)));
  var axis=vec2f(cos(phi),sin(phi));
  let radius=clamp(2.2/(z*pitch.x),5.,128.);
  var integral=0.;
  var unoccluded=0.;
  for(var slice=0;slice<3;slice++){
    let line=vec3f(axis*pitch,0);
    let tangent=normalize(line-eye*dot(line,eye));
    let nx=dot(N,tangent);
    let lengthN=sqrt(nv*nv+nx*nx);
    let n=atan2(nx,nv);
    let base=vec2f(-nx,nx)/lengthN;
    var horizon=base;
    for(var side=0;side<2;side++){
      let shift=jitter+f32(2*slice+side)*.381966;
      let dir=select(axis,-axis,side==1);
      var best=base[side];
      for(var i=0;i<6;i++){
        // Stagger the strata along each ray. Moving all taps together
        // produces periodic bands where a long wall meets the pavement.
        let t=(f32(i)+fract(shift+f32(i)*.754878))/6.;
        let offset=vec2i(round(dir*(1.+radius*t*t)));
        let p=cell+offset;
        if(any(p<vec2i(0)) || any(p>limit)){break;}
        let d=textureLoad(depth,p,0).a;
        let lateral=vec2f(offset)*pitch*d;
        let delta=ray*(d-z)+vec3f(lateral,0);
        let r2=max(dot(delta,delta),1e-8);
        // Account for half precision depth and the UNORM guide. Coplanar
        // samples never raise the horizon, even on steeply receding slabs.
        let height=dot(N,delta);
        let plane=smoothstep(.0007*z+.001,.0014*z+.006,height);
        let falloff=plane*gtaoReach(r2,d-z,length(lateral));
        let c=dot(delta,eye)*inverseSqrt(r2);
        best=max(best,mix(base[side],c,falloff));
      }
      horizon[side]=best;
    }
    let h=acos(clamp(horizon,vec2f(-1),vec2f(1)));
    integral+=lengthN*(gtaoArc(h.x,n)+gtaoArc(-h.y,n));
    // Divide by the open integral for these exact slices. With sparse
    // azimuths the usual constant normalisation adds noise on flat planes.
    unoccluded+=nv+n*nx;
    axis=.5*axis+.866025404*vec2f(-axis.y,axis.x);
  }
  let blocked=saturate(1.-integral/max(unoccluded,.001));
  textureStore(dst,cell,vec4f(blocked,0,0,z));
}`,[arc,reach])

// Both estimates describe the same lost sky. Keep only the stronger
// obstruction at each scale, with no second multiplication of visibility.
export const cavity=wgslFn(`
fn gtaoCavity(broad:f32,local:f32)->f32{
  return min(.82,max(.84*broad,1.74*local));
}`)

const denoise=wgslFn(`
fn gtaoDenoise(cell:vec2i,extent:vec2f,focal:vec2f,raw:texture_2d<f32>,
               guide:texture_2d<f32>,gi:texture_2d<f32>,
               dst:texture_storage_2d<rgba16float, write>)->void{
  let limit=(vec2i(extent)-1)/2;
  if(any(cell>limit)){return;}
  let centre=textureLoad(raw,cell,0);
  let transport=textureLoad(gi,cell,0);
  let z=centre.a;
  if(z==0.){
    textureStore(dst,cell,vec4f(transport.rgb,0));
    return;
  }
  let N=textureLoad(guide,cell,0).rgb*2.-1.;
  let pitch=vec2f(4,-4)/(extent*focal);
  let ray=vec3f((vec2f(cell)+.5-extent*.25)*pitch,-1);
  var sum=centre.r;
  var total=1.;
  for(var i=0;i<9;i++){
    if(i==4){continue;}
    let offset=vec2i(i%3-1,i/3-1);
    let p=clamp(cell+offset,vec2i(0),limit);
    let sample=textureLoad(raw,p,0);
    let normal=textureLoad(guide,p,0).rgb*2.-1.;
    let delta=ray*(sample.a-z)+vec3f(vec2f(p-cell)*pitch*sample.a,0);
    let plane=dot(N,delta)/(.004+.0012*z);
    let layer=1.-smoothstep(.018,.058,abs(sample.a-z)/z);
    let weight=layer*saturate(6.*dot(N,normal)-5.)*exp2(-plane*plane-.54*f32(dot(offset,offset)));
    sum+=weight*sample.r;
    total+=weight;
  }
  textureStore(dst,cell,vec4f(transport.rgb,gtaoCavity(transport.a,sum/total)));
}`,[cavity])

// Reuse the now-dead scatter links and filter scratch. No new pyramid,
// storage allocation, sampled binding in the resolve or queue submission.
export function addGTAO(add,extent,focal,depth,guide,links,gi,dst){
  const write=t=>storageTexture(t).toWriteOnly()
  add('GTAO horizons',horizons,[extent,focal,texture(depth),texture(guide),write(links)])
  add('GTAO 3x3',denoise,[extent,focal,texture(links),texture(guide),texture(gi),write(dst)])
}

// Ease from sin² to sin at grazing angles where the footprint stretches
// along the street. A positive height above the tangent plane is required.
export const microHorizon=wgslFn(`
fn gtaoMicro(h:f32,r2:f32,dz:f32,z:f32,nv:f32)->f32{
  let height=max(0.,h-.00055-z*.00004);
  let thin=1.-smoothstep(.089,.31,abs(dz));
  let weight=thin*(1.-smoothstep(.0016,.1225,r2));
  let sine=height*inverseSqrt(max(r2,1e-9));
  return weight*mix(sine,sine*sine,nv);
}`)

// The native depth stencil covers the first few pixels that the half-grid
// cannot represent. Retain the higher elevation in each of four sectors
// and reject discontinuous derivative quads.
export function microContact(logDepth,msaa){
  return wgslFn(`
fn gtaoContact(at:vec2f,z:f32,N:vec3f,edge:f32,extent:vec2f,focal:vec2f,clip:vec2f,
               depth:${msaa?'texture_depth_multisampled_2d':'texture_depth_2d'})->f32{
  if(z>=65. || edge>.030*z){return 0.;}
  let cell=vec2i(clamp(at*extent,vec2f(0),extent-1.));
  let pitch=vec2f(2,-2)/(extent*focal);
  let ray=vec3f((at-.5)*vec2f(2,-2)/focal,-1);
  let nv=saturate(dot(N,-normalize(ray)));
  var dir=vec2i(1,1);
  var total=0.;
  for(var side=0;side<4;side++){
    var best=0.;
    for(var i=1;i<=4;i+=3){
      let p=clamp(cell+dir*i,vec2i(0),vec2i(extent)-1);
      let raw=textureLoad(depth,p,0);
      let d=${logDepth?'clip.x*pow(clip.y/clip.x,raw)':'clip.x*clip.y/(clip.x+raw*(clip.y-clip.x))'};
      let delta=ray*(d-z)+vec3f(vec2f(p-cell)*pitch*d,0);
      best=max(best,gtaoMicro(dot(N,delta),dot(delta,delta),d-z,z,nv));
    }
    total+=best;
    dir=vec2i(-dir.y,dir.x);
  }
  return min(.82,total*.56)*(1.-smoothstep(.012,.030,edge/z))*(1.-smoothstep(41.,65.,z));
}`,[microHorizon])
}

// Partial MSAA, lamps, cutouts and polished bodywork all encode below
// the matte interval. Both scales fade together into the distant probes.
export const skyVisibility=wgslFn(`
fn gtaoSky(meso:f32,micro:f32,material:f32,z:f32)->f32{
  let receive=smoothstep(.821,.833,material)*smoothstep(.15,1.1,z)*(1.-smoothstep(65.,95.,z));
  return 1.-max(meso,micro)*receive;
}`)

export const multiBounce=wgslFn(`
fn gtaoMultiBounce(v:f32,albedo:vec3f)->vec3f{
  let a=2.0404*albedo-.3324;
  let b=-4.7951*albedo+.6417;
  let c=2.7552*albedo+.6903;
  return saturate(max(vec3f(v),((v*a+b)*v+c)*v));
}`)

// Only the rough sky lobe beneath a film is eligible. Screen-space hits,
// mirror pools, bright sky and the analytic lamp glints stay independent.
export const specularVisibility=wgslFn(`
fn gtaoSpecular(nv:f32,v:f32,rough:f32,pool:f32,peak:f32)->f32{
  let exponent=exp2(-16.*rough-1.);
  let spec=saturate(pow(nv+v,exponent)-1.+v);
  let weight=.48*(1.-smoothstep(.32,.68,v))*(1.-pool)*(1.-smoothstep(.16,.42,peak));
  return mix(1.,spec,weight);
}`)

export function cavitySheen(sky,nv,visibility,rough,pool){
  const peak=sky.r.max(sky.g).max(sky.b)
  return sky.mul(specularVisibility(nv,visibility,rough,pool,peak))
}
