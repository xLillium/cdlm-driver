import * as T from 'three'
import {lineSegment,random} from './math.js'
import {StreetProps} from './street-props.js'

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
const fruit=[0x9cb637,0xe69d41,0xdc4025,0xacb83f,0xb72226,0xf4a236,0x608939,0xbd7539]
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

function counter(b,index,rng){
  const tone=counters[index][2],bread=index===1||index===7
  for(const x of [-1.31,1.31])for(const sign of [-1,1]){
    b.block(steel,x,.395,0,.048,1.16,.045,sign*.721)
    b.block(0x383632,x,.021,sign*.367,.078,.115,.076)
  }
  b.block(0x725335,0,.794,0,3.12,.071,.98)
  b.block(tone,0,.826,0,3.19,.042,1.032)
  for(let i=0;i<24;i++){
    const z=.513+.009*Math.sin(i*3.47)
    b.block(i%2?tone:linen,(i-11.5)*.133,.613,z,.133,.45+.027*Math.sin(i),.021)
  }
  for(let j=0;j<5;j++){
    const x=(j-2)*.608
    b.block(0x633e25,x,.865,0,.578,.038,.853)
    for(const k of [-1,1]){
      b.block(oak,x+k*.281,.95,0,.025,.165,.86)
      for(let m=0;m<2;m++)b.block(m?0xd4a263:oak,x,.903+m*.079,k*.414,.574,.062,.025)
    }
    const nx=bread?4:5, nz=bread?1:7
    for(let r=0;r<nx;r++)for(let q=0;q<nz;q++){
      const u=x+(r-(nx-1)/2)*.102+.016*(rng()-.5),v=(q-(nz-1)/2)*.101+.014*(rng()-.5)
      const y=.991+.047*rng()+.025*Math.cos(q*2.15)
      const color=rng()<.68?fruit[index]:fruit[[2,7,5,0,2,1,3,1][index]]
      if(bread){
        b.round(color,u,1.013,v,.11,.13,.711,.11,.071*rng())
        for(let t=-2;t<=2;t++)b.round(0xf6cb83,u,1.073-t*.012,t*.112,.077,.015,.022,.1,.4)
      }else{
        b.round(color,u,y,v,.107,index===3?.14:.109,.11)
        if(rng()<.16)b.round(0x45652a,u+.022,y+.059,v,.055,.014,.028,0,1.7*rng(),.47)
      }
    }
  }
  b.block(oak,0,1.13,-.39,.035,.68,.028)
  b.block(0x6a4830,0,1.449,-.38,.824,.25,.041)
}

// One atlas and one draw for all the chalk boards.
function signs(anchors){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=1024
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#28332e';ctx.fillRect(0,0,512,1024)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='italic 600 69px Georgia, serif'
  const pos=[],uv=[],indices=[]
  anchors.forEach(({x,y,z,dir},i)=>{
    ctx.fillStyle=i%2?'#ffebc1':'#fff9ec'
    ctx.fillText(counters[i][3],256,128*i+66,467)
    const start=pos.length/3
    for(const side of [-1,1])for(const h of [0,1]){
      const u=.388*side*dir,v=-.357*dir
      pos.push(x+u*c-v*s,y+1.343+h*.21,z+u*s+v*c)
      uv.push(side<0?0:1,1-(i+1-h)/8)
    }
    for(const k of [0,2,1,2,3,1])indices.push(start+k)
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

export class SundayMarket{
  active=false
  constructor(net,stage,material){
    this.net=net
    const {anchors,walls}=marketLayout(net)
    this.walls=walls
    const b=new StreetProps(),rng=random(37130)
    for(const [i,{x,y,z,dir}] of anchors.entries()){
      b.at(x,y,z,-angle+(dir<0?Math.PI:0))
      if(i>=4)canopy(b,counters[i][2])
      counter(b,i,rng)
    }
    const group=this.group=new T.Group()
    group.name='Place de l’Europe · Marché du dimanche'
    group.add(b.mesh('Étalages',material),signs(anchors))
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
