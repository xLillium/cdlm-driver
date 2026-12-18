// Jeanne d'Arc, Dunois and Descartes. Local metres, away from the street
// along +Y. Grade knots are bilinear samples at equal distances on each edge.
import {Front, PAL} from './langeais_kit.js'

const ivory=0xefe9dc, chalk=0xe6d9c1, taupe=0xb7aa96, zinc=0x67696b
const auburn=0x854433, oak=0x59362c, bronze=0x473b32, milk=0xdedbcf
const sage=0x778478, shale=0x505664, ink=0x303839, brass=0xe6bf83

class Elevation extends Front {
  constructor(w,h,grades,colour=PAL.tuffeau,material='stone'){
    super()
    Object.assign(this,{w,h,grades,colour,material,bays:[]})
  }
  grade(x){
    const t=x/this.w*(this.grades.length-1)
    const i=Math.min(Math.floor(t),this.grades.length-2)
    return this.grades[i]+(this.grades[i+1]-this.grades[i])*(t-i)
  }
  rim(x,y,z,w,h,b,d,c,m='paint'){
    const rings=[[0,-1],[b,-1],[b,1],[0,1]].map(([r,v])=>
      [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>[x+s*(w/2-r),y+v*d/2,z+t*(h/2-r)]))
    this.mesh(c,m).addLoft(rings,{closedLoop:true})
  }
  finish(left,right,{pipe,dentils=false,gable=false,base=true}={}){
    const {w,h,colour,material,bays}=this
    const mesh=this.mesh(colour,material),start=mesh.pos.length
    const bottom=Math.min(...this.grades)-.31
    this.wall(w,h,bays,0,bottom,material,colour,.286)
    // Mitre the back edge to the lot. Drop every cut below both the
    // pavement and the first horizontal course, including on steep Dunois.
    const low=Math.min(...bays.map(b=>b[1]))-.09
    for(let i=start;i<mesh.pos.length;i+=3){
      const x=mesh.pos[i],y=mesh.pos[i+1]
      if(mesh.pos[i+2]<bottom)mesh.pos[i+2]=Math.min(this.grade(x)-.27,low)
      if(x===0)mesh.pos[i]+=left*y
      if(x===w)mesh.pos[i]+=right*y
    }
    if(base){
      const doors=bays.filter(([x,z])=>z<this.grade(x)+.4).sort((a,b)=>a[0]-b[0])
      let a=.015
      for(const [x,,wide] of [...doors,[w,0,0]]){
        const b=x-wide/2-.022,n=Math.ceil((b-a)/.86)
        if(b>a+.05)for(let i=0;i<n;i++){
          const l=a+(b-a)*i/n,r=a+(b-a)*(i+1)/n-.006
          const p=this.grade(l),q=this.grade(r)
          this.mesh(i%3?0xc7b79f:0xc2b098,'mineral').addPrismXZ(
            [[l,p-.16],[r,q-.16],[r,q+.346],[l,p+.346]],-.029,.009)
        }
        a=x+wide/2+.022
      }
    }
    if(!gable){
      this.drip(w/2,-.038,h-.221,w-.151)
      this.box(w/2,-.137,h-.053,w-.012,.216,.105,zinc,'iron')
      if(dentils){
        this.stone(w/2,-.028,h-.354,w-.014,.113,.276,chalk)
        const n=Math.floor(w/.218)
        for(let i=0;i<n;i++)this.stone(w*(i+.5)/n,-.123,h-.294,.091,.114,.133,ivory)
      }
      if(pipe!==undefined){
        if(h>3.9)this.pipe(pipe,h,this.grade(pipe)-.092)
        else{
          this.tube([[pipe,-.066,-.095],[pipe,-.066,h-.39],[pipe,-.19,h-.15],[pipe,-.19,h]],.043,zinc)
          this.tube([[pipe,-.066,-.087],[pipe,-.066,.721],[pipe,-.066,.817]],[.064,.064,.046])
          for(const z of [.729,1.784])this.tube([[pipe,-.066,z],[pipe,-.066,z+.044]],.057)
        }
      }
    }
    return this
  }
  surround(x,z,w,h,cap=false){
    for(const s of [-1,1])this.stone(x+s*(w+.136)/2,.022,z+h/2,.136,.112,h+.018,chalk)
    this.stone(x,.013,z+h+.091,w+.273,.118,.185,chalk)
    if(cap){
      this.rim(x,-.049,z+h/2,w+.254,h+.259,.045,.054,ivory,'mineral')
      this.stone(x,-.039,z+h+.242,w+.29,.124,.165,PAL.limestone)
      this.drip(x,-.068,z+h+.307,w+.462)
    }
  }
  // Slotted folding persiennes. The panes below the louvres have a
  // solid tongue-and-groove apron on Jeanne d'Arc.
  blinds(x,z,w,h,c=milk,closed=true){
    const a=closed?w/2-.016:w*.433
    for(const s of [-1,1]){
      const u=x+s*(closed?w*.25:(w+a)/2+.049),y=closed?.073:-.082
      this.box(u,y,z+h/2,a,.052,h-.017,c)
      this.rim(u,y-.033,z+h/2,a-.006,h-.031,.043,.028,ivory)
      const n=closed?9:15,high=closed?.36:.85
      for(let j=0;j<n;j++)
        this.box(u,y-.043,z+h*(.928-high*j/n),a-.092,.023,.032,closed?0xb7b6ac:0xc1bba9,'paint',{rotX:.31})
      if(closed){
        for(let j=1;j<5;j++)this.box(u+a*(j/5-.5),y-.027,z+h*.302,.007,.012,h*.52,0xc0bbae)
      }else for(const t of [.121,.853])this.box(u-s*.032,y-.058,z+h*t,a-.066,.028,.026,zinc,'iron')
    }
  }
  light(x,z,w,h,{cap=false,blind,open,bars=false,guard=false,frame=ivory,fold=false}={}){
    this.bays.push([x,z,w,h])
    this.sash(x,z,w,h,w<.78?1:2,frame)
    this.drip(x,0,z-.123,w+.122)
    this.surround(x,z,w,h,cap)
    if(blind)this.blinds(x,z,w,h,blind)
    if(open)this.blinds(x,z,w,h,open,false)
    if(fold)for(const s of [-1,1]){
      this.box(x+s*(w/2-.042),.059,z+h/2,.082,.195,h-.018,sage)
      this.box(x+s*(w/2-.042),-.041,z+h/2,.013,.012,h-.037,bronze)
    }
    if(bars){
      const n=Math.ceil(w/.161)
      for(let i=1;i<n;i++)this.box(x+w*(i/n-.5),.041,z+h/2,.021,.022,h+.015,ink,'iron')
      for(const f of [.18,.82])this.box(x,.042,z+h*f,w,.027,.028,ink,'iron')
    }
    if(guard){
      for(const t of [.115,.285,.451])this.box(x,-.111,z+t,w+.081,.033,.031,frame,'iron')
      for(const s of [-1,1]){
        this.box(x+s*w*.41,-.112,z+.283,.027,.031,.378,frame,'iron')
        this.box(x+s*w*.41,-.012,z+.449,.032,.221,.038,frame,'iron')
      }
    }
  }
  threshold(x,z,w){
    this.stone(x,.087,z-.109,w+.061,.345,.216,PAL.ash)
  }
  doorLeaf(x,z,w,h,c,glazed=false,fan=false,slope=0){
    this.bays.push([x,z,w,h])
    if(slope){
      // A sloping outer sill and a level kick plate inside the reveal.
      const a=w/2+.03,b=z-a*slope
      this.mesh(PAL.ash,'mineral').addPrismXZ([[x-a,b-.325],[x+a,b-.325],[x+a,z],[x-a,b-a*slope]],-.086,.22)
      this.box(x,.028,z-.091,w,.079,.19,c)
    }else this.threshold(x,z,w)
    this.surround(x,z,w,h)
    this.rim(x,.112,z+h/2,w+.007,h+.012,.102,.107,c)
    const glassBase=z+.854,t=h-1.071
    this.box(x,.143,z+.43,w-.121,.091,.866,c)
    this.rim(x,.084,z+.46,w-.217,.658,.046,.034,c)
    for(let j=1;j<6;j++)this.box(x+(w-.307)*(j/6-.5),.094,z+.455,.009,.014,.56,bronze)
    this.box(x,.127,z+.836,w-.096,.106,.078,c)
    this.box(x,.124,z+h-.155,w-.127,.101,.135,c)
    if(fan){
      this.box(x,.165,z+h/2,w-.141,.049,h-.162,c)
      this.rim(x,.096,z+1.285,w-.236,.718,.039,.036,c)
      const arch=Array.from({length:15},(_,j)=>{
        const a=Math.PI*j/14
        return [x+(w-.35)*.5*Math.cos(a),z+h-.517+.241*Math.sin(a)]
      })
      this.mesh(0x454451,'glass').addPrismXZ(arch,.072,.149)
      for(const u of [-.212,0,.212])
        this.mesh(c).addStrokeXZ(x,z+h-.518,x+u,z+h-.517+.237*Math.sqrt(1-(2*u/(w-.35))**2),.012,.059,.089)
    }else{
      if(!glazed)this.box(x,.204,glassBase+t/2,w-.092,.041,t+.035,0x353942,'glass')
      for(const s of [-1,1]){
        this.box(x+s*w*.216,.129,glassBase+t/2,.024,.056,t,c)
        this.box(x,.126,glassBase+t*(.5+s*.321),w-.146,.049,.03,c)
      }
    }
    this.box(x-.312*w,.058,z+1,.046,.036,.159,PAL.brass,'iron')
    this.tube([[x-.31*w,.049,z+1.04],[x-.31*w,-.016,z+1.04],[x-.198*w,-.016,z+1.04]],.019,PAL.brass,'iron',6)
  }
  string(z){
    this.stone(this.w/2,-.029,z,this.w-.013,.112,.17,chalk)
    this.mould(this.w/2,-.07,z+.042,this.w-.16,[[0,0],[.054,.02],[.092,.07],[.09,.091],[-.013,.11]],ivory)
  }
}

// The underlined small capitals and oak sprig continue in a single line.
// Closed brass strokes also make the mark readable in the Baku sheet.
function wordmark(f,x,z,w){
  const k=w/3.64
  f.box(x,-.09,z,w,.222,.475,ink)
  for(const s of [-1,1])f.box(x,-.174,z+s*.234,w+.047,.121,.037,bronze)
  f.mould(x,-.206,z+.234,w-.071,[[-.055,0],[.032,0],[.106,.054],[.11,.087],[-.05,.081]],ink,'paint')
  const strokes=f.mesh(brass,'paint')
  const line=(pts,r=.011)=>pts.slice(1).forEach(([u,v],i)=>{
    const [a,b]=pts[i]
    strokes.addStrokeXZ(x+k*a,z+b,x+k*u,z+v,r,-.221-i*.0005,-.202)
  })
  const glyphs={
    P:[[[0,0],[0,1],[.56,1],[.75,.85],[.75,.63],[.55,.47],[0,.47]]],
    E:[[[.7,1],[0,1],[0,0],[.7,0]],[[0,.5],[.57,.5]]],
    C:[[[.76,.86],[.61,1],[.23,1],[0,.78],[0,.21],[.23,0],[.61,0],[.76,.135]]],
    T:[[[0,1],[.84,1]],[[.42,1],[.42,0]]]
  }
  glyphs.R=[...glyphs.P,[[.307,.46],[.794,0]]]
  Array.from('PRECEPT').forEach((ch,j)=>{
    for(const path of glyphs[ch])line(path.map(([a,b])=>[-1.435+.328*j+.168*a,b*.152-.054]),.014)
  })
  line([[-1.572,-.113],[.994,-.113]],.008)
  line([[.786,-.175],[1.46,.133]],.008)
  line([[.898,-.116],[.874,-.061],[.963,-.028],[1.02,-.06],[.993,.016],[1.081,.053],[1.148,.005],
        [1.124,.083],[1.224,.128],[1.302,.069],[1.28,.148],[1.364,.185],[1.425,.153],
        [1.49,.192],[1.572,.135],[1.513,.071],[1.562,.007],[1.507,-.024],[1.416,.027],
        [1.442,-.05],[1.338,-.088],[1.267,-.044],[1.294,-.114],[1.206,-.152],[1.095,-.11],
        [1.115,-.159],[1.034,-.181],[.953,-.134]],.008)
  for(const [u,v] of [[1.053,-.057],[1.196,.012],[1.335,.074]])line([[u-.062,v+.064],[u+.072,v-.071]],.007)
  for(const a of [-1.226,1.226]){
    f.tube([[x+a,-.038,z+.449],[x+a,-.386,z+.476],[x+a,-.431,z+.402]],.018,ink,'iron',6)
    f.box(x+a,-.428,z+.377,.196,.098,.082,ink,'iron')
  }
}

function precept(){
  const f=new Elevation(9.297311,6.872,[0,.038,.056,.071,.095,.1,.101,.124,.134,.139,.122])
  for(const x of [2.023,6.471])f.light(x,3.519,1.214,1.904,{cap:true,blind:milk})
  for(const x of [.184,4.586,9.099])f.stone(x,-.018,3.391,.349,.096,6.053,chalk)
  f.string(3.342)
  f.stone(f.w/2,-.051,2.822,f.w-.026,.165,.053,ivory)
  f.pipe(.394,f.h,-.089)
  // Two red glazed doors and the original narrow lights beside them.
  // Leave the left room open behind the casement for Pierre's vitrine.
  f.doorLeaf(3.8,.181,.984,2.283,auburn,true)
  f.doorLeaf(8.29,.226,.963,2.238,auburn)
  f.bays.push([1.62,.565,1.338,1.9])
  f.surround(1.62,.565,1.338,1.9)
  f.rim(1.62,.098,1.515,1.342,1.912,.073,.102,oak)
  f.box(1.62,.094,2.113,1.236,.079,.053,auburn)
  for(const s of [-1,1])f.box(1.62+s*.276,.099,2.266,.034,.058,.259,oak)
  f.drip(1.62,-.016,.443,1.57)
  f.light(6.179,.629,1.221,1.836,{blind:milk})
  for(const x of [2.766,7.408]){
    f.box(x,-.055,1.466,.268,.122,.144,bronze)
    f.box(x,-.122,1.49,.222,.026,.031,brass)
  }
  wordmark(f,2.494,3.06,3.932)
  return f.finish(-.0452,.02661,{pipe:4.85,dentils:true})
}

function link(){
  const f=new Elevation(2.529822,4.365,[0,.008,.011,.028],0xe2dbca,'crepi')
  f.light(1.007,.414,1.038,1.76,{blind:ivory})
  f.light(1.007,2.73,1.014,1.287,{blind:milk})
  f.box(2.04,-.014,.945,.284,.064,.305,taupe)
  f.box(2.04,-.056,1.035,.233,.024,.024,zinc,'iron')
  f.tube([[2.116,0,2.062],[2.116,-.124,2.062]],.065,milk,'paint',10)
  return f.finish(-.03488,-.05202,{pipe:2.398})
}

function court(){
  const f=new Elevation(11.733712,4.13,[0,-.038,-.136,-.159,-.154,-.127,-.129,-.128,-.139,-.143,-.171,-.196,-.248],
    0xd4c9b9,'crepi')
  // An old carriage bay behind the walled court, narrow gate return
  // on the left. The roof light belongs on the opposite slope.
  f.quoins(.046,.213,3.927)
  f.light(1.46,1.478,.844,.722,{bars:true,frame:oak})
  f.doorLeaf(4.66,-.087,1.023,2.331,sage)
  f.light(6.873,.668,1.073,1.521,{fold:true,guard:true})
  f.bays.push([9.54,-.055,2.592,2.662])
  f.threshold(9.54,-.055,2.592)
  f.surround(9.54,-.055,2.592,2.662)
  for(const s of [-1,1]){
    const x=9.54+s*.646
    f.box(x,.146,1.276,1.296,.108,2.676,oak)
    for(let i=0;i<9;i++)f.box(x+(i-4)*.142,.072,1.283,.136,.051,2.62,i%3?PAL.wood:0x724636)
    for(const z of [.273,1.977])f.box(x+s*.115,.035,z,1.038,.029,.056,ink,'iron')
    f.box(x-s*.549,.028,1.172,.036,.058,.291,ink,'iron')
  }
  for(const x of [4.67,9.55])f.light(x,3.034,.917,.565,{bars:true,frame:shale})
  return f.finish(.16987,-.05306,{pipe:11.576})
}

function terrace(){
  // Scarred tuffeau on the raised terrace. Two irregular rows of
  // square putlog holes and two projecting corbels survive in the wall.
  const f=new Elevation(9.272001,6.028,[0,-.035,-.046,-.073,-.075,-.062,-.063,-.089,-.1,-.112,-.183],0xcaba9f)
  f.light(1.978,3.298,.782,1.312,{frame:oak})
  f.bays.push([7.804,.154,1.668,2.239])
  f.surround(7.804,.154,1.668,2.239)
  f.rim(7.804,.099,1.274,1.67,2.245,.09,.121,oak)
  f.box(7.804,.084,1.27,.064,.102,2.107,oak)
  f.box(7.804,.083,.349,1.574,.086,.291,oak)
  f.stone(7.804,-.034,.098,1.921,.244,.114,taupe)
  for(const [z,n] of [[5.072,15],[2.846,14]]){
    for(let j=0;j<n;j++){
      if(j===3||j===9&&z<3)continue
      const x=.296+j*8.637/(n-1)+.038*Math.sin(j*3.1+z)
      const h=.143+.051*Math.cos(j*2.7),w=.146+.072*Math.sin(j*5.7)
      f.bays.push([x,z,w,h])
      f.box(x,.16,z+h/2,w+.014,.049,h+.012,0x423b33,'matte')
    }
  }
  for(const x of [6.462,8.314])f.stone(x,-.191,4.63,.148,.428,.122,chalk)
  return f.finish(0,.15285,{base:false})
}

function gable(){
  // Short east return at 14 rue Dunois. All Z here relative to 44.933 NGF.
  const f=new Elevation(6.053098,6.15,[0,.13,.257,.379,.492,.556,.622,.71],0xd0c2aa)
  for(const x of [1.392,4.725])f.light(x,3.731,1.077,1.57,{fold:true,guard:true,frame:oak})
  f.bays.push([2.919,.476,4.931,2.349])
  f.threshold(2.5,.458,1.054)
  // The left stall rises above a shallow sloping limestone plinth.
  f.mesh(taupe,'mineral').addPrismXZ([[.458,-.079],[1.949,.158],[1.949,.476],[.458,.476]],-.04,.013)
  f.surround(2.919,.476,4.931,2.349)
  for(const x of [.498,1.957,3.043,5.336]){
    f.box(x,.027,1.651,.131,.224,2.38,ink)
    f.box(x,-.083,1.641,.091,.037,2.279,bronze)
  }
  for(const z of [.525,2.431,2.786])f.box(2.919,.054,z,4.939,.197,.082,ink)
  for(const [x,w,h] of [[1.229,1.388,.317],[2.5,1.024,.119],[4.192,2.236,.367]]){
    f.box(x,.017,.508+h/2,w,.15,h,ink)
    f.rim(x,-.067,.508+h/2,w-.066,h-.049,.021,.027,bronze)
    f.box(x,.024,2.612,.031,.087,.33,bronze)
  }
  f.tube([[2.184,-.011,1.343],[2.184,-.144,1.343],[2.184,-.144,1.754],[2.184,-.011,1.754]],.02,brass,'iron',8)
  f.box(2.919,-.022,3.093,5.094,.224,.492,ink)
  f.drip(2.919,-.127,3.329,5.127,bronze,'paint')
  f.pipe(5.825,6.12,.555)
  return f.finish(-.15285,-.12612,{gable:true})
}

function huit(){
  const f=new Elevation(5.295281,5.896,[0,-.05,-.116,-.179,-.245,-.312,-.373],0xddcfb4)
  f.light(1.051,.66,1.091,1.549,{blind:ivory})
  f.doorLeaf(4.273,-.204,1.058,2.249,ivory,false,true)
  for(const x of [1.574,3.588])f.light(x,2.908,1.025,1.584,{cap:true,blind:x>2?ivory:null,fold:x<2})
  f.string(2.672)
  return f.finish(-.06377,-.05227,{pipe:5.173})
}

function six(){
  const f=new Elevation(8.570881,6.656,[0,.217,.463,.645,.764,.862,.962,1.046,1.13,1.241],0xded1bb)
  f.light(1.537,1.122,1.114,1.713,{guard:true})
  f.light(7.174,1.734,1.116,1.338,{bars:true,frame:sage})
  f.doorLeaf(4.399,1.048,1.071,2.145,shale,false,false,.156)
  for(const x of [1.537,4.399,7.174])f.light(x,3.978,1.187,1.616,{open:x!==4.399?sage:null,fold:x===4.399})
  f.string(3.566)
  f.quoins(.052,.314,6.362)
  return f.finish(-.11194,0,{pipe:8.366})
}

function descartes(){
  // The northern alley is a full storey above the court. Keep ironwork
  // and stone within the narrow pavement, with no external stair.
  const f=new Elevation(6.462198,2.609,[0,.038,.087,.135,.16,.189,.209,.205],0xcabda6)
  f.light(1.289,.752,1.047,1.402,{bars:true,frame:shale})
  f.light(3.211,.926,.871,1.215,{fold:true})
  f.doorLeaf(5.19,.309,.972,1.913,oak)
  return f.finish(.18208,0,{pipe:.183})
}

export function preceptDunois(){
  return {precept:precept(),link:link(),court:court(),terrace:terrace(),
    gable:gable(),huit:huit(),six:six(),descartes:descartes()}
}
