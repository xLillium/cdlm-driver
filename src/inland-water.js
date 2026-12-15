import * as T from 'three/webgpu'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

// Pack only wet footprints. R = terrain in NGF metres, G = distance to
// the bank, BA = downstream unit tangent (zero for still water). The 2 m
// ground raster misses the Douve cut entirely, so rasterise its collision
// triangles here once, after the land worker returns.
const half=T.DataUtils.toHalfFloat
const clamp=t=>Math.max(0,Math.min(1,t))

function trace(lines,tile,radius,visit){
  const {x,z,w,h,scale}=tile
  for(const line of lines)for(let k=1;k<line.length;k++){
    const [a,b]=line[k-1],[u,v]=line[k],dx=u-a,dz=v-b,len=Math.hypot(dx,dz)
    if(len<.001)continue
    const l=Math.max(0,Math.floor((Math.min(a,u)-radius-x)*scale))
    const r=Math.min(w-1,Math.ceil((Math.max(a,u)+radius-x)*scale))
    const top=Math.max(0,Math.floor((Math.min(b,v)-radius-z)*scale))
    const bottom=Math.min(h-1,Math.ceil((Math.max(b,v)+radius-z)*scale))
    for(let j=top;j<=bottom;j++)for(let i=l;i<=r;i++){
      const s=x+i/scale-a,t=z+j/scale-b,f=clamp((s*dx+t*dz)/(len*len))
      const d=(s-dx*f)**2+(t-dz*f)**2
      if(d<radius*radius)visit(i+j*w,d,dx/len,dz/len)
    }
  }
}

// On still water the DEM contains returns from the surface. Millimetres
// of height noise can put entire 10 m terrain triangles above the lake.
// Seat only those returns inside the surveyed pool below its optical
// film. Preserve dry islands, paths and raised banks. The collision
// index references these same vertices and depends only on XZ.
function seatBed(net,tile,grounds){
  const {row,x,z,w,h,scale}=tile
  const east=x+w/scale,south=z+h/scale,hit={}
  const inside=(a,b,ring)=>{
    let wet=false
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [u,v]=ring[i],[s,t]=ring[j]
      if((v>b)!==(t>b)&&a<u+(s-u)*(b-v)/(t-v))wet=!wet
    }
    return wet
  }
  for(const {part,box} of grounds){
    if(box.min.x>east||box.min.z>south||box.max.x<x||box.max.z<z)continue
    const p=part.pos
    for(let i=0;i<p.length;i+=3){
      const a=p[i],b=p[i+2],y=p[i+1]
      if(a<x||a>east||b<z||b>south||y<row.h-.24||y>row.h+.42)continue
      if(net.water[net.index(a,b)]!==2||!inside(a,b,row.outer)||row.inner.some(r=>inside(a,b,r)))continue
      if(net.contact.lookup(a,b,null,hit)?.code!==1)continue
      p[i+1]=row.h-.24
      box.min.y=Math.min(box.min.y,p[i+1])
    }
  }
}

function basin(net,tile,put){
  const {row,lines,x,z,w,h,scale}=tile
  const n=w*h,bank=new Float32Array(n).fill(64),hit={}
  const velocity=new Float32Array(n*2)
  trace([row.outer,...row.inner],tile,lines?4:8,(i,d)=>{if(d<bank[i])bank[i]=d})
  if(lines){
    const nearest=new Float32Array(n).fill(36)
    trace(lines,tile,6,(i,d,u,v)=>{
      if(d>=nearest[i])return
      nearest[i]=d;velocity[i*2]=u;velocity[i*2+1]=v
    })
  }
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
    const a=x+i/scale,b=z+j/scale
    const d=Math.sqrt(bank[k])
    if(lines&&d>=4&&!velocity[2*k]&&!velocity[2*k+1])continue
    const bed=row.openChannel?net.contact.lookup(a,b,row.h,hit)?.y:null
    put(i,j,bed??net.groundAt(a,b),Math.max(0,d-(lines?.09:0)),
      velocity[k*2],velocity[k*2+1])
  }
}

// The long, graded Roumer is stored as consecutive four-corner sections.
// Unroll those strips instead of allocating a chart for the entire valley.
function reach(net,tile,put){
  const {pos:p,uv}=tile.part
  for(let j=0;j<p.length;j+=6){
    const x=p[j],z=p[j+2],dx=p[j+3]-x,dz=p[j+5]-z
    const span=Math.max(.001,Math.hypot(dx,dz))
    const k=j/6,row=2*Math.floor(k/256)+k%2,col=Math.floor(k/2)%128*10
    for(let i=0;i<=8;i++){
      const f=i/8,bed=net.groundAt(x+dx*f,z+dz*f)
      const sign=k%2?-1:1
      put(k%2?col+8-i:col+i,row,bed,Math.min(f,1-f)*span,sign*dz/span,-sign*dx/span)
    }
    const l=k%2?col+8:col,r=k%2?col:col+8
    uv.set([l,row,r,row],j/3*2)
    // Keep both ends of a quad on adjacent texel rows. A new pair starts
    // with its own samples even at the boundary between two ways.
  }
}

export function inlandCharts(net,batches){
  const tiles=[],width=2048
  const grounds=batches.filter(b=>b.obj.name==='land / ground')
  for(const {part,obj} of batches){
    if(obj.name!=='land / river')continue
    const {pos:p}=part
    if(Math.abs(p[1]-RIVER_LEVEL-RIVER_SLOPE*p[0])<.01&&Math.abs(p[4]-RIVER_LEVEL-RIVER_SLOPE*p[3])<.01)continue
    const row=net.map.waters.find(r=>!r.slope&&Math.abs(p[1]-r.h)<.0001&&Math.abs(p[4]-r.h)<.0001)
    if(!row){
      if(p.length%12)continue
      tiles.push({obj,part,w:1280,h:2*Math.ceil(p.length/12/128)})
      continue
    }
    const lines=row.openChannel??(row.name==='La Roumer'?net.map.millstream.lines:null)
    const xs=row.outer.map(p=>p[0]),zs=row.outer.map(p=>p[1])
    const scale=lines?6:.66,x=Math.min(...xs)-1/scale,z=Math.min(...zs)-1/scale
    const w=Math.ceil((Math.max(...xs)-x)*scale)+2,h=Math.ceil((Math.max(...zs)-z)*scale)+2
    tiles.push({obj,part,row,x,z,w,h,scale,lines})
  }
  let u=0,v=0,height=0
  for(const t of tiles.sort((a,b)=>b.h-a.h)){
    if(u+t.w>width){v=height;u=0}
    t.u=u;t.v=v;u+=t.w;height=Math.max(height,v+t.h)
  }
  const bytes=new Uint16Array(width*height*4)
  for(const t of tiles){
    const put=(i,j,y,d,a,b)=>{
      const k=4*(t.u+i+(j+t.v)*width)
      bytes[k]=half(y);bytes[k+1]=half(d);bytes[k+2]=half(a);bytes[k+3]=half(b)
    }
    const {uv,pos:p}=t.part
    if(t.row){
      if(!t.lines)seatBed(net,t,grounds)
      basin(net,t,put)
    }else reach(net,t,put)
    for(let i=0,j=0;i<uv.length;i+=2,j+=3){
      const s=t.row?(p[j]-t.x)*t.scale:uv[i],q=t.row?(p[j+2]-t.z)*t.scale:uv[i+1]
      uv[i]=(t.u+s+.5)/width;uv[i+1]=(t.v+q+.5)/height
    }
  }
  const atlas=new T.DataTexture(bytes,width,height,T.RGBAFormat,T.HalfFloatType)
  atlas.name='Roumer · profils et courants'
  atlas.magFilter=atlas.minFilter=T.LinearFilter
  atlas.needsUpdate=true
  return {atlas,tiles}
}
