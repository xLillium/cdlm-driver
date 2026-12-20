import {Grid} from './math.js'

// Stationary emitters and occluders. Index only the faces subtended by
// each angular interval. This is a conservative broad phase, not a sampled
// depth map: the fragment still intersects the finite faces in metres.
export const sectors=64,chassisHalfHeight=.315
export function sector(x,z){
  const u=x/Math.max(1e-8,Math.abs(x)+Math.abs(z))
  return Math.min(sectors-1,Math.floor((z<0?3+u:1-u)*sectors/4))
}

function insert(bins,b){
  const {p,n,w}=b
  let a,c
  if(b.kind==='parasol'||b.kind==='roof'||b.kind==='chassis'){
    // A circular bound also encloses the hip roof's rectangular footprint.
    const r=b.radius??Math.hypot(w,b.h)*.5
    const d=Math.hypot(p.x,p.z)
    if(d<=r){
      for(const row of bins)row.push(b)
      return
    }
    const l=Math.sqrt(d*d-r*r)
    a=sector(p.x*l+p.z*r,p.z*l-p.x*r)
    c=sector(p.x*l-p.z*r,p.z*l+p.x*r)
  }else{
    const x=n.z*w*.5,z=-n.x*w*.5
    a=sector(p.x-x,p.z-z)
    c=sector(p.x+x,p.z+z)
  }
  if((c-a+sectors)%sectors>sectors/2)[a,c]=[c,a]
  for(let i=a;i<=c+(c<a?sectors:0);i++)bins[i%sectors].push(b)
}

// Squared distance to the nearest point of the blocker. Include a small
// bias for the float32 world position used to build the fragment ray.
function nearest({kind,p,n,w,h,radius,crossfall=0,grade=0}){
  let x,z,y
  if(kind==='parasol'){
    x=Math.max(0,Math.hypot(p.x,p.z)-radius)
    z=0
    y=Math.max(0,-p.y,p.y-radius*.347)
  }else{
    const flat=kind==='chassis'||kind==='roof'
    x=Math.max(0,Math.abs(p.x*n.z-p.z*n.x)-w*.5)
    z=Math.max(0,Math.abs(p.dot(n))-(flat?h*.5:0))
    const rise=(Math.abs(crossfall)*w+Math.abs(grade)*h)*.5
    const vertical=kind==='chassis'?chassisHalfHeight+rise:kind==='roof'?0:h*.5
    y=Math.max(0,Math.abs(p.y)-vertical)
  }
  return Math.max(0,Math.hypot(x,y,z)-.003)**2
}

const reach=b=>(b.radius??b.w*.5)+(b.kind==='roof'||b.kind==='chassis'?b.h*.5:0)

// A lamp only tests the faces whose conservative footprint overlaps its
// cell. Insert each face once per covered cell, in source order. The
// existing exact test below still decides membership for each sector.
export function blockerGrid(lights,faces){
  let maxRange=0
  for(const light of lights)maxRange=Math.max(maxRange,light.range)
  const grid=new Grid(48)
  for(const b of faces){
    const r=reach(b)+maxRange+.001
    grid.rect(b.p.x,b.p.z,b.p.x,b.p.z,b,r)
  }
  return grid
}

export function blockers(light,walls,used){
  const bins=Array.from({length:sectors},()=>[])
  const {p,range,n}=light
  for(const b of walls){
    const broad=range+reach(b)
    if(Math.abs(b.p.x-p.x)>broad||Math.abs(b.p.z-p.z)>broad)continue
    const q=b.p.clone().sub(p)
    if(b.kind==='wall'||b.kind==='shutter'){
      const d=q.dot(b.n),along=q.x*b.n.z-q.z*b.n.x
      if(d*d+Math.max(0,Math.abs(along)-b.w*.5)**2>range**2)continue
      // The collision footprint runs through the recessed shop interior.
      // Cut out only the parallel wall hosting the actual aperture.
      if(b.kind==='wall'&&(Math.abs(d)<.035||
          n&&Math.abs(d)<.78&&Math.abs(n.dot(b.n))>.97))continue
      if(n&&n.dot(q)+Math.abs(n.x*b.n.z-n.z*b.n.x)*b.w*.5<=0)continue
    }
    const face={...b,p:q}
    face.nearest=nearest(face)
    if(face.nearest>range*range)continue
    insert(bins,face)
    used?.add(b)
  }
  return bins
}

// Reference for the same finite intersections used in the fragment.
// Coordinates relative to the source keep millimetre tolerances stable.
export function blocked(ray,b){
  const {p,n,w,h,radius:r}=b
  if(b.kind==='chassis'){
    let lo=0,hi=1
    const side=v=>v.x*n.z-v.z*n.x
    const level=v=>v.y-side(v)*(b.crossfall??0)-v.dot(n)*(b.grade??0)
    for(const [d,q,extent] of [[level(ray),level(p),chassisHalfHeight],
      [ray.dot(n),p.dot(n),h*.5],[side(ray),side(p),w*.5]]){
      if(Math.abs(d)<1e-7){
        if(Math.abs(q)>extent)return false
        continue
      }
      const a=(q-extent)/d,c=(q+extent)/d
      lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c))
    }
    return lo<hi
  }
  if(b.kind==='parasol'){
    const dy=Math.abs(ray.y)<1e-7?1e-7:ray.y
    const a=(p.y-r*.347)/dy,c=p.y/dy
    const lo=Math.max(.001,Math.min(a,c)),hi=Math.min(.999,Math.max(a,c))
    if(lo>hi)return false
    const t=Math.max(lo,Math.min(hi,(p.x*ray.x+p.z*ray.z)/Math.max(1e-8,ray.x**2+ray.z**2)))
    return (p.x-ray.x*t)**2+(p.z-ray.z*t)**2<=r*r
  }
  const roof=b.kind==='roof'
  const t=roof?p.y/ray.y:p.dot(n)/ray.dot(n)
  if(!(t>0&&t<1))return false
  const gap=ray.clone().multiplyScalar(t).sub(p)
  if(Math.abs(gap.x*n.z-gap.z*n.x)>w*.5)return false
  if(roof)return Math.abs(gap.dot(n))<=h*.5
  return Math.abs(gap.y)<=h*.5&&Math.abs(ray.dot(n))*(1-t)>(b.kind==='wall'?.115:.012)
}

// The last scalar of each blocker identifies its shape. Negative car
// tags also hold two signed grades at 1/2048 precision. This keeps all
// blockers at two vec4s and keeps the 22-bit integer exact in float32.
function chassisTag(crossfall=0,grade=0){
  const slope=k=>Math.min(2047,Math.max(0,Math.round(k*2048)+1024))
  return -2-slope(crossfall)-2048*slope(grade)
}

// Pack sector ranges and the corresponding short blocker lists into the
// same read-only storage as the light records. No extra texture or BVH.
export function appendShadows(data,light,walls,used){
  const bins=blockers(light,walls,used)
  const base=data.length/4
  for(let i=0;i<sectors;i++)data.push(0,0,0,0)
  for(const [i,row] of bins.entries()){
    if(!row.length)continue
    const k=(i+base)*4
    data[k]=data.length/4
    data[k+2]=Math.min(...row.map(b=>b.nearest))
    for(const {kind,p,n,w,h,radius,crossfall,grade} of row){
      if(kind==='parasol')data.push(p.x,p.y,p.z,radius,0,0,0,-1)
      else{
        const tag=kind==='chassis'?chassisTag(crossfall,grade):kind==='roof'?0:kind==='wall'?.115:.012
        data.push(p.x,p.y,p.z,w*.5,n.x,n.z,h*.5,tag)
      }
    }
    data[k+1]=data.length/4
  }
  return base
}
