import {wgslFn} from 'three/tsl'

// Heitz, Dupuy, Hill & Neubelt, Real-Time Polygonal-Light Shading with
// Linearly Transformed Cosines. Use Three's own 64² GGX fits, but copy
// the numeric coefficients into storage. Neither table is GPU sampled.
export async function ggxFit(){
  const {RectAreaLightTexturesLib:lib}=await import('three/addons/lights/RectAreaLightTexturesLib.js')
  if(!lib.LTC_FLOAT_1)lib.init()
  const data=new Float32Array(64*64*8)
  data.set(lib.LTC_FLOAT_1.image.data)
  data.set(lib.LTC_FLOAT_2.image.data,64*64*4)
  return data
}

// Double-precision reference for the projected spherical polygon. The
// transformed cosine has its own support in addition to the receiver's.
export function formFactor(vertices,m=[1,0,0,1]){
  function clip(poly){
    const out=[]
    let a=poly.at(-1)
    for(const b of poly){
      if((a.z>0)!==(b.z>0))out.push(a.clone().lerp(b,a.z/(a.z-b.z)))
      if(b.z>0)out.push(b)
      a=b
    }
    return out
  }
  const poly=clip(clip(vertices).map(p=>p.clone().set(p.x*m[0]+p.z*m[2],p.y,p.x*m[1]+p.z*m[3])))
    .map(v=>v.normalize())
  let sum=0,a=poly.at(-1)
  for(const b of poly){
    const cross=a.clone().cross(b),sin=cross.length()
    if(sin>1e-12)sum+=cross.z*Math.atan2(sin,a.dot(b))/sin
    a=b
  }
  return Math.abs(sum)/(2*Math.PI)
}

// Rational approximation to theta/(2 pi sin(theta)) from the reference
// implementation. Only the projected Z component of each arc is needed.
const arc=wgslFn(`
fn ltcArc(a:vec3f,b:vec3f)->f32{
  let x=clamp(dot(a,b),-1.,1.);
  let y=abs(x);
  let v=(.8543985+(.4965155+.0145206*y)*y)/(3.417594+(4.1616724+y)*y);
  return (a.x*b.y-a.y*b.x)*select(.5*inverseSqrt(max(1.-x*x,1e-8))-v,v,x>0.);
}`)

// A clipped corner can produce a pentagon. For shorter polygons a
// duplicated vertex contributes a zero arc.
const project=wgslFn(`
fn ltcProject(a:vec3f,b:vec3f,c:vec3f,d:vec3f,e:vec3f)->f32{
  let u=normalize(a); let v=normalize(b); let w=normalize(c);
  let t=normalize(d); let s=normalize(e);
  return abs(ltcArc(u,v)+ltcArc(v,w)+ltcArc(w,t)+ltcArc(t,s)+ltcArc(s,u));
}`,[arc])

// Each convex edge intersects the transformed horizon at most once.
// Reuse normalised vertices and close the polygon with the arc from
// exit to entry. Keep the five edges in registers on the GPU.
const edges=['a','b','c','d','e'].map((a,i)=>{
  const b='bcdea'[i]
  return `
  if(${a}.z>0. || ${b}.z>0.){
    var edgeStart=${a}; var edgeEnd=${b};
    if(${a}.z<=0.){
      incoming=normalize(${a}*${b}.z-${b}*${a}.z);
      edgeStart=incoming;
    }else if(${b}.z<=0.){
      outgoing=normalize(${b}*${a}.z-${a}*${b}.z);
      edgeEnd=outgoing;
    }
    sum+=ltcArc(edgeStart,edgeEnd);
  }`
}).join('')
const clipped=wgslFn(`
fn ltcClipped(p:vec3f,q:vec3f,r:vec3f,s:vec3f,t:vec3f)->f32{
  if(max(max(max(p.z,q.z),max(r.z,s.z)),t.z)<=0.){return 0.;}
  let a=normalize(p); let b=normalize(q); let c=normalize(r);
  let d=normalize(s); let e=normalize(t);
  var incoming=vec3f(0); var outgoing=vec3f(0);
  var sum=0.;
  ${edges}
  return abs(sum+ltcArc(outgoing,incoming));
}`,[project])

export const ltcFrame=wgslFn(`
fn ltcFrame(N:vec3f,V:vec3f)->mat3x3f{
  var T=V-N*dot(V,N);
  if(dot(T,T)<1e-7){T=cross(N,select(vec3f(0,1,0),vec3f(1,0,0),abs(N.y)>.94));}
  T=normalize(T);
  return transpose(mat3x3f(T,cross(N,T),N));
}`)

// Orient both half-edges upwards. A is the highest corner and C the
// lowest, leaving just four possible partial polygons. The angular
// extent of the rectangle is tested before either integral.
export const rectangle=wgslFn(`
fn practicalRect(delta:vec3f,axis:vec4f,height:f32,basis:mat3x3f,
                 m:vec4f,spec:vec3f)->vec4f{
  let p=basis*delta;
  let u=basis*vec3f(axis.z,0.,-axis.x)*axis.w;
  let v=basis[1]*height;
  let x=select(u,-u,u.z<0.);
  let y=select(v,-v,v.z<0.);
  let a=p+x+y;
  if(a.z<=0.){return vec4f(0);}
  var b=p-x+y;
  var c=p-x-y;
  var d=p+x-y;
  var e=d;
  if(c.z<0.){
    let low=c;
    if(b.z>0.){c=mix(b,low,b.z/(b.z-low.z));}
    else {b=mix(a,b,a.z/(a.z-b.z));c=b;}
    if(d.z>0.){d=mix(d,low,d.z/(d.z-low.z));}
    else {d=mix(a,d,a.z/(a.z-d.z));e=d;}
  }
  let M=mat3x3f(vec3f(m.x,0.,m.y),vec3f(0,1,0),vec3f(m.z,0.,m.w));
  let lambert=ltcProject(a,b,c,d,e);
  let gloss=ltcClipped(M*a,M*b,M*c,M*d,M*e);
  return vec4f(spec*saturate(gloss),saturate(lambert));
}`,[clipped])

// Correlated Smith visibility. Convolve the specular width with the
// projected opal globe, conserving the lobe's integrated energy.
export const punctual=wgslFn(`
fn practicalBulb(L:vec3f,N:vec3f,V:vec3f,rough:f32,radius:f32,F0:vec3f)->vec3f{
  let nl=saturate(dot(L,N)); let nv=max(.025,dot(N,V));
  if(nl<=0.){return vec3f(0);}
  let H=(V+L)*inverseSqrt(max(1.e-8,dot(V+L,V+L)));
  let nh=saturate(dot(N,H)); let vh=saturate(dot(V,H));
  let a=rough*rough;
  let a2=min(1.,a*a+.25*radius*radius);
  let t=1.+nh*nh*(a2-1.);
  let D=a2/(3.14159265*t*t);
  let vis=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  let F=F0+(1.-F0)*pow(1.-vh,5.);
  return nl*F*D*vis;
}`)
