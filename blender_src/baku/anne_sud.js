// Rue Anne-de-Bretagne, Langeais. Local X runs left to right from the pavement.
// The first two surveyed walls share a low zinc roof behind the large gable.
// See docs/anne-sud.md for the two generations of photographs.
import {Front, PAL} from './langeais_kit.js'

const {limestone,ivory,tuffeau,glass,zinc,iron,slate,brass}=PAL
const {cos,sin,PI}=Math
const white=0xf0ebde, ash=0xb9ae99, pewter=0x586462, oak=0x503b30
const bone=0xe6dfcf, velvet=0x79303a, lead=0x45464b, blue=0x113b87

// Keep the full reveal inside the actual raking returns. The lowest course
// continues below both the street and the lowest horizontal cut in this wall.
function wall(f,x0,x1,h,openings,fall,left,right,col=tuffeau,mat='stone',base=null){
  const mesh=f.mesh(col,mat),start=mesh.pos.length
  const holes=openings.map(([x,z,a,b])=>[x-x0,z,a,b])
  f.wall(x1-x0,h,holes,0,-.8,mat,col,mat==='crepi'?.31:.325)
  const p=mesh.pos,limit=Math.min(...holes.map(b=>b[1]))-.042
  for(let i=start;i<p.length;i+=3){
    const x=p[i]+x0
    p[i]=x+(Math.abs(x-x0)<1e-5?left:Math.abs(x-x1)<1e-5?right:0)*p[i+1]
    if(p[i+2]<-.8)p[i+2]=base??Math.min(limit,fall*x-.095)
  }
}

function cornice(f,a,b,h,rich=false){
  const x=(a+b)/2,w=b-a
  f.drip(x,-.047,h-.226,w-.148)
  f.stone(x,-.011,h-.253,w-.027,.133,.097)
  if(rich){
    f.stone(x,-.024,h-.355,w-.032,.124,.119,ivory)
    for(let i=a+.17;i<b-.1;i+=.275)f.stone(i,-.088,h-.351,.087,.113,.124)
  }
  f.tube([[a+.012,-.163,h-.061],[b-.012,-.163,h-.061]],.078,zinc,'iron',10)
}

function trim(f,x,z,w,h,col=ivory){
  for(const s of [-1,1])f.stone(x+s*(w+.164)/2,.019,z+h/2,.165,.118,h+.052,col)
  f.stone(x,.009,z+h+.092,w+.328,.136,.185,col)
}

function folded(f,x,z,w,h,c=bone){
  for(const s of [-1,1]){
    const a=x+s*(w/2-.078)
    f.box(a,.056,z+h/2,.148,.165,h,c)
    for(let j=0;j<12;j++)f.box(a,-.032,z+h-.084-.047*j,.105,.022,.023,0x928e84,'paint',{rotX:.31})
    for(const t of [.18,.76])f.box(a,-.034,z+h*t,.128,.03,.021,pewter,'iron')
  }
}

function door(f,x,b,w,h,col,leaves=2){
  f.stone(x,.086,b-.108,w+.05,.335,.22,ash)
  f.box(x,.193,b+h/2,w+.025,.076,h+.018,col)
  const t=h-.43,sw=w/leaves
  f.box(x,.142,b+t+.214,w-.068,.039,.368,glass,'glass')
  for(let i=0;i<leaves;i++){
    const u=x+sw*(i-(leaves-1)/2)
    for(const a of [.23,.706]){
      f.box(u,.142,b+a*t,sw-.131,.055,t*.384,lead)
      f.box(u,.103,b+a*t,sw-.17,.04,t*.36,col)
      f.box(u,.074,b+a*t,sw-.251,.024,t*.312,col)
    }
    if(i)f.box(u-sw/2,.114,b+h/2,.053,.08,h,col)
  }
  f.box(x,.107,b+t,w,.1,.079,col)
  const hx=x+(leaves===1?.337*w:.089)
  f.tube([[hx,.131,b+1.013],[hx,-.014,b+1.013],[hx+.127,-.014,b+1.013]],.019,brass,'iron',7)
}

// Dress the two spandrels of a punched rectangular head, then lay the
// archivolt and fanlight into the remaining semicircular opening.
function round(f,x,z,w,r,c=limestone){
  const a=w/2,n=16
  const p=(j,d=0)=>[x+(a+d)*cos(j*PI/n),z+(r+d)*sin(j*PI/n)]
  for(const s of [-1,1]){
    const pts=Array.from({length:9},(_,j)=>p(s<0?n-j:j))
    pts[8][0]+=s*.006 // joint between the two spandrels
    pts.push([x+s*a,z+r])
    f.mesh(c,'mineral').addPrismXZ(pts,-.004,.323)
  }
  const rings=Array.from({length:n+1},(_,i)=>[[0,-.053],[.068,-.053],[.068,.011],[0,.011]]
    .map(([d,b])=>{const [u,h]=p(i,d);return [u,b,h]}))
  f.mesh(ivory,'mineral').addLoft(rings,{capStart:true,capEnd:true})
  f.mesh(glass,'glass').addPrismXZ(Array.from({length:17},(_,j)=>p(j)),.244,.284)
}

function cross(f,x,z,w,h,split=true){
  const t=.636*h
  f.box(x,.248,z+h/2,w+.022,.033,h+.018,glass,'glass')
  f.stone(x,.087,z+t,w,.217,.092,ivory)
  if(split)f.stone(x,.068,z+h/2,.093,.231,h,ivory)
  for(const s of [-1,1]){
    f.stone(x+s*(w+.055)/2,.018,z+h/2,.056,.132,h+.11)
    f.stone(x+s*(w+.098)/2,-.038,z+h/2,.026,.067,h+.174,ivory)
  }
  f.drip(x,0,z-.113,w+.144)
}

// Upright, tapered leaves and round flower heads in the stone recesses.
function geraniums(f,x,z,w){
  f.box(x,-.089,z,w,.223,.171,0x51483c,'matte')
  f.box(x,-.088,z+.069,w+.019,.239,.038,zinc,'iron')
  for(let j=0;j<14;j++){
    const u=x+w*(j/13-.5)*.892,y=-.138-.062*sin(j*2.7),v=z+.211+.061*sin(3.84*j)
    f.tube([[u,-.112,z+.075],[u,y,v],[u+.023,y-.027,v+.072]],
      [.022,.077,.014],j%3?0x415b37:0x70834a,'matte',5)
    if(j%3===1)f.tube([[u,y-.022,v],[u,y-.048,v+.078],[u,y-.066,v+.117]],
      [.019,.068,.036],j%2?0xa3303c:0xb34a77,'matte',6)
  }
}

function spout(f,x,z){
  // Square socket, tapered channel, snout and ears of the eroded chimera.
  f.stone(x,-.115,z,.329,.312,.345,ash)
  const rings=[[0,.154,0],[-.32,.133,.04],[-.57,.097,.083],[-.751,.136,.095],[-.925,.084,.057]]
    .map(([y,r,d])=>Array.from({length:8},(_,j)=>[x+r*cos(j*PI/4),y,z+d+r*sin(j*PI/4)]))
  f.mesh(0x958773,'mineral').addLoft(rings,{capStart:true,capEnd:true})
  for(const s of [-1,1])f.tube([[x+s*.067,-.666,z+.172],[x+s*.12,-.622,z+.286]],
    [.063,.013],ash,'mineral',6)
  f.box(x,-.931,z+.067,.11,.022,.055,iron)
}

// The field label for this large mixed parcel is 10. Its two street
// elevations include the Renaissance gable documented as number 14.
export function dix(){
  const f=new Front(),w=Math.hypot(7.8,8.2),k=3.852,h=9.365
  const low=[[1.456,.029,1.614,2.911],[2.958,.988,.864,1.952]]
  wall(f,0,k,5.325,[...low,[1.098,3.519,.81,1.261],[2.968,3.519,.81,1.261]],
    -.01334,-.174,0,0xeee3cf,'crepi')
  door(f,...low[0],0x758785)
  f.sash(...low[1],1,white)
  f.stone(2.958,-.012,.928,1.035,.199,.12)
  geraniums(f,2.958,1.077,.695)
  f.box(2.014,-.018,3.086,3.224,.134,.291,0x666969)
  for(const x of [1.098,2.968]){
    f.sash(x,3.519,.81,1.261,1,white)
    f.stone(x,-.031,3.477,.946,.162,.083)
  }
  cornice(f,0,k,5.325)
  f.pipe(.159,5.325)
  const windows=[[5.201,4.173,.842,2.131],[8.487,4.173,1.41,2.131],
    [6.36,6.968,1.568,1.972],[8.664,6.968,1.567,1.972]]
  wall(f,k,w,h,[[7.14,.875,2.594,2.799],[10.038,.011,1.193,3.027],
    [10.038,3.335,.396,.649],...windows],-.01334,0,.0987,0xe9ddc9)
  round(f,7.14,2.5,2.594,1.174)
  f.box(7.14,.258,1.687,2.608,.046,1.632,0x5e6060,'glass')
  for(let j=-2;j<=2;j++){
    const c=1.625+1.174*Math.sqrt(1-(j/2)**2)
    f.box(7.14+j*.6485,.195,.875+c/2,.064,.089,c,0x403734)
  }
  f.box(7.14,.157,2.5,2.594,.106,.086,oak)
  f.stone(7.14,-.024,.801,2.68,.189,.148)
  for(const x of [6.32,7.14,7.96])geraniums(f,x,.979,.768)
  door(f,10.038,.011,1.193,2.429,0x392c28,1)
  round(f,10.038,2.44,1.193,.598)
  round(f,10.038,3.768,.396,.216)
  f.box(10.038,.223,3.555,.402,.067,.453,0x948b78,'mineral')
  f.drip(10.038,.012,3.225,.523)
  for(const b of windows)cross(f,...b,b[2]>1.)
  for(const z of [6.451,6.858,9.112])f.drip((w+k)/2,-.018,z,w-k-.108)
  for(const x of [k+.202,w-.207]){
    f.stone(x,-.046,5.513,.133,.125,7.241)
    for(const z of [1.861,3.823,6.427,9.072]){
      f.stone(x,-.085,z,.232,.187,.089)
      f.drip(x,-.077,z+.043,.248)
    }
    for(let j=-1;j<=1;j++)f.tube([[x+j*.041,-.098,3.536],[x+j*.074,-.173,3.779]],
      [.033,.059],ash,'mineral',6)
    spout(f,x,9.232)
  }
  spout(f,w-.207,5.14)
  // Punched centre between triangular gable cheeks. No stone behind glass.
  const peak=14.125,mid=7.959,lo=6.918,hi=9.,top=11.454
  wall(f,lo,hi,top,[[7.402,10.119,.566,1.21],[8.506,10.119,.566,1.21]],0,0,0,0xe9ddc9,'stone',h)
  const g=f.mesh(0xe9ddc9,'stone')
  for(const x of [7.402,8.506]){
    round(f,x,11.027,.566,.302)
    f.box(x,.228,10.574,.583,.068,.912,0x554d42)
  }
  f.drip(mid,0,10.013,1.926)
  const crown=[[lo,top],[hi,top]]
  for(const [a,b] of [[w,hi],[k,lo]]){
    const e=h+(peak-h)*(b-a)/(mid-a)
    g.addPrismXZ([[a,h],[b,h],[b,e]],0,.351)
    if(b===lo)crown.push([mid,peak])
    crown.push([b,e])
    f.mesh(lead,'iron').addStrokeXZ(a,h,mid,peak,.084,-.116,.41)
  }
  g.addPrismXZ(crown,0,.369)
  return f
}

// The three coloured lower panes follow the photographed temporary display.
export function douze(){
  const f=new Front(),w=Math.hypot(3,4.1),h=5.289
  wall(f,0,w,h,[[2.993,.437,3.257,2.284],[2.99,3.407,1.127,1.375]],-.00709,.155,-.044,
    0xe7dcca,'crepi')
  f.stone(2.993,-.012,.377,3.449,.23,.123)
  f.stone(w/2,-.009,.143,w-.058,.063,.453,ash)
  f.box(2.993,.228,1.58,3.284,.06,2.314,glass,'glass')
  for(let i=0;i<4;i++)f.box(1.3645+i*3.257/3,.15,1.58,.073,.127,2.311,pewter)
  f.box(2.993,.16,1.764,3.25,.122,.069,pewter)
  for(let j=0;j<3;j++){
    const x=2.993+(j-1)*3.257/3
    f.box(x,.169,1.112,.992,.028,1.231,0x297b87,'matte')
    const polygon=(points,c,y=.13)=>f.mesh(c,'matte').addPrismXZ(points.map(([u,z])=>[x+u,z]),y,y+.017)
    polygon([[-.479,.51],[-.387,1.01],[-.131,1.329],[.131,1.145],[.302,.856],[.309,.507]],
      [0x9c4844,0xb25835,0xddd0ac][j])
    polygon([[.336,.509],[.111,1.217],[.309,1.43],[.466,1.194],[.474,.51]],j===1?0x4c9474:0xd9a348)
    for(const s of [-1,1]){
      const u=x+s*.201,z=1.293+.097*s*cos(j*PI)
      for(const [r,c,y] of [[.169,lead,.112],[.142,s<0?0xf3d998:0xf3e7c7,.098]])
        f.tube([[u,y+.021,z],[u,y,z]],r,c,'matte',12)
      f.mesh(lead,'paint').addStrokeXZ(x+s*.398,1.728,u,z+.151,.012,.097,.12)
    }
  }
  f.window(2.99,3.407,1.127,1.375,{jambs:false,lintel:false,frame:oak})
  f.box(.648,-.018,.662,.5,.054,.794,bone)
  f.pipe(4.946,h)
  cornice(f,0,w,h)
  return f
}

function grille(f,x,z,w,c,ornate=false){
  const y=-.188,h=.802
  for(const a of [z+.086,z+h]){
    f.box(x,y,a,w+.14,.042,.032,c,'iron')
    for(const s of [-1,1])f.box(x+s*(w+.098)/2,y/2,a,.039,-y+.035,.032,c,'iron')
  }
  const n=Math.ceil(w/(ornate?.42:.51)),dx=w/n
  for(let i=0;i<=n;i++)f.box(x-w/2+i*dx,y,z+h/2,.023,.027,h,c,'iron')
  const b=f.mesh(c,'iron')
  for(let i=0;i<n;i++){
    const a=x-w/2+dx*(i+.5)
    for(const s of [-1,1]){
      b.addStrokeXZ(a+s*dx/2,z+.42,a,z+.095,.013,y-.011,y+.011)
      b.addStrokeXZ(a+s*dx/2,z+.42,a,z+.796,.013,y-.011,y+.011)
      if(ornate){
        const points=Array.from({length:10},(_,k)=>{
          const t=k*.57,r=.109-.008*k
          return [a+s*(.069+r*cos(t)),y,z+.583+r*sin(t)]
        })
        f.tube(points,.013,c,'iron',5)
      }
    }
    f.tube([[a,y,z+.42],[a,y-.043,z+.42]],.039,c,'iron',8)
  }
}

// Lucarne returns disappear into the steep lower slate apron. The recessed
// pane stays in front of the slate even at the bottom of the sill.
function lucarne(f,x,z,w,h,arched=false){
  f.box(x,.971,z+h/2,w+.336,1.612,h,slate)
  f.sash(x,z+.09,w,h-.163,2,white,-.056)
  for(const s of [-1,1]){
    f.stone(x+s*(w+.169)/2,.098,z+h/2,.173,.398,h+.089,ivory)
    f.stone(x+s*(w+.224)/2,.078,z+.222,.224,.437,.502)
  }
  f.drip(x,-.063,z-.031,w+.401)
  const a=w/2+.24
  if(arched){
    const arc=Array.from({length:13},(_,j)=>[x+a*cos(j*PI/12),z+h+.276*sin(j*PI/12)])
    f.mesh(ivory,'mineral').addPrismXZ(arc,-.131,1.132)
    f.mesh(zinc,'iron').addLoft(arc.map(([u,v])=>[[u,-.189,v-.023],[u,-.189,v+.028],
      [u,1.144,v+.028],[u,1.144,v-.023]]),{capStart:true,capEnd:true})
  }else{
    f.mesh(limestone,'mineral').addPrismXZ([[x-a,z+h],[x+a,z+h],[x,z+h+.402]],-.162,1.217)
    for(const s of [-1,1])f.mesh(slate,'paint').addStrokeXZ(x+s*(a+.037),z+h-.013,x,z+h+.431,.044,-.214,1.396)
  }
  f.stone(x,-.037,z+h-.04,w+.422,.284,.121)
}

export function axa(){
  const f=new Front(),w=Math.hypot(3.7,5),h=6.973
  const bays=[[1.639,3.783,1.446,2.431],[4.581,3.783,1.446,2.431]]
  wall(f,0,w,h,[[3.11,.066,4.958,2.936],...bays],-.00788,.176,.085,0xf5ebda)
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{frame:white,jambCol:white})
    grille(f,x,z,a,0xd1c9b9)
    f.mould(x,-.058,z+b+.127,a+.298,[[0,0],[.041,0],[.13,.066],[.13,.118],[-.03,.118]],ivory)
    lucarne(f,x,h-.019,.872,1.417,true)
  }
  cornice(f,0,w,h,true)
  f.pipe(.148,h)
  // Large bronze-edged office window, return panel and setback glass door.
  f.stone(3.11,.184,-.055,5.041,.576,.244,limestone)
  for(const x of [.674,4.073,5.547])f.box(x,.127,1.544,.073,.116,2.926,0x40372e)
  for(const z of [.118,2.952]){
    f.box(2.376,.123,z,3.409,.119,.096,0x40372e)
    f.box(4.814,.384,z,1.475,.122,.092,0x40372e)
    f.box(4.083,.252,z,.063,.257,.081,0x40372e)
  }
  for(const x of [4.129,5.485])f.box(x,.383,1.543,.062,.105,2.902,0x40372e)
  f.tube([[4.265,.378,.904],[4.265,.245,.904],[4.265,.245,1.431],[4.265,.378,1.431]],
    .019,zinc,'iron',8)
  f.box(.327,-.02,1.138,.283,.053,.085,lead,'iron')
  f.box(5.793,-.033,1.162,.147,.079,.26,pewter,'iron')
  f.box(5.793,-.077,1.182,.101,.017,.106,iron)
  // Porcelain fascia and separate square enamel plaque with diagonal red stroke.
  f.box(3.11,-.052,3.321,4.956,.131,.588,white)
  f.box(3.11,-.126,3.087,4.951,.029,.035,blue)
  f.box(1.002,-.131,3.333,.633,.096,.633,0x102687)
  f.mesh(0xed3032,'paint').addStrokeXZ(1.025,3.327,1.307,3.639,.016,-.192,-.178)
  return f
}

export function vingtDeux(){
  const f=new Front(),w=Math.hypot(4.2,4.5),h=6.812
  const bays=[[1.698,3.784,1.293,2.143],[4.444,3.784,1.293,2.143]]
  wall(f,0,w,h,[[3.177,.054,4.836,2.675],...bays],-.00991,.0846,.0602,0xd6cbb7)
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{frame:bone})
    lucarne(f,x,h,.913,1.558)
  }
  cornice(f,0,w,h)
  f.pipe(w-.129,h)
  f.stone(3.071,-.147,3.683,5.856,.424,.148,ivory)
  grille(f,3.071,3.752,5.567,iron,true)
  // Closed shop as photographed, green jambs, red curtain and a rolled cream store.
  f.box(3.177,.276,1.396,4.859,.086,2.708,0x374a3c)
  for(let j=0;j<3;j++){
    const x=1.585+j*1.592
    f.box(x,.212,1.217,1.491,.082,2.196,velvet,'matte')
    f.box(x,.184,2.498,1.49,.051,.269,0x3e664e)
    f.box(x,.157,1.206,1.438,.026,2.152,0x653039,'glass')
    for(let i=0;i<9;i++){
      const u=x-.629+.157*i
      f.box(u,.142,1.206,.059,.009,2.137,i%2?0x73333c:0x682b33,'matte')
    }
    f.box(x,.134,.185,1.511,.052,.096,0x344c3a)
  }
  f.box(3.692,.094,1.122,.141,.069,.214,0x33302c,'iron')
  f.tube([[3.692,.06,1.122],[3.692,.015,1.122]],.051,brass,'iron',8)
  f.stone(3.177,.106,-.027,4.866,.318,.17,ash)
  f.box(3.177,-.058,3.092,5.071,.212,.72,0x374638)
  f.box(3.177,-.184,3.092,4.946,.069,.589,0xe9dbc2)
  f.tube([[.382,-.276,3.463],[5.87,-.276,3.463]],.105,bone,'matte',10)
  f.box(3.126,-.445,3.424,5.51,.446,.057,0xccb694,'matte',{rotX:.241})
  f.box(3.126,-.663,3.349,5.54,.065,.092,white)
  return f
}

export function vingtSix(){
  const f=new Front(),w=Math.hypot(6.4,6.4),h=6.071
  const bays=[[1.15,3.403,1.029,1.719],[3.714,3.403,1.038,1.719],
    [5.776,3.403,1.083,1.719],[7.989,3.403,1.016,1.719]]
  wall(f,0,w,h,[[1.006,.079,1.053,2.584],[3.016,.873,1.695,1.79],
    [5.704,.006,1.116,2.563],[7.816,.509,1.761,2.06],...bays],-.01005,.013,.05,
    0xcbbeaa,'crepi')
  door(f,1.006,.079,1.053,2.584,0x723e36,1)
  door(f,5.704,.006,1.116,2.563,0x4c4a43,1)
  f.window(3.016,.873,1.695,1.79,{frame:oak,panes:3})
  f.window(7.816,.509,1.761,2.06,{frame:pewter,lintel:false})
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{frame:x<5?white:pewter,jambs:x<5,lintel:x<5})
    if(x<5)folded(f,x,z,a,b)
  }
  for(const [x,a] of [[1.006,1.053],[5.704,1.116]])trim(f,x,x<3?.079:.006,a,2.563)
  f.box(6.915,-.041,2.72,3.923,.156,.286,0x62584f)
  f.box(7.813,.109,1.537,1.738,.079,2.057,0x91948e)
  for(let j=0;j<28;j++)f.box(7.816,.065,.575+j*.07,1.703,.035,.024,0xbeb9ac)
  f.pipe(4.758,h)
  cornice(f,0,w,h)
  lucarne(f,1.878,h,.842,1.25)
  // The return ridge meets the street as a narrow second gable.
  for(const a of [2.79,w])f.mesh(zinc,'iron').addStrokeXZ(a,h,5.91,9.561,.055,-.095,.185)
  f.box(5.91,-.017,7.248,.625,.067,.944,lead)
  for(const s of [-1,1])f.stone(5.91+s*.352,-.03,7.248,.084,.144,1.101)
  for(let j=0;j<14;j++)f.box(5.91,-.062,6.835+j*.064,.573,.052,.057,
    0x7d817b,'paint',{rotX:.382})
  f.drip(5.91,-.018,6.668,.726)
  f.stone(5.91,-.041,7.787,.807,.145,.116,ivory)
  return f
}

export function onze(){
  const f=new Front(),w=Math.hypot(5.1,7.5),h=7.292
  const bays=[[1.481,4.049,1.105,2.095],[4.611,4.049,1.117,2.095],[7.683,4.049,1.14,2.095]]
  const narrow=[1.052,2.394,3.737]
  wall(f,0,w,h,[...narrow.map(x=>[x,.839,.83,1.974]),[5.775,.139,2.321,2.719],
    [7.938,.867,.923,1.95],...bays],.014,.156,.178,0xe3d8c1,'crepi')
  for(const x of narrow)f.window(x,.839,.83,1.974,{frame:white,jambs:false,lintel:false,panes:1})
  f.window(7.938,.867,.923,1.95,{frame:white,jambs:false,lintel:false})
  door(f,5.775,.139,2.321,2.719,0x646e6a,3)
  trim(f,5.775,.139,2.321,2.719)
  f.drip(5.775,-.027,3.176,2.653,white)
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{frame:white,lintel:false})
    if(x===1.481)f.shutters(x,z,a,b,{col:bone,slatCol:0xcac0ad,hingeCol:ash})
    else folded(f,x,z,a,b)
    f.box(x,-.098,z+.468,a+.16,.038,.038,iron,'iron')
    for(const s of [-1,1])f.box(x+s*(a+.134)/2,-.051,z+.468,.028,.155,.037,iron,'iron')
  }
  f.drip(w/2,-.016,3.646,w-.175)
  cornice(f,0,w,h,true)
  f.pipe(.158,h)
  return f
}

export function quinze(){
  const f=new Front(),w=Math.hypot(4.4,6.1),h=7.231
  const bays=[[1.365,3.928,1.151,2.199],[3.79,3.928,1.151,2.199],[6.17,3.928,1.151,2.199]]
  wall(f,0,w,h,[[1.346,.113,2.067,2.831],[3.79,.941,1.202,1.994],
    [6.17,.174,1.252,2.762],...bays],.00891,.1496,.039,0xded1b7,'crepi')
  door(f,1.346,.113,2.067,2.831,0x657a71,2)
  door(f,6.17,.174,1.252,2.762,oak,1)
  trim(f,1.346,.113,2.067,2.831)
  trim(f,6.17,.174,1.252,2.762)
  f.window(3.79,.941,1.202,1.994,{frame:bone})
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{frame:bone,lintel:false})
    folded(f,x,z,a,b,0xd9d3c7)
    if(x===3.79)geraniums(f,x,z+.075,.734)
  }
  for(const x of [1.759,5.316])lucarne(f,x,h-.035,.911,1.762)
  f.drip(w/2,-.02,3.481,w-.173)
  f.pipe(w-.106,h)
  cornice(f,0,w,h)
  return f
}

export function dixNeuf(){
  const f=new Front(),w=Math.hypot(3.2,4.1),h=7.104
  const bays=[[1.329,3.891,1.097,2.073],[3.713,3.891,1.101,2.073]]
  wall(f,0,w,h,[[1.329,.152,1.239,2.541],[3.713,.921,1.204,1.801],...bays],
    .003,.001,.748,0xe7d9c1,'crepi')
  door(f,1.329,.152,1.239,2.541,0x38584e,1)
  trim(f,1.329,.152,1.239,2.541)
  f.window(3.713,.921,1.204,1.801,{frame:bone})
  f.quoins(w-.021,.019,h-.278,{side:-1,step:.426})
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{frame:white})
    folded(f,x,z,a,b)
    grille(f,x,z,a,pewter)
  }
  geraniums(f,3.713,3.973,.879)
  lucarne(f,2.178,h,.914,1.662,true)
  f.pipe(4.61,h)
  cornice(f,0,w,h)
  return f
}
