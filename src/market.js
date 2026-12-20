import * as T from 'three'
import {MeshStandardNodeMaterial} from 'three/webgpu'
import {attribute,fwidth,positionGeometry,wgslFn} from 'three/tsl'
import {lineSegment,random} from './math.js'
import {StreetProps,canvasWeave,propFinish,propNoise} from './street-props.js'

// Longitudinal axis through the five pairs of surveyed piers of Les Halles.
// Positive v points southwest. Tables, walkers and contacts share this frame.
const angle=Math.atan2(5.0062,4.2394)
const c=Math.cos(angle),s=Math.sin(angle)
export const hall=(u,v)=>[132.5+u*c-v*s,26.1+u*s+v*c]

// Sunday setting. These are representative stalls, not permanent survey data.
// Leave the central aisle, ramp, fountain and both end arches accessible.
export const counters=[
  [-4.6,-4.7,0x356345,'Pommes'],[1.9,-4.7,0xb18443,'Pains'],
  [-1,4.6,0x9e393a,'Tomates'],[6.1,4.6,0x325671,'Poires'],
  [17.6,-5.7,0x9f3537,'Fraises'],[21.6,-5.7,0x375979,'Abricots'],
  [17.5,4.25,0x447157,'Légumes'],[21.5,4.25,0xb38337,'Boulangerie']
]
const linen=0xeeddb7,steel=0xb3ada2,oak=0xaa7141

function canopy(b,tone){
  for(const x of [-1.6,1.6])for(const z of [-1.98,.65]){
    b.tube(steel,x,1.15,z,.046,2.4,.046)
    b.tube(0x484441,x,.055,z,.17,.13,.17)
    b.block(steel,x,2.24,z>.1?.4:-1.73,.038,.61,.038,z>.1?-.82:.82)
  }
  for(const z of [-2.04,.71])b.block(steel,0,2.343,z,3.54,.054,.042)
  for(let i=0;i<16;i++){
    const x=(i-7.5)*.229,t=i%2?tone:linen
    for(const k of [-1,1]){
      b.block(t,x,2.593,-.665+k*.729,.229,.025,1.562,k*.358)
      b.block(t,x,2.23,-.665+k*1.464,.229,.204,.014)
      b.round(t,x,2.137,-.665+k*1.464,.235,.164,.019)
    }
  }
}

// The Baku file is an exploded catalogue. Only its local, metre-scale
// geometries are used here. Instance them into the same opaque batch as
// the stalls so a leaf or a dial tick never costs a separate draw.
const cloth=.847,clothCentre=.826
const baker=i=>i===1||i===7
const slateHeight=i=>cloth+(baker(i)?.064:.15)
// Small slates are part of the Sunday set dressing. Each entry is
// the crate number, a caption and an illustrative price in euros.
const breadCards=[[1,'Campagne','3,20'],[3,'Tradition','1,30']]
const cards=[
  [[1,'Golden · kg','2,30'],[2,'Gala · kg','2,60']],breadCards,
  [[2,'Le kilo','3,50']],[[3,'Le kilo','2,90']],
  [[1,'La barquette','3,80']],[[2,'Le kilo','4,50']],
  [[1,'Carottes · kg','1,90'],[2,'Courgettes · kg','2,40']],breadCards
]
const shades=[0xffffff,0xffeee0,0xebe4c2,0xf2f5df,0xe4cda9]
const kinds=['Gala',null,'Tomate','Poire','Fraise','Abricot',null,null]

function bakery(b,goods,x,j,rng){
  const put=(shape,u,v,y,k,pitch,turn,roll=0)=>
    b.put(goods[shape],shades[Math.floor(5*rng())],x+u,cloth+y,v,k,k,k,pitch,turn,roll)
  if(j===0||j===4){
    b.put(goods.Vannerie,0xffffff,x,cloth,-.064,1,1,1)
    // Fan long loaves out above the rim, keeping their heels in the basket.
    for(let i=-1;i<=1;i++)for(let m=-1.5;m<=1.5;m++){
      put('Tradition',i*.096,m*.104-.06,.022,.84+.22*rng(),
        m*.126-.042+rng()*.055,rng()*1.7-.85,-i*.117+.058*(rng()-.5))
    }
    return
  }
  b.put(goods.Plateau,0xffffff,x,cloth,0,1,1,1)
  if(j===2){
    for(let i=-1;i<=1;i++)for(let m=-1.5;m<=1.5;m++){
      put('Croissant',i*.166,m*.157,.031,1.04+.095*rng(),0,(rng()-.5)*.51)
    }
  }else if(j===1){
    for(let i=-1;i<=1;i+=2)for(let k=-1;k<=1;k++){
      put('Campagne',i*.127,k*.23,.030,.94+.06*rng(),0,(rng()-.5)*.46)
    }
  }else{
    for(let i=0;i<6;i++)put('Tradition',(i-2.5)*.084,.325,.061,.93+.1*rng(),-Math.PI/2,0,(rng()-.5)*.5)
  }
}

function vegetables(b,goods,x,j,rng){
  const carrot=j%2===1,veg=carrot?goods.Carotte:goods.Courgette
  for(let i=0;i<7;i++)for(let v=-1;v<=1;v++){
    const k=.93+rng()*.13
    b.put(veg,shades[(i+j)%4],x+(i-3)*.07,cloth+(carrot?.108:.116),v*.245-.106+.03*(rng()-.5),
      k,k,k,Math.PI/2+.088*(rng()-.5),.14*(rng()-.5),rng()*1.9)
  }
}

function greengrocer(b,goods,x,j,index,rng){
  if(index===3&&j===0){
    b.put(goods.Balance,0xffffff,x,cloth,.17,1,1,1,0,.16)
    for(const k of [-1,1])b.put(goods.Sachet,k>0?0xffffff:0xdfcfac,x+k*.114,cloth,-.17,k>0?.95:.85,k>0?1:1.2,1,0,k*.06)
    return
  }
  b.put(goods.Cagette,0xffffff,x,cloth,0,1,1,1)
  if(index===6)return vegetables(b,goods,x,j,rng)
  const kind=index===0&&j%2?'Golden':kinds[index],berry=index===4
  if(berry){
    for(const k of [-.126,.126])for(const v of [-.241,0,.241]){
      b.put(goods.Barquette,0xffffff,x+k,cloth+.086,v,1,1,1)
      for(let m=-1;m<=1;m++)for(let n=-1;n<=1;n++){
        const size=.96+.16*rng()
        b.put(goods.Fraise,shades[Math.floor(rng()*4)],x+k+m*.069,
          cloth+.102+((n+m)%2===0?.025:0),v+n*.066,size,size,size,.81*rng(),rng()*6,.11)
      }
    }
    return
  }
  const cols=5,rows=7,step=.101
  const height=kind==='Poire'?.066:.057
  // Offset the upper layer into the gaps between four fruits. Leave
  // part of the bed uncovered so every crate has a different silhouette.
  for(let layer=0;layer<=1;layer++)for(let i=0;i<cols-layer;i++){
    for(let q=0;q<rows-layer;q++){
      const u=i-(cols-layer-1)/2,z=q-(rows-layer-1)/2
      if(layer&&(rng()<.45||z>rows*.25))continue
      const k=(kind==='Abricot'?1.12:1)*(.93+.12*rng())
      const turn=rng()*Math.PI*2
      b.put(goods[kind],shades[Math.floor(rng()*5)],x+(u+.09*(rng()-.5))*step,
        cloth+.085+layer*height,(z+.13*(rng()-.5))*step,k,k,k,
        (rng()-.5)*.36,turn,(rng()-.5)*.28)
    }
  }
}

function plaque(b){
  b.block(oak,0,1.153,-.440,.035,.637,.028)
  b.block(0x73432a,0,1.449,-.413,.836,.269,.046)
  for(const s of [-1,1]){
    b.block(0xb27943,0,1.449+s*.117,-.381,.817,.021,.022)
    b.block(0xb27943,s*.399,1.449,-.381,.02,.217,.022)
  }
}

function lettering(ctx,index){
  ctx.save()
  ctx.translate(192,index*128+64)
  ctx.scale(.75,1)
  ctx.strokeStyle='#d5b875';ctx.lineWidth=1.6
  ctx.strokeRect(-244,-54,488,108)
  ctx.beginPath()
  for(const dir of [-1,1])for(const side of [-1,1]){
    ctx.moveTo(dir*217,side*46)
    ctx.quadraticCurveTo(dir*219,side*33,dir*236,side*33)
  }
  ctx.stroke()
  const name=counters[index][3]
  ctx.fillStyle=index%2?'#ffebc1':'#fff9ec'
  ctx.font='italic 600 72px Georgia, serif'
  ctx.fillText(name,0,3,378)
  for(const side of [-1,1]){
    ctx.save()
    ctx.translate(208*side,0);ctx.scale(side,1);ctx.rotate(.31)
    ctx.strokeStyle='#daba76';ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(0,31);ctx.lineTo(0,-29);ctx.stroke()
    ctx.fillStyle=baker(index)?'#efd398':'#b4ce8d'
    for(let i=0;i<5;i++)for(const d of [-1,1]){
      ctx.beginPath();ctx.ellipse(6*d,16-9*i,2.7,7,-d*.78,0,2*Math.PI);ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}

function counter(b,index,rng,goods){
  const tone=counters[index][2],bread=baker(index)
  for(const x of [-1.31,1.31])for(const sign of [-1,1]){
    b.block(steel,x,.395,0,.048,1.16,.045,sign*.721)
    b.block(0x383632,x,.021,sign*.367,.078,.115,.076)
  }
  b.block(0x725335,0,.794,0,3.12,.071,.98)
  b.block(tone,0,clothCentre,0,3.19,.042,1.032)
  // The checked cloth uses a two-colour weave. Read the original mask
  // on every pass so dyeing one skirt cannot affect the following stall.
  const skirt=goods.Toile,paint=skirt.attributes.color
  const warp=new T.Color(tone),weft=new T.Color(linen),mix=new T.Color()
  for(let i=0;i<paint.count;i++){
    mix.copy(warp).lerp(weft,goods.weave.getX(i))
    paint.setXYZ(i,mix.r,mix.g,mix.b)
  }
  b.put(skirt,0xffffff,0,0,0,1,1,1)
  for(let j=0;j<5;j++){
    const x=(j-2)*.608
    if(bread)bakery(b,goods,x,j,rng)
    else greengrocer(b,goods,x,j,index,rng)
  }
  // The brass clips sit over the outer slat, clear of the food.
  for(const [j] of cards[index]){
    const x=(j-2)*.608,y=slateHeight(index)
    b.block(0xbc9a62,x,y+.007,.412,.027,.049,.015)
    b.block(0x564633,x,y,.425,.196,.1,.014)
  }
  plaque(b)
}

// One atlas and one draw for all the chalk boards.
function signs(anchors){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=1024
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#28332e';ctx.fillRect(0,0,512,1024)
  ctx.textAlign='center';ctx.textBaseline='middle'
  const pos=[],uv=[],indices=[]
  anchors.forEach(({x,y,z,dir},i)=>{
    lettering(ctx,i)
    function board(offset,level,depth,width,height,left,top,w,h){
      const start=pos.length/3
      for(const side of [0,1])for(const up of [0,1]){
        const u=(offset+(side-.5)*width)*dir,v=depth*dir
        pos.push(x+u*c-v*s,y+level+(up-.5)*height,z+u*s+v*c)
        uv.push((left+w*side)/512,1-(top+h*(1-up))/1024)
      }
      for(const k of [0,2,1,2,3,1])indices.push(start+k)
    }
    board(0,1.448,-.389,.776,.21,0,i*128,384,128)
    cards[i].forEach(([j,label,price],k)=>{
      const row=i*128+k*64
      ctx.fillStyle='#192623';ctx.fillRect(384,row,128,64)
      ctx.fillStyle='#f8eaca';ctx.font='italic 600 18px Georgia, serif'
      ctx.fillText(label,448,row+15,114)
      ctx.fillStyle='#fffef1';ctx.font='bold 34px Georgia, serif'
      ctx.fillText(price+' €',448,row+43,114)
      board((j-2)*.608,slateHeight(i),.433,.185,.09,385,row+1,126,62)
    })
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map,roughness:.88}))
  mesh.receiveShadow=true
  return mesh
}

export function marketLayout(net){
  const anchors=[],walls=[]
  for(const [u,v] of counters){
    const [x,z]=hall(u,v),y=net.height(x,z),dir=-Math.sign(v)
    anchors.push({x,y,z,dir})
    function barrier(a,b,d,e){
      const ring=[hall(a,d),hall(b,d),hall(b,e),hall(a,e)]
      const obj={id:'Étal',ring,base:y-.12,top:y+1.61}
      ring.forEach((p,i)=>walls.push(lineSegment(...p,...ring[(i+1)%4],obj)))
    }
    barrier(u-1.6,u+1.6,v-.53,v+.53)
    if(u>14)for(const du of [-1.6,1.6])for(const dv of [-1.98,.65]){
      const X=u+du,Z=v+dv*dir
      barrier(X-.06,X+.06,Z-.06,Z+.06)
    }
  }
  return {anchors,walls}
}

// The undyed stock (including fruit, dial lettering and the price clips)
// bypasses the cloth, crate and enamel work in the same opaque draw.
const marketFinish=wgslFn(`
fn marketFinish(local: vec4f, rgb: vec3f, px: f32, wet: f32) -> mat3x3f {
  let p = local.xyz;
  var dye = vec3f(1.);
  var deposit = vec3f(0.);
  var surface = vec3f(.76,0.,0.);
  if (local.w>.5 && local.w<2.5) {
    let roof = local.w<1.5;
    let hanging = select(p.y<.804 || p.z>.516,p.y<2.33,roof);
    let st = select(p.xz,p.xy,hanging);
    let hem = select(p.y-.385,p.y-2.084,roof);
    return canvasWeave(st,hem,px,wet);
  } else if (local.w>2.5 && local.w<3.5 && rgb.r>rgb.b*1.9) {
    let x = p.x-.608*round(p.x/.608);
    let y = p.y-.847;
    let side = abs(x)>.269 && abs(p.z)<.396;
    let along = select(p.x,p.z,side);
    let across = select(y,p.z,y<.032 && abs(x)<.267 && abs(p.z)<.393);
    let knot = propNoise(vec2f(along*6.,across*25.));
    let fibre = sin(428.*across+5.1*knot+2.*sin(along*8.))*(1.-smoothstep(.004,.019,px));
    let stain = (1.-smoothstep(.011,.081,y))*(.36+.64*knot);
    let end = smoothstep(.207,.279,abs(x))*smoothstep(.321,.41,abs(p.z));
    dye = vec3f(1.+.077*fibre-.196*stain-.126*end)+vec3f(-.097,-.031,.065)*knot;
    deposit = vec3f(.024,.022,.017)*knot;
    surface = vec3f(.73+.089*knot+.054*stain,0.,.128*fibre+.21*knot);
  } else if (local.w>3.5 && rgb.r>5.*rgb.g && rgb.r<.32 && p.y<1.214) {
    let height = p.y-.847;
    let dirt = propNoise(p.xy*54.);
    let rim = max(1.-smoothstep(.025,.083,height),smoothstep(.287,.355,height));
    let chip = smoothstep(.68,.92,propNoise((p.xy+p.zz*.41)*237.))*rim;
    dye = vec3f(1.-.78*chip-.081*dirt);
    deposit = vec3f(.056,.041,.028)*chip;
    surface = vec3f(.324+.084*dirt+.17*chip-.038*wet,.116+.46*chip,.21*dirt-.19*chip);
  }
  return mat3x3f(dye,deposit,surface);
}`,[canvasWeave,propNoise])

function stallMaterial(stage){
  const m=new MeshStandardNodeMaterial({name:'Marché · lin, cagettes et balance'})
  return propFinish(m,marketFinish(attribute('stall','vec4').mul(4),attribute('color','vec3'),
    fwidth(positionGeometry).length(),stage.optics.wetness))
}

export class SundayMarket{
  active=false
  constructor(net,stage,material,parts){
    this.net=net
    const {anchors,walls}=marketLayout(net)
    this.walls=walls
    const goods={...parts,weave:parts.Toile.attributes.color,Toile:parts.Toile.clone()}
    const gpu=stage.backend==='WebGPU'
    function surface(shape,color,y){
      if(y>2 && color!==steel)return 1
      if(shape===goods.Toile || y===clothCentre)return 2
      if(shape===goods.Cagette || shape===goods.Plateau)return 3
      if(shape===goods.Balance)return 4
    }
    const b=new StreetProps(gpu?surface:null),rng=random(37130)
    for(const [i,{x,y,z,dir}] of anchors.entries()){
      b.at(x,y,z,-angle+(dir<0?Math.PI:0))
      if(i>=4)canopy(b,counters[i][2])
      counter(b,i,rng,goods)
    }
    const group=this.group=new T.Group()
    group.name='Place de l’Europe · Marché du dimanche'
    group.add(b.mesh('Étalages',gpu?stallMaterial(stage):material),signs(anchors))
    group.visible=false
    stage.scene.add(group)
  }
  canOpen(p,margin){
    if(!p||this.active)return true
    const x=p.x-132.5,z=p.z-26.1
    const u=x*c+z*s,v=z*c-x*s
    for(const [a,b] of counters){
      if(Math.abs(u-a)<1.76+margin&&Math.abs(v-b)<(a>14?2.1:.58)+margin)return false
    }
    return true
  }
  set(active){
    if(active===this.active)return
    this.active=active
    this.group.visible=active
    const grid=this.net.walls
    if(active){
      for(const edge of this.walls)grid.segment(edge,3.8)
    }else{
      // Remove only our segments. Other props share these broadphase cells.
      const ours=new Set(this.walls)
      for(const bucket of grid.buckets.values()){
        for(let i=bucket.length-1;i>=0;i--)if(ours.has(bucket[i]))bucket.splice(i,1)
      }
    }
  }
}
