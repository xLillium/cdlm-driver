// Three pieces of optical type, composed at the native render size. The
// matte on the first line follows the upper cable in the wide river crossing.
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
const odyssey=process.env.CUT==='odyssey'
const root=resolve(odyssey?'artifacts/tmp/odyssey':'artifacts/tmp/rive-film')
const {createCanvas,loadImage,GlobalFonts}=createRequire(resolve('artifacts/tmp/rive-film/package.json'))('@napi-rs/canvas')
for(const family of ['Georgia','Bahnschrift'])if(!GlobalFonts.families.some(f=>f.family===family))throw Error('Missing '+family)
const roundel=await loadImage(Buffer.from(readFileSync('public/mark.svg','utf8').replace('<svg ','<svg width="336" height="336" ')))
const paper='#fff8e9',ink='#101d1e'
const s=4/3
const smooth=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x))
const out=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3)
const curve=(i,a,b)=>smooth((i-a)/(b-a))
const lerp=(a,b,t)=>a+(b-a)*t
const C=(w,h)=>createCanvas(Math.round(w*s),Math.round(h*s))
function text(ctx,msg,x,y,px,spacing=0,font='serif',color=paper){
  ctx.fillStyle=color
  ctx.font=(font==='ital'?'italic ':'')+px+'px '+(font==='sans'?'Bahnschrift':'Georgia')
  ctx.letterSpacing=spacing+'px'
  ctx.fillText(msg,x,y)
  return x+ctx.measureText(msg).width
}
function pair(ctx,x,y,parts,size,tracking,color){
  for(const [msg,font]of parts)x=text(ctx,msg,x,y,size,tracking,font,color)
}
// Point samples measured on the unclipped cable at x 165 and 1088.
const cable=[[68,25,222],[72,75,241],[76,113,257],[80,152,274],
  [84,192,289],[88,225,303],[92,252,316],[96,271,329],[100,289,341],
  [104,306,353],[108,322,364],[112,337,375],[116,351,385],[120,365,394],[124,377,403]]
function first(c,i){
  if(i<68||i>=239)return
  if(i<124){
    const j=Math.floor((i-68)/4),v=(i-cable[j][0])/4
    const a=lerp(cable[j][1],cable[j+1][1],v)-2.4,b=lerp(cable[j][2],cable[j+1][2],v)-2.4
    const m=(b-a)/923
    c.beginPath();c.moveTo(0,0);c.lineTo(1400,0);c.lineTo(1400,b+m*312);c.lineTo(0,a-m*165);c.closePath();c.clip()
  }
  c.globalAlpha=1-curve(i,212,237)
  c.translate(185-(i-98)*.264,341+(i-98)*.126)
  const scale=1-.00034*(i-90)
  c.scale(scale,scale)
  pair(c,0,0,[['I know a ','serif'],['shortcut.','ital']],114,-5.17,ink)
}
function reply(c,i){
  if(i>135)return
  // The return stroke of the same suspension cable takes the reply away.
  if(i>=80){
    const q=i-80, y=704-7.41*q-.0374*q*q, m=-.752+.00214*q
    c.beginPath();c.moveTo(0,0);c.lineTo(756,0);c.lineTo(756,y+m*591);c.lineTo(0,y-m*165);c.closePath();c.clip()
  }
  c.globalAlpha=curve(i,1,18)*(1-curve(i,121,135))
  c.translate(171-23*i/149,319+18*(1-out(i/30))-i*.183)
  const scale=1+.00033*i
  c.scale(scale,scale)
  c.shadowBlur=22;c.shadowOffsetY=3;c.shadowColor='rgba(6,14,20,.62)'
  pair(c,0,0,[['I ','serif'],['never','ital']],132,-5.6,paper)
  c.globalAlpha*=curve(i,6,24)
  text(c,'take it.',-2,130+(1-out((i-5)/26))*18,132,-5.6)
}
function brand(c,i){
  const grad=c.createLinearGradient(-84,415,1160,415)
  for(const [x,a]of [[0,.89],[.24,.81],[.47,.72],[.64,.57],[.77,.27],[.88,.063],[1,0]])grad.addColorStop(x,'rgba(4,21,24,'+a+')')
  c.fillStyle=grad;c.globalAlpha=.72+.28*curve(i,0,25);c.fillRect(0,0,1920,1080)
  c.translate(151-i*.032,0)
  c.shadowBlur=13;c.shadowOffsetY=2;c.shadowColor='rgba(14,18,16,.22)'
  c.globalAlpha=curve(i,-2,21)
  const dx=16*(1-out(i/35))
  c.drawImage(roundel,5,255+dx,75,75)
  text(c,'RIVE 37 GT',107,307+dx,36,8.75,'sans')
  c.save()
  const push=1+.00008*i
  c.scale(push,push)
  c.globalAlpha=curve(i,0,22)
  text(c,'Langeais',-5,523+22*(1-out(i/42)),188,-7.7)
  c.restore()
  c.globalAlpha=curve(i,14,39)
  text(c,'Take the long way home.',7,660+15*(1-out((i-12)/42)),54,-1.7,'ital')
  c.globalAlpha=curve(i,32,55)
  const base=832+13*(1-out((i-28)/37))
  const x=text(c,'Play free at ',7,base,40,-.8,'sans','#d7ded6')
  text(c,'cdlm-driver.vercel.app',x,base,40,-.8,'sans')
}
const cards=[
  {id:'ink',width:1224,height:432,n:240,render:first,test:[86,96,107,132,195,223]},
  {id:'topcard',width:756,height:576,n:150,render:reply,test:[12,29,60,90,104,116]},
  {id:'home',width:1200,height:1080,n:240,render:brand,test:[14,30,50,80,164,239]}
]
const proof=process.argv.includes('--proof')
const pad=n=>String(n).padStart(4,'0')
for(const {id,width,height,n,render,test} of cards){
  if(process.argv.includes('--home')&&id!=='home')continue
  if(process.argv.includes('--bridge')&&id==='home')continue
  const dir=join(root,proof?'proof':'titling',id)
  mkdirSync(dir,{recursive:true})
  const layer=C(width,height)
  const c=layer.getContext('2d')
  for(const i of proof?test:Array.from({length:n},(_,i)=>i)){
    c.clearRect(0,0,layer.width,layer.height)
    c.save();c.scale(s,s);render(c,i);c.restore()
    if(proof){
      const still=await loadImage(join(root,'master',id,pad(i)+'.jpg'))
      const a=createCanvas(1280,720),b=a.getContext('2d')
      b.drawImage(still,0,0,1280,720)
      b.drawImage(layer,0,0,layer.width/2,layer.height/2)
      writeFileSync(join(dir,pad(i)+'.jpg'),a.toBuffer('image/jpeg',96))
    }else{
      writeFileSync(join(dir,pad(i)+'.png'),layer.toBuffer('image/png'))
    }
  }
  console.log(id,layer.width,layer.height)
}
