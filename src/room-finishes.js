import * as T from 'three/webgpu'
import {TAU,random} from './math.js'

// The tint is supplied by the furniture maker. Keep pigment near the sRGB
// white point so decoding it to linear light doesn't swallow the room's fill.
const side=256,mask=side-1,count=side*side
const surfaces={
  oak:[.8,0,.76],linen:[1,0,.66],stone:[.96,0,.65],
  plaster:[1,0,.46],brass:[.62,.69,.27],slate:[.84,.05,.54]
}

// Periodic value noise. Each cell has power-of-two dimensions, and each
// row interpolates a pair of neighbouring lattice rows only once.
function field(sx,sy,rng){
  const w=side/sx,h=side/sy,grid=new Float32Array(w*h)
  for(let i=0;i<grid.length;i++)grid[i]=rng()-.5
  if(sx===1&&sy===1)return grid
  const out=new Float32Array(count)
  for(let y=0;y<side;y++){
    const row=Math.floor(y/sy),p=row*w,q=((row+1)%h)*w
    const t=y/sy-row,fy=t*t*(3-2*t)
    let a=grid[p]+(grid[q]-grid[p])*fy
    for(let i=0;i<w;i++){
      const n=(i+1)%w,b=grid[p+n]+(grid[q+n]-grid[p+n])*fy
      for(let j=0;j<sx;j++){
        const s=j/sx
        out[y*side+i*sx+j]=a+(b-a)*s*s*(3-2*s)
      }
      a=b
    }
  }
  return out
}

function normals(height){
  const bytes=new Uint8Array(count*4)
  for(let i=0;i<count;i++){
    const row=i&~mask
    const dx=height[row+((i-1)&mask)]-height[row+((i+1)&mask)]
    const dy=height[(i-side)&(count-1)]-height[(i+side)&(count-1)]
    const nz=127.5/Math.sqrt(1+dx*dx+dy*dy)
    const k=4*i
    bytes[k]=128+nz*dx
    bytes[k+1]=128+nz*dy
    bytes[k+2]=128+nz
    bytes[k+3]=255
  }
  return bytes
}

// Pigment, height and microsurface roughness share the same features.
// Occluded pores retain dirt, while contact polishes the proud ridges.
function tile(){
  return {height:new Float32Array(count),rgb:new Uint8ClampedArray(count*4),rough:new Uint8ClampedArray(count*4)}
}
function put(tile,i,h,value,warm,matte){
  const k=4*i,{height,rgb,rough}=tile
  height[i]=h
  rgb[k]=value+warm
  rgb[k+1]=value
  rgb[k+2]=value-1.42*warm
  rough[k]=rough[k+1]=rough[k+2]=matte
  rough[k+3]=rgb[k+3]=255
}
function* bake(){
  const rng=random(8858)
  const wash=field(64,64,rng),cloud=field(16,16,rng)
  yield
  const grit=field(4,4,rng),streak=field(32,2,rng),brush=field(8,1,rng),speck=field(1,1,rng)
  yield
  const fields={wash,cloud,grit,streak,brush,speck}
  const tiles=Object.fromEntries(Object.keys(surfaces).map(kind=>[kind,tile()]))
  for(let start=0;start<count;start+=1024){
    paint(fields,tiles,start)
    yield
  }
  for(const [kind,{height,rgb,rough}] of Object.entries(tiles)){
    data.set(kind,[new Uint8Array(rgb.buffer),normals(height),new Uint8Array(rough.buffer)])
    yield
  }
}

function paint(fields,tiles,start){
  const {wash,cloud,grit,streak,brush,speck}=fields
  const {oak,stone,plaster,linen,brass,slate}=tiles
  for(let i=start;i<start+1024;i++){
    const x=i&mask,y=i>>8
    const a=wash[i],b=cloud[i],c=grit[i],r=speck[i],s=streak[i],f=brush[i]
    {
      // Four quarter-sawn boards, end joints staggered by 73 texels.
      const row=y>>6,u=(x+row*73)&mask,v=y&63
      const edge=Math.min(u,255-u,v,63-v)
      const joint=Math.max(0,1-edge*.47)
      const nail=(Math.min(u,255-u)-6)**2+(Math.min(v,63-v)-9)**2<3?1:0
      const bend=y+a*12+b*2.7+.58*c+row*9
      const ring=Math.sin(bend*TAU*39/side)
      const pore=Math.max(0,.64*ring+s+.33*f-.2)
      const ray=Math.max(0,f+.32*c-.28)*Math.max(0,1-2*Math.abs(ring))
      const tint=((row*3)%4)-1.5
      const value=235+5*tint+17*s+12*f+9*a+8*r-44*pore+54*ray-62*joint-43*nail
      const warm=5+3*tint+10*a+9*b+8*pore
      const h=.16*s+.083*f+.066*r-.22*pore+.11*ray-.49*joint-.17*nail
      const matte=165+80*pore+28*b+14*r-28*s+67*joint+25*nail
      put(oak,i,h,value,warm,matte)
    }
    {
      // The centre of each flag has been polished by feet and the mortar
      // is slightly scalloped where chips have broken off along its edge.
      const u=(x+((y>>7)*64))&127,v=y&127
      const edge=Math.min(u,127-u,v,127-v)
      const joint=Math.max(0,1-(edge+.94*c+.41*r)/2.1)
      const centre=Math.min(1,edge/39)
      const tint=((x+((y>>7)*64))&128?1:-1)+(y<128?-.47:.47)
      const pit=Math.max(0,4*(c+.58*r-.49))
      const value=237+4*tint+14*a+12*b+14*c+15*r-39*joint-36*pit
      const warm=3.1*tint+8*a+9*b+5*pit
      const h=.21*a+.14*b+.14*c+.107*r-.32*pit-.43*joint
      const matte=220-52*centre+25*b+25*c+21*r+39*joint+58*pit
      put(stone,i,h,value,warm,matte)
    }
    {
      const sweep=Math.sin(TAU*(y*7/side+1.6*a+.13*b))
      const lip=Math.max(0,sweep-.69)
      const crack=Math.max(0,1-125*Math.abs(b+.25*c+.043*r))*Math.max(0,3*a-.16)
      const value=243+11*a+11*b+9*c+11*r+9*lip-42*crack
      const warm=10*a-7*b+4*c
      const h=.22*a+.12*b+.082*c+.064*r+.123*lip-.26*crack
      const matte=222+28*b+21*c+16*r-43*lip+26*crack
      put(plaster,i,h,value,warm,matte)
    }
    {
      const warp=(x&1)?0:(x&2)?-1:1,weft=(y&1)?0:(y&2)?-1:1
      const over=((x+2)^(y+2))&4
      const thread=over?warp:weft,slub=Math.max(0,(over?brush[(x<<8)+y]:f)-.27)
      const value=231+9*thread+5*(warp+weft)+10*r+41*slub+7*b
      const warm=4*(warp-weft)+6*a+5*b
      const h=.145*thread+.061*(warp+weft)+.093*r+.27*slub
      const matte=227+14*c+14*r-16*thread+(over?-9:9)-41*slub
      put(linen,i,h,value,warm,matte)
    }
    {
      const patina=Math.max(0,a+.58*b+.36*c)
      const score=Math.max(0,4*(f+.18*r-.39))
      const pit=r<-.458&&c<-.16?1:0
      const value=244+11*s+16*f+10*r-47*patina-35*pit-14*score
      const warm=4+26*patina-11*s+5*f
      const h=.059*s+.072*f+.046*r-.18*pit-.12*score
      const matte=128+106*patina+52*score+48*pit-38*s-26*f+19*r
      put(brass,i,h,value,warm,matte)
    }
    {
      const vein=a*6+b*1.7+c*.33+y*9/side
      const step=vein-Math.floor(vein)
      const split=Math.max(0,1-7*step)
      const value=229+20*a+17*b+22*c+14*r+15*step-24*split+11*s
      const warm=-6+14*a+9*b-7*step
      const h=.24*a+.18*b+.12*c+.082*r+.15*step-.18*split+.082*s
      const matte=171+36*a+29*c+24*r+56*split-28*step+24*s
      put(slate,i,h,value,warm,matte)
    }
  }
}

function texture(bytes,u,v){
  const map=new T.DataTexture(bytes,side,side)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(u,v)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// Only the immutable CPU pixels outlive a visit. Materials and every GPU
// texture belong to one room and are found by the normal scene disposal pass.
const data=new Map(),pending=bake()
function prepare(idle){
  const stop=idle?Math.max(3,idle.timeRemaining()-7):0
  while(!pending.next().done){
    if(idle&&idle.timeRemaining()<=stop){
      requestIdleCallback(prepare)
      return
    }
  }
}
// Spread the one-time bake over idle frames during the town load. On hosts
// without idle callbacks, finish it once at module load before the first visit.
if(typeof requestIdleCallback==='function')requestIdleCallback(prepare)
else prepare()

export function finishes(){
  const maps=new Map(),paints=new Map()
  return function finish(kind,color,u=1,v=1){
    const size=kind+' '+u+' '+v,key=size+' '+color
    if(paints.has(key))return paints.get(key)
    const [roughness,metalness,bump]=surfaces[kind]
    if(!data.has(kind))prepare()
    if(!maps.has(size))maps.set(size,data.get(kind).map(bytes=>texture(bytes,u,v)))
    const [map,normalMap,roughnessMap]=maps.get(size)
    map.colorSpace=T.SRGBColorSpace
    const material=new T.MeshStandardMaterial({name:kind,color,roughness,metalness,map,normalMap,roughnessMap,
      normalScale:new T.Vector2(bump,bump)})
    paints.set(key,material)
    return material
  }
}

// A modelled plank or ashlar already has physical joints. Cut it from one
// board/flag in the repeat instead of embossing another grid across it.
// UVs are baked into the geometry before batching, including shared pastries.
const cut=new WeakSet()
export function cutStock(mesh){
  const {geometry,material:m,position:p}=mesh
  const wood=m.name==='oak'
  if((!wood&&m.name!=='stone')||m.map.repeat.x!==1||m.map.repeat.y!==1||cut.has(geometry))return mesh
  cut.add(geometry)
  const uv=geometry.attributes.uv
  const index=Math.round(37*p.x+41*p.y+13*p.z)&3
  const row=wood?index:index>>1
  const u0=wood?-row*73:(index&1)*128-row*64,v0=row*(wood?64:128)
  const {width,height}=geometry.parameters??{}
  const upright=wood&&height>width
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    uv.setXY(i,(u0+2+(upright?v:u)*(wood?252:124))/side,
      (v0+2+(upright?1-u:v)*(wood?60:124))/side)
  }
  return mesh
}

// A broken dust line along the bottom of the skirting. Set flat for the
// softer track immediately in front of a sill or service counter. All strips
// in a room share one material and batch into a single transparent draw.
export function wearStrips(){
  const m=new T.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,
    roughness:.92,polygonOffset:true,polygonOffsetFactor:-1})
  const rng=random(273)
  return function strip(parent,x,y,z,width,depth,yaw=0,flat=false){
    const geometry=new T.PlaneGeometry(width,depth,Math.ceil(width*12),5)
    const uv=geometry.attributes.uv,rgba=new Float32Array(uv.count*4)
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i),patch=rng()
      const fade=flat?Math.sin(v*Math.PI)**2:(1-v)**2
      const amount=fade*Math.min(1,8*u,8*(1-u))*(.12+.32*patch)
      const k=4*i
      rgba[k]=.053+.091*patch
      rgba[k+1]=.042+.053*patch
      rgba[k+2]=.032+.023*patch
      rgba[k+3]=amount
    }
    geometry.setAttribute('color',new T.BufferAttribute(rgba,4))
    const strip=new T.Mesh(geometry,m)
    strip.position.set(x,y,z)
    strip.rotation.set(flat?-Math.PI/2:0,yaw,0,'YXZ')
    strip.renderOrder=-1
    parent.add(strip)
  }
}
