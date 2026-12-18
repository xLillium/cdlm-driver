// Langeais. Local metres, +X along the street, -Y towards the viewer.
// Each grade array samples the pavement at equal intervals along one edge.
import {Front, PAL} from './langeais_kit.js'

const {PI,sin,cos,sqrt}=Math
const white=0xefe9dc, chalk=0xe7d9c1, cream=0xd5cbbc, blue=0x596573
const grey=0x9a9587, lead=0x44454a, olive=0x65746d, walnut=0x654638
const shop=0x494951, trim=0x595860, inset=0x37373f

class House extends Front {
  constructor(w,h,grades,col=PAL.crepiWarm,mat='crepi'){
    super()
    Object.assign(this,{w,h,grades,col,mat,holes:[]})
  }
  ground(x){
    const t=x/this.w*(this.grades.length-1)
    const i=Math.min(Math.floor(t),this.grades.length-2)
    return this.grades[i]+(this.grades[i+1]-this.grades[i])*(t-i)
  }
  // Mitre the inside corners to the surveyed party walls. The grade skirt
  // stays below the lowest opening even on the steep Impasse Gohuau.
  finish({left=0,right=0,pipe=null,dentils=false,gable=false}={}){
    const {w,h,holes}=this
    const base=Math.min(...this.grades)-.19
    const wall=this.mesh(this.col,this.mat),begin=wall.pos.length
    this.wall(w,h,holes,0,base,this.mat,this.col)
    const low=Math.min(...holes.map(b=>b[1]))-.085
    for(let i=begin;i<wall.pos.length;i+=3){
      const x=wall.pos[i],y=wall.pos[i+1]
      if(wall.pos[i+2]<base)wall.pos[i+2]=Math.min(low,this.ground(x)-.19)
      if(x===0)wall.pos[i]+=left*y
      if(x===w)wall.pos[i]+=right*y
    }
    const doors=holes.filter(([x,z])=>z<this.ground(x)+.52).sort((a,b)=>a[0]-b[0])
    let l=.028
    for(const [x,,a] of [...doors,[w,0,0]]){
      const r=x-a/2-.028
      if(r>l+.08){
        const n=Math.ceil((r-l)/1.15)
        for(let i=0;i<n;i++){
          const u=l+(r-l)*i/n,v=l+(r-l)*(i+1)/n
          const p=this.ground(u),q=this.ground(v)
          this.mesh(i%3===0?0xc2b59f:0xc9bca6,'mineral').addPrismXZ(
            [[u,p-.105],[v-.006,q-.105],[v-.006,q+.397],[u,p+.397]],-.032,.008)
        }
      }
      l=x+a/2+.028
    }
    if(!gable){
      this.drip(w/2,-.06,h-.24,w-.164)
      this.box(w/2,-.131,h-.061,w-.014,.239,.116,PAL.zinc,'iron')
      if(dentils){
        const n=Math.floor(w/.255)
        for(let i=0;i<n;i++)this.stone(w*(i+.5)/n,-.095,h-.33,.105,.204,.186,PAL.ivory)
      }
      if(pipe!==null)this.pipe(pipe,h,this.ground(pipe)-.084)
    }
    return this
  }
  frame(x,y,z,w,h,b,d,c,m='paint'){
    const rings=[[0,-1],[b,-1],[b,1],[0,1]].map(([r,v])=>
      [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>[x+s*(w/2-r),y+v*d/2,z+t*(h/2-r)]))
    this.mesh(c,m).addLoft(rings,{closedLoop:true})
  }
  // A pair of vertical-board shutters with pintles and two strap hinges.
  leaves(x,z,w,h,c,gap=.017){
    for(const s of [-1,1]){
      const a=w/2-gap,u=x+s*(w/2-a/2)
      this.box(u,.051,z+h/2,a,.065,h-.011,c)
      for(let j=1;j<5;j++)this.box(u+a*(j/5-.5),.016,z+h/2,.009,.011,h-.018,lead)
      for(const t of [.144,.856]){
        this.box(u+s*.039,.009,z+h*t,a-.058,.022,.031,lead,'iron')
        this.box(x+s*w/2,-.01,z+h*t,.031,.047,.096,PAL.iron,'iron')
      }
    }
  }
  light(x,z,w,h,{closed,open,bars=false,rail=false,fold=false,head=false,frame=white}={}){
    this.holes.push([x,z,w,h])
    this.sash(x,z,w,h,w<.78?1:2,frame)
    this.drip(x,0,z-.121,w+.147)
    for(const s of [-1,1])this.stone(x+s*(w+.136)/2,.019,z+h/2,.135,.117,h+.038,chalk)
    this.stone(x,.02,z+h+.072,w+.278,.121,.149,chalk)
    if(head){
      this.frame(x,-.045,z+h/2,w+.264,h+.26,.045,.068,cream,'mineral')
      this.drip(x,-.036,z+h+.158,w+.463)
      this.stone(x,-.061,z+h+.072,.19,.083,.237,PAL.ivory)
    }
    if(closed)this.leaves(x,z,w,h,closed)
    if(open)this.shutters(x,z,w,h,{col:open,slatCol:cream,hingeCol:grey})
    if(fold)for(const s of [-1,1]){
      const u=x+s*(w/2-.058)
      this.box(u,.065,z+h/2,.1,.183,h-.025,olive)
      this.box(u,-.033,z+h/2,.016,.027,h-.032,lead)
    }
    if(bars){
      const n=Math.ceil(w/.167)
      for(let j=1;j<n;j++)this.box(x+w*(j/n-.5),.046,z+h/2,.018,.019,h+.018,lead,'iron')
      for(const t of [.23,.76])this.box(x,.042,z+h*t,w,.025,.023,lead,'iron')
    }
    if(rail){
      for(const t of [.048,.172,.315])this.box(x,-.105,z+t,w+.059,.024,.027,frame,'iron')
      for(const s of [-1,1]){
        this.box(x+s*w*.39,-.105,z+.18,.026,.026,.306,frame,'iron')
        this.box(x+s*w*.39,.013,z+.312,.027,.257,.027,frame,'iron')
      }
    }
  }
  entry(x,b,w,h,c=olive){
    this.holes.push([x,b,w,h])
    this.box(x,.208,b+h/2,w+.015,.061,h+.018,c)
    const top=b+h-.432
    this.frame(x,.147,b+(h-.442)/2,w-.013,h-.436,.09,.075,c)
    for(const s of [-1,1]){
      this.stone(x+s*(w+.157)/2,.014,b+h/2,.156,.15,h+.034,chalk)
      for(const t of [.245,.709])this.frame(x+s*w*.202,.161,b+(h-.441)*t,
        w*.343,(h-.44)*(t<.5?.312:.486),.028,.051,c)
    }
    this.stone(x,.01,b+h+.097,w+.31,.17,.197,PAL.ivory)
    this.box(x,.153,top+.211,w-.111,.031,.324,PAL.glass,'glass')
    for(const s of [-1,0,1])this.box(x+s*w*.21,.122,top+.211,.021,.055,.334,c)
    this.box(x,.152,top,w,.08,.066,c)
    this.tube([[x-w*.298,.117,b+1.041],[x-w*.298,.036,b+1.041],[x-w*.193,.036,b+1.041]],.022,PAL.brass,'iron',7)
    this.stone(x,.063,b-.085,w+.071,.328,.17,PAL.ash)
  }
  // Lucarnes with zinc cheeks cut into the slope and a real recessed sash.
  lucarne(x,z,w=1.27,h=1.31,style='point'){
    const a=w/2,rise=style==='point'?.414:.164
    const apex=z+h+rise
    this.box(x,.875,z+h/2-.109,w,1.421,h+.249,PAL.slate,'matte')
    this.frame(x,.025,z+h/2,w,h,.126,.182,chalk,'mineral')
    this.sash(x,z+.131,w-.252,h-.252,2,white,.069)
    this.drip(x,-.04,z-.052,w+.07)
    this.mesh(chalk,'mineral').addPrismXZ([[x-a,z+h],[x+a,z+h],[x,apex]],-.058,1.653)
    if(style==='flat'){
      this.drip(x,-.115,z+h,w+.162)
      this.box(x,.749,apex+.01,w+.384,1.937,.078,PAL.zinc,'iron')
    }else{
      for(const s of [-1,1]){
        this.mesh(PAL.slate,'matte').addStrokeXZ(x+s*(a+.101),z+h-.039,x,apex+.027,.045,-.156,1.804)
        this.mesh(PAL.ivory,'mineral').addStrokeXZ(x+s*(a+.051),z+h-.025,x,apex+.011,.042,-.177,-.104)
      }
      this.stone(x,-.051,z+h-.023,w+.183,.208,.089,PAL.ivory)
    }
  }
}

function sept(){
  const f=new House(11.454693,4.319,[0,-.021,-.054,-.153,-.294,-.339],0xe9e0cf)
  for(const x of [1.451,3.737,7.898,10.06])f.light(x,1.174,1.021,1.619,{bars:true})
  f.entry(5.847,.314,1.169,2.542,0x645650)
  f.drip(5.847,-.063,3.063,1.617)
  f.box(6.898,-.065,1.179,.313,.145,.372,olive)
  f.box(6.898,-.146,1.253,.232,.023,.042,lead)
  return f.finish({left:-.06003,right:-.12005,pipe:10.986})
}

function bis(){
  const f=new House(9.126883,4.358,[0,-.007,-.016,-.026,-.04,-.06],0xdacdb5)
  f.light(1.622,.926,1.062,1.723,{closed:0x938a76})
  f.entry(3.684,.117,1.041,2.407,walnut)
  f.light(6.902,.894,1.116,1.792,{bars:true})
  f.box(4.799,-.027,1.158,.44,.085,.276,cream)
  f.box(4.799,-.074,1.217,.319,.021,.031,lead)
  return f.finish({left:-.0213,right:-.08624,pipe:8.897})
}

function hotel(){
  const f=new House(9.65,8.028,[0,.082,.07,.051,.045,.043],0xdfd5c1,'stone')
  for(const [j,x] of [1.56,4.596,7.694].entries()){
    if(j===1){
      f.entry(x,.201,1.411,3.016,0x425955)
      f.drip(x,-.08,3.417,1.964)
      for(const s of [-1,1])f.stone(x+s*.851,-.045,1.824,.203,.18,3.191)
    }else f.light(x,1.012,1.31,2.089,{head:true,fold:true})
    f.light(x,4.484,1.351,2.291,{head:true,fold:true})
    f.balcony(x,4.498,1.384,{h:j===1?.808:.544})
    for(const s of [-1,1])f.stone(x+s*.487,-.112,4.282,.128,.202,.227,cream)
    f.lucarne([1.345,4.475,7.599][j],7.994,1.52,j===1?2.16:1.946)
  }
  for(const z of [3.806,7.497]){
    f.stone(4.825,-.023,z,9.638,.136,.128,chalk)
    f.drip(4.825,-.064,z+.037,9.478)
  }
  for(const s of [-1,1])f.quoins(s<0?.044:9.606,.462,7.469,{side:-s})
  return f.finish({left:.19759,pipe:9.393,dentils:true})
}

// The last 1.789 m of no. 5 belongs to the lower roof at no. 5 bis.
function wicket(){
  const f=new House(1.788968,3.834,[.045,.042],PAL.crepiOchre)
  f.entry(.907,.167,1.043,2.246,0x6b6660)
  return f.finish({right:-.0461})
}

function angle(){
  const f=new House(14.420125,9.697,[0,.098,.201,.308,.414,.512,.607,.698,.78,.852,.911,.96,.997,1.017,1.003],
    0xdcd2bc,'stone')
  for(const [i,x] of [1.994,5.459,8.95,12.638].entries()){
    const b=f.ground(x)
    if(i===3)f.entry(x,b+.127,1.261,2.662,0x395653)
    else if(i===0){
      f.holes.push([x,.049,2.448,b+2.745])
      f.leaves(x,.049,2.448,b+2.745,0x595d55)
      const l=x-1.228,r=x+1.228
      f.mesh(PAL.ash,'mineral').addPrismXZ([[l,-.02],[r,-.02],[r,f.ground(r)+.064],[l,f.ground(l)+.064]],-.06,.21)
      f.stone(x,.017,b+2.931,2.81,.139,.29)
      for(const s of [-1,1])f.stone(x+s*1.315,.018,b+1.441,.183,.142,2.712)
    }else f.light(x,b+.882,1.217,1.82,{bars:i===1,closed:i===2?olive:null})
    f.light(x,4.321,1.279,1.965,{head:true,open:i===1||i===2?olive:null,rail:true})
    f.light(x,7.235,1.158,1.589,{closed:i===0?olive:null,fold:i>0})
  }
  for(const z of [3.918,6.795,9.184])f.drip(f.w/2,-.019,z,f.w-.176)
  for(const s of [-1,1])f.quoins(s<0?.041:f.w-.041,.37+(s+1)*.5,9.254,{side:-s})
  return f.finish({left:.04494,right:.05502,pipe:10.931,dentils:true})
}

function eve(){
  const f=new House(7.879086,5.622,[0,.026,.051,.088,.134,.157,.201,.256],0xd4c0a9)
  f.entry(1.071,.167,.957,2.411,blue)
  for(const x of [1.761,5.804]){
    f.light(x,3.567,1.203,1.517,{closed:blue})
    for(const s of [-1,1])for(let i=0;i<5;i++){
      const a=i%2?.185:.297
      f.stone(x+s*(.602+a/2),-.011,3.673+i*.332,a,.077,.326,chalk)
    }
  }
  f.quoins(7.83,.354,5.294,{side:-1})
  for(const x of [1.74,2.036]){
    f.box(x,-.018,1.177,.287,.086,.316,cream)
    f.box(x,-.07,1.238,.191,.018,.036,lead)
  }
  // Slate-grey recessed panels, two glazed bays, chequered end flags.
  f.holes.push([3.361,.237,1.008,2.361],[5.617,.714,1.896,1.884])
  for(const [x,w] of [[2.536,.642],[4.267,.804],[6.867,.604]]){
    const b=f.ground(x)
    f.box(x,-.072,(b+2.617)/2,w,.202,2.716-b,shop)
    f.frame(x,-.174,1.747,w-.108,1.581,.043,.058,trim)
    f.frame(x,-.175,.595,w-.099,.437,.035,.057,trim)
    f.box(x,-.109,b+.058,w+.037,.248,.197,inset)
  }
  f.box(5.617,-.044,.451,1.901,.171,.62,shop)
  f.drip(5.617,-.106,.649,1.876,trim,'paint')
  f.frame(5.617,-.061,1.667,1.922,1.915,.062,.197,shop)
  f.frame(3.361,.128,1.429,1.034,2.391,.074,.122,shop)
  f.box(3.361,.121,.38,1.007,.128,.294,shop)
  f.stone(3.361,.025,.166,1.022,.367,.145,PAL.ash)
  f.tube([[3.749,.111,1.157],[3.749,-.024,1.157],[3.749,-.024,1.435],[3.749,.104,1.435]],.019,PAL.brass,'iron',7)
  const x=4.693
  f.box(x,-.094,2.928,5.098,.293,.658,shop)
  f.box(x,-.201,2.621,5.193,.165,.068,inset)
  f.mould(x,-.18,3.204,5.16,[[0,0],[.063,0],[.139,.073],[.139,.109],[0,.109]],trim)
  for(const s of [-1,1]){
    f.frame(x+2.234*s,-.239,2.931,.419,.44,.036,.047,trim)
    const u=x+1.723*s
    f.mesh(white).addStrokeXZ(u-s*.286,2.795,u+s*.017,3.103,.012,-.266,-.233)
    for(let i=0;i<6;i++)for(let j=0;j<4;j++){
      const p=(a,b)=>[u+s*(a*.054-b*.028),3.106-.054*b-.049*sin(a*.86)]
      f.mesh((i+j)%2?white:0x28272a).addPrismXZ([p(i,j),p(i+.996,j),p(i+.996,j+.996),p(i,j+.996)],-.264,-.238)
    }
  }
  for(const u of [2.695,3.99,5.369,6.682]){
    f.tube([[u,0,3.393],[u,-.369,3.423],[u,-.418,3.36]],.013,lead,'iron',6)
    f.box(u,-.417,3.341,.165,.104,.11,grey,'iron')
  }
  return f.finish({left:-.07522,right:.04891})
}

function quatre(){
  const f=new House(12.20041,6.411,[0,-.042,-.083,-.126,-.166,-.203,-.241],0xe2d6ca)
  f.light(1.021,2.376,.538,.627)
  for(const [i,x] of [3.244,6.476,9.424].entries()){
    f.light(x,3.945,1.369,1.662,{rail:true})
    if(i>0)f.light(x,.592,1.381,1.818,{rail:true})
    f.lucarne([3.481,6.551,9.254][i],6.411,1.339,1.497)
  }
  // The door is well behind the pale masonry, under a single globe.
  const x=3.244
  f.holes.push([x,.082,1.259,2.386])
  f.box(x,.309,1.271,1.283,.09,2.451,0x765844)
  f.frame(x,.247,1.307,1.161,2.217,.073,.06,walnut)
  for(const s of [-1,1]){
    f.stone(x+s*.708,.012,1.274,.154,.118,2.389,white)
    f.box(x+s*.237,.216,1.65,.397,.036,1.224,PAL.glass,'glass')
  }
  f.stone(x,.009,2.56,1.573,.126,.185,white)
  f.stone(x,.06,.008,1.324,.344,.148,PAL.ash)
  f.tube([[x,.012,2.915],[x,-.116,2.915]],.093,grey,'iron',12)
  f.quoins(12.164,.162,6.176,{side:-1,c1:white,c2:PAL.ivory})
  return f.finish({left:-.00396,right:-.01245,pipe:11.693})
}

// Voussoirs cut radially around the timber porte cochère of no. 1.
// Spandrels fill the two corners of the rectangular masonry cut.
function carriage(f,x,b,r,spring){
  const z=b+spring
  f.holes.push([x,b,2*r,spring+r])
  f.box(x,.237,b+(spring+r)/2,2*r+.02,.11,spring+r+.03,walnut)
  for(let i=0;i<14;i++){
    const u=-r+i*r/7,v=u+r/7-.009
    const cap=t=>z+sqrt(Math.max(0,r*r-t*t))
    f.mesh(0xb7aa9c).addPrismXZ([[x+u,b],[x+v,b],[x+v,cap(v)],[x+u,cap(u)]],.114,.206)
    for(const t of [b+.234,z-.165,cap((u+v)/2)-.154]){
      f.tube([[x+(u+v)/2,.12,t],[x+(u+v)/2,.088,t]],.018,lead,'iron',6)
    }
  }
  for(const s of [-1,1]){
    const p=Array.from({length:13},(_,i)=>[x+s*(.001+r*cos(i*PI/24)),z+r*sin(i*PI/24)])
    f.mesh(chalk,'mineral').addPrismXZ([...p,[x+s*(r+.001),z+r]],.002,.321)
    const u=x+s*(r+.196)
    for(let i=0;i<5;i++)f.stone(u,-.056,b+spring*(i+.5)/5,.402,.277,spring/5-.012,chalk)
    f.stone(u,-.091,b+.158,.502,.338,.382,PAL.ash)
    f.stone(u,-.114,z-.059,.532,.332,.122,PAL.ivory)
    f.tube([[x+s*.186,.115,b+1.033],[x+s*.186,.045,b+1.033]],.044,PAL.iron,'iron',8)
  }
  const arc=(a,b,r0,r1,front,c,n)=>{
    const rows=Array.from({length:n+1},(_,i)=>{
      const t=a+(b-a)*i/n
      return [[r0,front],[r1,front],[r1,.043],[r0,.043]].map(([rad,y])=>[x+rad*cos(t),y,z+rad*sin(t)])
    })
    f.mesh(c,'mineral').addLoft(rows,{capStart:true,capEnd:true})
  }
  for(let j=0;j<13;j++){
    const accent=j===6
    arc((j+.014)*PI/13,(j+.986)*PI/13,r-.003,r+(accent?.535:.406),accent?-.284:-.202,
      j%2?chalk:PAL.limestone,3)
  }
  arc(0,PI,r-.045,r+.068,-.234,PAL.ivory,26)
  arc(0,PI,r+.41,r+.522,-.253,cream,32)
  arc(0,PI,r+.537,r+.589,-.296,PAL.ash,32)
  f.stone(x,.024,b-.083,2*r+.083,.375,.166,PAL.ash)
}

function porche(){
  const k=7.779,h=6.602
  const f=new House(k,4.087,[0,-.016,-.021,-.021,-.015,-.013],0xd8c9b0,'stone')
  // Gable silhouette below the orthogonal ridge and the two attic lights.
  f.light(2.135,.569,.829,1.303,{closed:cream})
  f.light(5.663,.44,1.436,1.625,{closed:cream})
  // The attached gatehouse has its own, higher eave.
  const pent=new House(14.233763-k,h,[-.013,-.006,.015,.046],0xdfd5c1,'stone')
  carriage(pent,2.067,.151,1.067,1.992)
  for(const x of [1.971,4.714]){
    pent.light(x,4.202,1.267,1.735,{open:white})
    pent.lucarne(x,h,1.395,1.477,'flat')
  }
  for(const s of [-1,1])pent.quoins(s<0?.069:pent.w-.039,.452,h-.253,{side:-s,step:.314})
  pent.stone(pent.w/2,-.019,4.069,pent.w-.016,.117,.127,chalk)
  pent.finish({pipe:5.86,right:-.05249})
  // Left gable, excluding the right-hand house. The sloped cap and
  // the louvred upper opening are cut in the Blender shell.
  f.finish({gable:true,left:-.06593})
  for(const {mat,col,b} of pent.parts.values()){
    const out=f.mesh(col,mat),offset=out.vCount
    for(let i=0;i<b.pos.length;i+=3)out.addVert(k+b.pos[i],b.pos[i+1],b.pos[i+2])
    let t=0
    for(const n of b.fs){
      out.addFace(b.fv.slice(t,t+n).map(j=>j+offset))
      t+=n
    }
  }
  return f
}

export function saintJeanNord(){
  return {sept:sept(),bis:bis(),hotel:hotel(),wicket:wicket(),angle:angle(),eve:eve(),porche:porche(),quatre:quatre()}
}
