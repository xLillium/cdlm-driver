// Place Léon Boyer, east-facing gable and the two houses on the bend.
// Local X runs left-to-right, looking into the building (+Y). Ground samples
// are offsets from the first survey vertex, every 1/16 of the frontage.
import {Front, PAL} from './langeais_kit.js'

const {sin,cos,PI}=Math
const plaster=0xe6d6c3, chalk=0xeee7d9, trim=0xebe4d6, ink=0x2a292c
const panel=0x394550, oak=0x94735a, teal=0x314f53, linen=0xe7d9b8
const profiles={
  atelier:[0,.0366,.0658,.0946,.1214,.1474,.1735,.1998,.226,.2526,.279,.3254,.3793,.4736,.6119,.765,.9635],
  fougeray:[0,-.0731,-.1374,-.2039,-.2739,-.3493,-.4425,-.537,-.6586,-.7819,-.9083,-1.0383,-1.139,-1.232,-1.3044,-1.3625,-1.4114],
  racan:[0,.0978,.2968,.5481,.8127,1.0389,1.1723,1.2498,1.2914,1.3309,1.3761,1.4389,1.5059,1.5762,1.6444,1.7138,1.792],
  cour:[0,-.0125,-.0255,-.0367,-.0482,-.0605,-.0736,-.0856,-.1061,-.1395,-.174,-.2048,-.2342,-.2645,-.2937,-.3234,-.352]
}

// The wall must be buried even where the grade reverses or a low basement
// light sits uphill of a door. The exposed band follows the actual samples.
function masonry(f,key,w,h,holes,col=PAL.tuffeau,mat='stone'){
  const grades=profiles[key]
  f.wall(w,h,holes,0,Math.min(...grades)-.12,mat,col)
  const rings=grades.map((g,i)=>{
    const x=w*i/16
    return [[x,.012,g-.12],[x,-.042,g-.12],[x,-.042,g+.132],[x,.012,g+.158]]
  })
  f.mesh(PAL.ash,'mineral').addLoft(rings,{capStart:true,capEnd:true})
}

function light(f,x,y,z){
  f.box(x,y,z,.114,.08,.28,ink,'iron')
  f.tube([[x,y,z+.08],[x,y-.206,z+.08],[x,y-.206,z-.04]],.022,ink,'iron',6)
  f.mesh(ink,'iron').addLathe([x,y-.206,z],[[.117,-.061],[.055,.019],[.037,.04]],{segments:10})
  f.mesh(PAL.lampWarm,'lampes').addLathe([x,y-.206,z],[[.025,-.18],[.061,-.12],[.047,-.057]],{segments:10})
}

// Short and uphill drops need individual boot and collar elevations.
function drop(f,x,h,b){
  f.tube([[x,-.079,b],[x,-.079,h-.35],[x,-.207,h-.064]],.047,PAL.zinc,'iron')
  f.tube([[x,-.079,b],[x,-.079,b+.611],[x,-.079,b+.684]],[.071,.071,.056],ink,'iron')
  for(let z=b+.57;z<h-.42;z+=2.31)
    f.tube([[x,-.079,z],[x,-.079,z+.05]],.074,ink,'iron')
}

// Clear single-sheet panes are added in Pierre, independently of this
// solid joinery. The two fixed sidelights have taller kick panels.
function glazing(f,x,w,b,h,colour){
  for(const s of [-1,1]){
    for(const a of [w/2,.506])f.box(x+s*a,-.048,b+h/2,.093,.173,h,colour)
    const span=w/2-.506
    f.box(x+s*(w/2-span/2),-.031,b+.188,span,.097,.365,colour)
    f.box(x+s*(w/2-span/2),-.091,b+.167,span-.14,.035,.231,colour)
    f.box(x+s*(w/2-span/2),-.089,b+.371,span+.025,.123,.048,trim)
  }
  f.box(x,-.036,b+.067,1,.118,.121,colour)
  f.box(x,-.041,b+h-.041,w+.16,.162,.11,colour)
  f.box(x,-.039,b+h-.291,w,.093,.042,colour)
  f.tube([[x+.47,-.103,b+.868],[x+.47,-.192,b+.868],[x+.47,-.192,b+1.23],
    [x+.47,-.103,b+1.23]],.018,PAL.zinc,'iron',8)
  f.stone(x,-.018,b-.032,w+.14,.376,.071,PAL.ash)
}

function restaurant(){
  const f=new Front(),w=6.95845,x=3.55,e=4.52,peak=9.57
  masonry(f,'atelier',w,e,[[x,.76,4.14,2.25]],plaster,'crepi')
  // Gable split around a narrow, half-shuttered attic window.
  const l=x-.463,r=x+.463,t=5.934
  const g=f.mesh(plaster,'crepi')
  g.addPrismXZ([[0,e],[l,e],[l,t],[r,t],[r,e],[w,e],[x,peak]],0,.312)
  for(const a of [0,w])f.mesh(PAL.slate,'paint').addStrokeXZ(a,e,x,peak,.058,-.084,.112)
  f.window(x,e,.926,t-e,{panes:2,jambCol:trim,frame:chalk,lintel:false})
  f.box(x-.227,.052,(e+t)/2,.458,.075,t-e,trim)
  for(let i=0;i<5;i++)f.box(x-.419+.09*i,.01,(e+t)/2,.078,.024,t-e-.08,0xe3dbc9)
  f.pipe(.091,e)
  drop(f,w-.095,e,.82)
  glazing(f,x,4.14,.76,2.25,chalk)
  // Bladed retractable sunshade, enamel tray and three utensils.
  f.box(x,-.173,3.126,4.66,.35,.132,trim)
  f.box(x,-.441,3.08,4.51,.51,.041,linen,'matte',{rotX:.154})
  f.box(x,-.697,2.983,4.51,.038,.147,trim)
  f.box(x,-.064,3.791,4.428,.155,.907,0x4c3027)
  f.box(x,-.15,3.791,4.284,.033,.774,0xf0dfc8)
  for(const u of [1.672,1.827,1.982])f.box(u,-.175,3.749,.036,.024,.401,ink)
  for(let k=-1;k<=1;k++)f.box(1.672+k*.039,-.175,3.993,.018,.024,.138,ink)
  f.box(1.672,-.175,3.926,.097,.024,.035,ink)
  f.box(1.847,-.175,3.966,.075,.025,.226,ink)
  f.mesh(ink).addLathe([1.982,-.174,3.983],[[.049,-.014],[.064,.014]],{segments:10,axis:'y',scaleXY:[1,1.66]})
  for(const u of [.882,6.238])light(f,u,-.032,2.92)
  return f
}

function table(f,x,y,z){
  const c=0x353639
  f.box(x,y,z+.04,.41,.42,.074,c,'iron')
  f.box(x,y,z+.371,.088,.088,.708,c,'iron')
  f.box(x,y,z+.742,1.07,.696,.062,oak)
  for(let i=0;i<6;i++)f.box(x,y+(i-2.5)*.11,z+.781,1.05,.109,.018,
    [0xcbad8e,0xe2ccaf,0xab8b73,0xd5c0ae,0xc0ad9b,0xcebba8][i],'matte')
  for(const s of [-1,1]){
    // Folded yellow napkins, flatware, black chairs with a bent back.
    f.box(x+s*.309,y,z+.798,.163,.279,.012,0xf1c548,'matte')
    for(const u of [-.04,.04])f.box(x+s*.309+u,y,z+.807,.018,.201,.01,PAL.zinc,'iron')
    const cx=x+s*.674
    f.box(cx,y,z+.441,.415,.418,.045,c)
    for(const v of [-1,1]){
      f.tube([[cx-s*.18,y+v*.176,z],[cx-s*.142,y+v*.156,z+.43],
        [cx+s*.142,y+v*.156,z+.43],[cx+s*.192,y+v*.184,z]],.018,c,'iron',6)
      f.tube([[cx+s*.147,y+v*.163,z+.404],[cx+s*.247,y+v*.163,z+.831]],.016,c,'iron',6)
    }
    f.box(cx+s*.231,y,z+.755,.029,.394,.209,c,'matte',{rotY:s*.218})
  }
  f.box(x,y+.146,z+.922,.174,.046,.263,teal,'matte')
  for(let i=0;i<3;i++)f.box(x,y+.119,z+.95-i*.04,.118-i*.016,.007,.008,linen)
}

function terrace(){
  const f=new Front(),z=.75,x=3.413,y=-2.271
  // Raised timber structure. The stair, walk planes and rail collisions
  // are kept with the graded site in boyer_ouest.py.
  for(const u of [1.057,2.628,4.198,5.769]){
    for(const v of [-.158,-3.338]){
      f.box(u,v,.204,.128,.131,1.09,0x715744)
      if(v<-.2||u===1.057||u===5.769)f.box(u,v,1.182,.098,.098,.987,oak)
    }
    f.box(u,-1.721,z-.113,.114,3.388,.144,0x785d49)
  }
  for(let i=0;i<20;i++)f.box(x,-.103-i*.17,z-.036,4.852,.165,.072,
    [0x987b62,0xa98c70,0xb39372,0x92755c][i%4],'matte')
  for(const v of [.647,.869,1.609])f.box(x,-3.34,v,4.87,.128,.107,oak)
  for(const h of [.655,.865,1.611]){
    f.box(1.057,-1.742,h,.117,3.292,.103,oak)
    f.box(5.769,-2.551,h,.117,1.629,.103,oak)
  }
  f.box(5.769,-1.776,1.167,.098,.098,.992,oak)
  f.box(1.057,-1.753,1.241,.045,3.14,.609,0x586165,'matte')
  f.box(5.769,-2.56,1.241,.046,1.58,.609,0x586165,'matte')
  f.box(x,-3.422,1.233,4.83,.062,.858,0xcabda6,'matte')
  f.box(x,-3.463,1.083,4.81,.025,.519,teal,'matte')
  for(const u of [2.089,4.736])for(const v of [-1.277,-2.712])table(f,u,v,z)
  // Green octagonal market parasol, central shoe, eight radial ribs and
  // sewn scallops. The rod sockets into four concrete ballasts.
  for(const i of [-1,1])for(const j of [-1,1])f.stone(x+i*.216,y+j*.216,z+.045,.425,.425,.089,PAL.ash)
  f.tube([[x,y,z+.064],[x,y,z+2.541]],.038,ink,'iron',10)
  const canopy=f.mesh(0x447862,'matte')
  canopy.addLathe([x,y,z],[[.055,2.493],[1.664,2.287],[1.664,2.307],[.055,2.513]],
    {segments:8,phase:PI/8})
  const hem=[]
  for(let i=0;i<8;i++){
    const ray=(j,r,h)=>[x+r*cos(j*PI/4+PI/8),y+r*sin(j*PI/4+PI/8),z+h]
    const edge=(t,h)=>ray(i+t,1.664*cos(PI/8)/cos((t-.5)*PI/4),h)
    for(const t of [0,.09,.5,.91]){
      const a=edge(t,2.292),b=edge(t,t===0?2.193:2.106)
      const inner=([u,v,h])=>[x+(u-x)*.991,y+(v-y)*.991,h]
      hem.push([a,b,inner(b),inner(a)])
    }
    f.tube([ray(i,.021,2.482),ray(i,1.637,2.28)],.013,ink,'iron',5)
  }
  canopy.addLoft(hem,{closedLoop:true})
  f.tube([[x,y,z+2.491],[x,y,z+2.593]],[.109,.047],teal,'paint',10)
  return f
}

function fougeray(){
  const f=new Front(),w=7.40608,h=8.29
  // Low lean-to to the left of the three-storey wing.
  const holes=[[3.398,-.446,1.03,2.622],[5.98,-.711,1.16,2.649]]
  for(const u of [3.398,5.98])for(const b of [2.905,5.873])holes.push([u,b,1.16,1.842])
  masonry(f,'fougeray',w,h,holes)
  // Drop the left portion of the pierced wall to the eave of the shed.
  // A separate front is cut at the roof junction below.
  const wall=f.mesh(PAL.tuffeau,'stone')
  for(let i=0;i<wall.pos.length;i+=3)if(wall.pos[i]===0)wall.pos[i]=2.052
  f.stone(1.026,.155,1.37,2.052,.31,3.84,PAL.tuffeau)
  f.box(1.045,-.043,3.28,2.103,.174,.112,PAL.zinc,'iron')
  f.door(3.398,-.446,1.03,2.622,{col:teal,trimCol:panel,transom:false})
  f.window(5.98,-.711,1.16,2.649,{frame:teal})
  for(const u of [3.398,5.98])for(const b of [2.905,5.873]){
    f.window(u,b,1.16,1.842,{frame:teal,shutters:u<4,shutterCol:PAL.shutterCream})
    f.drip(u,-.041,b+1.946,1.575)
  }
  f.drip(4.729,0,2.497,5.277)
  f.drip(4.729,0,8.121,5.277)
  f.stone(5.98,-.332,2.79,1.938,.855,.172)
  for(const s of [-1,1]){
    f.stone(5.98+s*.637,-.192,2.567,.19,.427,.373)
    f.box(5.98+s*.902,-.37,3.702,.041,.753,.043,ink,'iron')
  }
  for(const b of [2.948,3.695])f.box(5.98,-.732,b,1.839,.039,.043,ink,'iron')
  for(let i=0;i<15;i++)f.box(5.078+i*.129,-.732,3.291,.021,.022,.844,ink,'iron')
  f.pipe(2.139,h,-.575)
  return f
}

function racan(){
  const f=new Front(),w=9.61769,h=12.176
  const door=[3.796,1.352,1.173,2.776]
  const bays=[[3.796,5.134,1.238,1.968],[3.796,8.919,1.238,2.025],
    [7.31,4.074,1.13,1.717],[7.31,7.37,1.13,1.806],[7.31,1.946,1.08,.734]]
  masonry(f,'racan',w,h,[door,...bays],0xddcfb7)
  f.door(...door,{col:0x26373a,trimCol:0x36494b,transom:false})
  for(const a of bays)f.window(...a,{frame:0x33403e,jambs:false,lintel:false})
  // Blocked first column, darker than the dressed limestone reveals.
  for(const b of [1.352,5.134,8.919]){
    const tall=b<2?2.77:2.01
    f.stone(1.323,-.012,b+tall/2,1.219,.046,tall,0xc3b49d)
    f.drip(1.323,0,b-.103,1.356)
    f.stone(1.323,-.018,b+tall+.074,1.459,.099,.156)
  }
  for(const b of [4.57,8.201])f.drip(2.45,0,b,4.821)
  for(const b of [3.44,6.832])f.drip(7.295,0,b,4.568)
  for(const [x,b,r] of [[5.516,4.872,.425],[5.516,8.011,.425],[8.957,10.718,.34]]){
    f.mesh(PAL.ash,'mineral').addLathe([x,0,b],[[r,-.071],[r+.076,-.023],[r+.076,.012]],{axis:'y',segments:20})
    f.tube([[x,-.074,b],[x,-.088,b]],r-.072,0x343b3c,'glass',20)
    f.box(x,-.104,b,.03,.032,2*r-.136,ink,'iron')
    f.box(x,-.105,b,2*r-.136,.035,.034,ink,'iron')
  }
  f.quoins(.044,.27,11.891,{step:.49,c1:PAL.tuffeau,c2:0xd9ccb5})
  f.cornice(w,h,{modillions:false})
  drop(f,4.942,h,1.08)
  f.box(2.596,-.079,1.919,.421,.181,.277,teal)
  f.box(2.596,-.172,1.98,.293,.027,.039,ink)
  light(f,.369,-.089,4.968)
  return f
}

function courtyard(){
  // Low north-facing courtyard wing behind the hotel at no. 18. The street
  // elevation on Rue Rabelais already belongs to halles_boyer.
  const f=new Front(),w=5.83567,b=.043,h=2.824
  const blue=0x777e8e,grey=0xa4a8b4
  masonry(f,'cour',w,h,[[2.828,b,4.142,2.154]],0xd7cec0,'crepi')
  glazing(f,2.828,4.142,b,2.154,blue)
  for(const x of [.659,4.997]){
    f.box(x,-.098,1.178,.179,.257,2.474,blue)
    f.box(x,-.232,1.176,.118,.023,1.974,grey)
    f.box(x,-.124,.068,.258,.278,.394,panel)
  }
  f.box(2.828,-.092,2.423,4.622,.313,.479,blue)
  f.box(2.828,-.259,2.423,4.446,.028,.372,grey)
  f.box(2.828,-.284,2.423,4.373,.028,.311,blue)
  f.drip(2.828,-.121,2.636,4.621,grey,'paint')
  f.box(2.828,-.377,2.236,4.337,.44,.038,panel,'matte',{rotX:.247})
  f.box(2.828,-.588,2.117,4.345,.036,.137,panel,'matte')
  for(const x of [.334,5.342])light(f,x,-.036,2.278)
  drop(f,5.634,h,-.413)
  return f
}

export function fronts(){
  return {atelier:restaurant(),terrasse:terrace(),fougeray:fougeray(),racan:racan(),cour:courtyard()}
}
