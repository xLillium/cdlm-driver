import * as T from 'three/webgpu'
import {TAU,random} from './math.js'

// Original decoration for the two interiors, drawn at reading distance.
// The type and ornaments live on the paper, so a moving leaf carries its
// printing and picks up the same light as the rest of the open volume.
export function print(width,height,paint){
  if(typeof document==='undefined')return null
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  const ctx=c.getContext('2d')
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  paint(ctx,width,height)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
function rect(c,tone,x,y,w,h){
  c.fillStyle=tone
  c.fillRect(x,y,w,h)
}
function line(c,tone,weight,points){
  c.strokeStyle=tone;c.lineWidth=weight
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.stroke()
}
function disk(c,tone,x,y,r){
  c.fillStyle=tone
  c.beginPath()
  c.arc(x,y,r,0,TAU)
  c.fill()
}
function word(c,tone,font,x,y,text,w){
  c.fillStyle=tone;c.font=font
  c.fillText(text,x,y,w)
}
// Work over the dried ink, including the dark areas of the lithograph.
// Batch the flecks into paths rather than changing paint for every fibre.
function agePaper(c,w,h,seed,vellum){
  const rng=random(seed)
  for(const tone of ['#65340c1b','#fff7dd2b']){
    c.beginPath()
    for(let i=0;i<8500;i++){
      const length=rng()<.04?3+rng()*5:1.4
      c.rect(rng()*w,rng()*h,length,.5+rng())
    }
    c.fillStyle=tone
    c.fill()
  }
  if(vellum){
    // The soft ochre tide line breaks into individual torn fibres.
    for(let edge=0;edge<4;edge++){
      c.save()
      c.translate(edge===1||edge===2?w:0,edge>1?h:0)
      c.rotate(edge*TAU/4)
      const length=edge%2?h:w
      const shade=c.createLinearGradient(0,0,0,23)
      shade.addColorStop(0,'#773c188a')
      shade.addColorStop(1,'#c6862a00')
      rect(c,shade,0,0,length,23)
      c.beginPath()
      for(let x=0;x<length;x++){
        c.rect(x,0,1,2+1.5*Math.sin(.09*x)+rng()*4)
      }
      c.fillStyle='#6535176a'
      c.fill()
      for(let i=0;i<38;i++)disk(c,'#8043102b',rng()*length,7+rng()**2*57,.5+rng()*1.7)
      c.restore()
    }
  }else{
    for(const x of [0,w])for(const y of [0,h]){
      const radius=34+30*rng()
      const fade=c.createRadialGradient(x,y,0,x,y,radius)
      fade.addColorStop(0,'#8a51238a')
      fade.addColorStop(1,'#c8874900')
      rect(c,fade,x-radius,y-radius,2*radius,2*radius)
      const dx=x?-1:1,dy=y?-1:1
      line(c,'#a264325e',2,[[x,y+dy*radius],[x+dx*radius*.71,y]])
      line(c,'#ffeccc98',1,[[x,y+dy*(radius+2)],[x+dx*(radius*.71+2),y]])
    }
  }
}
function fleur(c,x,y,scale,tone){
  c.save()
  c.translate(x,y);c.scale(scale,scale)
  c.fillStyle=tone
  for(let s=0;s<2;s++){
    c.beginPath()
    c.moveTo(0,-55)
    c.bezierCurveTo(33,-17,1,-1,6,13)
    c.bezierCurveTo(14,-46,61,-15,37,8)
    c.bezierCurveTo(36,-10,17,-4,14,13)
    c.bezierCurveTo(13,25,22,32,31,24)
    c.bezierCurveTo(28,38,19,38,9,29)
    c.lineTo(0,51)
    c.closePath();c.fill()
    c.scale(-1,1)
  }
  rect(c,tone,-22,13,44,8)
  c.restore()
}
function ermine(c,x,y,scale,tone){
  c.save()
  c.translate(x,y);c.scale(scale,scale)
  c.fillStyle=tone
  for(let i=-1;i<=1;i++)disk(c,tone,i*18,i===0?-33:-18,7)
  c.beginPath()
  for(const [u,v] of [[0,-17],[-27,36],[-10,29],[0,42],[10,29],[27,36]])c.lineTo(u,v)
  c.fill()
  c.restore()
}
export function hanging(c,w,h,pale){
  const cloth=pale?'#ddcba6':'#244262',tint=pale?'#2a2430':'#daa751'
  const motif=pale?ermine:fleur
  rect(c,cloth,0,0,w,h)
  c.strokeStyle='#a65337';c.lineWidth=28;c.strokeRect(25,24,w-50,h-48)
  c.lineWidth=5;c.strokeStyle='#e2b471';c.strokeRect(11,10,w-22,h-20)
  c.strokeRect(41,40,w-82,h-80)
  for(let j=0;j<7;j++)for(let i=0;i<5;i++){
    const x=89+83*i,y=106+111*j
    if((j+i)%2===0)motif(c,x,y,.76,tint)
    else disk(c,tint,x,y,4.2)
  }
  for(let x=26;x<w-25;x+=23)for(const y of [23,h-23])disk(c,'#f1cc86',x,y,4)
  // Contrasting warp and weft are still visible in the recesses of the folds.
  for(let x=2;x<w;x+=4)rect(c,'#53443826',x,0,1,h)
  for(let y=3;y<h;y+=4)rect(c,'#fff6dc1f',0,y,w,1)
}

export function manuscript(c,w,h,page){
  const red='#9d3e2d',gold='#bb812e',ink='#3d2c21',blue='#244570'
  rect(c,'#efdbaa',0,0,w,h)
  const shade=c.createLinearGradient(0,0,w,0)
  shade.addColorStop(0,'#4e210353');shade.addColorStop(.18,'#441d0000')
  shade.addColorStop(.88,'#441d0000');shade.addColorStop(1,'#4e210342')
  rect(c,shade,0,0,w,h)
  c.strokeStyle=gold;c.lineWidth=6;c.strokeRect(26,28,w-52,h-56)
  c.strokeStyle=red;c.lineWidth=2;c.strokeRect(34,36,w-68,h-72)
  for(let i=0;i<7;i++)for(const x of [30,w-30]){
    disk(c,blue,x,81+i*90,10)
    disk(c,gold,x,81+i*90,5)
  }
  const [title,subtitle]=[['La Loire','Le grand fleuve'],['Au château','La salle des gardes'],
    ['Les lys','De France'],['L’hermine','De Bretagne']][page]
  word(c,red,'italic bold 52px Georgia, serif',w/2,104,title,w-112)
  word(c,ink,'32px Georgia, serif',w/2,166,subtitle,w-112)
  disk(c,gold,w/2,294,99);disk(c,page%2?'#f4e3ba':blue,w/2,294,90)
  if(page%2)ermine(c,w/2,294,1.65,ink)
  else fleur(c,w/2,294,1.33,'#f4c769')
  // Calligraphic ruling around the illuminated initial.
  const rng=random(34+page)
  for(let j=0;j<7;j++){
    const y=431+j*25
    let x=j<3?146:67
    line(c,'#92562666',1,[[x,y+6],[444,y+6]])
    while(x<425){
      for(let i=0;i<2+Math.floor(4*rng())&&x<434;i++){
        line(c,ink,2.9,[[x,y],[x+5,y-7-rng()*7],[x+3,y],[x+11,y-3]])
        x+=10
      }
      x+=14
    }
  }
  rect(c,blue,65,412,67,73)
  word(c,'#ffd57b','bold 64px Georgia, serif',99,451,title[0],60)
  word(c,red,'italic 28px Georgia, serif',w/2,613,['I','II','III','IV'][page],80)
  agePaper(c,w,h,8866+page,true)
}

// A pair of railway lithographs. The suspension spans and pointed slate
// turrets repeat two silhouettes the player has just passed in town.
export function poster(c,w,h,castle){
  const ink='#143348',cream='#ffefc8',coral='#bd5934',sea='#417d82'
  rect(c,cream,0,0,w,h)
  const sky=c.createLinearGradient(0,18,0,500)
  sky.addColorStop(0,castle?'#85bbba':'#ca7044')
  sky.addColorStop(1,castle?'#e7d695':'#fee3a2')
  rect(c,sky,21,21,w-42,h-42)
  disk(c,cream,361,255,81)
  word(c,ink,'bold 71px Georgia, serif',w/2,92,'LANGEAIS',432)
  word(c,ink,'24px Georgia, serif',w/2,151,'V A L   D E   L O I R E',406)
  rect(c,sea,21,468,w-42,180)
  if(castle){
    rect(c,cream,125,349,252,174)
    for(let i=0;i<7;i++)rect(c,ink,142+i*32,391,14,25)
    for(const [x,y,r] of [[133,329,56],[368,298,48],[293,378,32]]){
      rect(c,cream,x-r,y,r*2,533-y)
      rect(c,'#b67a49',x,y,r,533-y)
      for(let k=0;k<2;k++)rect(c,ink,x-17,y+27+k*58,14,28)
      c.fillStyle=ink;c.beginPath();c.moveTo(x-r-9,y+8)
      c.lineTo(x,y-2.37*r);c.lineTo(x+r+9,y+8);c.fill()
    }
    for(let j=0;j<13;j++)disk(c,j%2?sea:ink,52+j*34,534,31)
  }else{
    for(const x of [120,380]){
      rect(c,cream,x-18,314,36,207)
      rect(c,ink,x,314,18,207)
      rect(c,ink,x-23,306,46,16)
    }
    for(let i=0;i<=26;i++){
      const x=120+10*i,y=399-85*((i-13)/13)**2
      rect(c,ink,x,y,2,438-y)
    }
    c.strokeStyle=ink;c.lineWidth=7;c.beginPath()
    c.moveTo(21,412);c.lineTo(120,314);c.quadraticCurveTo(250,484,380,314)
    c.lineTo(491,421);c.stroke()
    rect(c,ink,21,430,470,16)
  }
  for(let i=0;i<13;i++)rect(c,'#fbe5ad99',42+i*77%320,565+i*5,74-i*3,3)
  rect(c,castle?ink:coral,21,641,w-42,h-662)
  word(c,cream,'italic 41px Georgia, serif',w/2,686,castle?'Le château':'Le pont suspendu',387)
  agePaper(c,w,h,castle?133:380,false)
}
