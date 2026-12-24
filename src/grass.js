import * as T from 'three/webgpu'
import {Fn,attribute,cameraViewMatrix,dot,mix,normalViewGeometry,positionGeometry,positionLocal,renderGroup,
  sin,smoothstep,uniform,vec2,vec3,vec4} from 'three/tsl'
import {GrassLight} from './foliage-shading.js'
import {Grid,TAU,project,smooth} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import {SUN_LAYER} from './shadows.js'
import {sward} from './terrain.js'

// Geometry is in metres horizontally and fractions of culm height vertically.
// The two edges of a ribbon have different normals to round its cross section.
class Shoots {
  positions=[]
  normals=[]
  petals=[]
  indices=[]
  point(x,y,z,nx,ny,nz,t,color){
    const i=this.positions.length/3
    this.positions.push(x,y,z)
    const length=Math.hypot(nx,ny,nz)
    this.normals.push(nx/length,ny/length,nz/length)
    this.petals.push(...color,t)
    return i
  }
  stalk(x,y,z,u,v,w,width,color){
    const start=this.positions.length/3
    for(let i=0;i<3;i++){
      const a=i*TAU/3,dx=Math.cos(a),dz=Math.sin(a)
      this.point(x+dx*width,y,z+dz*width,dx,.64,dz,y,color)
      this.point(u+dx*width*.78,v,w+dz*width*.78,dx,.84,dz,v,color)
      const j=start+i*2,k=start+((i+1)%3)*2
      this.indices.push(j,k,j+1,j+1,k,k+1)
    }
  }
  strip(x,y,z,u,v,w,width,angle,color){
    const dx=Math.cos(angle),dz=Math.sin(angle)
    const i=this.point(x-dx*width,y,z-dz*width,-dz,.76,dx,y,color)
    this.point(x+dx*width,y,z+dz*width,dz,.76,-dx,y,color)
    this.point(u+dx*width*.51,v,w+dz*width*.51,dz,.89,-dx,v,color)
    this.point(u-dx*width*.51,v,w-dz*width*.51,-dz,.89,dx,v,color)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  blade(angle,height,spread,twist,width,steps){
    const x=Math.cos(angle),z=Math.sin(angle)
    for(let j=0;j<=steps;j++){
      const t=j/steps,lean=.014+spread*(.16+.2*t+.64*t*t)
      const y=height*t*(1+(1-t)*spread*5.25)
      const a=angle+twist*(t-.35),u=-Math.sin(a),v=Math.cos(a)
      const i=this.positions.length/3
      if(j===steps){
        this.point(x*lean,y,z*lean,x,1.9,z,1,leaf)
        this.indices.push(i-2,i-1,i)
      }else{
        for(const sign of [-1,1]){
          const offset=sign*width*(1-.91*t*t)
          // Tighten the buried first ring so even the widest fans stay
          // embedded where the surveyed shoulder falls away sharply.
          const base=j===0?.34:1
          this.point((x*lean+u*offset)*base,y,(z*lean+v*offset)*base,
            x+sign*u*.81,.82+t*1.14,z+sign*v*.81,t,leaf)
        }
        if(j)this.indices.push(i-2,i-1,i,i,i-1,i+1)
      }
    }
  }
  geometry(){
    const geo=new T.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    geo.setAttribute('floret',new T.Float32BufferAttribute(this.petals,4))
    return geo
  }
}

const leaf=[0,0,0],ivory=[.77,.712,.51],pollen=[.71,.395,.035],chicory=[.16,.33,.62]
// Mown crowns fit a smaller diamond beside a kerb. The CPU exclusion,
// four ground probes and vertex displacement use the same metre span.
const vergeTrim=.112
// Growth above 2 encodes a tighter crown, never a stronger lawn tint.
// The last 12 mm of each survey diamond are reserved for clearance.
const clippedPlot=1.75,clippedRadius=.24-vergeTrim*clippedPlot
function tuft(near){
  const g=new Shoots()
  if(near){
    for(let i=0;i<7;i++)g.blade(i*2.39996,1-i*.077,.038+i*.018,(i%2?1:-1)*(.63+i*.23),
      .0082+i*.00064,3)
  }else{
    // At 30–90 m a few widely splayed, staggered culms read better than
    // a dark cone at each root. Keep the low skirt between taller stems.
    for(let i=0;i<4;i++)g.blade(i*2.39996,1-i*.124,.069+i*.026,(i%2?1:-1)*1.12,.025,2)
    for(let i=0;i<7;i++){
      const a=i*2.39996+.57,u=Math.cos(a),v=Math.sin(a)
      const h=.37+.23*Math.sin(a*1.7)
      const j=g.point(.057*u-.036*v,0,.057*v+.036*u,u,1.56,v,0,leaf)
      g.point(.057*u+.036*v,0,.057*v-.036*u,u,1.56,v,0,leaf)
      g.point(.165*u,h,.165*v,u,1.96,v,1,leaf)
      g.indices.push(j,j+1,j+2)
    }
  }
  return g.geometry()
}

// Nodding panicles. The spikelets grow alternately along the upper culm.
function fescue(){
  const g=new Shoots(),straw=[.39,.264,.085],grain=[.568,.41,.135]
  g.stalk(0,0,0,.014,.61,0,.0045,leaf)
  g.stalk(.014,.61,0,.062,.99,.01,.0035,straw)
  for(let k=0;k<8;k++){
    const t=k/8,a=k*2.4,x=.014+.048*t,y=.61+.38*t,z=.01*t
    const l=.044-.029*t
    g.strip(x,y,z,x+Math.cos(a)*l,y+.094,z+Math.sin(a)*l,.006,a+1.57,k%3?grain:straw)
  }
  return g.geometry()
}

// A shallow radial crown on branching pedicels for wild carrot. Individual
// ray florets for chicory, five-petalled gold stars and lawn daisies.
function flowers(color,rays,radius,umbel=false,clover=false){
  const g=new Shoots()
  g.stalk(0,0,0,.012,.58,0,.0045,leaf)
  g.stalk(.012,.58,0,.036,.91,.016,.0035,leaf)
  g.blade(3.14,.55,.084,1.1,.011,3)
  for(let k=0;k<(umbel?8:1);k++){
    const a=k*TAU/7,r=k?.037:0
    const x=.036+r*Math.cos(a),y=umbel?(k?.985+.014*Math.sin(a):1):.91,z=.016+r*Math.sin(a)
    if(umbel)g.strip(.036,.91,.016,x,y,z,.0027,a+1.57,leaf)
    const center=g.point(x,y,z,0,1,0,1,umbel?ivory:pollen)
    for(let i=0;i<rays;i++){
      const angle=i*TAU/rays+a
      for(const sign of [-1,1]){
        const b=angle+sign*2.46/rays,u=Math.cos(b),v=Math.sin(b)
        g.point(x+radius*u,y+.013+u*.012,z+radius*v,u,1.75,v,1,color)
      }
      const j=center+1+i*2
      g.indices.push(center,j,j+1)
    }
  }
  if(clover){
    // Two low trifoliate rosettes at the collar of a lawn daisy.
    // Fold each leaflet along its pale chevron and notch the tip.
    for(const side of [-1,1]){
      const x=.044*side,z=-.037,y=.44+.092*side
      g.stalk(0,0,0,x,y,z,.0023,leaf)
      for(let k=0;k<3;k++){
        const a=side+k*TAU/3,u=Math.cos(a),v=Math.sin(a)
        const point=(d,w,h,c)=>g.point(x+d*u-w*v,y+h,z+d*v+w*u,.26*u,1,.26*v,.71,c)
        const base=point(0,0,0,[.052,.124,.026])
        for(const t of [-1,1]){
          const i=point(.021,.016*t,.047,[.089,.179,.033])
          point(.034,.009*t,.067,[.121,.211,.047])
          point(.029,0,.026,[.066,.136,.027])
          g.indices.push(base,i,i+2,i,i+1,i+2)
        }
      }
    }
  }
  return g.geometry()
}

function material(stage,focus,car,elevation){
  const mat=new T.MeshStandardNodeMaterial({name:'Touraine · graminées et fleurs',side:T.DoubleSide})
  const root=attribute('collar','vec4'),form=attribute('growth','vec4')
  const floret=attribute('floret','vec4'),tip=floret.w
  const {speed:t,force}=stage.wind
  const fields={...stage.mats.ground.sward,wet:stage.optics.wetness}
  mat.positionNode=Fn(()=>{
    const p=root.xz,h=positionGeometry.y
    const distance=p.sub(focus).length()
    // Dither LOD distances per root in world space so the handoff does
    // not shimmer with the camera. Taper both width and height in-band.
    // Once a cell leaves the cache all its silhouettes have collapsed.
    const fade=smoothstep(form.z,form.z.add(7),distance)
      .mul(smoothstep(form.w.sub(form.w.mul(.34)),form.w,distance).oneMinus())
    const wave=sin(dot(p,vec2(.73,-.34)).sub(t.mul(2.51)))
    const ripple=sin(dot(p,vec2(1.43,.76)).sub(t.mul(4.19)))
    const flutter=sin(dot(positionLocal.xz,vec2(7.46,5.08)).sub(t.mul(11.9)))
    const gust=wave.mul(.53).add(ripple.mul(.32)).add(flutter.mul(.15)).add(.34)
    const wind=vec2(gust,ripple.mul(.29).sub(gust.mul(.33))).mul(force).mul(.267)
    const reach=h.mul(root.w)
    const bend=wind.mul(reach).mul(h)
    const delta=p.sub(car.xy),forward=car.zw,right=vec2(forward.y.negate(),forward.x)
    const along=dot(delta,forward),across=dot(delta,right)
    // RIVE 37 GT in its local frame. Give the four tyre contacts a
    // slightly wider sweep than the sill between the axles.
    const body=vec2(across,along).abs()
    const tyre=body.sub(vec2(.795,1.3065)).length()
    const outside=body.sub(vec2(.986,2.236))
    const contact=outside.x.max(outside.y)
    const press=smoothstep(.12,.62,contact).min(smoothstep(.42,.91,tyre)).oneMinus()
      .mul(smoothstep(.55,1.12,root.y.sub(elevation).abs()).oneMinus())
    const side=right.mul(across.mul(2).clamp(-1,1))
    const push=side.add(forward.mul(along.mul(.36))).mul(press).mul(reach).mul(.61)
    const offset=positionLocal.xz.sub(p).add(bend).add(push)
    // Keep even storm gusts and compressed stems inside the diamond tested
    // by the four survey probes, including diagonals along a kerb.
    const span=offset.abs()
    const radius=form.x.sub(1).max(0).mul(-vergeTrim).add(.228)
    const scale=fade.mul(span.x.add(span.y).max(radius).reciprocal()).mul(radius)
    const xz=p.add(offset.mul(scale))
    const y=reach.mul(press.mul(-.94).add(1)).mul(fade).sub(mix(.032,.004,smoothstep(0,.27,h)))
    return vec3(xz.x,root.y.add(y),xz.y)
  })()
  const far=smoothstep(24,78,root.xz.sub(focus).length()).toVarying()
  const up=cameraViewMatrix.mul(vec4(0,1,0,0)).xyz
  mat.normalNode=mix(normalViewGeometry,up,far.mul(.85)).normalize()
  mat.roughnessNode=tip.mul(-.15).add(.71).add(far.mul(.17)).sub(stage.optics.wetness.mul(.09))
  // Root attenuation is split between albedo and indirect visibility.
  // Their product at the collar is .47, with full skylight at the tip.
  mat.aoNode=mix(tip.mul(.31).add(.69),1,far)
  mat.colorNode=Fn(()=>{
    const lawn=form.x.sub(1).clamp()
    const {base,soil,detail,green,shade,canopy}=sward(fields,root.xz,root.y,lawn)
    const fresh=green.mul(.61).add(form.x.min(1).mul(.25)).add(form.y.mul(.31)).clamp()
    const wild=mix(vec3(.246,.197,.047),vec3(.057,.147,.033),fresh)
    // Mown rye is a warmer, thinner leaf than the meadow. Individual
    // tufts run from clover through olive to the odd scorched crown.
    const rye=mix(mix(vec3(.158,.196,.043),vec3(.087,.178,.031),fresh),vec3(.272,.231,.081),
      smoothstep(.79,.99,form.y).mul(.66))
    const blade=mix(wild,rye,form.x.min(1))
    const straw=smoothstep(.62,1,tip).mul(smoothstep(.63,1,form.y)).mul(form.x.min(1).mul(-.58).add(1))
    const top=mix(blade,vec3(.435,.326,.091),straw.mul(.72))
    const collar=mix(base,soil,form.x.sub(2).max(0))
    const stem=mix(collar.mul(detail).mul(lawn.mul(.24).add(.68)),top.mul(form.y.mul(.66).add(.79)),smoothstep(0,.91,tip))
    return mix(mix(stem,canopy.mul(detail),far.mul(.91)),floret.rgb,floret.r.greaterThan(0)).mul(shade).clamp()
  })()
  mat.setupLightingModel=()=>new GrassLight(stage,tip.mul(far.oneMinus()))
  return mat
}

// Read small neighbourhoods from the same decoded, metre-resolution texture
// used by the soil. ImageBitmapLoader pre-flips its sources, TextureLoader
// leaves the flip for the upload. The CPU grid always runs north to south.
class CoverMap {
  tiles=new Map()
  constructor(texture){
    this.texture=texture
    this.ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
    this.ctx.canvas.width=this.ctx.canvas.height=130
  }
  at(x,z){
    const u=Math.floor(x/128)*128,v=Math.floor(z/128)*128,key=u+v*8192
    let tile=this.tiles.get(key)
    if(tile)return tile
    const {texture,ctx,tiles}=this
    const a=3500+u-1,b=texture.image.height-1700+v-1
    ctx.clearRect(0,0,130,130)
    const flip=!texture.flipY
    if(flip)ctx.setTransform(1,0,0,-1,0,130)
    ctx.drawImage(texture.image,a,flip?texture.image.height-b-130:b,130,130,0,0,130,130)
    if(flip)ctx.resetTransform()
    tile={u,v,data:ctx.getImageData(0,0,130,130).data}
    if(tiles.size>=16)tiles.delete(tiles.keys().next().value)
    tiles.set(key,tile)
    return tile
  }
}

function sample(data,i,u,v){
  const a=data[i]+u*(data[i+4]-data[i]),b=data[i+520]+u*(data[i+524]-data[i+520])
  return (a+v*(b-a))/255
}

// The segment index knows about thin walls and fences. Also test closed
// solids, since the centre of a large building can be many cells from a wall.
export function footprints(map){
  const grid=new Grid(12),quarters=map.quarters??[]
  const replaced=new Set(quarters.flatMap(q=>q.buildings).map(id=>'batiment.'+id))
  function add(ring){
    let west=Infinity,north=Infinity,east=-Infinity,south=-Infinity
    for(let i=0;i<ring.length;i++){
      const p=ring[i]
      west=Math.min(west,p[0]);east=Math.max(east,p[0])
      north=Math.min(north,p[1]);south=Math.max(south,p[1])
    }
    grid.rect(west,north,east,south,{ring,west,north,east,south})
  }
  for(const b of map.buildings)if(!replaced.has(b.id))add(b.pts)
  for(const obj of [...(map.grounds?.solids??[]),...(map.terraces?.solids??[]),...quarters.flatMap(q=>q.solids)])add(obj.ring)
  return (x,z)=>{
    const rings=grid.at(x,z)
    for(let i=0;i<rings.length;i++){
      const r=rings[i]
      if(x>=r.west&&x<=r.east&&z>=r.north&&z<=r.south&&inside(r.ring,x,z))return true
    }
    return false
  }
}
function inside(ring,x,z){
  let hit=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit
  }
  return hit
}

const edgeOptions={byEdge:true}
const probes=[[1,0],[-1,0],[0,1],[0,-1]]
// Keep a similar number of probes in each work unit. The denser skirt
// only needs to fill the first few metres below the driver's eye.
const bands=[
  {size:3,grid:21,radius:13},
  {size:6,grid:20,radius:32},
  {size:12,grid:18,radius:94}
]
// Bound even a completely planted disk viewed from above. Selection adds
// two metres for travel and a half-diagonal for cell centres. The other
// half-diagonal encloses the outside corners of all selected cells.
function capacity({size,grid,radius}){
  return Math.ceil(Math.PI*((radius+2+Math.SQRT2*size)*grid/size)**2)
}
// The dense skirt and the middle band share one set of instances.
export const tuftSlots=capacity(bands[0])+capacity(bands[1])

function gridAny(grid,x0,z0,x1,z1){
  if(!grid?.buckets)return true
  const {size,buckets}=grid
  const a=Math.floor(x0/size),b=Math.floor(x1/size)
  const c=Math.floor(z0/size),d=Math.floor(z1/size)
  for(let j=c;j<=d;j++)for(let i=a;i<=b;i++){
    const bucket=buckets.get(i+65536*j)
    if(bucket&&bucket.length)return true
  }
  return false
}

function deckNear(net,x0,z0,x1,z1){
  const b=net.deck
  if(!b)return true
  const pad=4.5
  return !(x1<Math.min(b.x,b.x+b.dx)-pad||x0>Math.max(b.x,b.x+b.dx)+pad||
    z1<Math.min(b.z,b.z+b.dz)-pad||z0>Math.max(b.z,b.z+b.dz)+pad)
}

// Inspect the 2 m water grid once per cell: returns 2 if entirely water (skip whole cell),
// 1 if mixed (check per probe), 0 if completely dry (skip all water checks in cell).
function cellWater(net,x0,z0,size){
  if(!net.water||net.ox==null)return 1
  const {water,ox,oz,width,depth}=net
  const a=Math.max(0,Math.min(width-1,Math.round((x0-.26-ox)*.5)))
  const b=Math.max(0,Math.min(width-1,Math.round((x0+size+.26-ox)*.5)))
  const c=Math.max(0,Math.min(depth-1,Math.round((z0-.26-oz)*.5)))
  const d=Math.max(0,Math.min(depth-1,Math.round((z0+size+.26-oz)*.5)))
  let any=false,all=true
  for(let j=c;j<=d;j++){
    const row=j*width
    for(let i=a;i<=b;i++){
      if(water[row+i]>0)any=true
      else all=false
    }
  }
  return !any?0:all?2:1
}

// Inspect the 4 m SurfaceIndex cells covering a grass cell (+0.26 m probe margin)
// once per cell into scratch `surf`:
//   0      = no ground (code === 1) triangle in this 4 m bucket
//   1      = mixed (contains non-ground or multiple ground tiles)
//   2 + ti = pure single ground tile `ti` (safe for cached-triangle triHeight fast path)
// Returns 0 if no bucket has ground (skip whole cell), 2 if every bucket shares one
// pure ground tile (stored in surf.pure), or 1 for mixed.
function cellSurface(contact,x0,z0,size,surf){
  if(!contact?.cells){surf.w=0;surf.pure=0;return 1}
  const {cells,pool,tiles,nx,nz,west,north}=contact
  const a=Math.max(0,Math.min(nx-1,Math.floor((x0-.26-west)*.25)))
  const b=Math.max(0,Math.min(nx-1,Math.floor((x0+size+.26-west)*.25)))
  const c=Math.max(0,Math.min(nz-1,Math.floor((z0-.26-north)*.25)))
  const d=Math.max(0,Math.min(nz-1,Math.floor((z0+size+.26-north)*.25)))
  const w=b-a+1,grid=surf.grid
  surf.x0=a;surf.z0=c;surf.w=w
  let cellPure=-1,anyGround=false,idx=0
  for(let cz=c;cz<=d;cz++){
    const row=cz*nx
    for(let cx=a;cx<=b;cx++){
      const cell=row+cx
      let groundTile=-1,pure=true,any=false
      for(let j=cells[cell],end=cells[cell+1];j<end;j++){
        const ti=pool[j]>>>20
        if(tiles[ti].code===1){
          any=true
          if(groundTile===-1)groundTile=ti
          else if(groundTile!==ti)pure=false
        }else pure=false
      }
      if(!any){grid[idx++]=0;cellPure=0}
      else{
        anyGround=true
        const tag=pure&&groundTile<65533?2+groundTile:1
        grid[idx++]=tag
        if(tag<2)cellPure=0
        else if(cellPure===-1)cellPure=tag
        else if(cellPure!==tag)cellPure=0
      }
    }
  }
  if(!anyGround){surf.pure=0;return 0}
  surf.pure=cellPure>=2?cellPure:0
  return surf.pure?2:1
}

function bucketSurface(contact,surf,x,z){
  const cx=Math.min(contact.nx-1,Math.max(0,Math.floor((x-contact.west)*.25)))
  const cz=Math.min(contact.nz-1,Math.max(0,Math.floor((z-contact.north)*.25)))
  return surf.grid[(cz-surf.z0)*surf.w+(cx-surf.x0)]
}

// Evaluate one cached ground triangle strictly inside its interior (outside the
// ±1e-5 shared-edge band where SurfaceIndex.lookup picks max(y) across neighbours).
function triHeight(tri,x,z){
  const dx=x-tri.ax,dz=z-tri.az
  const m=(tri.s*dx-tri.v*dz)/tri.den
  if(m<=.0001||m>=.9999)return NaN
  const n=(tri.u*dz-tri.r*dx)/tri.den
  if(n<=.0001||n+m>=.9999)return NaN
  return tri.ay+m*tri.dy1+n*tri.dy2
}

// Find the pure-ground triangle covering (x,z) and populate scratch tri for reuse by
// the 4 perimeter probes and subsequent grid samples on the same terrain triangle.
// On shared edges (within 1e-4 barycentric margin) scan all cell triangles for max(y)
// to stay bit-exact with SurfaceIndex.lookup.
function findGroundTri(contact,x,z,tri,tag){
  const {cells,pool,masks,tiles,nx,nz,west,north}=contact
  const col=Math.min(nx*4-1,Math.max(0,Math.floor(x-west)))
  const row=Math.min(nz*4-1,Math.max(0,Math.floor(z-north)))
  const cell=(col>>2)+nx*(row>>2)
  const bits=(1<<(col&3))|(16<<(row&3))
  let top=-10000,found=false
  for(let j=cells[cell],end=cells[cell+1];j<end;j++){
    if((masks[j]&bits)!==bits)continue
    const key=pool[j],tile=tiles[key>>>20],p=tile.pos,f=tile.index,i=key&0xfffff
    const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
    const ax=p[a],az=p[a+2]
    const u=p[b]-ax,v=p[c]-ax,r=p[b+2]-az,s=p[c+2]-az
    const den=u*s-v*r
    if(Math.abs(den)<1e-8)continue
    const dx=x-ax,dz=z-az
    const m=(s*dx-v*dz)/den
    if(m<-.00001||m>1.00001)continue
    const n=(u*dz-r*dx)/den
    if(n<-.00001||n+m>1.00001)continue
    const ay=p[a+1],dy1=p[b+1]-ay,dy2=p[c+1]-ay
    const y=ay+m*dy1+n*dy2
    if(m>.0001&&n>.0001&&m+n<.9999&&!found){
      tri.ax=ax;tri.ay=ay;tri.az=az;tri.u=u;tri.v=v;tri.r=r;tri.s=s;tri.den=den;tri.dy1=dy1;tri.dy2=dy2;tri.tile=tag
      return y
    }
    if(!found||y>top){top=y;found=true}
  }
  return found?top:NaN
}

function clearRadius(blocked,x,z,plot,flags){
  const radius=.24-vergeTrim*plot
  if(!blocked(x,z,radius-.007))return radius
  return (flags&32)&&plot&&!blocked(x,z,clippedRadius-.007)?clippedRadius:0
}

function soilAt(net,blocked,managed,x,z,hit,plot,flags,tri,surf){
  const hasWater=flags&1,hasDeck=flags&2,hasFloor=flags&4,hasWalls=flags&8,hasRoads=flags&16,pureTag=surf.pure,hasSurf=flags&64
  if((hasWater&&net.water[net.index(x,z)]>0)||(hasDeck&&net.deckAt(x,z,null,hit.deck)))return
  const {contact}=net
  const st=pureTag||(hasSurf?bucketSurface(contact,surf,x,z):1)
  if(st===0)return
  let radius=plot>=0?clearRadius(blocked,x,z,plot,flags):0
  if(plot>=0&&!radius)return
  const sample=hit.contact
  let y
  if(st>=2){
    y=tri.tile===st?triHeight(tri,x,z):NaN
    if(y!==y)y=findGroundTri(contact,x,z,tri,st)
    if(y!==y)return
  }else{
    if(contact.lookup(x,z,null,sample)?.code!==1)return
    y=sample.y
  }
  if(y<RIVER_LEVEL+x*RIVER_SLOPE+.65||(hasFloor&&net.floorAt(x,z,y)>y+.02))return
  let garden=false
  if(hasWalls){
    const walls=net.walls.at(x,z)
    for(let i=0;i<walls.length;i++){
      const wall=walls[i]
      const t=project(wall,x,z)
      const d=(wall.x+wall.dx*t-x)**2+(wall.z+wall.dz*t-z)**2
      if(d<(.28+(wall.feature.radius??0))**2)return
      if(d<16)garden=true
    }
  }
  // Check road margin before the 4 perimeter contact.lookup probes to reject
  // verge-edge/roadside points without 4x extra terrain triangle scans.
  let road=null,edge=100,town=false
  if(hasRoads){
    road=net.nearestSegment(x,z,edgeOptions,y)
    if(road){
      const t=project(road,x,z),u=road.x+t*road.dx,v=road.z+t*road.dz
      const {way}=road
      edge=Math.hypot(x-u,z-v)-road.halfWidth
      if(edge<.18||way.deck&&edge<way.deck.walk+.3)return
      town=net.hasWalk(way,u,v)||way.kind==='residential'
    }
  }
  if(plot<0){
    const weight=managed(x,z,net.groundAt(x,z))
    plot=weight>.08?weight:0
    radius=clearRadius(blocked,x,z,plot,flags)
    if(!radius)return
  }
  let slope=0,gx=0,gz=0
  for(let i=0;i<probes.length;i++){
    const dx=probes[i][0],dz=probes[i][1]
    const a=x+dx*radius,b=z+dz*radius
    if((hasWater&&net.water[net.index(a,b)])||(hasDeck&&net.deckAt(a,b,null,hit.deck)))return
    const pst=pureTag||(hasSurf?bucketSurface(contact,surf,a,b):1)
    if(pst===0)return
    let py
    if(pst>=2){
      py=tri.tile===pst?triHeight(tri,a,b):NaN
      if(py!==py){
        if(contact.lookup(a,b,null,sample)?.code!==1)return
        py=sample.y
      }
    }else{
      if(contact.lookup(a,b,null,sample)?.code!==1)return
      py=sample.y
    }
    const diff=Math.abs(py-y)
    if(diff>.21||py<RIVER_LEVEL+a*RIVER_SLOPE+.65||(hasFloor&&net.floorAt(a,b,py)>py+.02))return
    if(diff>slope)slope=diff
    gx+=dx*py;gz+=dz*py
  }
  // A car-park aisle or a short service drive can be the nearest way
  // around a square. Keep the adjacent street's maintenance regime there.
  let plaza=false
  if(hasRoads){
    const roads=net.roads.at(x,z)
    for(let i=0;i<roads.length;i++){
      const s=roads[i]
      if(!s.square&&(town||!s.walk))continue
      const t=project(s,x,z)
      if((s.x+t*s.dx-x)**2+(s.z+t*s.dz-z)**2>13**2)continue
      town=true
      if(s.square){plaza=true;break}
    }
  }
  hit.y=y
  hit.plot=plot
  hit.bank=plot?smooth(.14,.37,slope/radius)*plot:0
  hit.plaza=plaza
  hit.lawn=town||garden&&(!road||road.way.kind==='service'&&edge>3)
  hit.edge=edge
  hit.radius=radius;hit.gx=gx/(2*radius);hit.gz=gz/(2*radius)
  return true
}

// A cached root needs just its centre, growth data and three non-zero
// rotation/scale coefficients. Expand into the three GPU streams only
// when acquiring a new slot. Reuse blocks by power-of-two capacity.
const stride=11,probeRoots=Math.max(...bands.map(b=>b.grid**2))
// A mown probe stands for one or three more tufts, up to the middle band. The raised beds
// have their own lattice, so a cell can hold both without a reallocation.
const tillers=[1,3,0],lattice=[.075,.14,.5]
// The shader takes 7 m to raise a tuft, and the dense skirt sinks between
// 6.6 and 13 m. Start the middle band here so it stands before that is gone.
const handover=1.5
const maxRoots=Math.max(...bands.map((b,i)=>b.grid**2*(1+tillers[i])+Math.round(b.size/lattice[i])**2))
function workBuffer(size=probeRoots){
  return {count:0,data:new Float32Array(size*stride)}
}
function sow(rows,x,y,z,height,width,yaw,lawn,tone,start,end){
  const i=rows.count++*stride,a=rows.data
  a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=height
  a[i+4]=Number(lawn);a[i+5]=tone;a[i+6]=start;a[i+7]=end
  a[i+8]=Math.cos(yaw)*width;a[i+9]=Math.sin(yaw)*width;a[i+10]=width
}
function reserve(pool,count){
  const bin=32-Math.clz32(count-1),size=1<<bin
  const block=pool[bin].pop()??{bin,data:new Float32Array(size*stride),slots:new Uint32Array(size),
    span:new Float64Array(8),home:null,layout:-1,region:-1,selected:-1,fresh:0,top:-1,pass:0,count:0}
  block.layout=-1
  block.region=-1
  block.selected=-1
  block.count=count
  return block
}
// Extremes of a block's roots and of their padded fade limits.
export function boundRoots({data,count,span}){
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity
  let near=Infinity,far=-Infinity,first=Infinity,last=-Infinity
  for(let i=0,o=0;i<count;i++,o+=stride){
    const x=data[o],z=data[o+2],start=data[o+6]-1.82,end=data[o+7]+1.82
    if(x<west)west=x
    if(x>east)east=x
    if(z<north)north=z
    if(z>south)south=z
    if(end<near)near=end
    if(end>far)far=end
    if(start<first)first=start
    if(start>last)last=start
  }
  span[0]=west;span[1]=east;span[2]=north;span[3]=south
  span[4]=near;span[5]=far;span[6]=first;span[7]=last
}

class ScatterRandom {
  seed=0
  next(){
    // Same sequence as random(seed) in math.js, with a reusable numeric state.
    this.seed=(Math.imul(this.seed,1664525)+1013904223)|0
    return (this.seed>>>0)/4294967296
  }
}

// Broad drifts, hand-sized clumps and thin worn patches in a mown sward.
// Shared by the open lawns and the raised beds of the squares.
export function swardForm(x,z,out={}){
  const drift=Math.sin(x*.71-z*.38)+Math.sin(z*.83+x*.29+1.7)
  const clump=.5+.24*Math.sin(x*1.95+z*.83)+.19*Math.sin(z*3.1-x*.46)
  const fine=.5+.29*Math.sin(x*9.7+z*4.1+drift)+.21*Math.sin(z*12.3-x*6.7)
  out.clump=clump
  out.fine=fine
  out.worn=smooth(.94,1.72,drift+.52*(fine-.5))
  return out
}

// The surveyed lawns inside a kerb belong to the squares, above the ground
// TIN. Keep their height on a 10 cm raster, in sparse six-metre tiles, and
// cut out every plinth, pole and mulched bed standing on them.
const TILE=60,CELL=.1
export class Turf {
  tiles=new Map()
  key(i,j){return Math.floor(i/TILE)+65536*Math.floor(j/TILE)}
  slot(i,j){return (i-Math.floor(i/TILE)*TILE)+TILE*(j-Math.floor(j/TILE)*TILE)}
  at(x,z){
    const i=Math.floor(x/CELL),j=Math.floor(z/CELL),tile=this.tiles.get(this.key(i,j))
    return tile?tile[this.slot(i,j)]:NaN
  }
  // Visit the cell centres inside a triangle, with the height there.
  raster(p,a,b,c,visit){
    const x=p[a],z=p[a+2],u=p[b]-x,v=p[b+2]-z,r=p[c]-x,s=p[c+2]-z,den=u*s-r*v
    if(Math.abs(den)<1e-9)return
    const y=p[a+1],dy=p[b+1]-y,dw=p[c+1]-y
    const x0=Math.floor(Math.min(p[a],p[b],p[c])/CELL),x1=Math.floor(Math.max(p[a],p[b],p[c])/CELL)
    const z0=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])/CELL),z1=Math.floor(Math.max(p[a+2],p[b+2],p[c+2])/CELL)
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const dx=(i+.5)*CELL-x,dz=(j+.5)*CELL-z
      const m=(dx*s-r*dz)/den,n=(u*dz-dx*v)/den
      if(m>=-1e-6&&n>=-1e-6&&m+n<=1.000001)visit(i,j,y+m*dy+n*dw)
    }
  }
  lay(p,index){
    for(let k=0;k<index.length;k+=3)this.raster(p,3*index[k],3*index[k+1],3*index[k+2],(i,j,y)=>{
      const key=this.key(i,j)
      let tile=this.tiles.get(key)
      if(!tile)this.tiles.set(key,tile=new Float32Array(TILE*TILE).fill(NaN))
      tile[this.slot(i,j)]=y
    })
  }
  // Anything between the soil and shin height displaces the grass. Small
  // facets can fall between the centres, so clear their corners too.
  cut(p,index){
    const clear=(i,j,lo,hi)=>{
      const tile=this.tiles.get(this.key(i,j))
      if(!tile)return
      const slot=this.slot(i,j),y=tile[slot]
      if(lo<y+.3&&hi>y-.004)tile[slot]=NaN
    }
    for(let k=0;k<index.length;k+=3){
      const a=3*index[k],b=3*index[k+1],c=3*index[k+2]
      const x0=Math.min(p[a],p[b],p[c]),x1=Math.max(p[a],p[b],p[c])
      const z0=Math.min(p[a+2],p[b+2],p[c+2]),z1=Math.max(p[a+2],p[b+2],p[c+2])
      if(!this.near(x0,z0,x1,z1))continue
      const lo=Math.min(p[a+1],p[b+1],p[c+1]),hi=Math.max(p[a+1],p[b+1],p[c+1])
      for(const q of [a,b,c])clear(Math.floor(p[q]/CELL),Math.floor(p[q+2]/CELL),lo,hi)
      this.raster(p,a,b,c,(i,j,y)=>clear(i,j,y,y))
    }
  }
  near(x0,z0,x1,z1){
    const size=TILE*CELL
    for(let j=Math.floor(z0/size);j<=Math.floor(z1/size);j++)for(let i=Math.floor(x0/size);i<=Math.floor(x1/size);i++)
      if(this.tiles.has(i+65536*j))return true
    return false
  }
  // One at the kerb or a planting, falling to zero 35 cm into the lawn.
  rim(x,z){
    let n=0
    for(let i=0;i<8;i++){
      const a=i*TAU/8,d=i%2?.33:.15
      if(!(this.at(x+d*Math.cos(a),z+d*Math.sin(a))>-1000))n+=i%2?1:2
    }
    return Math.min(1,n/4)
  }
}
export function surveyTurf(stage){
  const turf=new Turf(),v=new T.Vector3(),other=[]
  const world=(mesh,matrix)=>{
    const {position}=mesh.geometry.attributes,p=new Float32Array(position.count*3)
    for(let i=0;i<position.count;i++)v.fromBufferAttribute(position,i).applyMatrix4(matrix).toArray(p,i*3)
    return p
  }
  for(const {name,high} of stage.landmarks??[])if(civicLawns.has(name))high.traverse(mesh=>{
    if(!mesh.isMesh||mesh.layers.mask===(1<<SUN_LAYER)||!mesh.geometry.index)return
    const key=mesh.material.name.split(' | ').at(-1)
    if(key==='Pelouse')turf.lay(world(mesh,mesh.matrixWorld),mesh.geometry.index.array)
    else if(key!=='Rameaux')other.push(mesh)
  })
  if(!turf.tiles.size)return null
  for(const mesh of other)turf.cut(world(mesh,mesh.matrixWorld),mesh.geometry.index.array)
  const m=new T.Matrix4()
  for(const mesh of stage.streetscape?.meshes??[])if(mesh.name.endsWith(' / Paillis'))
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      turf.cut(world(mesh,m),mesh.geometry.index.array)
    }
  return turf
}
const civicLawns=new Set(['juillet'])

const form={},extent={min:0,max:0}
function sowTurf({turf,scratch,rand},{x:x0,z:z0,level}){
  const {size,radius}=bands[level]
  if(!turf?.near(x0,z0,x0+size-.001,z0+size-.001))return
  rand.seed=Math.imul(x0,83492791)^Math.imul(z0,73856093)^Math.imul(level+1,19349663)
  const n=Math.round(size/lattice[level]),step=size/n,out=scratch[level===2?1:0]
  for(let j=0;j<n;j++)for(let k=0;k<n;k++){
    const x=Math.fround(x0+(k+rand.next())*step),z=Math.fround(z0+(j+rand.next())*step)
    const y=turf.at(x,z),pick=rand.next(),grow=rand.next(),tone=rand.next(),turn=rand.next(),reach=rand.next(),bloom=rand.next()
    if(!(y>-1000))continue
    const {clump,fine,worn}=swardForm(x,z,form),rim=turf.rim(x,z)
    // Feet and the edging iron thin the margin. A few taller tufts escape
    // the mower there and lean over the kerb.
    if(pick<.62*worn+.42*rim*(1.2-fine))continue
    const growth=.45*grow+.33*clump+.22*fine
    const height=(.031+.046*growth)*(1-.38*worn)+(rim>.4&&grow>.6?.022+.034*tone:0)
    const width=(.44+.34*reach)*(.83+.34*clump)*(level===2?2.1:level===1?1.23:1)
    const start=level===2?16+reach*6:level===1?handover+reach*3:-8
    const end=radius-reach*(level===2?22:level===1?5:3)
    const dry=Math.min(1,.66*tone+.22*(1-clump)+.31*worn)
    sow(out,x,y,z,height,width,TAU*turn,2,dry,start,end)
    if(level===1&&bloom<.004+.022*clump*clump*(1-worn))
      sow(scratch[6],x,y,z,height*1.38,.72,TAU*turn,2,tone,-8,end)
    extent.min=Math.min(extent.min,y);extent.max=Math.max(extent.max,y)
  }
}
function scatter(region,cell){
  const {scratch,pool}=region,{x:x0,z:z0,level}=cell,{size,radius}=bands[level]
  extent.min=Infinity;extent.max=-Infinity
  sowTurf(region,cell)
  sowGround(region,cell)
  for(let i=0;i<scratch.length;i++){
    const {count,data}=scratch[i]
    if(!count)continue
    const block=cell.blocks[i]=reserve(pool,count)
    block.data.set(data.subarray(0,count*stride))
    boundRoots(block)
    scratch[i].count=0
  }
  cell.ready=true
  const {min,max}=extent
  if(min===Infinity)return
  const margin=(radius+10)*.044+.25
  cell.box.min.set(x0-margin,min-margin,z0-margin)
  cell.box.max.set(x0+size+margin,max+1.1+margin,z0+size+margin)
}
function sowGround({net,blocked,cover,bars,scratch,managed,hit,rand,tri,surf},cell){
  const {x:x0,z:z0,level}=cell
  const {grid,radius,size}=bands[level],step=size/grid
  // Each cell has its own seed. An entirely sealed, all-water, or groundless
  // cell cannot contribute a root and skipping it never changes another cell's sequence.
  if(blocked.sealed?.(x0,z0,size))return
  const wState=cellWater(net,x0,z0,size)
  if(wState===2)return
  const sState=cellSurface(net.contact,x0,z0,size,surf)
  if(sState===0)return
  const flags=(wState?1:0)
    |(deckNear(net,x0-.26,z0-.26,x0+size+.26,z0+size+.26)?2:0)
    |(gridAny(net.floors,x0-.26,z0-.26,x0+size+.26,z0+size+.26)?4:0)
    |(gridAny(net.walls,x0,z0,x0+size-.001,z0+size-.001)?8:0)
    |(gridAny(net.roads,x0,z0,x0+size-.001,z0+size-.001)?16:0)
    |(level<2?32:0)
    |(surf.w?64:0)
  tri.tile=0
  const town=gridAny(managed.town,x0,z0,x0+size,z0+size)
  const cacheCover=!!cover.tiles,cacheBars=!!bars.tiles
  let cu=Infinity,cv=Infinity,cdata=null
  let bu=Infinity,bv=Infinity,bdata=null
  rand.seed=Math.imul(x0,73856093)^Math.imul(z0,19349663)^Math.imul(level+1,83492791)
  const turf=scratch[level===2?1:0]
  let {min,max}=extent
  for(let j=0;j<grid;j++)for(let k=0;k<grid;k++){
    // Survey the same single-precision XZ that will reach the GPU.
    const x=Math.fround(x0+(k+.04+.92*rand.next())*step),z=Math.fround(z0+(j+.04+.92*rand.next())*step)
    let u,v,data
    if(cacheCover){
      if(x<cu||x>=cu+128||z<cv||z>=cv+128){
        const tile=cover.at(x,z)
        cu=tile.u;cv=tile.v;cdata=tile.data
      }
      u=cu;v=cv;data=cdata
    }else{
      const tile=cover.at(x,z)
      u=tile.u;v=tile.v;data=tile.data
    }
    const a=x-u+.5,b=z-v+.5,i=4*(Math.floor(a)+130*Math.floor(b))
    const dx=a%1,dz=b%1
    const vegetation=sample(data,i,dx,dz)
    const vegDensity=smooth(.061,.34,vegetation)
    let plot,density
    if(vegDensity>=.95){
      // plot*0.95 cannot exceed vegDensity, so density and the RNG gate are
      // independent of managed(); defer managed() inside soilAt() past cheap rejections.
      density=vegDensity
      if(rand.next()>.36+.64*density)continue
      if(!soilAt(net,blocked,managed,x,z,hit,town?-1:0,flags,tri,surf))continue
      plot=hit.plot
    }else{
      const weight=town?managed(x,z,net.groundAt(x,z)):0
      plot=weight>.08?weight:0
      density=Math.max(vegDensity,plot*.95)
      if(density<.1||rand.next()>.36+.64*density||!soilAt(net,blocked,managed,x,z,hit,plot,flags,tri,surf))continue
    }
    const {y,edge}=hit
    const lawn=plot?1+plot:hit.lawn
    if(hit.plaza){
      // The metre mask erodes the small lawns of a square. The ground
      // below them is already drawn as mown turf, so root it as well.
      density=Math.max(smooth(.38,.66,vegetation),plot?.62+.3*vegDensity:0)
      if(density<.2)continue
    }
    const fall=y-RIVER_LEVEL-x*RIVER_SLOPE
    if(fall<3.55&&z>=-100&&z<=1700){
      let barData
      if(cacheBars){
        if(x<bu||x>=bu+128||z<bv||z>=bv+128){
          const tile=bars.at(x,z)
          bu=tile.u;bv=tile.v;bdata=tile.data
        }
        barData=bdata
      }else barData=bars.at(x,z).data
      const sediment=sample(barData,i+1,dx,dz)
      density*=1-smooth(.11,.62,sediment)*(1-smooth(2.42,3.55,fall))
      if(density<.1)continue
    }
    min=Math.min(min,y);max=Math.max(max,y)
    const shade=sample(data,i+1,dx,dz)
    const {clump,fine,worn}=swardForm(x,z,form)
    // Reuse a rejected lawn probe for one close-cut fan. Do not advance
    // the cell RNG or grow lateral tillers from this smaller footprint.
    if(hit.radius===clippedRadius){
      sow(turf,x,y,z,.037+.029*fine+.013*clump,.46+.24*clump,TAU*fine,
        1+clippedPlot,.38+.45*fine,-8,level?16+3*clump:radius-2*fine)
      continue
    }
    const fringe=blocked(x,z,.62,true)
    const wild=lawn||fringe?0:smooth(1.19,2.1,edge+.68*(clump-.5))
    const growth=.49*rand.next()+.51*clump
    const cut=lawn?.105+.085*growth-plot*(.035+.01*growth):.125+.13*growth
    // The mower misses steep, shaded margins next to a riser or wall.
    // Use the existing four soil probes and the same clipped root span.
    const bank=hit.bank*(fringe?1:.59)
    // Feet wear the open lawns thin. The bare soil below already varies.
    const tread=lawn&&!fringe?1-worn*(.34+.29*fine):1
    const height=tread*(cut+wild*(.126+growth*.549-cut))*smooth(0,.9,density)*(fringe?.41+clump*.55:1)
      +bank*(.069+.106*growth)
    const width=(.7+rand.next()*.49)*(lawn?.8+plot*(.19+.23*clump):1)*(.78+.22*density)
    const yaw=TAU*rand.next(),tone=.72*rand.next()+.28*clump
    const start=level===2?16+rand.next()*6:-8
    const end=radius-rand.next()*(level===2?22:level===1?5:3)
    // Keep fine mown turf legible once individual blades become subpixel.
    // Wider fans in the persistent layer fill the spaces between fine
    // tufts, especially across a lawn seen over a footpath.
    const span=level===1?width*(lawn?1.22-.21*plot:1.41):level===2?width*1.76:width
    sow(turf,x,y,z,height,span*(1+.36*bank),yaw,lawn,tone,start,end)
    // Mown turf tillers sideways. Shorter shoots share the diamond of
    // ground already surveyed around this root, on its measured gradient.
    // The middle band only thickens as the dense skirt under the lens sinks.
    // There they retire in turn, the shortest first. Running all of them to
    // the edge of the band would overflow the shared slots on a wide park.
    if(lawn)for(let i=0;i<tillers[level];i++){
      const a=yaw+(i+.29+.42*rand.next())*TAU/tillers[level],d=hit.radius*(.68+.31*rand.next())
      const dx=d*Math.cos(a),dz=d*Math.sin(a),size=.63+.4*rand.next()
      if(rand.next()<.64*worn)continue
      const tx=Math.fround(x+dx),tz=Math.fround(z+dz)
      const tint=Math.min(1,tone*.6+.42*rand.next()),rise=level?handover+3*rand.next():-8
      // The centre of a daughter can clear the paving while its tips
      // would cross it. Test its own footprint, including at full gust.
      const trim=fringe&&blocked(tx,tz,hit.radius-.007)
      if(trim&&blocked(tx,tz,clippedRadius-.007))continue
      sow(turf,tx,y+dx*hit.gx+dz*hit.gz,tz,trim?Math.min(.068,height*size):height*size,
        trim?.6:span*(.71+.29*size),a,trim?1+clippedPlot:lawn,tint,rise,level===1?12.4+3.5*i+3.75*(size-.63):end)
    }
    if(level!==1||density<.68)continue
    // Open, unmown banks carry little colonies of flowers above the
    // grass. In the shade the seed stalks persist far longer than blooms.
    const chance=rand.next(),sun=1-smooth(.26,.83,shade)
    if(lawn){
      if(chance<.006+.079*plot*clump*clump*sun)sow(scratch[6],x,y,z,height*1.49,.94,yaw,lawn,tone,-8,end)
    }else if(wild>.6){
      const heads=.07+.24*clump
      const flowers=clump*clump*sun*.173
      if(chance<heads)sow(scratch[2],x,y,z,height*(1.16+.42*rand.next()),width,yaw,false,tone,-8,end)
      else if(chance<heads+flowers){
        const mix=rand.next(),type=mix<.57?3:mix<.9?4:5
        sow(scratch[type],x,y,z,height*(1.07+.38*rand.next()),width,yaw,false,tone,-8,end)
      }
    }
  }
  extent.min=min;extent.max=max
}

// InstancedMesh keeps the standard matrix path and version stamp used by
// SiteState. Each upload pairs the same prefix of all three attributes.
// The streaming pass already culls entire cells against the driver's view,
// so leave frustumCulled enabled with a conservative aggregate sphere.
// InstanceView would otherwise allocate a box for every single tuft.
function patch(stage,mat,geometry,count,name){
  for(const key of ['collar','growth']){
    geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(count*4),4))
  }
  // The full disk reserves over 200,000 transforms. submit() writes the
  // diagonal and every varying entry before exposing a slot. The rest
  // stay zero. Only the loader's one-instance draw needs a placeholder.
  const mesh=new T.InstancedMesh(geometry,mat,0)
  mesh.instanceMatrix=new T.InstancedBufferAttribute(new Float32Array(count*16),16)
  mesh.setMatrixAt(0,new T.Matrix4())
  mesh.name=name
  mesh.count=0
  mesh.visible=false
  mesh.matrixAutoUpdate=false
  mesh.receiveShadow=true
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),130)
  mesh.occupied=new Uint8Array(count)
  mesh.layout=0
  mesh.resident=0
  mesh.blocks=[]
  mesh.pending=[]
  mesh.streams=[mesh.instanceMatrix,geometry.attributes.collar,geometry.attributes.growth]
  stage.scene.add(mesh)
  return mesh
}

// Keep surviving roots in their GPU slots. A camera turn usually exchanges
// just a few cells. Repacking the whole disk on each turn stalls the WebGPU
// transfer queue, especially when two LOD boundaries cross on adjacent frames.
const hiddenRoot=0xffffffff,newRoot=0xfffffffe
// The GPU collapses the entire tuft when its root is outside the fade
// interval. Cull only roots that stay collapsed through the next region
// update (1.8 m of travel plus roundoff). Keep the surviving GPU slots.
// Pass owned for a resident block so that departing roots release theirs.
export function selectRoots(block,origin,region,owned){
  if(block.region===region)return block.selected
  block.region=region
  const {slots,data,count,span}=block
  if(span){
    // Rounding is monotonic, so these squared distances bound every root's
    // exactly. Most cells lie wholly inside or outside their fade interval.
    const a=span[0]-origin.x,b=span[1]-origin.x,c=span[2]-origin.z,d=span[3]-origin.z
    const u=a>0?a:b<0?b:0,v=c>0?c:d<0?d:0,near=u*u+v*v
    const w=Math.max(-a,b),h=Math.max(-c,d),far=w*w+h*h
    const inner=span[4],outer=span[5],first=span[6],last=span[7]
    if(inner>=0&&far<=inner*inner&&(last<=0||near>=last*last)){
      if(block.selected!==count){
        let fresh=0
        for(let i=0;i<count;i++)if(!owned||slots[i]===hiddenRoot){slots[i]=newRoot;fresh++}
        block.fresh=fresh
      }
      return block.selected=count
    }
    if(inner>=0&&near>outer*outer||first>0&&far<first*first){
      if(block.selected!==0){
        if(owned)for(let i=0;i<count;i++)if(slots[i]<newRoot)owned[slots[i]]=0
        slots.fill(hiddenRoot,0,count)
      }
      return block.selected=0
    }
  }
  let selected=0,fresh=0
  for(let i=0,o=0;i<block.count;i++,o+=stride){
    const dx=data[o]-origin.x,dz=data[o+2]-origin.z
    const start=data[o+6]-1.82,end=data[o+7]+1.82
    const d=dx*dx+dz*dz
    if(d>end*end||start>0&&d<start*start){
      if(owned&&slots[i]<newRoot)owned[slots[i]]=0
      slots[i]=hiddenRoot
    }else{
      if(slots[i]===hiddenRoot)slots[i]=newRoot
      if(slots[i]===newRoot)fresh++
      selected++
    }
  }
  block.fresh=fresh
  return block.selected=selected
}

// Coalesce nearby dirty spans. Leave pending ranges intact when an
// auxiliary view skipped this mesh before the next driver submission.
function dirty(attributes,start,end){
  for(let i=0;i<attributes.length;i++){
    const a=attributes[i]
    a.addUpdateRange(start*a.itemSize,(end-start)*a.itemSize)
  }
}

let submission=0
function submit(mesh,focus,origin,region){
  const blocks=mesh.pending
  mesh.boundingSphere.center.copy(focus)
  const previous=mesh.blocks
  if(previous.length===blocks.length&&mesh.region===region){
    let i=0
    while(i<blocks.length&&blocks[i]===previous[i]&&blocks[i].layout===mesh.layout)i++
    if(i===blocks.length)return
  }
  mesh.blocks=blocks;mesh.pending=previous
  mesh.region=region
  const {collar,growth}=mesh.geometry.attributes
  const {instanceMatrix:matrices,occupied,layout,resident}=mesh
  // Between submissions the resident roots hold exactly the slots below
  // mesh.resident, so only departures can open a hole. That stops being
  // provable if one of last time's blocks has since been recycled.
  let kept=true
  for(let i=0;i<previous.length;i++)if(previous[i].home!==mesh||previous[i].layout!==layout){kept=false;break}
  let count=0
  for(let i=0;i<blocks.length;i++){
    const block=blocks[i]
    const n=selectRoots(block,origin,region,kept&&block.home===mesh&&block.layout===layout?occupied:null)
    if(count+n>matrices.count){blocks.length=i;break}
    count+=n
  }
  if(kept){
    const stamp=++submission
    for(let i=0;i<blocks.length;i++)blocks[i].pass=stamp
    for(let i=0;i<previous.length;i++){
      const block=previous[i]
      if(block.pass===stamp)continue
      const {slots}=block
      for(let j=0;j<block.count;j++)if(slots[j]<count)occupied[slots[j]]=0
    }
    if(resident>count)occupied.fill(0,count,resident)
  }else{
    occupied.fill(0,0,Math.max(count,resident))
    for(let i=0;i<blocks.length;i++){
      const block=blocks[i]
      if(block.home!==mesh||block.layout!==layout)continue
      for(let j=0;j<block.count;j++){
        const slot=block.slots[j]
        if(slot<count)occupied[slot]=1
      }
    }
  }
  // Fill the holes left by departed cells, moving only survivors beyond
  // the new draw count. Slot ownership is local to one species and cell.
  const attributes=mesh.streams,a=matrices.array,roots=collar.array,forms=growth.array
  let free=0,start=-1,end=0
  for(let b=0;b<blocks.length;b++){
    const block=blocks[b]
    const held=block.home===mesh&&block.layout===layout
    block.home=mesh
    block.layout=layout+1
    // Nothing to place or move: no new roots and none past the draw count.
    if(!block.selected||held&&!block.fresh&&block.top<count){block.fresh=0;continue}
    const {slots,data}=block
    let top=-1
    for(let i=0;i<block.count;i++){
      let slot=slots[i]
      if(slot===hiddenRoot)continue
      if(!held||slot>=count){
        while(occupied[free])free++
        slot=slots[i]=free
        occupied[free]=1
        const o=i*stride,m=free*16
        a[m]=a[m+10]=data[o+8]
        a[m+2]=-data[o+9];a[m+8]=data[o+9];a[m+5]=data[o+10]
        a[m+12]=data[o];a[m+13]=data[o+1];a[m+14]=data[o+2];a[m+15]=1
        for(let j=0;j<4;j++){
          roots[free*4+j]=data[o+j]
          forms[free*4+j]=data[o+4+j]
        }
        if(start<0)start=free
        else if(free>=end+48){dirty(attributes,start,end);start=free}
        end=++free
      }
      if(slot>top)top=slot
    }
    block.top=top
    block.fresh=0
  }
  mesh.resident=count
  mesh.layout++
  mesh.count=count
  mesh.visible=count>0
  if(start<0)return
  dirty(attributes,start,end)
  for(let i=0;i<attributes.length;i++)attributes[i].needsUpdate=true
  mesh.instanceSpans?.updateRoots(mesh)
}

const scatterOrder=(a,b)=>b.priority-a.priority
// The CPU cache has no render resources. A still can finish the exact
// subset left by a time-sliced drive before testing it against the lens.
export class GrassRegion {
  last=new T.Vector3(Infinity,Infinity,Infinity)
  hit={deck:{},contact:{y:0,code:0},y:NaN,plot:0,lawn:false,plaza:false,edge:NaN}
  tri={tile:0,ax:0,ay:0,az:0,u:0,v:0,r:0,s:0,den:1,dy1:0,dy2:0}
  surf={x0:0,z0:0,w:0,pure:0,grid:new Uint16Array(36)}
  rand=new ScatterRandom()
  pool=Array.from({length:1+Math.ceil(Math.log2(maxRoots))},()=>[])
  spare=[]
  regionId=0
  cellMs=.45
  prefetchMs=0
  cache=new Map()
  queue=[]
  cells=[]
  scratch=Array.from({length:7},(_,i)=>workBuffer(i<2?maxRoots:probeRoots))
  constructor(net,landscape,cover,bars,turf=null){
    this.turf=turf
    this.net=net
    this.blocked=landscape.blocked
    this.managed=landscape.lawn
    this.cover=cover
    this.bars=bars
  }
  region(focus){
    const {cache,queue,cells}=this
    const stamp=++this.regionId
    let pending=0,visible=0
    for(let level=0;level<bands.length;level++){
      const {size:SIZE}=bands[level]
      const radius=bands[level].radius+Math.SQRT2*SIZE/2,reach=radius+8,reach2=reach*reach
      for(let z=Math.floor((focus.z-reach)/SIZE)*SIZE;z<focus.z+reach;z+=SIZE){
        const dz=z+SIZE/2-focus.z,dz2=dz*dz
        for(let x=Math.floor((focus.x-reach)/SIZE)*SIZE;x<focus.x+reach;x+=SIZE){
          const dx=x+SIZE/2-focus.x,d2=dx*dx+dz2
          if(d2>reach2)continue
          const d=Math.sqrt(d2)-radius
          const key=(x+z*8192)*4+level
          let cell=cache.get(key)
          if(!cell){
            cell=this.spare.pop()??{blocks:[],box:new T.Box3()}
            cell.x=x;cell.z=z;cell.level=level;cell.ready=false
            cache.set(key,cell)
          }
          cell.stamp=stamp;cell.d=d
          if(d<=2)cells[visible++]=cell
          if(!cell.ready){
            // During a jump, fill the immediate foreground in all three
            // bands before distant fields, then work on the prefetch ring.
            cell.priority=d<=2?d+radius:128+d
            queue[pending++]=cell
          }
        }
      }
    }
    cells.length=visible
    queue.length=pending
    // Reclaim cold cells in batches. The current disk and its prefetch
    // ring stay pinned even during a teleport to a disjoint region.
    if(cache.size>1200)for(const key of cache.keys()){
      const cell=cache.get(key)
      // The title camera returns to the bridge after warming the drive.
      // Retain the previous visible disk for one move so pressing Enter
      // can reuse its roots. Recycle that disk's prefetch ring as usual.
      if(cell.stamp===stamp||cell.stamp===stamp-1&&cell.d<=2&&cell.ready)continue
      cache.delete(key)
      for(const block of cell.blocks)if(block){
        const bin=this.pool[block.bin]
        if(bin.length<64)bin.push(block)
      }
      cell.blocks.length=0
      cell.box.makeEmpty()
      this.spare.push(cell)
      if(cache.size<=1080)break
    }
    queue.sort(scatterOrder)
    this.last.copy(focus)
  }
  scatterNext(){
    const t0=performance.now(),cell=this.queue.pop()
    scatter(this,cell)
    if(!cell.box.isEmpty())this.cellMs=this.cellMs*.8+(performance.now()-t0)*.2
    return cell
  }
  populate(focus,stream,budgetMs=1.35,deferPrefetch=false,afterDraw=false){
    this.prefetchMs=0
    const start=performance.now()
    const stop=start+budgetMs
    const moved=this.last.distanceToSquared(focus)>3.24
    if(moved)this.region(focus)
    const queue=this.queue
    let changed=moved
    if(queue.length){
      // A single cell is the indivisible unit of work. Frozen views drain
      // the complete visible disk, even if a jump was still streaming.
      // Cells outside the visible disk are queued last. Avoid doing that
      // speculative work on a district rebuild or another costly pass.
      do{
        if(stream&&queue.at(-1).d>2){
          if(deferPrefetch)break
          const limit=queue.length<=16?Math.min(stop,start+.95):stop
          if(afterDraw){
            this.prefetchMs=Math.max(0,limit-performance.now())
            break
          }
          if(queue.length<=16&&performance.now()>=limit)break
        }
        const cell=this.scatterNext()
        if(cell.d<=2&&!cell.box.isEmpty())changed=true
      }while(queue.length&&(!stream&&queue.at(-1).d<=2||performance.now()+this.cellMs*.55<stop))
    }
    return changed
  }
  // Only the outer ring can wait for submission. Keep up with the next
  // 1.8 m move even under load. More distant cells use spare CPU time,
  // within the original slice, without an extra timer or a second queue.
  prefetch(deadline){
    if(!this.prefetchMs)return
    const stop=performance.now()+this.prefetchMs,initial=this.queue.length
    this.prefetchMs=0
    while(this.queue.length){
      const d=this.queue.at(-1).d
      if(d<=2)break
      const limit=d<=4?stop:Math.min(stop,deadline)
      // One unusually slow cell must not prevent the next region from
      // making progress while that sample is still in the cost estimate.
      if((d>4||this.queue.length!==initial)&&performance.now()+this.cellMs*.55>=limit)break
      this.scatterNext()
    }
  }
}

export class Grass extends GrassRegion {
  focus=uniform(new T.Vector2()).setGroup(renderGroup)
  eye=new T.Vector3()
  direction=new T.Quaternion()
  frustum=new T.Frustum()
  matrix=new T.Matrix4()
  constructor(stage,net){
    const {cover,bars}=stage.mats.ground.sward
    super(net,stage.landscape,new CoverMap(cover),new CoverMap(bars),surveyTurf(stage))
    this.stage=stage
    const mat=material(stage,this.focus,stage.landscape.car,stage.landscape.elevation)
    const add=(...args)=>patch(stage,mat,...args)
    this.parts=[
      add(tuft(true),tuftSlots,'Talus · brins'),
      add(tuft(false),capacity(bands[2]),'Prairie · graminées'),
      add(fescue(),14000,'Fétuque'),
      add(flowers(ivory,6,.019,true),1600,'Carotte sauvage'),
      add(flowers(pollen,5,.029),1200,'Millepertuis'),
      add(flowers(chicory,11,.033),600,'Chicorée sauvage'),
      add(flowers(ivory,9,.021,false,true),1050,'Pâquerette')
    ]
  }
  update(focus,stream=false,deferPrefetch=false){
    if(!this.net.contact)return
    const {camera}=this.stage
    this.focus.value.set(focus.x,focus.z)
    const changed=this.populate(focus,stream,1.35,deferPrefetch,this.stage.budget.live)
    // Interactive Photo Mode can open during a jump. Restart the exposure
    // on actual additions so a previously locked negative never hides them.
    if(changed&&this.stage.optics.lens.active)this.stage.optics.taa?.reset()
    // Speed changes the chase camera FOV continuously. Absorb small
    // changes within the padded selection rather than repacking every frame.
    if(!changed&&camera.position.distanceToSquared(this.eye)<1.44&&
      Math.abs(camera.quaternion.dot(this.direction))>.9999&&
      Math.abs(this.fov-camera.fov)<.7&&this.aspect===camera.aspect)return
    this.eye.copy(camera.position)
    this.direction.copy(camera.quaternion)
    this.fov=camera.fov
    this.aspect=camera.aspect
    camera.updateMatrixWorld()
    this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const frustum=this.frustum.setFromProjectionMatrix(this.matrix,camera.coordinateSystem,camera.reversedDepth)
    for(const plane of frustum.planes)plane.constant+=1.55
    for(const mesh of this.parts)mesh.selected=0
    for(const cell of this.cells){
      if(cell.box.isEmpty()||!frustum.intersectsBox(cell.box))continue
      const {blocks}=cell
      for(let i=0;i<blocks.length;i++){
        const block=blocks[i]
        if(!block)continue
        const mesh=this.parts[i]
        mesh.pending[mesh.selected++]=block
      }
    }
    for(const mesh of this.parts){
      mesh.pending.length=mesh.selected
      submit(mesh,focus,this.last,this.regionId)
    }
  }
}
