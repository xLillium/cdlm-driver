// Rue Foulques Nerra, Langeais. Metric elevations, viewer on -Y.
// Ground samples are relative to the left-hand NGF datum in foulques_nerra.py.
import {Front, PAL} from './langeais_kit.js'

const {sin,cos,PI,sqrt}=Math
const chalk=0xe6d9c1, salt=0xefe9dc, grey=0xb9b2a1, iron=0x3c3935
const sage=0x798573, ink=0x48576a, russet=0x7d5039, shadow=0x282728

class Elevation extends Front {
  constructor(w,h,grade,col=PAL.tuffeau,mat='stone'){
    super()
    Object.assign(this,{w,h,grade,col,mat,holes:[]})
  }

  soil(x){
    const t=Math.max(0,Math.min(1,x/this.w))*(this.grade.length-1)
    const i=Math.min(Math.floor(t),this.grade.length-2)
    return this.grade[i]+(this.grade[i+1]-this.grade[i])*(t-i)
  }

  // The wall is one pierced shell. Trim its inside corners to the skew end
  // cuts and drop its skirt beneath both the DEM and the game pavement.
  build({left=0,right=0,pipe,quoins=[],eave=true,plinth=true}={}){
    const {w,h,mat,col,holes}=this
    const m=this.mesh(col,mat),first=m.pos.length
    const base=Math.min(...this.grade)-.38
    this.wall(w,h,holes,0,base,mat,col,.307)
    const safe=Math.min(...holes.map(t=>t[1]))-.12
    for(let i=first;i<m.pos.length;i+=3){
      const x=m.pos[i],y=m.pos[i+1]
      if(m.pos[i+2]<base)m.pos[i+2]=Math.min(safe,this.soil(x)-.29)
      if(x===0)m.pos[i]+=left*y
      if(x===w)m.pos[i]+=right*y
    }
    const doors=holes.filter(([x,z])=>z<this.soil(x)+.4).sort((a,b)=>a[0]-b[0])
    let start=.021
    if(plinth)for(const [x,,a] of [...doors,[w,0,0]]){
      const end=x-a/2-.021,n=Math.ceil((end-start)/.94)
      for(let j=0;j<n;j++){
        const s=start+(end-start)*j/n,t=start+(end-start)*(j+1)/n-.006
        const u=this.soil(s),v=this.soil(t)
        this.mesh(j%3===0?0xc0b29d:0xc9bca6,'mineral').addPrismXZ(
          [[s,u-.235],[t,v-.235],[t,v+.403],[s,u+.403]],-.03,.007)
      }
      start=x+a/2+.021
    }
    for(const side of quoins){
      const x=side===1?.025:w-.025
      this.quoins(x,this.soil(x)+.38,h-(eave?.25:.02),{side,c1:chalk,c2:PAL.tuffeau})
    }
    if(eave){
      this.drip(w/2,-.045,h-.229,w-.176)
      this.box(w/2,-.118,h-.058,w-.022,.223,.114,PAL.zinc,'iron')
    }
    if(pipe!==undefined){
      if(eave&&h>4)this.pipe(pipe,h,this.soil(pipe)-.183)
      else{
        const y=-.086
        this.tube([[pipe,y,this.soil(pipe)-.182],[pipe,y,h-.211],[pipe,y-.07,h-.057]],.044,PAL.zinc)
        for(const z of [.621,h-.433])this.box(pipe,y,z,.114,.117,.037,iron,'iron')
      }
    }
    return this
  }

  // Cut limestone voussoirs. A segmented soffit meets the top of the
  // rectangular reveal, with a deeper, slightly proud centre key.
  arch(x,z,w,r,n=13){
    for(let i=0;i<n;i++){
      const pt=(j,t)=>[x+(w/2+t)*cos(PI*j/n),z+(r+t)*sin(PI*j/n)]
      const key=i===(n-1)/2,d=key?.256:.193
      this.mesh(key?PAL.ivory:i%3?chalk:PAL.tuffeau,'mineral').addPrismXZ(
        [pt(i+.009,0),pt(i+.991,0),pt(i+.991,d),pt(i+.009,d)],key?-.109:-.072,.22)
    }
    // A continuous spandrel on each side avoids internal faces at the
    // voussoir joints. The key covers the fine seam at the crown.
    for(const s of [-1,1]){
      const fill=Array.from({length:n+1},(_,j)=>{
        const t=PI*j/(2*n)
        return [x+s*(j===n?.001:w*.5*cos(t)),z+r*sin(t)]
      })
      fill.push([x+s*w/2,z+r])
      this.mesh(this.col,this.mat).addPrismXZ(fill,.004,.263)
    }
  }

  jamb(x,z,w,h,depth=.17){
    const n=Math.max(2,Math.round(h/.378))
    for(const s of [-1,1])for(let i=0;i<n;i++){
      const t=depth+(i%2?.054:0)
      this.stone(x+s*(w+t)/2,.025,z+h*(i+.5)/n,t,.144,h/n-.006,i%3?chalk:PAL.limestone)
    }
  }

  // Board shutters, two penny-end pintles and two forged cross straps.
  pair(x,z,w,h,col,closed=false){
    const a=closed?w/2-.009:w*.458,y=closed?.053:-.084
    for(const s of [-1,1]){
      const u=x+s*(closed?w*.25:w/2+a/2+.046)
      this.box(u,y,z+h/2,a,.051,h,col)
      for(let i=1;i<5;i++)this.box(u+a*(i/5-.5),y-.027,z+h/2,.008,.008,h-.02,grey)
      for(const f of [.164,.837]){
        this.box(u+s*(closed?.026:-.023),y-.034,z+h*f,a-.076,.022,.031,iron,'iron')
        this.box(x+s*(w/2+.016),y-.021,z+h*f,.032,.061,.099,iron,'iron')
      }
    }
  }

  light(x,z,w,h,{open,closed,bars,flowers,rail,fold,frame=salt}={}){
    this.holes.push([x,z,w,h])
    this.sash(x,z,w,h,w<.78?1:2,frame)
    this.jamb(x,z,w,h,.136)
    this.stone(x,.02,z+h+.087,w+.36,.137,.171,chalk)
    this.drip(x,-.018,z-.118,w+.181)
    if(open||closed)this.pair(x,z,w,h,open||closed,!!closed)
    if(fold)for(const s of [-1,1]){
      this.box(x+s*(w/2-.036),.081,z+h/2,.067,.153,h,fold)
      this.box(x+s*(w/2-.029),-.01,z+h/2,.029,.035,h,iron,'iron')
    }
    if(bars){
      const n=Math.floor(w/.136)
      for(let j=1;j<=n;j++)this.box(x+w*(j/(n+1)-.5),.084,z+h/2,.022,.025,h,iron,'iron')
      this.box(x,.076,z+h*.47,w,.036,.03,iron,'iron')
    }
    if(rail)this.balcony(x,z,w,{h:.621})
    if(flowers)this.flowerBox(x,z+.075,Math.min(.87,w-.048))
  }

  porch(x,b,w,h,col,r=0){
    this.holes.push([x,b,w,h+r])
    this.jamb(x,b,w,h)
    if(r)this.arch(x,b+h,w,r,9)
    else this.stone(x,.007,b+h+.105,w+.43,.167,.211,chalk)
    this.stone(x,.042,b-.112,w+.09,.391,.224,0xb7aa98)
    const panel=h-.396
    this.box(x,.198,b+panel/2,w+.014,.102,panel+.015,col)
    for(const j of [0,1]){
      const z=b+(j?.719:.241)*panel
      this.box(x,.128,z,w-.19,.06,panel*.39,PAL.wood)
      this.box(x,.093,z,w-.267,.027,panel*.341,col)
    }
    this.box(x,.24,b+panel+(h+r-panel)/2,w+.02,.034,h+r-panel+.013,PAL.glass,'glass')
    for(const z of [panel,h])this.box(x,.115,b+z,w,.095,.074,col)
    for(const s of [-1,0,1])this.box(x+s*w/4,.141,b+panel+.205,.028,.054,.41,salt)
    this.box(x,.076,b+.817,.289,.036,.066,PAL.brass,'iron')
    this.box(x,.055,b+.823,.229,.013,.024,shadow)
    this.tube([[x-w*.338,.14,b+1.068],[x-w*.338,-.014,b+1.068]],[.028,.045],PAL.brass,'iron')
  }

  // Pairs of wide gates set back from the kerb. The wrought grille has
  // a shallow ogee top, the cave doors a dark void behind the spaced slats.
  gate(x,b,w,h,r,col,kind='oak'){
    const cave=kind==='cave',grille=kind==='iron'
    this.holes.push([x,b,w,h+r])
    this.jamb(x,b,w,h,.187)
    if(r)this.arch(x,b+h,w,r)
    else this.stone(x,.019,b+h+.102,w+.48,.19,.207,chalk)
    this.box(x,.293,b+(h+r)/2,w+.016,.041,h+r+.011,shadow,'matte')
    const n=cave?10:18,dx=w/n
    const head=t=>grille?h-.58+.269*cos(t*PI):h+r*sqrt(Math.max(0,1-t*t))
    for(let i=0;i<n;i++){
      const gap=cave?.038:.005,a=x-w/2+dx*i+gap,d=a+dx-gap*2
      const za=head(2*(a-x)/w),zd=head(2*(d-x)/w)
      this.mesh(col).addPrismXZ([[a,b],[d,b],[d,b+zd],[a,b+za]],.098,.177)
      if(grille){
        const u=(a+d)*.5,top=b+(za+zd)*.5
        this.box(u,.122,top+.139,.017,.024,.293,iron,'iron')
        this.mesh(iron,'iron').addPrismXZ([[u-.039,top+.252],[u,top+.393],[u+.039,top+.252]],.099,.137)
      }
    }
    if(grille){
      this.box(x,.058,b+.368,w,.079,.684,col)
      this.box(x,.041,b+.747,w,.066,.049,grey,'iron')
    }
    for(const s of [-1,1]){
      const u=x+s*w/4
      for(const f of cave?[.1,.55,.98]:[.126,.648]){
        const z=b+h*f
        this.box(u,.071,z,w/2-.021,.058,cave?.088:.052,cave?col:iron,'iron')
        if(!cave)for(let k=-1;k<=1;k++)this.box(u+k*w*.092,.033,z,.033,.026,.032,PAL.brass,'iron')
      }
      this.box(x+s*.033,.064,b+(h+r)/2,.056,.084,h+r,col)
      if(!cave)this.tube([[x+s*.127,.113,b+1.026],[x+s*.127,.008,b+1.026]],.038,PAL.brass,'iron',7)
    }
  }
}

// 2 bis, the high hipped house and the much lower wing sharing the
// street-house party wall. A common horizontal line would miss by 5.13 m.
function logis(){
  const f=new Elevation(10.13,9.365,[0,-.021,-.028,-.013,-.009],0xd8c6ab)
  for(const [i,x] of [1.764,5.044,8.398].entries()){
    f.light(x,7.004,.947,1.311,{closed:i===1?sage:null,frame:grey})
    f.light(x,3.988,1.228,1.872,{open:sage,rail:i===1})
    if(i!==1)f.light(x,.738,1.246,1.861,{open:sage,flowers:i===0})
  }
  f.porch(5.044,.009,1.264,2.528,0x563e32,.275)
  f.drip(5.065,-.014,3.297,9.94)
  return f.build({pipe:9.907,quoins:[1,-1]})
}

function aile(){
  const f=new Elevation(8.08565,4.235,[-.011,-.014,-.008,.009,.017],0xd7cbb4,'crepi')
  f.gate(2.166,-.008,2.954,2.392,.467,russet)
  f.light(5.025,.842,.965,1.496,{bars:true})
  f.porch(6.946,.069,.947,2.224,0x59645b)
  return f.build({right:-.04,pipe:7.889})
}

// 4, gable on the bend and long stone return seen across the small lawn.
function quatre(){
  const f=new Elevation(8.27345,6.474,[0,-.071,-.124,-.189,-.259],0xd4c9b9,'crepi')
  for(const x of [1.583,6.66])f.light(x,1.213,.782,1.06,{open:salt,bars:true})
  f.porch(4.095,.049,1.131,2.459,salt)
  f.light(4.095,3.922,1.124,1.624,{open:salt})
  return f.build({left:0,right:-.039,eave:false})
}

function pelouse(){
  const f=new Elevation(8.8459,6.474,[-.259,-.29,-.341,-.393,-.408],0xd7cab3)
  for(const x of [1.933,6.998]){
    f.light(x,3.563,1.041,1.716,{open:salt})
    f.light(x,.444,1.181,1.583,{open:salt})
  }
  f.light(4.934,.309,.967,1.718,{fold:salt})
  f.drip(4.418,-.003,3.298,8.65)
  return f.build({left:.042,pipe:.197})
}

function six(){
  const f=new Elevation(9.26337,7.123,[0,-.07,-.141,-.211,-.291],0xdfd5c4,'crepi')
  f.gate(1.946,.098,2.73,2.338,.438,0x654637)
  f.porch(4.884,.003,1.085,2.591,ink,.193)
  f.light(7.553,.729,1.248,1.721,{open:0x9ca6a6,flowers:true})
  for(const x of [1.946,4.884,7.553])
    f.light(x,4.087,1.197,1.874,x===4.884?{closed:0x9ca6a6}:{open:0x9ca6a6,rail:true})
  f.drip(4.624,-.009,3.187,9.062)
  return f.build({right:-.085,pipe:8.989,quoins:[1]})
}

function dix(){
  const f=new Elevation(6.84471,7.269,[0,-.011,-.018,-.028,-.038],0xdccdb3)
  f.porch(1.296,.139,1.141,2.649,0x394b48,.202)
  for(const [i,x] of [1.296,3.529,5.659].entries()){
    if(i)f.light(x,.923,1.083,1.744,{fold:grey,flowers:i===2})
    f.light(x,4.213,1.117,1.964,{fold:sage,rail:true})
    f.drip(x,-.018,6.344,1.489)
    f.stone(x,-.052,6.274,.189,.103,.269,PAL.ivory)
  }
  f.drip(3.393,-.011,3.595,6.638)
  return f.build({left:.133,pipe:.199,quoins:[-1]})
}

function pan(){
  const f=new Elevation(2.75862,7.269,[-.038,-.079,-.121],0xdccdb3)
  f.light(1.302,4.213,1.117,1.964,{closed:sage})
  f.light(1.302,.918,1.083,1.749,{fold:grey,bars:true})
  f.drip(1.374,-.011,3.595,2.595)
  return f.build({right:-.267})
}

// Slatted closures in the retaining face below the terrace. The blind
// arcade, iron spikes and blocked heads read separately from the wall.
function caves(){
  const f=new Elevation(12.71417,10.162,[0,.016,.093,.231,.413,.758,1.594],0xcaba9e,'rubble')
  f.gate(1.58,.125,1.522,1.912,.674,0x79614b,'cave')
  f.gate(4.329,.219,.886,1.652,.498,0x574639,'cave')
  f.gate(7.458,.397,1.116,1.987,0,0x96673f,'cave')
  f.light(9.17,2.189,.671,.905,{bars:true,frame:iron})
  f.gate(11.228,.851,2.039,1.867,1.044,iron,'cave')
  for(const [x,w,z] of [[4.329,1.21,2.941],[4.32,1.932,3.54]]){
    for(let i=0;i<9;i++){
      const pt=(j,t)=>[x+(w*.5+t)*cos(PI*j/9),z+(.328+t)*sin(PI*j/9)]
      f.mesh(i%2?PAL.ash:PAL.tuffeau,'mineral').addPrismXZ(
        [pt(i+.021,0),pt(i+.979,0),pt(i+.979,.164),pt(i+.021,.164)],-.064,.017)
    }
  }
  f.build({eave:false,right:-.029,plinth:false})
  // The last grille is fixed into a sloping bank. Scribe its feet to the
  // exposed rock, tapering out the correction below the springing line.
  for(const {b} of f.parts.values())for(let i=0;i<b.pos.length;i+=3){
    const x=b.pos[i],z=b.pos[i+2]
    if(x>9.92&&x<12.54&&z>=.85&&z<2.71)
      b.pos[i+2]+=(.463+.366*(x-11.228))*(2.71-z)/1.859
  }
  return f
}

function remise(){
  const f=new Elevation(4.62385,3.149,[0,.022,.019,.053],0xc6b69e,'rubble')
  f.gate(2.432,.18,2.754,2.129,.484,0x514638)
  return f.build({left:.026,pipe:.196})
}

function cellier(){
  const f=new Elevation(5.37587,3.096,[0,.019,.027,.037],0xcebda4,'stone')
  f.porch(1.94,.186,.971,2.018,0x4a584f,.24)
  f.light(3.98,1.426,1.244,.782,{bars:true,frame:russet})
  return f.build({right:-.06})
}

// Twin unequal gables tucked into the hillside. Folded steel shutters
// against the reveals, a faded blue-grey courtyard grille and finials.
function est(){
  const f=new Elevation(5.03289,5.716,[0,.014,.013,.012,.013],0xe2dbcf,'crepi')
  f.light(2.652,.981,1.177,1.432,{fold:ink,frame:ink})
  f.light(2.652,3.871,1.152,1.342,{fold:ink,frame:ink,flowers:true})
  return f.build({right:0,eave:false,pipe:4.793,quoins:[-1]})
}

function ouest(){
  const f=new Elevation(5,5.693,[0,-.021,-.03,-.034,-.042],0xded4c2,'crepi')
  f.gate(1.937,.154,2.929,2.357,0,ink,'iron')
  f.porch(4.186,.117,.962,2.171,ink)
  f.light(2.946,3.751,1.191,1.364,{open:grey,frame:ink})
  return f.build({right:-.137,eave:false,quoins:[1]})
}

export function fronts(){
  return {logis:logis(),aile:aile(),quatre:quatre(),pelouse:pelouse(),six:six(),dix:dix(),
    pan:pan(),caves:caves(),remise:remise(),cellier:cellier(),est:est(),ouest:ouest()}
}
