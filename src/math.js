export const TAU = Math.PI * 2
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const mix = (x, y, f) => x + (y - x) * f
export const damp = (x, y, rate, dt) => mix(x, y, 1 - Math.exp(-rate * dt))
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const angle = x => Math.atan2(Math.sin(x), Math.cos(x))
export const bearing = (dx,dz) => Math.atan2(-dx,-dz)
export const dist = (a,b) => Math.hypot(a.x - b.x, a.z - b.z)
export function random(seed=37130) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function lineSegment(x,z,u,v,feature) {
  const dx = u-x, dz = v-z, len = Math.hypot(dx,dz)
  return {x,z,dx,dz,len,inv:1/(len*len || 1),feature}
}
export function project(s,x,z) {
  return clamp(((x-s.x)*s.dx + (z-s.z)*s.dz)*s.inv,0,1)
}
const EMPTY=Object.freeze([])
export class Grid {
  constructor(size=24) { this.size=size;this.buckets=new Map() }
  key(x,z) { return Math.floor(x/this.size)+65536*Math.floor(z/this.size) }
  at(x,z) { return this.buckets.get(this.key(x,z)) ?? EMPTY }
  rect(x0,z0,x1,z1,item,margin=0) {
    const {size,buckets}=this
    const a=Math.floor((Math.min(x0,x1)-margin)/size), b=Math.floor((Math.max(x0,x1)+margin)/size)
    const c=Math.floor((Math.min(z0,z1)-margin)/size), d=Math.floor((Math.max(z0,z1)+margin)/size)
    for (let j=c;j<=d;j++) for(let i=a;i<=b;i++){
      const key=i+65536*j
      let bucket=buckets.get(key)
      if(!bucket){bucket=[];buckets.set(key,bucket)}
      bucket.push(item)
    }
  }
  segment(s,margin=0){this.rect(s.x,s.z,s.x+s.dx,s.z+s.dz,s,margin)}
}
// Freshly interpolated route samples are private to the new track. Other
// callers can safely reuse survey records without the distance being changed.
export function track(samples,own=false){
  const pts=[], edges=[]
  let length=0
  for (const sample of samples){
    const p=own?sample:{...sample}
    if(pts.length){
      // Build the complete record in one allocation. A single traffic
      // handoff can create thousands of these in the same fixed step.
      const q=pts[pts.length-1],x=q.x,z=q.z,dx=p.x-x,dz=p.z-z
      const len=Math.hypot(dx,dz)
      if(len<.01)continue
      edges.push({x,z,dx,dz,len,inv:1/(len*len),feature:q,start:length,i:edges.length})
      length+=len
    }
    p.s=length;pts.push(p)
  }
  const edgeAt=(d,hint)=>{
    let lo=0,hi=edges.length-1
    // At traffic speeds a 120 Hz step usually stays on one edge and
    // the two axles are on that edge or its neighbours. Test the hint
    // against this track, including exact joins which belong to the
    // previous edge. A turn, respawn or long move uses the normal search.
    if(Number.isInteger(hint)&&hint>=0&&hint<=hi){
      const e=edges[hint]
      if(d<=e.start&&hint>0){
        if(d>edges[hint-1].start||hint===1)return hint-1
        hi=hint-2
      }else if(d<=e.start+e.len)return hint
      else if(hint<hi){
        const next=edges[hint+1]
        if(d<=next.start+next.len)return hint+1
        lo=hint+2
      }
    }
    while(lo<hi){const m=(lo+hi)>>1; if(edges[m].start+edges[m].len<d)lo=m+1;else hi=m}
    return lo
  }
  // Most callers keep their own pose. Fixed-step traffic can instead
  // fill a temporary point and sample suspension height without a yaw.
  const at=(d,offset=0,out=null,hint=-1)=>{
    d=clamp(d,0,length)
    const lo=edgeAt(d,hint)
    const e=edges[lo],p=pts[lo],q=pts[lo+1],f=clamp((d-e.start)/e.len,0,1)
    const x=p.x+e.dx*f-e.dz*offset/e.len,z=p.z+e.dz*f+e.dx*offset/e.len
    const y=mix(p.y,q.y,f),yaw=bearing(e.dx,e.dz)
    if(!out)return {x,z,y,yaw,way:p.way,s:d,i:lo}
    out.x=x;out.z=z;out.y=y;out.yaw=yaw;out.way=p.way;out.s=d;out.i=lo
    return out
  }
  function heightAt(d,hint=-1){
    d=clamp(d,0,length)
    const lo=edgeAt(d,hint),e=edges[lo]
    return mix(pts[lo].y,pts[lo+1].y,clamp((d-e.start)/e.len,0,1))
  }
  function nearest(x,z,from=0,to=length,out=null){
    let best=Infinity,atS=0,i=0
    for(let k=from>0?edgeAt(from):0;k<edges.length;k++){
      const e=edges[k]
      if(e.start+e.len<from)continue
      if(e.start>to)break
      const t=project(e,x,z),d=(e.x+e.dx*t-x)**2+(e.z+e.dz*t-z)**2
      if(d<best){best=d;atS=e.start+e.len*t;i=e.i}
    }
    if(!out)return {s:atS,dist:Math.sqrt(best),i}
    out.s=atS;out.dist=Math.sqrt(best);out.i=i
    return out
  }
  if(!edges.length)return null
  return {pts,edges,length,at,nearest,heightAt}
}
