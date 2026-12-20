import * as T from 'three/webgpu'
import {Fn,If,attribute,positionWorld,cameraPosition,normalWorldGeometry,materialEmissive,
  texture,uv,vec2,vec3,float,reflect,smoothstep,mix,dot,fwidth,wgslFn} from 'three/tsl'
import {panels,satinLimit} from './commerce-craft.js'
import {reflectedStreet} from './artisan.js'
import {gateway} from './gateway.js'

// One mip chain per slice avoids bleeding across the repeat seams of the
// physical fields. Linear data throughout, including the two illustrations.
const size=384

// Periodic combed sand and the shallow displaced lip left by each pass
// of the steel float. RG are slopes, B is mineral value, A is aggregate.
function limewash(bytes,random){
  const field=new Float32Array(size*size)
  const at=(x,y)=>(x+size)%size+size*((y+size)%size)
  for(let i=0;i<field.length;i++)field[i]=(random()-.5)*.51
  for(let j=0;j<1750;j++){
    const x=random()*size,y=random()*size,a=random()*Math.PI*2
    const radius=33+74*random(),length=7+22*random(),pressure=.11+.22*random()
    for(let i=-length;i<length;i++){
      const u=Math.cos(a+i/radius),v=Math.sin(a+i/radius)
      const h=pressure*(1-Math.abs(i)/length)
      for(let d=-2;d<=1;d++)
        field[at(Math.floor(x+u*(radius+d)),Math.floor(y+v*(radius+d)))]+=d<0?-h*.33:h*.67
    }
  }
  const pack=a=>Math.min(255,Math.max(0,128+a*127))
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=at(x,y),j=4*i
    bytes[j]=pack(field[at(x-1,y)]-field[at(x+1,y)])
    bytes[j+1]=pack(field[at(x,y-1)]-field[at(x,y+1)])
    bytes[j+2]=pack(field[i]*1.73)
    bytes[j+3]=255*random()
  }
}

function detailAtlas(){
  const stride=size*size*4,bytes=new Uint8Array(stride*5)
  let seed=37370
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const grain=Float32Array.from({length:size},rand)
  const cells=Float32Array.from({length:32*32*2},rand)
  for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++){
    // R: staggered hexagonal cells. G: zinc crystallites + rolled striae.
    // B: quartersawn grain. A: independent opal diffusion.
    const u=x/12,v=y/12
    const hex=(a,b)=>Math.max(Math.abs(a),.5*Math.abs(a)+.866*Math.abs(b))
    const d=Math.min(hex(u%1-.5,v%2-1),hex(u-Math.round(u),v-2*Math.round(v/2)))
    let dist=4,facet=0
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const a=Math.floor(u)+i,b=Math.floor(v)+j,t=2*((a&31)+32*(b&31))
      const r=(a+cells[t]-u)**2+(b+cells[t+1]-v)**2
      if(r<dist){dist=r;facet=cells[t]}
    }
    const phase=x+.95*Math.sin(2*Math.PI*y/size+u)+.37*Math.sin(.0491*y)
    bytes[k++]=d>.45?37:161+83*(u%1)
    bytes[k++]=255*(.46*facet+.34*grain[y]+.2*rand())
    bytes[k++]=134+32*Math.sin(phase*1.08)+21*Math.sin(phase*.31)+62*(grain[x]-.5)+38*(rand()-.5)
    bytes[k++]=255*rand()
  }

  const ctx=new OffscreenCanvas(size,size).getContext('2d',{willReadFrequently:true})
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function oval(x,y,r,c,ratio=1,angle=0){
    ctx.fillStyle=c;ctx.beginPath()
    ctx.ellipse(x,y,r,r*ratio,angle,0,Math.PI*2);ctx.fill()
  }
  function type(text,y,px,colour,x=192){
    ctx.fillStyle=colour;ctx.font='bold '+px+'px Georgia, serif'
    ctx.textAlign='center';ctx.fillText(text,x,y)
  }
  function pizza(x,y,r){
    ctx.save();ctx.translate(x,y);ctx.scale(r/100,r/100)
    oval(0,4,103,'#241312')
    oval(0,0,100,'#b8531d');oval(0,-1,97,'#efaa52');oval(0,0,89,'#ba361c')
    for(let i=0;i<580;i++){
      const t=rand()*6.283,d=97*Math.sqrt(rand())
      const cheese=d<82,colour=cheese?['#ffce70','#fce39d','#f69b39','#e95621']:['#f5bc5e','#85381a','#ffc974']
      oval(d*Math.cos(t),d*Math.sin(t),cheese?4+rand()*7:rand()*3,colour[Math.floor(rand()*colour.length)],.68,t)
    }
    for(let i=0;i<14;i++){
      const t=i*2.4,r=i<5?33:70,x=r*Math.cos(t),y=r*Math.sin(t)
      oval(x,y,13,'#962416');oval(x,y-1,11,'#db4023')
      for(let j=0;j<8;j++)oval(x+rand()*15-7,y+rand()*14-7,1.3,'#ffb766')
      const a=t+.37
      oval(r*Math.cos(a),r*Math.sin(a),12,'#38612d',.48,a+1)
      oval(r*Math.cos(a),r*Math.sin(a),9,'#7c942f',.19,a+1)
    }
    ctx.restore()
  }
  function store(page){
    const rgba=ctx.getImageData(0,0,size,size).data
    for(let i=0;i<stride;i++)bytes[page*stride+i]=Math.round(255*(rgba[i]/255)**2.2)
  }
  // Left cheek below the raised PIZZAS lettering. Draw in physical
  // proportions, then compress the poster for its tall atlas rectangle.
  ctx.save();ctx.scale(1,.55)
  rect(0,0,384,700,'#171f20');rect(9,8,366,680,'#b68044');rect(14,13,356,670,'#202829')
  rect(30,27,108,8,'#439477');rect(138,27,108,8,'#ffefcc');rect(246,27,100,8,'#c64732')
  type('ARTISANALES',90,38,'#ffeabd')
  pizza(192,295,159)
  type('24H / 24',548,73,'#ffd583')
  type('CHAUDES OU FROIDES',603,27,'#f9e5bf')
  rect(66,640,252,4,'#c58945');ctx.restore()
  store(1)
  rect(0,0,384,384,'#202329')
  type('NOS PIZZAS',45,35,'#fbeac4')
  for(let i=0;i<3;i++){
    const x=67+125*i
    pizza(x,142,54)
    type(['REINE','VÉGÉ','CHORIZO'][i],231,19,'#fff0c1',x)
    rect(x-38,250,76,5,'#c6af8d')
  }
  rect(24,282,336,78,'#b63522');type('COMMANDER',333,34,'#fff2dc')
  store(2)
  limewash(bytes.subarray(3*stride,4*stride),rand)

  // Timetable in its actual 276 : 1007 aspect. Print into the civic array
  // so the glass and the enamel share its sampler and anisotropic mip chain.
  ctx.save();ctx.scale(1,.274)
  const ink='#133e6b',paper='#f2f0e2',blue='#005292',yellow='#f9c637'
  function label(text,y,h,c,x=192){
    ctx.fillStyle=c;ctx.font='bold '+h+'px Arial, sans-serif'
    ctx.textAlign='center';ctx.fillText(text,x,y,340)
  }
  rect(0,0,384,1410,ink);rect(8,8,368,1388,paper)
  rect(8,8,368,214,blue);rect(8,208,368,14,yellow)
  label('Rémi',153,131,'#ffffff')
  label('Kiosque',341,101,ink)
  label('LANGEAIS',406,38,blue)
  rect(23,446,338,88,ink);label('HORAIRES',508,48,paper)
  for(let j=0;j<3;j++){
    const y=561+j*216
    rect(24,y,336,47,blue)
    label(['Lundi au vendredi','Samedi','Dimanche et fêtes'][j],y+34,30,'#ffffff')
    for(let i=0;i<5;i++){
      rect(24,y+49+i*28,336,26,i%2?'#d2dee1':paper)
      for(let k=0;k<4;k++){
        rect(36+k*84,y+57+i*28,21,8,ink)
        rect(61+k*84,y+57+i*28,24,8,'#426178')
      }
    }
  }
  rect(23,1218,338,11,yellow);label('Centre-Val de Loire',1301,35,blue)
  label('Réseau de mobilité',1351,25,ink)
  ctx.restore();store(4)
  const atlas=new T.DataArrayTexture(bytes,size,size,5)
  atlas.name='Langeais · émail, zinc, bois, opaline et distributeur'
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping
  atlas.magFilter=T.LinearFilter
  atlas.minFilter=T.LinearMipmapLinearFilter
  atlas.generateMipmaps=atlas.needsUpdate=true
  return atlas
}

const p=positionWorld,n=normalWorldGeometry,eye=cameraPosition.sub(p).normalize()
const rim=dot(n,eye).abs().clamp().oneMinus()
const aa=fwidth(n).length().mul(.36).min(.34)
const field=(stage,q)=>texture(stage.civicAtlas,q).depth(0)
const plane=vec2(p.x.add(p.z.mul(.813)),p.y.add(p.z.mul(.327)))

// Reuse sitePanel.r for the role, gb for the rectified face, a for the
// panel profile. siteFinish is free once a role takes over both PBR scalars.
const COACH=32,SCREEN=33,SALOON=34,SEAT=35,WINDOW=36,LOBBY=37,CANOPY=38,
  POSTER=39,NOTICE=40,MENU=41,ADVERT=42,LENS=43,MARKER=44,TYRE=45,TRIM=46,
  RIM=47,CAST=48,STEEL=49,FRAME=50,BRASS=51,CASE=52,SIGN=53,OAK=54,
  KIOSK=55,CHUTE=56,CARD=57,KICK=58,DESTINATION=59,
  HOOP=60,VERGE=61,CLAY=62,LIME=63,JOINERY=64,BEAM=65,RAIL=66,LINER=67,
  TIMETABLE=68,COBALT=69,PLINTH=70
const roadPaint=new Set([0xba2724,0x234d88,0xeeeede,0xb72421,0xe8e7d8,0x194484,
  0x283c62,0x283449,0x263e62,0x26373e,0x202c2e])
const casting=new Set([0x304240,0x34433e,0x343233,0x272b2c])
const posts=new Set([0x9ca5a3,0x767c7b,0xa3a5a4,0x69716f,0x858985,0x9a9e99,0xb0afab])
const fences=new Set([0x2d4237,0x314f42,0x233e30,0x334a3e,0x38594b,0x284637,0x293d33,
  0x274435,0x2e4a3e,0x22453b,0x203a2d,0x284f43,0x1f382c])
const civicSites=new Set(['autocar','college','gare','avenue','parvis','boyer','juillet',
  'anglade','residence','motte'])
const ironOnly=new Set(['halles_boyer','office','thiers','pellet','fringale','gambetta'])
const housing=site=>site==='residence'||site==='motte'
const swatch=new T.Color()
const colour=(a,i)=>swatch.fromBufferAttribute(a,i).getHex()

// Retire the individual ink strips only on the two faces of Arrêt Kiosque.
// The aluminium case, its shadow, the base and both paper planes stay put.
export function kioskDisplay(root){
  const v=new T.Vector3()
  root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.name.match(/ \| (Paint|Matte)$/))return
    const g=mesh.geometry,{index,attributes:{position,color}}=g,keep=[]
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i)
      v.fromBufferAttribute(position,a).applyMatrix4(mesh.matrixWorld)
      if(Math.hypot(v.x-295.069,v.z-56.315)<.19&&v.y>43.6&&v.y<44.67&&
        [0x233d5b,0x3e94ae,0x586884].includes(colour(color,a)))continue
      keep.push(a,index.getX(i+1),index.getX(i+2))
    }
    if(keep.length!==index.count)g.setIndex(keep)
  })
}

export function surveyCivic(stage,net){
  stage.civicAtlas=detailAtlas()
  const names=new WeakMap(),slats=new WeakSet()
  for(const {high,name} of stage.landmarks){
    if(name==='office')gateway(stage,high)
    const hardware=ironOnly.has(name)
    if(!hardware&&!civicSites.has(name))continue
    // These are individual oak staves with chamfers and actual gaps.
    // Route the slats through the colour batch so the plank shader incurs
    // no extra sample on every masonry wall in town.
    let wood,matte
    high.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.layers.isEnabled(0))return
      // Retain the shop ink and table contact samplers on mixed streets.
      if(hardware&&name!=='office'&&!mesh.material.name.endsWith(' | Iron'))return
      names.set(mesh,name)
      if(name!=='parvis'&&name!=='office')return
      if(mesh.material.name.endsWith(' | Chene'))wood=mesh
      if(mesh.material.name.endsWith(' | Matte'))matte=mesh.material
    })
    if(wood&&matte){slats.add(wood);wood.material=matte}
  }
  stage.apertures={residence:0,motte:0}
  return {names,slats,net,apertures:stage.apertures}
}

function coachRole(key,c,count,w,h){
  if(key==='Glass'){
    if(count>90&&w>2&&h>1.5)return SCREEN
    if([0xc5c8bb,0xa3a5a1,0xaab3b4].includes(c))return LENS
    if([0xc89249,0x98231c,0xa01e17,0xe68b3d].includes(c))return MARKER
    if([0x213036,0x263333].includes(c))return SEAT
    return SALOON
  }
  if([0x272a28,0x151819,0x181b1c,0x35373a,0x121414,0x292a28].includes(c))return TYRE
  if([0x908b80,0xbbbaba,0x474647,0xc0beba,0x4c4945,0x8c8981,0x8e8d85,0xa7adb1,0xbbc5c6].includes(c))return RIM
  if([0xd18d42,0x931c18,0x952423,0xf3be46,0xb32c26].includes(c))return MARKER
  if(c===0x958363)return DESTINATION
  if(c===0xf8bb31)return SIGN
  if([0x25384a,0x33485c,0x415767,0x2d3b51].includes(c))return SEAT
  if(key==='Paint'&&[0xf5f4ec,0xe8e8e1,0xb7b9b1,0xc7c9c2,0xc7c8be,0x263e85,0x52aee9,
    0xffefb7,0x9eca50,0xb4e4e6,0xededdf,0xe8eae2].includes(c))return COACH
  return TRIM
}

// Resolve paint only in its owning survey. For example, the amber turn
// signal and the yellow school safety plaque are separate lifted faces.
function role(site,key,c,vertical,w,h,count,nx){
  if(site==='autocar')return coachRole(key,c,count,w,h)
  if(housing(site)){
    if(key==='Glass')return WINDOW
    if(key==='Iron'&&(c===0x323d40||c===0x44484a||c===0x9b998e||w<.12||h<.12))return RAIL
    // The opening return and the roller are both Paint. The intermediate
    // posts in the Racan survey have a 49 x 97 mm extrusion.
    if(key==='Paint'&&vertical&&h>.73&&(Math.abs(w-.049)<.006||Math.abs(w-.097)<.006))return RAIL
    if(key==='Paint'&&vertical&&h>.16&&(w<.12||c>0xa0a0a0))return LINER
  }
  if(site==='office'){
    if(key==='Iron'&&(c===0x653c32||c===0x7d4630))return HOOP
    if(key==='Iron'&&c===0x596060)return FRAME
    if((key==='Iron'||key==='Paint')&&[0x34383b,0x42494a,0x3a4242].includes(c))return VERGE
    if(key==='Paint'&&[0x55755b,0x46624b,0x58795e,0x527157].includes(c))return JOINERY
    if(key==='Matte'){
      if(c===0xe6e2d9&&vertical&&h>.22&&h<.25&&w>.8)return SIGN
      if([0xc1aa96,0xd3c2a8,0xd9c7aa].includes(c))return LIME
      // Individually tinted voussoirs share the brick's hue.
      const r=c>>16,g=c>>8&255,b=c&255
      if(r>140&&r<193&&Math.abs(g-.56*r)<2&&Math.abs(b-.38*r)<2)return CLAY
    }
  }
  if(key==='Iron'){
    if(site==='parvis'){
      if(c===0x475553)return PLINTH
      if(c===0x2a3030){
        if(vertical&&w>.8&&nx<-.9)return ADVERT
        return KIOSK
      }
      if(c===0x1e2021||c===0x4c4946)return FRAME
      if(c===0x7b837b&&Math.abs(w-.162)<.004&&Math.abs(h-.251)<.004)return CARD
      if([0x303b3c,0x697b7d,0x505e60,0x7b837b,0x3e473c].includes(c))return STEEL
    }
    if(casting.has(c))return CAST
    if(posts.has(c)||site==='college'||site==='avenue')return STEEL
    if(site==='anglade'&&c===0x545450)return BRASS
  }
  if(key==='Glass'){
    if(site==='parvis'&&c===0x7d8f72)return MENU
    if(site==='anglade')return h>3&&h<3.13&&w>1.36&&w<2.86?LOBBY:WINDOW
    if(site==='college'&&[0xfff6de,0xf9eee2].includes(c))return LENS
    if(['gare','parvis','college','avenue'].includes(site))return WINDOW
  }
  if(key==='Bronze'&&(site==='anglade'||site==='gare'))return c===0x705238||c===0x858073?BRASS:CASE
  if(key==='Matte'){
    if(site==='parvis'&&c===0xf2eee3&&Math.abs(w-.276)<.003&&Math.abs(h-1.007)<.003)return TIMETABLE
    if(site==='college'&&count>150&&h>.8&&h<1.4)return CANOPY
    if(site==='parvis'&&c===0x222925)return CHUTE
    if(site==='parvis'&&[0xebece9,0xe8e5d6,0xf2eee3].includes(c))return NOTICE
    if(site==='parvis'&&[0x1c3455,0x6694ac,0xab2854,0x233d5b].includes(c))return SIGN
    if(site==='gare'&&[0xd5d5c9,0xe8e5d4].includes(c))return NOTICE
    if(site==='gare'&&c===0xbbbfc7)return FRAME
  }
  if(key!=='Paint')return
  if(site==='anglade'){
    if([0x392c2b,0x422c2a,0x3a2d2c,0x372b2a,0x442d2b,0x402b29].includes(c))return CASE
    if(c===0xefece7&&vertical&&Math.abs(w-1.268)<.005&&Math.abs(h-1.075)<.005)return LOBBY
    if([0xefece7,0xe7e4dc,0xf2eee3,0xe2dfd7].includes(c))return FRAME
  }
  if(site==='gare'){
    if(c===0xbcaa49)return BRASS
    if([0xb7c4c5,0xd5d4cb].includes(c)||(c===0xe2dfd7&&w>.55&&h>.6&&h<.72))return KICK
    if([0xa8b8ba,0xe2dfd7,0x9faeb0,0x909e9f,0x69757c,0xa2b4b9,0x59666e].includes(c))return FRAME
    if(c===0x1b395c)return SIGN
  }
  if(site==='college'&&[0xc4b8a2,0x928976,0xd5cdb8,0x9eabaf,0xcbc4af,0xdbdacc,0xbdc3c2].includes(c))return FRAME
  if(site==='parvis'&&c===0x2764a5)return h<1.22&&w<.35?COBALT:SIGN
  if(site==='parvis'&&[0x233d5b,0x3b443b,0x1f6b8f].includes(c))return SIGN
  if(vertical&&roadPaint.has(c))return SIGN
  if(site==='avenue'&&(fences.has(c)||posts.has(c)))return STEEL
}

// Project all ink layers of each illustrated affiche into the frame of its
// back sheet. The sky and the inner bezel then continue across the cutouts.
function posterSheets(mesh){
  const sheets=[]
  panels(mesh,(ids,pos,normals)=>{
    if(ids.length!==4)return
    const a=ids[0],x=normals.getX(a),z=normals.getZ(a)
    const u=i=>pos.getX(i)*z-pos.getZ(i)*x,v=i=>pos.getY(i)
    const depth=i=>pos.getX(i)*x+pos.getZ(i)*z
    const l=Math.min(...ids.map(u)),b=Math.min(...ids.map(v))
    const w=Math.max(...ids.map(u))-l,h=Math.max(...ids.map(v))-b
    if(Math.abs(w-1.236)<.003&&Math.abs(h-1.745)<.003||
       Math.abs(w-1.444)<.003&&Math.abs(h-1.939)<.003){
      const d=depth(a)
      sheets.push({u:i=>(u(i)-l)/w,v:i=>(v(i)-b)/h,contains:i=>
        Math.abs(depth(i)-d)<.026&&u(i)>=l-.001&&u(i)<=l+w+.001&&v(i)>=b-.001&&v(i)<=b+h+.001})
    }
  })
  return sheets
}

// One projection per opening, across mullions AND the three narrow voile
// strips that the Blender source sets 8 mm forward of the glass. Projecting
// a separate room into every strip would make the curtains swim on approach.
function apartmentBays(mesh){
  const rows=[],bays=[],frames=new Map()
  const normal=new T.Vector3()
  panels(mesh,(ids,pos,n)=>{
    const a=ids[0]
    if(Math.abs(n.getY(a))>.03)return
    // Double-sided glazing has alternating winding within the same
    // opening. Match the sign of the world tangent used by mobilier().
    normal.fromBufferAttribute(n,a).transformDirection(mesh.matrixWorld)
    const sign=(Math.abs(normal.x)>.5?normal.x:normal.z)<0?-1:1
    const x=n.getX(a)*sign,z=n.getZ(a)*sign
    const s=i=>pos.getX(i)*z-pos.getZ(i)*x
    const l=Math.min(...ids.map(s)),r=Math.max(...ids.map(s))
    const b=Math.min(...ids.map(i=>pos.getY(i))),t=Math.max(...ids.map(i=>pos.getY(i)))
    if(t-b<.18||r-l<.004)return
    const px=pos.getX(a),pz=pos.getZ(a)
    rows.push({a,x,z,l,r,b,t,px,pz,d:px*x+pz*z})
  })
  rows.sort((a,b)=>(b.r-b.l)-(a.r-a.l))
  for(const row of rows){
    const {x,z,px,pz,b,t,l,r}=row
    // At the ends of the block even a small quantisation error on a
    // narrow strip normal can change its apparent depth by centimetres.
    // Evaluate separation in the wider pane's frame, close to the glass.
    let bay=bays.find(q=>Math.abs(x-q.x)+Math.abs(z-q.z)<.007&&
      Math.abs(q.d-px*q.x-pz*q.z)<.021&&Math.abs(q.b-b)+Math.abs(q.t-t)<.091&&
      l<q.r+.172&&r>q.l-.172)
    if(!bay){
      bay={...row,seed:4+Math.floor((row.a*.61803399%1)*252)}
      bays.push(bay)
    }
    const offset=px*(bay.z-z)-pz*(bay.x-x)
    bay.l=Math.min(bay.l,l+offset);bay.r=Math.max(bay.r,r+offset)
    frames.set(row.a,bay)
  }
  return {frames,count:bays.length}
}

export function markCivic(survey,mesh,key,data,start,streams){
  const {names,slats,net}=survey,site=names.get(mesh)
  if(!site)return
  const sheets=site==='anglade'&&key==='Matte'?posterSheets(mesh):[]
  const bays=housing(site)&&key==='Glass'?apartmentBays(mesh):null
  if(bays)survey.apertures[site]+=bays.count
  const {siteFinish:finish,position:world}=streams
  panels(mesh,(ids,pos,normals,colours)=>{
    const a=ids[0],c=colour(colours,a)
    const bay=bays?.frames.get(a)
    let nx=bay?.x??normals.getX(a),nz=bay?.z??normals.getZ(a)
    const vertical=Math.abs(normals.getY(a))<.035
    const windscreen=site==='autocar'&&key==='Glass'&&ids.length>90
    if(windscreen){
      // Use the entire curved rake, not a corner normal, as the azimuth.
      nx=nz=0
      for(const i of ids){nx+=normals.getX(i);nz+=normals.getZ(i)}
      const length=Math.hypot(nx,nz)
      nx/=length;nz/=length
    }
    const u=i=>pos.getX(i)*nz-pos.getZ(i)*nx
    let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
    for(const i of ids){
      const x=u(i),y=pos.getY(i)
      l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)
    }
    if(bay)({l,r,b,t}=bay)
    const w=r-l,h=t-b
    const sheet=sheets.find(s=>ids.every(s.contains))
    const tag=sheet?POSTER:slats.has(mesh)?(site==='office'?BEAM:OAK):role(site,key,c,vertical,w,h,ids.length,nx)
    if(!tag)return
    const ground=tag===STEEL||tag===CAST||tag===COACH||tag===HOOP||tag===PLINTH
    // Sample both ends of a long coach panel on its grade. For repeated
    // short steel sections a single ground lookup per face is sufficient.
    const floor=ground&&tag!==COACH?net.height(world.getX(start+a),world.getZ(start+a)):0
    const door=site==='gare'&&tag===WINDOW&&w>1.58&&h>3.64&&ids.length>20
    const profile=bay?.seed??(door?3:tag===SIGN&&ids.length>20?2:vertical&&w>.012&&h>.012?1:0)
    const seed=(a*.61803399)%1
    for(const i of ids){
      const j=start+i,k=j*4
      let x=sheet?sheet.u(i):(u(i)-l)/Math.max(w,.00001)
      const y=sheet?sheet.v(i):(pos.getY(i)-b)/Math.max(h,.00001)
      if(tag===MENU&&nz<0)x=1-x
      data[k]=tag
      data[k+1]=Math.round(255*T.MathUtils.clamp(x,0,1))
      data[k+2]=Math.round(255*T.MathUtils.clamp(y,0,1))
      data[k+3]=profile
      if(tag===SCREEN)finish.setXY(j,nx,nz)
      else if(tag===COACH)finish.setXY(j,world.getY(j)-net.height(world.getX(j),world.getZ(j)),h)
      else finish.setXY(j,ground?world.getY(j)-floor:w,tag===OAK?seed:h)
    }
  })
}

// Same four columns as boutique(). For these roles the third column is
// already scene-linear radiance (the display backlight survives sunset).
const civic=wgslFn(`
fn mobilier(p:vec3f,n:vec3f,eye:vec3f,panel:vec4f,width:vec2f,pixel:f32,
            dye:vec3f,detail:vec2f,grain:vec4f,art:vec3f,env:vec3f,sky:vec3f,
            sun:vec3f,wet:f32,night:f32,lamps:f32)->mat4x4f {
  let id=i32(round(panel.x*255.));
  let q=panel.yz;
  let v=vec3f(0.,1.,0.);
  let u=vec3f(n.z,0.,-n.x);
  let rim=1.-clamp(abs(dot(n,eye)),0.,1.);
  let fresnel=rim*rim*rim*rim*rim;
  let profile=i32(round(panel.w*255.));
  let near=1.-smoothstep(.028,.115,pixel);
  let px=min(q,1.-q)/max(width,vec2f(.0001));
  let bevel=(1.-smoothstep(vec2f(.0),vec2f(1.3),px))*near*sign(q-.5)*select(0.,1.,profile>0);
  let edge=max(abs(bevel.x),abs(bevel.y));
  let rolled=u*bevel.x+v*bevel.y;
  let brush=grain.g-.5;
  let day=1.-night;
  var rgb=dye;
  var tilt=vec3f(0.);
  var ao=1.;
  var rough=.37;
  var metal=.04;
  var coat=0.;
  var rolling=0.;
  var fill=vec3f(0.);
  if(id==${COACH}){
    let dirt=1.-smoothstep(.27,.79,detail.x);
    let lip=1.-smoothstep(.0,.021+pixel,abs(detail.x-1.177));
    let sill=1.-smoothstep(.26,.39+pixel,detail.x);
    rgb=mix(dye*vec3f(.844,.904,.969),vec3f(.206,.159,.119),dirt*(.31+.17*brush));
    rgb*=1.-.31*lip-.32*sill;
    tilt=rolled*.085+v*(.026*sin(detail.x*4.8)-.115*sill);
    rough=.244+.17*dirt-.069*wet;
    metal=.12;
    coat=.78-.43*dirt;
    let shoulder=smoothstep(.72,1.77,detail.x);
    fill=env*(.049+.32*fresnel+.067*wet)*(1.-.74*dirt)+sky*(.022+.077*shoulder)*dye;
  }else if(id>=${SCREEN} && id<=${CANOPY}){
    let bus=id<=${SEAT};
    let cab=id==${SCREEN};
    let seat=id==${SEAT};
    let hall=id==${LOBBY};
    let canopy=id==${CANOPY};
    let f=.044+.956*fresnel;
    let transmission=1.-2.*f/(1.+f);
    var reflectionGain=1.11;
    let border=select(.0,1.-smoothstep(.02,.036+width.x*.5,min(min(q.x,1.-q.x),min(q.y,1.-q.y))),cab);
    let frit=max(border,select(.0,edge*.89,detail.y>.53 && !cab && !canopy));
    let back=p-eye*(.61/max(abs(dot(eye,n)),.36));
    let along=dot(back,u);
    let reveal=smoothstep(.35,.48,abs(fract(along*.636)-.5));
    let shade=.57+.28*sin(along*2.7+back.y*.55);
    var inside=vec3f(.026,.043,.054)*sky*shade*(1.-.66*reveal);
    if(bus){
      let dash=1.-smoothstep(.05,.21,q.y);
      // The seat pair is behind the windscreen, in its rigid frame.
      // A rotating tangent dotted with map coordinates would stretch it
      // across each strip of the wraparound glass.
      let offset=dot(eye.xz,vec2f(detail.y,-detail.x))*.17;
      let head=abs(vec2f(abs(q.x-.5-offset)-.274,q.y-.291))-vec2f(.058,.093);
      let seats=1.-smoothstep(.028,.057,length(max(head,vec2f(0.))));
      inside=vec3f(.013,.029,.035)*sky*(1.-.66*dash);
      if(seat){inside=vec3f(.004,.008,.01)*day;}
      if(cab){
        inside+=vec3f(.042,.056,.064)*day*smoothstep(.26,.86,q.y);
        inside*=1.-.76*seats;
      }
    }else if(id==${WINDOW} && profile>=4){
      // Box-project the view ray in the measured bay frame. Project the
      // room faces, furniture and the voile at separate metric depths.
      // A repeated central perspective in UV space would break at grazing.
      let seed=f32(profile-4)/252.;
      let dyeKey=fract(seed*17.73);
      let sill=clamp(2.24-detail.y,.065,1.28);
      let start=vec3f((q.x-.5)*detail.x,sill+q.y*detail.y,0.);
      let across=select(-u,u,select(n.z,n.x,abs(n.x)>.5)>=0.);
      let ray=vec3f(-dot(eye,across),-eye.y,max(.015,abs(dot(eye,n))));
      let size=vec3f(max(1.43,detail.x*.5+.52),max(2.59,sill+detail.y+.28),3.1+1.36*seed);
      let bounds=select(vec3f(-size.x,0.,0.),size,ray>=vec3f(0.));
      let travel=abs(bounds-start)/max(abs(ray),vec3f(.0001));
      let dist=min(travel.x,min(travel.y,travel.z));
      let hit=start+ray*dist;
      let card=select(hit.x,hit.z-size.z*.5,travel.x<travel.z);
      let pixelSpan=clamp(pixel*(1.+dist*.49),.013,.32);
      let corner=min((size.x-abs(hit.x))+(size.z-hit.z),min(hit.y,size.y-hit.y));
      let wall=mix(vec3f(.155,.123,.082),vec3f(.113,.149,.158),dyeKey);
      let plane=select(wall,select(vec3f(.043,.027,.014),vec3f(.216,.2,.17),ray.y>0.),dist==travel.y);
      let trim=1.-smoothstep(.043,.095+pixelSpan,hit.y);
      let frame=abs(vec2f(card+.51-seed,hit.y-1.54))-vec2f(.36,.29);
      let painting=1.-smoothstep(-pixelSpan,pixelSpan,max(frame.x,frame.y));
      let back=plane*(1.-.49*trim-.62*painting)*(.52+.48*smoothstep(.04,.75,corner));
      let shelf=start+ray*(1.56/ray.z);
      let cabinet=abs(shelf.x+.63-seed)-.61;
      let furniture=(1.-smoothstep(-pixelSpan,pixelSpan,max(cabinet,shelf.y-.87)))*step(1.56,hit.z);
      let shade=length((shelf.xy-vec2f(.96-seed,1.29))*vec2f(1.,1.4));
      let lamp=(1.-smoothstep(.13,.21+pixelSpan,shade))*step(1.56,hit.z);
      let lit=lamps*smoothstep(.35,.52,fract(seed*7.39+.08));
      let bulb=mix(vec3f(1.,.486,.193),vec3f(1.,.735,.41),dyeKey);
      let bounce=sky*.54+vec3f(.163,.19,.228)*day+bulb*lit*(1.39+.87*lamp);
      let room=mix(back,vec3f(.039,.024,.016),furniture)*bounce;
      let cloth=start.xy+ray.xy*(.105/ray.z);
      let fold=cloth.x*46.+.36*sin(cloth.y*3.+seed*12.);
      let pleat=cos(fold)*(1.-smoothstep(.019,.078,pixel));
      let gap=(.084+.37*fract(seed*11.37))*detail.x;
      let hem=abs(cloth.x+(seed-.5)*.11)-gap+.024*pleat;
      let veil=smoothstep(-pixel-.016,pixel+.032,hem);
      // One fabric and one roller height for the entire measured bay.
      // Keep neighbouring flats distinct even when the panes reflect sky.
      let fabric=fract(seed*5.13+.39);
      let linen=mix(vec3f(.284,.243,.188),vec3f(.15,.188,.207),fabric)*(.89+.25*pleat);
      let voile=linen*(sky*1.03+vec3f(.56)*day+bulb*lit*.95);
      let head=(1.-q.y)*detail.y;
      let under=1.-smoothstep(.014,.108+pixel,head);
      let drop=fract(seed*9.71+.12);
      let bottom=.037+.49*smoothstep(.53,1.,drop)*min(detail.y,1.56);
      let edgeWidth=.014+pixel*.6;
      let hemBar=1.-smoothstep(.009,.021+pixel,abs(head-bottom+.014));
      let slat=.76+.13*cos((head-bottom)*154.)*(1.-smoothstep(.012,.036,pixel))-.28*hemBar;
      let shutter=1.-smoothstep(bottom-edgeWidth,bottom+edgeWidth,head);
      inside=mix(room+lamp*lit*bulb*.43,voile,veil*.84)*(1.-.61*under);
      let blind=mix(vec3f(.325,.30,.264),vec3f(.216,.24,.254),dyeKey);
      inside=mix(inside,blind*(sky+vec3f(.26)*day)*slat,shutter);
      // The rebate stays dark around each surveyed opening, including
      // when the near jamb hides the room at an oblique angle.
      let recess=1.-smoothstep(.0,.049+pixel,min(min(q.x,1.-q.x)*detail.x,min(q.y,1.-q.y)*detail.y));
      let oblique=smoothstep(.04,.63,rim);
      inside*=1.-day*(.32+.24*oblique+.25*recess);
      reflectionGain=1.48+day*(.32+1.24*oblique);
      reflectionGain*=1.-day*.74*recess;
    }else if(hall||id==${WINDOW}){
      let warm=vec3f(.123,.063,.021)*(.33+.67*night);
      let jamb=smoothstep(.27,.46,abs(fract(along*.78)-.5));
      inside+=warm*(1.-jamb)*select(.27,.98,hall);
    }
    let tint=select(vec3f(.76,.941,1.),vec3f(.46,.606,.659),bus);
    let plate=env*tint*(1.-transmission)*select(reflectionGain,.76,bus);
    fill=(inside*transmission+plate*select(1.,.51,seat))*(1.-frit*.94);
    rgb=select(vec3f(.006,.011,.014),vec3f(.002,.003,.004),bus);
    if(canopy){
      rgb=vec3f(.167,.276,.321);
      fill=env*vec3f(.218,.264,.307)+sky*.062;
    }
    ao=1.-.61*frit;
    rough=.155+.05*rim-.037*wet;
    tilt=rolled*.045;
    coat=.19;
    // The pull rails sit inside the reveal, between the actual transoms.
    // Work in metres on the surveyed opening and filter the cylinder and
    // the narrow contact beneath it separately for oblique approaches.
    if(profile==3 || (hall && detail.y<1.1)){
      let span=select(.414,.183,profile==3);
      let dx=abs(q.x-.5)*detail.x;
      let dy=q.y*detail.y-select(.822,1.324,profile==3);
      let sx=select(dx,abs(dx-.32),profile==3);
      let dist=length(vec2f(max(0.,sx-span),dy));
      let footprint=clamp(pixel*.56,.002,.048);
      let bar=1.-smoothstep(.032-footprint,.032+footprint,dist);
      let shadow=1.-smoothstep(.03,.086+footprint,length(vec2f(max(0.,sx-span),dy+.036)));
      let tintBar=select(vec3f(.93,.521,.16),vec3f(.56,.631,.686),profile==3);
      let roll=clamp(.5+dy*15.,0.,1.);
      rgb=mix(rgb,tintBar,bar);
      metal=mix(metal,.81,bar);
      tilt+=v*(roll-.5)*bar;
      fill=mix(fill*(1.-.39*shadow),tintBar*(.068+.47*roll)*(.22+.78*day),bar);
      let hand=(1.-smoothstep(.032,.153,dist))*(1.-bar);
      rough+=hand*(.083+.046*brush);
    }
  }else if(id==${TIMETABLE}){
    let margin=min(q,1.-q)*vec2f(.276,1.007);
    let lip=min(margin.x,margin.y);
    let gasket=1.-smoothstep(.001,.009+pixel,lip);
    let channel=1.-smoothstep(.0,.0017+pixel,abs(lip-.003));
    let lens=.051+.57*fresnel+.027*wet;
    rgb=art*(.87-lens)*(1.-.6*gasket);
    fill=env*vec3f(.78,.93,1.)*lens+sky*(art*(.083+.066*q.y)+.14*channel*near);
    tilt=rolled*.14+u*((q.x-.5)*.021);
    coat=.31;metal=.61*channel;rough=.164+.13*gasket-.026*wet;
  }else if(id==${COBALT}){
    let seal=1.-smoothstep(.0,.003+pixel,abs(min(q.y,1.-q.y)*detail.y-.017));
    let offset=min(q,1.-q)*detail-vec2f(.019,.032);
    let fastener=(1.-smoothstep(.004,.006+pixel,length(offset)))*near;
    rgb=mix(vec3f(.011,.074,.223),vec3f(.28,.291,.302),fastener);
    rgb*=1.+.095*brush+.18*edge-.31*seal;
    metal=.62;rough=.324+.09*brush-.069*wet;
    rolling=.81;coat=.38;
    tilt=rolled*.23+u*brush*.026+(u*offset.x+v*offset.y)*fastener*66.;
    fill=sky*vec3f(.028,.071,.105)*(.39+.67*edge+.46*rim+.83*fastener);
  }else if(id==${PLINTH}){
    // Rust collects along the recessed casting joint and around the nuts.
    let local=p.xz-vec2f(295.069,56.315);
    let foot=abs(vec2f(dot(local,vec2f(.665,-.747)),dot(local,vec2f(.747,.665))));
    let delta=foot-vec2f(.232,.158);
    let head=max(abs(delta.x),dot(abs(delta),vec2f(.5,.866)));
    let up=smoothstep(.46,.93,n.y);
    let bolt=(1.-smoothstep(.014,.016+pixel,head))*up*near;
    let washer=(1.-smoothstep(.022,.026+pixel,length(delta)))*up*near;
    let line=1.-smoothstep(.003,.008+pixel,abs(detail.x-.165));
    let toe=1.-smoothstep(.012,.097,detail.x);
    let pits=.47*grain.a+.24*grain.g+.29*grain.b;
    let oxide=smoothstep(.55,.83,pits+.21*toe+.18*line+.14*washer);
    rgb=mix(vec3f(.038,.049,.051),vec3f(.177,.071,.024),oxide);
    rgb=mix(rgb,vec3f(.178,.151,.117),bolt);
    metal=.74-.45*oxide;
    rough=.46+.16*oxide+.097*brush-.086*wet;
    ao=1.-.53*toe-.49*line-.58*(washer-bolt);
    tilt=rolled*.28+(grain.arg-.5)*.117;
    fill=sky*(.027+.069*edge+.063*bolt+.021*up)*ao;
  }else if(id==${POSTER}||id==${NOTICE}){
    let poster=id==${POSTER};
    let reveal=1.-smoothstep(.0,2.1,min(px.x,px.y));
    let print=mix(vec3f(dot(dye,vec3f(.299,.587,.114))),dye,1.13);
    rgb=max(print,vec3f(0.))*(1.-.33*reveal);
    let edgeLight=smoothstep(.56,.98,q.y)*(.32+.68*reveal);
    fill=dye*(.13+.14*night)*select(.63,1.,poster)+env*(.008+.285*fresnel+.058*edgeLight);
    coat=.05+.27*rim;
    tilt=rolled*.107;
    rough=.285-.072*wet;
  }else if(id==${MENU}||id==${ADVERT}){
    let ad=id==${ADVERT};
    let inset=select(1.,smoothstep(.037,.062,min(q.x,1.-q.x))*smoothstep(.067,.084,q.y)*
      (1.-smoothstep(.726,.746,q.y)),ad);
    rgb=mix(vec3f(.046,.063,.068),art*.21,inset);
    fill=art*vec3f(.98,.85,.67)*inset*select(.92,.78,ad)+env*(.018+.187*fresnel);
    rough=.253+.14*(1.-inset)-.065*wet;
    metal=.5*(1.-inset);
    coat=.24;
    tilt=rolled*.19;
  }else if(id==${LENS}||id==${MARKER}){
    let d=q-.5;
    let bowl=clamp(1.-dot(d,d)*3.96,0.,1.);
    let ridges=sin(43.*q.x)*sin(31.*q.y)*(1.-smoothstep(.06,.17,length(width)));
    let clear=id==${LENS};
    let lens=select(dye*vec3f(1.54,1.,.73),vec3f(.79,.904,1.),clear);
    rgb=lens*(.18+.28*bowl+.14*ridges);
    fill=lens*(.096+.44*bowl+.14*ridges)*(.25+.75*day)+sky*.049;
    metal=.36;rough=.206-.062*wet;coat=.56;
    tilt=(u*d.x+v*d.y)*.47+u*(ridges*.09);
  }else if(id==${TYRE}||id==${TRIM}){
    let rubber=id==${TYRE};
    rgb=dye*select(.73,.92,rubber);
    metal=select(.27,.0,rubber);
    rough=select(.43,.817,rubber)-.14*wet+brush*.11;
    tilt=rolled*.068;
    fill=sky*(.006+.026*rim*rim);
  }else if(id==${SIGN}){
    let retro=pow(clamp(dot(eye,sun),0.,1.),36.)*day+night*.44;
    let cell=.76+.39*grain.r;
    let arc=1.-smoothstep(0.,1.4,(.5-length(q-.5))/max(.0001,length(width)));
    let lip=select(edge,arc*near,profile==2);
    rgb=dye*(1.03+.16*lip);
    fill=dye*cell*(.23+.38*retro)+sky*(.16*lip+.112*fresnel*cell);
    rough=.39-.079*wet+brush*.024;
    metal=.092+.38*lip;
    tilt=select(rolled,(u*(q.x-.5)+v*(q.y-.5))*arc*2.,profile==2)*.25;
    coat=.29*rim*rim;
  }else if(id==${CLAY}||id==${LIME}){
    let grout=id==${LIME};
    let fleck=grain.a-.5;
    let fired=vec3f(1.09,.93,.84)+vec3f(.22,.14,.12)*brush;
    rgb=dye*select(fired,vec3f(.93,.95,.93),grout)*(1.+.21*fleck);
    tilt=rolled*.19+(u*brush+v*fleck)*.135*near;
    rough=.78+.12*brush-.19*wet;
    ao=1.-.19*edge;
    fill=sky*rgb*select(.13,.21,grout);
  }else if(id==${BEAM}||id==${JOINERY}){
    let painted=id==${JOINERY};
    let fibre=grain.b-.5;
    let varnish=select(vec3f(.52,.38,.27),vec3f(.67,1.,.92),painted);
    rgb=dye*varnish*(1.+fibre*select(.94,.32,painted));
    rough=select(.57,.356,painted)+.18*fibre-.086*wet;
    tilt=u*fibre*.14+rolled*.148;
    coat=select(.09,.21,painted);
    fill=sky*rgb*.18;
    ao=1.-.29*edge;
  }else if(id==${HOOP}||id==${VERGE}){
    let hoop=id==${HOOP};
    let foot=select(0.,1.-smoothstep(.0,.195,detail.x),hoop);
    let top=smoothstep(-.8,.9,n.y);
    rgb=select(vec3f(.069,.083,.093),vec3f(.042,.051,.056),hoop)*(1.+.21*brush);
    rough=select(.37,.32,hoop)+.059*brush+.16*foot-.069*wet;
    metal=select(.67,.54,hoop);
    rolling=.67;
    coat=.18;
    tilt=rolled*.19+u*brush*.029;
    ao=1.-.64*foot;
    fill=sky*(.01+.045*top+.084*edge+.061*fresnel)*ao;
  }else if(id==${RAIL} || id==${LINER}){
    let rail=id==${RAIL};
    let charcoal=mix(vec3f(.037,.048,.053),dye,.27);
    let frame=mix(vec3f(.61,.613,.581),dye,.62);
    let blind=select(0.,1.-smoothstep(.011,.026,pixel),!rail && detail.x>.49);
    let blade=(1.-q.y)*detail.y*149.6;
    rgb=select(frame,charcoal,rail)*(1.+.12*brush+.042*blind*cos(blade));
    metal=select(.13,.66,rail);
    rough=select(.426,.344,rail)+.078*brush-.052*wet;
    tilt=rolled*.21+v*(brush*.046+sin(blade)*.097*blind);
    ao=1.-.28*(1.-smoothstep(.015,.083+pixel,min(q.x,1.-q.x)*detail.x));
    coat=.36;
    rolling=.74;
    fill=sky*(.009+.052*edge+.037*fresnel)*ao;
  }else if(id==${OAK}){
    let growth=grain.b-.5;
    let joint=1.-smoothstep(.01,.14,min(q.x,1.-q.x));
    let face=smoothstep(.017,.062,detail.x);
    let tone=mix(vec3f(.246,.108,.046),vec3f(.49,.272,.123),detail.y);
    rgb=tone*dye*(1.+growth*.57)*(1.-.31*joint)*(.41+.59*face);
    ao=.48+.52*face;
    rough=.699-.14*wet+.16*growth;
    tilt=u*(growth*.155+.123*bevel.x);
    fill=sky*rgb*.26;
  }else if(id==${DESTINATION}){
    rgb=dye*.62;
    fill=vec3f(.84,.515,.126)*(.78+.18*night);
  }else{
    // Anisotropic Trowbridge-Reitz on the existing shadowed solar lobe.
    let wheel=id==${RIM};
    let ironwork=id==${CAST};
    let plate=id==${KICK};
    let copper=id==${CASE}||id==${BRASS};
    let soil=select(0.,1.-smoothstep(.02,.57,detail.x),id==${STEEL}||ironwork);
    let up=smoothstep(.14,.83,n.y);
    metal=select(.65,.84,wheel||copper);
    rough=select(.395,.255,wheel)+brush*.118+.151*soil-.093*wet;
    rolling=select(.73,1.,wheel||plate);
    coat=select(.21,.41,wheel);
    tilt=rolled*.237+v*(.038*brush);
    if(ironwork){
      let phase=atan2(n.z,n.x+.00001)*14.;
      let flute=sin(phase)*(1.-smoothstep(.004,.022,pixel));
      rgb=dye*vec3f(.81,.928,1.01)*(1.+flute*.205);
      rgb=mix(rgb,vec3f(.26,.126,.041),up*.53+edge*.31);
      tilt+=u*flute*.057;
      let strip=pow(abs(dot(n.xz,vec2f(.819,.574))),8.);
      fill+=vec3f(.036,.039,.043)*day*(.32+.67*strip+.2*flute);
      rough+=.075;
    }
    if(id==${FRAME}||plate){
      rgb=mix(dye,vec3f(.52,.572,.595),.54);
      fill+=rgb*sky*(.137+.086*edge);
      if(plate){rgb=vec3f(.28,.321,.358)*(.66+.39*q.y);}
    }
    if(id==${BRASS}){rgb=vec3f(.81,.476,.149);}
    if(id==${CASE}){rgb=mix(dye,vec3f(.127,.055,.024),.41);}
    if(wheel){rgb*=1.49;}
    if(id==${KIOSK}||id==${CHUTE}||id==${CARD}){
      rgb=vec3f(.058,.077,.081);
      if(id==${CHUTE}){
        let door=smoothstep(.04,.081,min(q.x,1.-q.x))*smoothstep(.07,.17,q.y)*(1.-smoothstep(.6,.7,q.y));
        rgb=mix(vec3f(.52,.56,.58),vec3f(.003),door);
      }
      if(id==${CARD}){
        let display=smoothstep(.075,.12,min(q.x,1.-q.x))*smoothstep(.51,.58,q.y)*(1.-smoothstep(.79,.84,q.y));
        rgb=vec3f(.21,.24,.25);
        fill=vec3f(.08,.53,.42)*display;
      }
    }
    rgb*=1.+brush*.24-.29*soil;
    ao=1.-.45*soil;
    fill+=sky*(.029+.137*edge+.059*rim*rim+.055*up)*select(1.,.43,ironwork);
    if(wheel||plate||copper){fill+=rgb*sky*(.108+.23*q.y);}
  }
  if(id==${RAIL} || id==${STEEL} || id==${CAST}){
    let s=dot(p,u);
    let top=smoothstep(.57,.93,n.y);
    let toe=select(0.,1.-smoothstep(.02,.45,detail.x),id!=${RAIL});
    let zone=max(edge,max(.79*top,.63*toe));
    let wear=.59*grain.a+.41*grain.g+.23*zone;
    let base=smoothstep(.876,.966,wear)*zone*near;
    let chip=smoothstep(.965,1.04,wear)*zone*near;
    let joint=select(1.,(1.-q.y)*detail.y,profile>0);
    let stream=smoothstep(.75,.98,sin(s*79.+sin(s*37.)*3.+.54*p.y));
    let rust=stream*(1.-smoothstep(.015,.39,joint))*near*(1.-top);
    let oxide=mix(vec3f(.061,.032,.019),vec3f(.217,.096,.043),smoothstep(.028,.29,joint));
    rgb=mix(rgb,vec3f(.41,.437,.407),.54*(base-chip));
    rgb=mix(rgb,oxide,max(chip,.213*rust));
    metal*=1.-.68*chip;
    rough+=.162*chip+.066*rust;
    coat*=1.-chip;
    tilt+=.013*(u*sin(5.41*s+1.23*p.y)+v*sin(7.92*p.y-.93*s));
  }
  return mat4x4f(vec4f(rgb,metal),vec4f(tilt-n*dot(n,tilt),rough),
     vec4f(fill,coat),vec4f(ao,0.,rolling,1.));
}`)

// Use explicit LOD inside the material switch. Derivatives of the common
// vertex streams are evaluated before any divergent control flow.
export function civicFinish(stage,panel,dye,shopLayers){
  const tag=panel.x.mul(255).round()
  const active=tag.greaterThanEqual(COACH)
  const timetable=tag.equal(TIMETABLE)
  const optical=tag.greaterThanEqual(SCREEN).and(tag.lessThanEqual(ADVERT)).or(timetable)
  const detail=attribute('siteFinish','vec2'),q=panel.yz
  const {night,wetness,sunDir}=stage.optics
  const layers=Fn(()=>{
    const width=fwidth(q).toVar(),pixel=fwidth(p).length().mul(.58).toVar()
    const result=shopLayers.toVar()
    const blur=aa.toVar()
    If(active,()=>{
      const reflection=vec3(0).toVar(),art=vec3(0).toVar()
      If(tag.lessThanEqual(ADVERT).or(timetable),()=>{
        // A single, continuous cubic wrap across the entire screen.
        // Silhouette, pitch and seat overlays remain in the survey mesh.
        const x=q.x.mul(2).sub(1),wrap=x.pow2().mul(x).mul(.072)
        const screen=vec3(detail.x.add(detail.y.mul(wrap)),q.y.mul(.035).add(.021),
          detail.y.sub(detail.x.mul(wrap))).normalize()
        const surface=tag.equal(SCREEN).select(screen,n)
        const ray=reflect(eye.negate(),surface)
        const street=reflectedStreet(stage,ray,surface)
        const horizon=smoothstep(-.032,.137,ray.y)
        const light=street.mul(horizon.mul(.63).add(.37))
        reflection.assign(mix(light,stage.skylight.sky.mul(.54),blur.pow2()))
        If(tag.equal(WINDOW).and(panel.w.greaterThan(3.5/255)),()=>{
          const vault=stage.skyIBL.specular(ray,blur.add(.055))
          const daylight=night.oneMinus()
          const skyline=smoothstep(-.12,.14,ray.y)
          const horizon=mix(skyline,smoothstep(-.025,.081,ray.y),daylight)
          reflection.assign(mix(street.mul(daylight.mul(-.19).add(.61)),vault,horizon))
        })
      })
      const ad=tag.equal(ADVERT)
      If(ad.or(tag.equal(MENU)).or(timetable),()=>{
        const st=ad.select(q.sub(vec2(.037,.067)).div(vec2(.926,.679)),q)
        const lod=width.length().mul(timetable.select(size*.39,size*.8)).max(1).log2()
        art.assign(texture(stage.civicAtlas,vec2(st.x,st.y.oneMinus()).clamp(.015,.985))
          .depth(timetable.select(4,ad.select(1,2)).toInt()).level(lod).rgb)
      })
      const oak=tag.equal(OAK)
      const beam=tag.equal(BEAM)
      const fibres=vec2(p.y.mul(1.86).add(p.z.mul(.067)),p.x.add(p.z).mul(.29))
      const casting=tag.equal(PLINTH).select(vec2(p.x.add(p.z).mul(4.5),p.y.mul(3.7)),plane.mul(1.47))
      const metal=tag.equal(COBALT).select(vec2(p.y.mul(.24),q.x.mul(detail.x).mul(2.4)),casting)
      const st=oak.select(vec2(q.x.mul(.123).add(detail.y),p.y.mul(.527)),beam.select(fibres,metal))
      const grain=field(stage,st).level(pixel.mul(size*1.35).max(1).log2())
      result.assign(civic(p,n,eye,panel,width,pixel,dye,detail,grain,art,reflection,
        stage.skylight.sky,sunDir,wetness,night,stage.practicals.apartments))
    })
    return result
  })().toVar()
  return {layers,civic:active.select(1,0),optical:optical.select(1,0)}
}

// The four lantern panes have split normals. Get their top and bottom
// independently of the adjacent ironwork. Leave shop pendants, lettering
// and the pharmacy cross on their original schedule and material.
export function markOpal(family,streams){
  const a=new T.BufferAttribute(new Uint8Array(2*streams.position.count),2,true)
  let base=0
  for(const {mesh} of family){
    panels(mesh,(ids,pos,normals,colours)=>{
      const c=colour(colours,ids[0])
      if(![0xe8e8d9,0xf3dbba,0xe8e5cf,0xe8e5ce,0xe4ddbb,0xdfbd8a].includes(c))return
      let min=Infinity,max=-Infinity
      for(const i of ids){min=Math.min(min,pos.getY(i));max=Math.max(max,pos.getY(i))}
      for(const i of ids)a.setXY(base+i,c===0xe8e8d9?1:.5,(pos.getY(i)-min)/Math.max(max-min,.001))
    })
    base+=mesh.geometry.attributes.position.count
  }
  streams.opal=a
}

export function opalGlass(stage,m,emission){
  const style=attribute('opal','vec2'),globe=style.x.greaterThan(.75).select(1,0)
  const {wetness,night,dusk}=stage.optics
  const day=night.add(dusk).mul(1.7).clamp().oneMinus().mul(style.x.greaterThan(.1).select(1,0))
  const sky=stage.skylight.sky
  const frost=field(stage,plane.mul(1.38)).a.sub(.5)
  const socket=smoothstep(.018,.19,style.y).oneMinus()
  const shade=style.y.mul(.48).add(.38).sub(socket.mul(.24))
  const body=vec3(1,.944,.833).mul(shade).mul(frost.mul(.067).add(1))
  const scatter=rim.pow(2).mul(.192).add(.135).mul(globe.mul(.28).add(.72))
  const air=sky.mul(smoothstep(-.12,.3,reflect(eye.negate(),n).y).mul(.52).add(.086))
  const shell=air.mul(rim.pow(5).mul(.72).add(.052)).mul(aa.oneMinus())
  const mantle=vec3(1,.748,.438).mul(scatter.add(globe.oneMinus().mul(.092))).add(shell)
    .mul(socket.mul(-.65).add(1))
  m.colorNode=mix(vec3(1),body,day)
  m.roughnessNode=mix(float(m.roughness),aa.add(frost.mul(.094)).add(.268).sub(wetness.mul(.095)),day)
  m.emissiveNode=mix(emission,mantle,day)
  satinLimit(m,day)
}

// The rail survey already supplies zinc crystallites. Layer a directional
// brushed finish onto them and reuse the terrain sampler from heritage.
export function masts(stage,above){
  const m=stage.mats.galvanised
  const grit=field(stage,plane.mul(vec2(.48,1.3))).g.sub(.5)
  const foot=smoothstep(.02,.71,above).oneMinus()
  m.colorNode=m.colorNode.mul(foot.mul(-.27).add(1)).mul(grit.mul(.14).add(1))
  m.roughnessNode=m.roughnessNode.sub(.105).add(foot.mul(.14)).add(aa).add(grit.mul(.12)).clamp(.24,.91)
  satinLimit(m)
}

// Preserve the bind-pose dirt UVs and the reading-light emissive ramp.
// Only the environment ray is in world space, after bogie articulation.
export function trainFinish(stage,source,glass){
  const m=new T.MeshPhysicalNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,source)
  const wet=stage.optics.wetness
  const specular=Fn(()=>reflectedStreet(stage,reflect(eye.negate(),n),n,glass))()
  if(glass){
    // The thin-plate IBL replaces the stock PMREM lobe. Keep direct
    // highlights and the animated saloon illumination independently.
    m.setupLightingModel=()=>new SaloonLight()
    m.color.multiply(new T.Color(.28,.44,.51))
    m.metalness=.055
    m.roughnessNode=aa.add(.178).sub(wet.mul(.052))
    const f=rim.pow(5).mul(.955).add(.045)
    m.emissiveNode=materialEmissive.add(specular.mul(vec3(.54,.806,1)).mul(f.mul(2).div(f.add(1))))
  }else{
    const rolled=field(stage,uv().mul(vec2(.71,4.7))).g.sub(.5)
    m.metalness=.415
    m.roughnessNode=aa.add(.354).add(rolled.mul(.18)).sub(wet.mul(.083))
    m.clearcoat=.67
    m.clearcoatRoughnessNode=aa.add(.208).sub(wet.mul(.06))
    m.emissiveNode=specular.mul(rim.pow(5).mul(.143).add(.024))
  }
  satinLimit(m)
  return m
}

class SaloonLight extends T.PhysicalLightingModel {
  indirectSpecular(){}
}
