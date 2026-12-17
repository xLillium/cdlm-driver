import * as T from 'three/webgpu'
import {Fn,attribute,cameraViewMatrix,dot,mix,normalViewGeometry,positionGeometry,positionLocal,renderGroup,
  sin,smoothstep,uniform,vec2,vec3,vec4} from 'three/tsl'
import {GrassLight} from './foliage-shading.js'
import {Grid,TAU,project,smooth} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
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
    const lawn=form.x.sub(1).max(0)
    const {base,detail,green,shade,canopy}=sward(fields,root.xz,root.y,lawn)
    const fresh=green.mul(.61).add(form.x.min(1).mul(.25)).add(form.y.mul(.31)).clamp()
    const blade=mix(vec3(.246,.197,.047),vec3(.057,.147,.033),fresh)
    const straw=smoothstep(.62,1,tip).mul(smoothstep(.63,1,form.y)).mul(form.x.min(1).mul(-.81).add(1))
    const top=mix(blade,vec3(.435,.326,.091),straw.mul(.72))
    const stem=mix(base.mul(detail).mul(lawn.mul(.24).add(.68)),top.mul(form.y.mul(.66).add(.79)),smoothstep(0,.91,tip))
    return mix(mix(stem,canopy.mul(detail),far.mul(.91)),floret.rgb,floret.r.greaterThan(0)).mul(shade)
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
    const x=ring.map(p=>p[0]),z=ring.map(p=>p[1])
    grid.rect(Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z),ring)
  }
  for(const b of map.buildings)if(!replaced.has(b.id))add(b.pts)
  for(const obj of [...(map.grounds?.solids??[]),...(map.terraces?.solids??[]),...quarters.flatMap(q=>q.solids)])add(obj.ring)
  return (x,z)=>{
    const rings=grid.at(x,z)
    for(let i=0;i<rings.length;i++)if(inside(rings[i],x,z))return true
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

function soilAt(net,blocked,x,z,hit,plot){
  const radius=.24-vergeTrim*plot
  if(net.water[net.index(x,z)]>0||net.deckAt(x,z,null,hit.deck)||blocked(x,z,radius-.007))return
  const {contact}=net
  const sample=hit.contact
  if(contact.lookup(x,z,null,sample)?.code!==1)return
  const y=sample.y
  if(y<RIVER_LEVEL+x*RIVER_SLOPE+.65||net.floorAt(x,z,y)>y+.02)return
  let garden=false
  const walls=net.walls.at(x,z)
  for(let i=0;i<walls.length;i++){
    const wall=walls[i]
    const t=project(wall,x,z)
    const d=(wall.x+wall.dx*t-x)**2+(wall.z+wall.dz*t-z)**2
    if(d<(.28+(wall.feature.radius??0))**2)return
    if(d<16)garden=true
  }
  let slope=0
  for(let i=0;i<probes.length;i++){
    const dx=probes[i][0],dz=probes[i][1]
    const a=x+dx*radius,b=z+dz*radius
    if(contact.lookup(a,b,null,sample)?.code!==1||Math.abs(sample.y-y)>.21||sample.y<RIVER_LEVEL+a*RIVER_SLOPE+.65||
        net.water[net.index(a,b)]||net.deckAt(a,b,null,hit.deck)||net.floorAt(a,b,sample.y)>sample.y+.02)return
    slope=Math.max(slope,Math.abs(sample.y-y))
  }
  const road=net.nearestSegment(x,z,edgeOptions,y)
  let edge=100,town=false
  if(road){
    const t=project(road,x,z),u=road.x+t*road.dx,v=road.z+t*road.dz
    const {way}=road
    edge=Math.hypot(x-u,z-v)-road.halfWidth
    if(edge<.18||way.deck&&edge<way.deck.walk+.3)return
    town=net.hasWalk(way,u,v)||way.kind==='residential'
  }
  // A car-park aisle or a short service drive can be the nearest way
  // around a square. Keep the adjacent street's maintenance regime there.
  let plaza=false
  const roads=net.roads.at(x,z)
  for(let i=0;i<roads.length;i++){
    const s=roads[i]
    if(!s.square&&(town||!s.walk))continue
    const t=project(s,x,z)
    if((s.x+t*s.dx-x)**2+(s.z+t*s.dz-z)**2>13**2)continue
    town=true
    if(s.square){plaza=true;break}
  }
  hit.y=y
  hit.bank=plot?smooth(.14,.37,slope/radius)*plot:0
  hit.plaza=plaza
  hit.lawn=town||garden&&(!road||road.way.kind==='service'&&edge>3)
  hit.edge=edge
  return true
}

// A cached root needs just its centre, growth data and three non-zero
// rotation/scale coefficients. Expand into the three GPU streams only
// when acquiring a new slot. Reuse blocks by power-of-two capacity.
const stride=11,maxRoots=Math.max(...bands.map(b=>b.grid**2))
function workBuffer(){
  return {count:0,data:new Float32Array(maxRoots*stride)}
}
function sow(rows,x,y,z,height,width,yaw,lawn,tone,start,end){
  const i=rows.count++*stride,a=rows.data
  a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=height
  a[i+4]=Number(lawn);a[i+5]=tone;a[i+6]=start;a[i+7]=end
  a[i+8]=Math.cos(yaw)*width;a[i+9]=Math.sin(yaw)*width;a[i+10]=width
}
function reserve(pool,count){
  const bin=32-Math.clz32(count-1),size=1<<bin
  const block=pool[bin].pop()??{bin,data:new Float32Array(size*stride),slots:new Uint32Array(size)}
  block.layout=-1
  block.count=count
  return block
}

class ScatterRandom {
  seed=0
  next(){
    // Same sequence as random(seed) in math.js, with a reusable numeric state.
    this.seed=(Math.imul(this.seed,1664525)+1013904223)|0
    return (this.seed>>>0)/4294967296
  }
}

function scatter({net,blocked,cover,bars,scratch,managed,hit,pool,rand},cell){
  const {x:x0,z:z0,level}=cell
  const {grid,radius,size}=bands[level],step=size/grid
  // Each cell has its own seed. An entirely sealed cell cannot contribute
  // a root and skipping it never changes the next cell's random sequence.
  if(blocked.sealed?.(x0,z0,size)){cell.ready=true;return}
  rand.seed=Math.imul(x0,73856093)^Math.imul(z0,19349663)^Math.imul(level+1,83492791)
  const turf=scratch[level===2?1:0]
  let min=Infinity,max=-Infinity
  for(let j=0;j<grid;j++)for(let k=0;k<grid;k++){
    // Survey the same single-precision XZ that will reach the GPU.
    const x=Math.fround(x0+(k+.04+.92*rand.next())*step),z=Math.fround(z0+(j+.04+.92*rand.next())*step)
    const {u,v,data}=cover.at(x,z)
    const a=x-u+.5,b=z-v+.5,i=4*(Math.floor(a)+130*Math.floor(b))
    const dx=a%1,dz=b%1
    const vegetation=sample(data,i,dx,dz)
    const weight=managed(x,z,net.groundAt(x,z)),plot=weight>.08?weight:0
    let density=Math.max(smooth(.061,.34,vegetation),plot*.95)
    if(density<.1||rand.next()>.36+.64*density||!soilAt(net,blocked,x,z,hit,plot))continue
    const {y,edge}=hit
    const lawn=plot?1+plot:hit.lawn
    if(hit.plaza){
      density=smooth(.38,.66,vegetation)
      if(density<.2)continue
    }
    const fall=y-RIVER_LEVEL-x*RIVER_SLOPE
    if(fall<3.55&&z>=-100&&z<=1700){
      const sediment=sample(bars.at(x,z).data,i+1,dx,dz)
      density*=1-smooth(.11,.62,sediment)*(1-smooth(2.42,3.55,fall))
      if(density<.1)continue
    }
    min=Math.min(min,y);max=Math.max(max,y)
    const shade=sample(data,i+1,dx,dz)
    const clump=.5+.24*Math.sin(x*1.95+z*.83)+.19*Math.sin(z*3.1-x*.46)
    const fringe=blocked(x,z,.62)
    const wild=lawn||fringe?0:smooth(1.19,2.1,edge+.68*(clump-.5))
    const growth=.49*rand.next()+.51*clump
    const cut=lawn?.105+.085*growth-plot*(.035+.01*growth):.125+.13*growth
    // The mower misses steep, shaded margins next to a riser or wall.
    // Use the existing four soil probes and the same clipped root span.
    const bank=hit.bank*(fringe?1:.59)
    const height=(cut+wild*(.126+growth*.549-cut))*smooth(0,.9,density)*(fringe?.41+clump*.55:1)
      +bank*(.069+.106*growth)
    const width=(.7+rand.next()*.49)*(lawn?.8+plot*(.19+.23*clump):1)*(.78+.22*density)
    const yaw=TAU*rand.next(),tone=.72*rand.next()+.28*clump
    const start=level===2?16+rand.next()*6:-8
    const end=radius-rand.next()*(level===2?22:level===1?5:3)
    // Keep fine mown turf legible once individual blades become subpixel.
    // Wider fans in the persistent layer fill the spaces between fine
    // tufts, especially across a lawn seen over a footpath.
    const span=level===1?width*(lawn?1.87-.46*plot:1.41):level===2?width*1.76:width
    sow(turf,x,y,z,height,span*(1+.36*bank),yaw,lawn,tone,start,end)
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
  for(let i=0;i<scratch.length;i++){
    const {count,data}=scratch[i]
    if(!count)continue
    const block=cell.blocks[i]=reserve(pool,count)
    for(let j=0;j<count*stride;j++)block.data[j]=data[j]
    scratch[i].count=0
  }
  cell.ready=true
  if(min===Infinity)return
  const margin=(radius+10)*.044+.25
  cell.box.min.set(x0-margin,min-margin,z0-margin)
  cell.box.max.set(x0+size+margin,max+1.1+margin,z0+size+margin)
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
  const mesh=new T.InstancedMesh(geometry,mat,count)
  mesh.name=name
  mesh.count=0
  mesh.visible=false
  mesh.matrixAutoUpdate=false
  mesh.receiveShadow=true
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),130)
  mesh.occupied=new Uint8Array(count)
  mesh.layout=0
  mesh.blocks=[]
  mesh.pending=[]
  mesh.streams=[mesh.instanceMatrix,geometry.attributes.collar,geometry.attributes.growth]
  stage.scene.add(mesh)
  return mesh
}

// Keep surviving roots in their GPU slots. A camera turn usually exchanges
// just a few cells. Repacking the whole disk on each turn stalls the WebGPU
// transfer queue, especially when two LOD boundaries cross on adjacent frames.
function submit(mesh,focus){
  const blocks=mesh.pending
  mesh.boundingSphere.center.copy(focus)
  const previous=mesh.blocks
  if(previous.length===blocks.length){
    let i=0
    while(i<blocks.length&&blocks[i]===previous[i]&&blocks[i].layout===mesh.layout)i++
    if(i===blocks.length)return
  }
  mesh.blocks=blocks;mesh.pending=previous
  const {collar,growth}=mesh.geometry.attributes
  const {instanceMatrix:matrices,occupied,layout}=mesh
  let count=0
  for(let i=0;i<blocks.length;i++){
    const n=blocks[i].count
    if(count+n>matrices.count){blocks.length=i;break}
    count+=n
  }
  occupied.fill(0,0,count)
  for(const block of blocks){
    if(block.layout!==layout)continue
    for(let i=0;i<block.count;i++){
      const slot=block.slots[i]
      if(slot<count)occupied[slot]=1
    }
  }
  // Fill the holes left by departed cells, moving only survivors beyond
  // the new draw count. Slot ownership is local to one species and cell.
  let free=0
  for(const block of blocks){
    const {slots,data}=block
    for(let i=0;i<block.count;i++){
      if(block.layout===layout&&slots[i]<count)continue
      while(occupied[free])free++
      slots[i]=free
      const o=i*stride,m=free*16,a=matrices.array
      a[m]=a[m+10]=data[o+8]
      a[m+2]=-data[o+9];a[m+8]=data[o+9];a[m+5]=data[o+10]
      a[m+12]=data[o];a[m+13]=data[o+1];a[m+14]=data[o+2];a[m+15]=1
      for(let j=0;j<4;j++){
        collar.array[free*4+j]=data[o+j]
        growth.array[free*4+j]=data[o+4+j]
      }
      free++
    }
    block.layout=layout+1
  }
  mesh.layout++
  mesh.count=count
  mesh.visible=count>0
  if(!free)return
  // Coalesce nearby dirty spans. Leave pending ranges intact when an
  // auxiliary view skipped this mesh before the next driver submission.
  const attributes=mesh.streams
  for(let i=0;i<free;){
    if(occupied[i]){i++;continue}
    const start=i
    let end=++i
    while(i<free&&i-end<48){
      if(!occupied[i])end=i+1
      i++
    }
    for(const a of attributes)a.addUpdateRange(start*a.itemSize,(end-start)*a.itemSize)
  }
  for(const a of attributes)a.needsUpdate=true
}

const scatterOrder=(a,b)=>b.priority-a.priority
// The CPU cache has no render resources. A still can finish the exact
// subset left by a time-sliced drive before testing it against the lens.
export class GrassRegion {
  last=new T.Vector3(Infinity,Infinity,Infinity)
  hit={deck:{},contact:{y:0,code:0},y:NaN,lawn:false,plaza:false,edge:NaN}
  rand=new ScatterRandom()
  pool=Array.from({length:1+Math.ceil(Math.log2(maxRoots))},()=>[])
  spare=[]
  regionId=0
  cache=new Map()
  queue=[]
  cells=[]
  scratch=Array.from({length:7},workBuffer)
  constructor(net,landscape,cover,bars){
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
      const radius=bands[level].radius+Math.SQRT2*SIZE/2,reach=radius+8
      for(let z=Math.floor((focus.z-reach)/SIZE)*SIZE;z<focus.z+reach;z+=SIZE){
        for(let x=Math.floor((focus.x-reach)/SIZE)*SIZE;x<focus.x+reach;x+=SIZE){
          const d=Math.hypot(x+SIZE/2-focus.x,z+SIZE/2-focus.z)-radius
          if(d>8)continue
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
      if(cell.stamp===stamp)continue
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
  populate(focus,stream,budgetMs=1.35){
    const moved=this.last.distanceToSquared(focus)>3.24
    if(moved)this.region(focus)
    const queue=this.queue
    let changed=moved
    if(queue.length){
      // A single cell is the indivisible unit of work. Frozen views drain
      // the complete visible disk, even if a jump was still streaming.
      const stop=performance.now()+budgetMs
      do{
        const cell=queue.pop()
        scatter(this,cell)
        if(cell.d<=2&&!cell.box.isEmpty())changed=true
      }while(queue.length&&(!stream&&queue.at(-1).d<=2||performance.now()<stop))
    }
    return changed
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
    super(net,stage.landscape,new CoverMap(cover),new CoverMap(bars))
    this.stage=stage
    const mat=material(stage,this.focus,stage.landscape.car,stage.landscape.elevation)
    const add=(...args)=>patch(stage,mat,...args)
    this.parts=[
      add(tuft(true),capacity(bands[0])+capacity(bands[1]),'Talus · brins'),
      add(tuft(false),capacity(bands[2]),'Prairie · graminées'),
      add(fescue(),14000,'Fétuque'),
      add(flowers(ivory,6,.019,true),1600,'Carotte sauvage'),
      add(flowers(pollen,5,.029),1200,'Millepertuis'),
      add(flowers(chicory,11,.033),600,'Chicorée sauvage'),
      add(flowers(ivory,9,.021,false,true),1050,'Pâquerette')
    ]
  }
  update(focus,stream=false){
    if(!this.net.contact)return
    const {camera}=this.stage
    this.focus.value.set(focus.x,focus.z)
    const changed=this.populate(focus,stream)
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
      submit(mesh,focus)
    }
  }
}
