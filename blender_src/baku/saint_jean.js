// Saint-Jean, Langeais. Individual street elevations, X right, -Y towards
// the viewer. Offsets in build_saint_jean.js are for inspection only.
import {Front, PAL} from './langeais_kit.js'

const {cos,sin,PI}=Math
const white=0xefe9dc, shadow=0x998874, ivory=0xe5dac6, honey=0xc58b51
const peach=0xe9af90, rose=0xeab6a7, plum=0x713439, ink=0x3e3734
const sage=0xa9c5b6, steel=0x4f6168, bronze=0x665549, copper=0x965139

// A glazed shop is a real hole in the street wall. Its single-sided pane
// and letter outlines are fitted by Pierre, after the closed-mesh export.
class Street extends Front {
  constructor(w,h,slope,base=0,finish='stone',colour=PAL.tuffeau){
    super()
    Object.assign(this,{w,h,slope,base,finish,colour,holes:[]})
  }
  complete({dentils=false,gutter=true,pipe=null}={}){
    this.wall(this.w,this.h,this.holes,this.slope,this.base-.12,this.finish,this.colour)
    this.cornice(this.w,this.h,{modillions:dentils,step:.243,gutter})
    if(pipe!==null)this.pipe(pipe,this.h,this.base+pipe*this.slope-.08)
    return this
  }
  frame(x,y,z,w,h,b,d,c,m='paint'){
    const rings=[[0,-1],[b,-1],[b,1],[0,1]].map(([r,v])=>
      [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>[x+s*(w/2-r),y+v*d/2,z+t*(h/2-r)]))
    this.mesh(c,m).addLoft(rings,{closedLoop:true})
  }
  hoop(x,y,z,rx,rz,r,c,m='iron',n=16){
    const rings=Array.from({length:n},(_,i)=>{
      const a=i*2*PI/n
      return [[-r,-r],[r,-r],[r,r],[-r,r]].map(([p,q])=>[x+(rx+p)*cos(a),y+q,z+(rz+p)*sin(a)])
    })
    this.mesh(c,m).addLoft(rings,{closedLoop:true})
  }
  band(z,h,d,c=ivory,x=this.w/2,w=this.w){
    this.stone(x,-d*.43,z,w,d,h,c)
  }
  shutter(x,z,w,h,c,slats=true){
    this.holes.push([x,z,w,h])
    this.box(x,.195,z+h/2,w+.02,.08,h+.035,ink)
    const n=slats?4:2
    for(let i=0;i<n;i++){
      const u=x+w*((i+.5)/n-.5)
      this.box(u,.122,z+h/2,w/n-.012,.079,h-.016,c)
      if(slats){
        this.frame(u,.079,z+h/2,w/n-.014,h-.024,.029,.026,white)
        for(let j=0;j<20;j++){
          const a=z+.04+(h-.08)*(j+.5)/20
          this.box(u,.067,a,w/n-.066,.025,.028,0xb6aea1,'paint',{rotX:.37})
        }
      }else{
        for(let k=1;k<5;k++)this.box(u+w/n*(k/5-.5),.079,z+h/2,.008,.015,h-.03,bronze)
        for(const t of [.18,.83])this.box(u+(i-.5)*w*.24,.062,z+h*t,w*.239,.021,.036,bronze,'iron')
      }
    }
    this.drip(x,0,z-.12,w+.096)
  }
  surrounds(x,z,w,h,top=false){
    for(let j=0;j<3;j++)
      this.frame(x,-.018-j*.017,z+h*.5,w+.37-j*.13,h+.35-j*.12,.058,.068,
        [ivory,0xcbbb9e,0xe6d7bf][j],'mineral')
    if(top)this.drip(x,-.069,z+h+.153,w+.49)
  }
  guard(x,z,w,c=bronze){
    for(const a of [.06,.34])this.box(x,-.125,z+a,w+.13,.036,.034,c,'iron')
    for(const s of [-1,1])this.box(x+s*(w/2+.033),-.061,z+.20,.026,.172,.31,c,'iron')
    for(const s of [-1,0,1]){
      const u=x+s*w*.31
      this.hoop(u,-.125,z+.2,.142,.14,.011,c,'iron',12)
    }
  }
  // An inset folding shutter shows a narrow painted reveal at either side.
  casement(x,z,w,h,c=white,fold=null){
    this.holes.push([x,z,w,h])
    this.window(x,z,w,h,{jambs:false,lintel:false,frame:c})
    if(fold)for(const s of [-1,1]){
      this.box(x+s*(w/2-.055),.02,z+h/2,.107,.253,h-.014,fold)
      this.box(x+s*(w/2-.053),-.117,z+h/2,.012,.034,h-.018,shadow)
    }
  }
  dormer(x,z,{light=false}={}){
    const c=light?ivory:0x505054
    this.box(x,.964,z+.567,1.31,1.644,1.524,PAL.slate,'matte')
    this.frame(x,.098,z+.662,1.31,1.381,.124,.198,c)
    this.sash(x,z+.075,1.07,1.136,2,white,.05)
    this.mesh(c).addPrismXZ([[x-.703,z+1.328],[x+.703,z+1.328],[x,z+1.727]],.046,1.91)
    for(const s of [-1,1]){
      this.box(x+s*.382,.974,z+1.551,.895,2.079,.077,PAL.slate,'matte',{rotY:s*.49})
      this.mesh(light?white:PAL.zinc).addStrokeXZ(x+s*.708,z+1.324,x,z+1.7,.035,-.066,.062)
    }
    this.drip(x,-.009,z-.047,1.26)
  }
  lamp(x,z,y=-.21){
    this.tube([[x,y,z],[x,y-.297,z+.069],[x,y-.36,z+.032],[x,y-.36,z-.034]],.016,bronze,'iron',6)
    this.box(x,y-.36,z-.073,.226,.139,.105,0x92867a,'iron',{rotX:-.48})
    this.box(x,y-.356,z-.126,.193,.109,.016,PAL.lampWarm,'lampes',{rotX:-.48})
  }
  // Timber stallriser and a narrow brass pull at the jamb of a door.
  shopBay(x,z,w,h,c,door=false,lights=0){
    this.holes.push([x,z,w,h])
    this.frame(x,.038,z+h/2,w+.032,h+.02,.063,.151,c)
    const base=door?.181:.467
    this.box(x,.033,z+base/2,w-.068,.125,base,c)
    this.frame(x,-.042,z+base/2,w-.164,base-.069,.026,.042,door?c:0x819094)
    this.box(x,-.051,z+base,w,.084,.049,c)
    if(lights){
      const a=w/lights
      for(let j=1;j<lights;j++)this.box(x-w/2+j*a,.052,z+(base+h)/2,.027,.049,h-base,white)
      for(let j=1;j<6;j++)this.box(x,.047,z+base+(h-base)*j/6,w-.086,.043,.027,white)
    }
    if(door){
      const u=x-w/2+.109
      this.tube([[u,.006,1.076],[u,-.091,1.079],[u,-.091,1.4],[u,.006,1.405]],.016,PAL.brass,'iron',6)
      this.stone(x,-.025,z-.056,w,.355,.11,shadow)
    }
  }
}

function trois(){
  const f=new Street(5.700877,5.301,.018594,0,'crepi',0xded7cb)
  f.band(2.802,.132,.093)
  f.shutter(2.798,.446,1.308,1.86,0x637b78,false)
  f.shutter(2.798,3.151,1.25,1.532,0xe1d7c8,false)
  f.holes.push([4.858,.228,.927,2.219])
  f.door(4.858,.228,.927,2.219,{col:0x536e69,trimCol:0x63817c,transom:false})
  f.stone(4.858,-.018,2.534,1.236,.14,.164)
  return f.complete()
}

// Painted blossom and wheat motifs, redrawn in relief on the shop windows.
function bloom(f,x,z,r,c){
  const y=-.108
  f.tube([[x-.052,y,.315],[x+.045,y,z-.19],[x,y,z]],.011,0x486245,'paint',5)
  for(const s of [-1,1]){
    const a=z-.215+.061*s
    f.tube([[x,y,a-.09],[x+s*.094,y,a],[x+s*.173,y,a+.024]],[.015,.043,.007],0x50854d,'paint',5)
  }
  for(let i=0;i<8;i++){
    const a=i*PI/4
    f.tube([[x+.155*r*cos(a),y-.019,z+.155*r*sin(a)],[x+r*.62*cos(a),y-.019,z+r*.62*sin(a)],[x+r*cos(a),y-.019,z+r*sin(a)]],
      [r*.093,r*.242,r*.083],c,'paint',5)
  }
  f.tube([[x,y-.023,z],[x,y-.059,z]],r*.244,0xe9b442,'paint',8)
}

function fournil(){
  const f=new Street(6.896376,5.325,.019575,0,'crepi',0xd4c4ae)
  f.shutter(1.295,3.583,1.097,1.29,0xe9ded2)
  f.casement(3.887,3.583,1.112,1.29,ivory,white)
  for(const [x,w] of [[1.586,1.857],[4.245,2.302],[5.87,.947]]){
    f.holes.push([x,.251,w,2.394])
    f.frame(x,-.013,1.449,w+.069,2.432,.064,.125,0x9d846c)
    f.stone(x,x>5?.074:-.007,.167,w,x>5?.287:.348,.176,0xb4a38c)
  }
  for(const [x,w] of [[.433,.476],[2.795,.617],[6.563,.492]]){
    // The last pier abuts the pinch point on Rue Charles VIII. Set the
    // case flush there and keep the deeper hood above the entrance.
    const d=x>6?.219:1
    f.box(x,-.068*d,1.369,w,.24*d,2.561,peach)
    f.box(x,-.136*d,.281,w+.023,.183*d,.451,0xd19c85)
    f.box(x,-.138*d,.505,w+.059,.193*d,.071,peach)
    f.box(x,-.19*d,1.553,w-.083,.025*d,1.913,rose)
    f.frame(x,-.211*d,1.553,w-.133,1.842,.013,.019*d,plum)
    f.frame(x,-.218*d,1.553,w-.066,1.954,.039,.037*d,0xf2c09b)
  }
  f.box(3.502,-.081,2.993,6.618,.314,.786,peach)
  f.box(3.502,-.245,2.993,5.716,.026,.665,rose)
  for(const [u,w] of [[.423,.321],[3.502,5.596],[6.583,.321]]){
    f.frame(u,-.266,2.993,w,.565,.014,.024,plum)
    f.frame(u,-.253,2.993,w+.087,.657,.029,.048,0xf5c298)
  }
  f.mould(3.502,-.217,3.369,6.622,[[-.03,0],[.035,0],[.098,.088],[-.03,.099]],peach,'paint')
  f.box(3.502,-.127,2.609,6.619,.243,.072,0xf4c799)
  for(let i=0;i<6;i++)f.lamp(.86+i*1.039,3.457,-.09)
  for(let j=0;j<3;j++){
    const a=-.28+j*.277
    f.mesh(plum).addStrokeXZ(2.584,1.49,2.985,1.588+a*.254,.009,-.224,-.206)
    for(let i=0;i<4;i++){
      const x=2.815+i*.047,z=1.547+i*.011+a*.254
      f.mesh(plum).addStrokeXZ(x,z,x+.025,z+.041,.009,-.225,-.207)
    }
  }
  for(const [x,z,r,c] of [[1.926,.608,.208,white],[2.222,1.132,.134,0xc0496c],
    [3.417,.79,.193,0xba4975],[4.844,.616,.151,white],[5.136,1.167,.165,0xc7546d]])
    bloom(f,x,z,r,c)
  f.hoop(4.198,-.109,1.917,.227,.227,.014,0xe8c28e,'paint',24)
  // Two separate display counters leave the right hand entrance clear.
  for(const [x,w,n] of [[1.586,1.702,4],[4.245,2.134,5]]){
    f.box(x,.706,.573,w,.787,.727,0x805536,'piece')
    f.box(x,.282,.921,w+.019,.102,.069,honey,'piece')
    for(let j=0;j<2;j++){
      const z=.981+j*.399
      f.box(x,.632,z,w,.654,.044,0xb37c4b,'piece')
      f.box(x,.325,z-.018,w,.029,.015,0xffcf84,'lampes')
      for(let i=0;i<n;i++){
        const u=x+w*((i+.5)/n-.5)
        if(j){
          f.mesh(i%2?0xa75529:0xe5a03b,'piece').addLathe([u,.512,z],[[.128,.025],[.138,.077],[.121,.126],[.055,.141]],{segments:9})
          f.mesh(0xa63631,'piece').addLathe([u,.512,z],[[.077,.129],[.055,.147]],{segments:8})
        }else{
          f.tube([[u,.332,z+.094],[u,.417,z+.109],[u,.716,z+.117],[u,.832,z+.097]],
            [.037,.107,.105,.041],i%2?honey:0xd59942,'piece',8)
          for(let k=0;k<3;k++)f.box(u,.455+.097*k,z+.213,.112,.022,.012,0xf4d096,'piece',{rotZ:.347})
        }
        if(i%2===0)f.box(u,.263,z+.046,.091,.012,.06,white,'piece',{rotX:-.23})
      }
    }
  }
  return f.complete({pipe:.076})
}

function passage(){
  const f=new Street(2.154066,5.617,.021355,0,'stone',0xcfc2a9)
  f.shutter(1.091,3.303,1.023,1.46,ivory)
  f.holes.push([1.312,.163,1.108,2.191],[.397,1.644,.508,.653])
  f.box(1.312,.113,1.252,1.122,.094,2.233,0xccc6b6)
  f.box(.397,.149,1.97,.534,.045,.699,ink,'glass')
  for(let i=0;i<6;i++)f.box(.165+.091*i,.111,1.97,.021,.032,.654,bronze,'iron')
  f.box(1.024,-.036,2.446,1.884,.123,.193,ivory)
  return f.complete({gutter:false})
}

function sept(){
  const f=new Street(12.316655,7.045,.019811)
  for(const [x,w] of [[2.824,5.648],[9.572,5.489]]){
    f.band(.346,.564,.049,0xb7a58d,x,w)
    f.band(.653,.058,.068,0xcbbb9c,x,w)
  }
  f.band(4.006,.095,.085)
  for(const x of [2.171,6.234,10.226]){
    f.shutter(x,4.099,1.264,1.938,0xe0d5c6)
    f.surrounds(x,4.099,1.264,1.938)
    f.guard(x,4.107,1.264,0x938776)
  }
  for(const x of [2.171,10.226]){
    f.shutter(x,.928,1.671,1.934,white,false)
    for(let j=0;j<6;j++){
      const u=x+(j-2.5)*.274
      f.box(u,.047,1.879,.265,.051,1.913,0xe5dacb)
      for(let i=0;i<9;i++)f.box(u,.012,2.416+i*.042,.185,.022,.017,shadow)
    }
    f.box(x,-.046,3.007,2.884,.12,.287,0xe4ddcd)
  }
  const x=6.238
  f.holes.push([x,.323,1.18,2.626])
  f.door(x,.323,1.18,2.626,{col:0x995831,trimCol:0xba7745})
  f.surrounds(x,.323,1.18,2.626)
  for(const s of [-1,1]){
    const u=x+s*.245
    f.box(u,.029,1.833,.413,.028,1.105,0x384043,'glass')
    f.frame(u,.009,1.833,.43,1.134,.034,.057,0x93542b)
    for(let j=0;j<3;j++)f.box(u+.119*(j-1),-.012,1.833,.017,.024,1.082,PAL.iron,'iron')
    for(const z of [1.525,1.83,2.135])f.mesh(PAL.iron,'iron').addStrokeXZ(u-.157,z-.12,u+.157,z+.12,.011,-.038,-.015)
  }
  f.box(x,.028,2.727,1.019,.025,.266,0x45454a,'glass')
  f.pipe(.133,7.023)
  return f.complete({pipe:12.196})
}

function james(){
  const f=new Street(7.707788,6.918,.017126,0,'stone',0xd6c9b3)
  f.band(3.783,.083,.086)
  f.drip(3.854,0,3.822,7.63)
  for(const x of [1.907,5.576]){
    f.casement(x,4.049,1.281,1.909)
    f.surrounds(x,4.049,1.281,1.909,true)
  }
  f.quoins(.154,.226,3.041,{step:.42})
  f.quoins(7.673,.168,3.052,{step:.42,side:-1})
  f.holes.push([2.028,.821,2.966,2.058],[5.505,.248,3.137,2.631])
  f.box(3.869,-.053,2.988,6.961,.183,.196,0x563e32)
  f.stone(2.028,-.096,.747,3.223,.281,.144)
  f.frame(2.028,.068,1.85,3.018,2.106,.084,.144,0x43332a)
  f.box(2.028,.004,1.193,2.947,.036,.048,0x533e31)
  f.frame(5.505,.049,1.563,3.161,2.668,.089,.147,steel)
  for(const s of [-1,1]){
    const x=5.505+s*1.024
    f.frame(x,-.001,1.564,1.014,2.584,.072,.149,steel)
    f.box(x,-.02,.504,.971,.133,.434,steel)
    f.frame(x,-.102,.503,.803,.316,.025,.048,0x66757d)
    f.box(x,-.039,1.668,1.005,.083,.057,steel)
    for(let i=0;i<2;i++)f.box(x-.18+.367*i,-.063,1.367,.306,.02,.427,i?0xc2b7a3:0x9c957d,'piece')
    f.box(5.505+s*.529,.481,1.552,.107,.959,2.587,steel)
    f.box(5.505+s*.529,1.036,1.552,.121,.137,2.587,steel)
  }
  f.stone(5.505,-.019,.174,3.233,.318,.156,shadow)
  // Recessed entrance, Loire bottles in a tiered oak display.
  for(const [x,w,y] of [[2.034,2.713,.678],[6.563,.784,.813]]){
    const n=Math.floor(w/.192)
    for(let k=0;k<2;k++){
      const z=1.008+.56*k
      f.box(x,y,z-.042,w,.446,.09,0x724730,'piece')
      f.box(x,y-.222,z-.007,w,.046,.048,0xb4844d,'piece')
      for(let j=0;j<n;j++){
        const u=x+w*((j+.5)/n-.5)
        if((j+3*k)%6===1)continue
        const c=[0x4a2d24,0x38442f,0x563b24,0x485030][(j+k)%4]
        const h=.29+.018*((j+3*k)%4)
        f.mesh(c,'glass').addLathe([u,y,z],[[.061,0],[.062,h-.107],[.027,h-.064],[.026,h+.027]],{segments:7})
        f.tube([[u,y,z+.04],[u,y,z+.148]],.064,j%3?0xddcb9c:0xa84639,'piece',7)
        f.tube([[u,y,z+h+.004],[u,y,z+h+.034]],.029,k?plum:honey,'paint',7)
      }
    }
    for(const s of [-1,1])f.box(x+s*w/2,y,1.241,.045,.434,1.018,0x805031,'piece')
  }
  return f.complete({pipe:.096,dentils:true})
}

function six(){
  const f=new Street(6.132699,6.509,-.021198,0,'stone',0xdacbae)
  for(const x of [1.663,4.366]){
    f.shutter(x,3.764,1.303,1.953,white)
    f.surrounds(x,3.764,1.303,1.953,true)
    f.dormer(x,6.551)
  }
  f.band(3.472,.121,.109)
  const olive=0xc2ba92
  for(const [x,w,door] of [[1.522,1.953,false],[3.395,.977,true],[4.899,1.916,false]]){
    f.shopBay(x,.116,w,2.697,olive,door)
    f.box(x,.146,1.539,w,.041,2.503,0x6a7472,'glass')
    f.box(x,.102,2.395,w,.066,.049,olive)
    for(let i=1;i<3;i++)if(!door)f.box(x+w*(i/3-.5),.016,1.532,.043,.115,2.448,olive)
    for(let j=0;j<12;j++){
      const u=x+w*((j+.5)/12-.5)
      f.box(u,.094,1.274,w/12,.029,1.637+.049*sin(j*2.731),j%2?0xa9b8b9:0xb8c6c5,'matte')
    }
  }
  for(let i=0;i<12;i++)f.box(4.421,-.094,2.832+i*.043,3.271,.112,.037,i%2?0xc2b6aa:ivory)
  f.box(5.978,-.045,1.365,.143,.193,2.909,0xb9aca0)
  return f.complete({pipe:.107,dentils:true})
}

function huit(){
  const f=new Street(9.884331,6.208,-.018312,0,'stone',0xe3d6b9)
  f.quoins(.012,-.048,5.929)
  f.quoins(9.866,-.177,5.929,{side:-1})
  for(const x of [2.364,6.956])f.shutter(x,3.478,1.33,1.917,copper,false)
  f.shutter(6.956,.46,1.328,1.988,0x874631,false)
  f.holes.push([3.563,.073,1.002,2.382])
  f.box(3.563,.13,1.258,.999,.092,2.406,0x8e4733)
  f.box(3.563,.075,2.256,.907,.032,.278,0x3c3934,'glass')
  for(const z of [.266,1.946,2.103])f.box(3.563,.053,z,.943,.036,.048,bronze,'iron')
  f.box(3.563,.033,1.023,.264,.04,.055,PAL.brass,'iron')
  f.pipe(4.328,6.21,-.19)
  f.band(.189,.734,.033,0xbfb198,1.493,2.986)
  f.band(.145,.568,.033,0xbfb198,6.993,5.59)
  return f.complete()
}

// Café · Restaurant de l'Église crosses two party lines. All three
// elevations are relative to the same 42.855 m datum for a level fascia.
function place(index){
  const w=[4.060788,3.080584,7.988116][index],end=[w,w,2.122][index]
  const f=new Street(w,7.091,[.024626,.018828,-.002629][index],[0,.1,.158][index],'crepi',0xd6c8b7)
  const x=[2.318,1.51,.921][index]
  if(index===2){
    f.shutter(x,4.345,1.204,1.774,sage,false)
    for(let j=0;j<10;j++)f.box(x,.053,5.694+j*.04,1.167,.044,.019,0x72877b)
    for(const s of [-1,1])f.tube([[x+s*.441,-.017,4.035],[x+s*.441,-.283,4.32],[x+s*.441,0,4.32]],.016)
  }else{
    const b=index?3.991:4.345
    f.casement(x,b,1.166,6.103-b,white,sage)
    if(index){
      f.balcony(x,b,1.352,{h:.899})
      for(const s of [-1,1])f.mesh(PAL.iron,'iron').addStrokeXZ(x+s*.581,b+.063,x-s*.581,b+.864,.011,-.192,-.168)
    }
  }
  f.surrounds(x,index===1?3.991:4.345,1.207,index===1?2.112:1.758)
  if(index!==1)f.dormer(x,7.134,{light:true})
  const bays=[[[1.277,1.185,false],[2.991,1.289,false]],[[.8,1.148,false],[2.314,1.028,true]],[[.851,1.195,false]]][index]
  for(const [u,a,door] of bays){
    f.shopBay(u,.326,a,2.552,steel,door,door?0:3)
    for(const s of [-1,1]){
      const p=u+s*(a/2+.065)
      f.box(p,-.04,1.601,.135,.187,2.612,steel)
      f.box(p,-.129,1.601,.084,.035,2.489,0x637681)
    }
  }
  if(index!==1){
    const u=index===0?.365:1.853
    f.box(u,-.064,1.587,.425,.17,2.642,0xada7a4)
    f.frame(u,-.149,1.587,.46,2.642,.044,.05,steel)
  }
  const start=index===0?.116:0
  const centre=(start+end)/2,width=end-start
  f.box(centre,-.114,3.256,width,.31,.641,0x574e50)
  f.frame(centre,-.27,3.256,width,.629,.041,.039,0x928782)
  f.box(centre,-.138,3.613,width,.401,.076,steel)
  // Folded canvas blind above the French panes with a narrow valance.
  f.box(centre,-.18,2.937,width,.398,.076,0x465964,'matte',{rotX:.198})
  f.box(centre,-.367,2.854,width,.041,.122,0x52636c,'matte')
  f.box(centre,-.39,2.811,width,.016,.018,ivory,'matte')
  for(const u of index===0?[.68,2.877]:index===1?[.744,2.341]:[1.356])f.lamp(u,3.621)
  if(index===0){
    f.pipe(.074,7.044)
    f.box(3.366,-.561,3.983,.109,.94,.037,bronze,'iron')
    f.box(3.366,-.67,3.861,.157,.693,.574,0x263954)
    for(const s of [-1,1]){
      f.tube([[3.366+s*.076,-.67,3.861],[3.366+s*.089,-.67,3.861]],.212,0xd4cbb5,'paint',18)
      f.tube([[3.366+s*.088,-.67,3.861],[3.366+s*.099,-.67,3.861]],.11,plum,'paint',16)
    }
  }
  if(index===1){
    f.box(.015,-.147,1.677,.376,.112,.61,plum)
    f.box(.015,-.211,1.68,.301,.032,.463,white)
    f.flowerBox(1.509,4.038,1.173)
  }
  if(index===2){
    f.holes.push([2.867,.283,.912,2.534])
    f.box(2.867,.143,1.558,.917,.097,2.543,0x6b392c)
    f.box(2.867,.079,1.665,.764,.046,2.027,0x413837,'glass')
    f.box(2.867,.051,1.665,.047,.046,2.028,0x713c2e)
    for(let i=0;i<=5;i++)f.box(2.867,.043,.651+i*.402,.795,.041,.057,0x693b2d)
    f.shutter(5.472,.602,1.141,1.837,0x75392e,false)
    f.casement(5.472,3.728,1.132,1.952,0x6c3a2c)
    f.dormer(5.472,6.397)
    f.quoins(3.457,.114,6.259)
    f.quoins(w-.02,.088,6.259,{side:-1})
    f.pipe(3.441,6.349)
    // The corner house drops below the restaurant's eaves. Resolve each
    // wall independently so that its gutter clears the attic casement.
    for(const [a,b,z] of [[0,3.421,7.091],[3.421,w,6.345]]){
      const wall=new Street(b-a,z,f.slope,f.base+a*f.slope,a?'stone':'crepi',a?0xd4c9b3:f.colour)
      wall.holes=f.holes.filter(([u])=>u>=a&&u<b).map(([u,...rest])=>[u-a,...rest])
      wall.complete()
      for(const [key,part] of wall.parts){
        for(let i=0;i<part.b.pos.length;i+=3)part.b.pos[i]+=a
        f.parts.set('wall'+a+'_'+key,part)
      }
    }
    return f
  }
  return f.complete()
}

// A table with a fluted enamel pedestal and two bent-cane bistro chairs.
// The assembly is repeated only on the broad pavement facing the church.
function terrasse(){
  const f=new Front()
  f.mesh(white).addLathe([0,0,0],[[.206,-.035],[.209,.033],[.078,.147],[.045,.286],[.044,.628],[.133,.714]],{segments:12})
  f.box(0,0,.736,.628,.617,.049,white,'matte')
  f.box(0,0,.717,.651,.641,.021,bronze,'iron')
  for(const s of [-1,1]){
    const x=s*.581
    for(const k of [-1,1]){
      f.tube([[x-s*.203,k*.174,-.042],[x-s*.132,k*.169,.422],[x+s*.167,k*.169,.425],
        [x+s*.191,k*.157,.714],[x+s*.221,k*.157,.912]],.019,honey,'paint',6)
      f.tube([[x+s*.181,k*.174,-.042],[x+s*.142,k*.173,.409],[x-s*.114,k*.173,.538],
        [x-s*.101,k*.169,.591],[x+s*.177,k*.156,.607]],.017,honey,'paint',6)
    }
    f.box(x,0,.443,.379,.372,.042,s<0?0x93624c:0x61735c,'matte')
    f.tube(Array.from({length:11},(_,i)=>[x+s*(.218+.019*sin(i*PI/10)),.162*cos(i*PI/10),.868+.072*sin(i*PI/10)]),.024,honey,'paint',6)
    for(let i=0;i<7;i++){
      const dz=.036*sin(PI*i/6),y=(i-3)*.045
      f.box(x+s*.191,y,.741+dz,.032,.045,.298+dz*1.52,i%2?0xcc9759:0xe1b26f,'matte',{rotY:s*.147})
    }
  }
  for(const s of [-1,1]){
    const x=s*.166
    f.mesh(white,'piece').addLathe([x,0,.76],[[.062,.003],[.094,.018],[.081,.022]],{segments:10})
    f.mesh(white,'piece').addLathe([x,0,.778],[[.041,0],[.053,.081]],{segments:10})
    f.tube([[x,0,.855],[x,0,.862]],.046,0x432513,'piece',10)
    f.tube([[x+.041,0,.801],[x+.069,0,.806],[x+.067,0,.838],[x+.043,0,.843]],.007,white,'piece',5)
  }
  return f
}

export function saintJean(){
  return {trois:trois(),fournil:fournil(),passage:passage(),sept:sept(),james:james(),
    six:six(),huit:huit(),cafe:place(0),salle:place(1),angle:place(2),terrasse:terrasse()}
}
