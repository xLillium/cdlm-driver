// Place Pierre de Brosse. Metres, street towards -Y. See docs/brosse-coeur.md.
// Each wall uses the actual edge direction, even the two nearly collinear
// stretches of the service court. Heights are relative to the house datum.
import {Front, PAL} from './langeais_kit.js'

const {limestone,ivory,iron,zinc,brass,ash,oak}=PAL
const lead=0x5c5753, plum=0x67423b, slate=0x434a54, linen=0xe6e1d4
const {sin,cos,PI}=Math

// Lower envelope of the DEM and the contact mesh. The back vertices of
// each reveal turn with the returns, leaving the measured face untouched.
function wall(w,h,holes,grade,left=0,right=0,mat='stone',col=PAL.tuffeau){
  const f=new Front()
  f.wall(w,h,holes,0,-1.85,mat,col)
  const p=f.mesh(col,mat).pos
  const sill=Math.min(...holes.map(q=>q[1]))-.055
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1]
    if(p[i+2]<-1.85){
      const t=x/w*(grade.length-1),k=Math.min(grade.length-2,Math.floor(t))
      p[i+2]=Math.min(sill,grade[k]+(grade[k+1]-grade[k])*(t-k)-.14)
    }
    if(x===0)p[i]+=left*y
    if(x===w)p[i]+=right*y
  }
  return f
}

function channel(f,w,z,ornate=false){
  f.drip(w/2,-.038,z-.224,w-.16)
  f.stone(w/2,-.023,z-.261,w-.013,.117,.086)
  if(ornate){
    f.stone(w/2,-.018,z-.369,w-.018,.076,.157,ivory)
    f.stone(w/2,-.038,z-.456,w-.022,.112,.049)
    for(let i=.17;i<w-.11;i+=.255)f.stone(i,-.094,z-.296,.102,.107,.116,ivory)
  }
  f.tube([[.004,-.163,z-.06],[w-.004,-.163,z-.06]],.076,zinc,'iron',10)
}

function apron(f,x,w,top,bottom){
  f.stone(x,-.018,(top+bottom)/2,w,.072,top-bottom,ash)
  f.stone(x,-.054,top,w,.044,.058,limestone)
}

function store(f,x,z,w,d,drop,c){
  const theta=Math.atan2(drop,d)
  f.box(x,-.08,z,w+.128,.22,.141,zinc,'iron')
  f.box(x,-.103-d/2,z-drop/2,w,Math.hypot(d,drop),.044,c,'matte',{rotX:theta})
  f.box(x,-.103-d,z-drop-.07,w,.033,.158,linen,'matte')
  for(const s of [-1,1]){
    const a=x+s*(w/2-.138)
    f.tube([[a,-.06,z-.19],[a-s*.14,-.38*d,z-drop*.64],[a,-.086-d,z-drop-.047]],.023,lead,'iron',6)
  }
}

function threshold(f,x,z,w){
  f.stone(x,.024,z-.098,w+.093,.492,.196,ash)
  f.stone(x,-.043,z-.024,w+.117,.398,.048,limestone)
}

function glazedDoor(f,x,z,w,h,c,open=false){
  threshold(f,x,z,w)
  for(const s of [-1,1])f.box(x+s*(w/2-.045),.113,z+h/2,.095,.113,h,c)
  for(const t of [.385,h-.222])f.box(x,.106,z+t,w,.117,.075,c)
  f.box(x,.123,z+.173,w,.086,.356,c)
  f.box(x,.066,z+.19,w-.172,.032,.248,lead)
  if(!open)f.box(x,.186,z+h/2,w,.035,h,PAL.glass,'glass')
  const k=x+w/2-.16
  f.tube([[k,.083,z+.805],[k,-.028,z+.805],[k,-.028,z+1.232],[k,.083,z+1.232]],.018,brass,'iron',8)
}

function lantern(f,x,z){
  f.box(x,-.056,z+.03,.098,.139,.312,iron,'iron')
  f.tube([[x,-.06,z+.317],[x,-.303,z+.317],[x,-.303,z+.19]],.021,iron,'iron',6)
  f.tube([[x,-.303,z-.169],[x,-.303,z+.112]],[.098,.134],0xd2b898,'paint',4)
  f.tube([[x,-.303,z+.095],[x,-.303,z+.121],[x,-.303,z+.213]],[.179,.179,.046],iron,'iron',4)
  for(const [a,b] of [[0,1],[0,-1],[1,0],[-1,0]])
    f.tube([[x+.098*a,-.303+.098*b,z-.17],[x+.14*a,-.303+.14*b,z+.128]],.011,iron,'iron',5)
}

// Le Pont Levis. Two doors, the small end window, the blind middle bay
// and the rolled blind to its left are distinct in the June 2026 sequence.
export function levis(){
  const w=9.13,h=5.865
  const upper=[[1.235,3.717,1.161,1.417],[4.438,3.717,1.155,1.417],[7.395,3.717,1.176,1.417]]
  const f=wall(w,h,[[.943,.789,1.052,1.449],[3.283,-.091,1.045,2.413],
    [6.756,.652,3.118,1.67],[6.76,-.099,.97,.751],...upper],
    [-.098,-.112,-.163,-.193,-.299,-.229,-.216,-.247,-.24,-.23,-.235],-.257,0,'crepi',0xe8dac1)
  channel(f,w,h)
  f.window(.943,.789,1.052,1.449,{frame:lead,jambCol:limestone})
  for(const [i,[x,z,a,t]] of upper.entries()){
    if(i===2)f.sash(x,z,a,t,2,linen)
    else f.box(x,.124,z+t/2,a+.012,.082,t+.014,i?PAL.tuffeau:0x684143,i?'stone':'matte')
    f.drip(x,0,z-.126,a+.135,ash)
    for(const s of [-1,1])f.stone(x+s*(a+.115)/2,.031,z+t/2,.115,.121,t+.034)
    f.stone(x,.022,z+t+.047,a+.228,.115,.105)
  }
  for(const [a,b] of [[0,2.757],[3.81,6.266],[7.254,w]])apron(f,(a+b)/2,b-a,.217,-.414)
  f.stone(w/2,-.021,3.304,w,.074,.078)
  glazedDoor(f,3.283,-.091,1.045,2.413,lead)
  glazedDoor(f,6.76,-.099,.97,2.421,lead,true)
  for(const s of [-1,1]){
    f.box(6.756+s*1.041,.119,1.483,1.063,.13,1.67,lead)
    f.box(6.756+s*1.041,.031,1.483,.94,.062,1.525,PAL.glass,'glass')
    f.drip(6.756+s*1.041,.012,.543,1.01,ash)
  }
  f.box(4.382,-.055,1.061,.675,.111,.984,lead)
  f.box(4.382,-.117,1.061,.591,.023,.898,0x28332e,'matte')
  store(f,5.691,2.738,6.709,1.94,.388,0x514847)
  for(const x of [2.251,8.76])lantern(f,x,2.135)
  f.box(.293,-.048,3.126,.458,.106,.217,ash)
  f.box(.293,-.109,3.126,.412,.021,.181,ivory)
  f.pipe(9.021,h,-.358)
  return f
}

export function charles(){
  const w=5.738467,h=5.865
  const f=wall(w,h,[[1.81,1.486,.9,.561],[4.512,.797,1.144,1.464],[3.23,3.796,1.124,1.313]],
    [-.094,-.102,-.106,-.098],-.161,.256,'crepi',0xd1c4ab)
  channel(f,w,h)
  f.window(4.512,.797,1.144,1.464,{frame:lead})
  f.sash(1.81,1.486,.9,.561,1,lead)
  f.window(3.23,3.796,1.124,1.313,{frame:linen,jambCol:ash})
  apron(f,w/2,w,.247,-.273)
  f.pipe(5.584,h)
  return f
}

// Lateral, lower, glazed addition overlooking the garden below the square.
export function veranda(){
  const w=6.021628,h=2.63
  const f=wall(w,h,[[2.96,.79,5.564,1.542]],[-.235,-.455,-.674,-.893,-1.084,-1.225,-1.58],.026,.167,'crepi',0xd6c6ab)
  for(let i=0;i<=4;i++)f.box(.178+1.391*i,.002,1.552,.104,.154,1.566,lead)
  f.box(2.96,.086,1.561,5.57,.026,1.548,PAL.glass,'glass')
  f.stone(2.96,-.061,.748,w,.158,.104,ash)
  f.box(w/2,-.043,2.456,w,.177,.333,lead)
  f.box(w/2,-.093,h,w,.234,.067,zinc,'iron')
  return f
}

// The pitched logis is seen behind the single-storey optician. The dark
// posts carry an overhanging half-timbered band over red painted casements.
export function logis(){
  const w=7.532596,h=6.833
  const f=wall(w,h,[[1.064,.216,.95,2.405],[3.658,1.232,1.212,1.62],[6.223,1.352,1.011,1.49],
    ...[1.059,3.681,6.202].map(x=>[x,4.217,.803,1.262])],
    [0,.16,.34,.394,.406,.451,.509,.554,.611,.666,.81],0,0,'stone',0xded4bb)
  const red=0x873437
  // The garden is steep even across the door. Ease the sill up to the
  // right jamb and carry the timber jambs down behind the stone.
  f.box(1.064,.144,1.419,.955,.095,2.413,0x562b2b)
  for(const z of [.838,1.923]){
    f.box(1.064,.088,z,.796,.056,.869,red)
    f.box(1.064,.052,z,.705,.032,.776,0x562b2b)
  }
  f.tube([[.731,.098,1.407],[.731,-.036,1.407],[.868,-.036,1.407]],.023,brass,'iron',7)
  f.mesh(ash,'mineral').addPrismXZ([[.536,.027],[1.592,.238],[1.592,.431],[.536,.245]],-.22,.246)
  f.window(3.658,1.232,1.212,1.62,{frame:red})
  f.window(6.223,1.352,1.011,1.49,{frame:red})
  for(const x of [1.059,3.681,6.202])f.window(x,4.217,.803,1.262,{frame:red,jambCol:limestone})
  for(const z of [5.842,6.633])f.box(w/2,-.044,z,w,.16,.146,oak)
  for(let j=0;j<15;j++){
    const x=.143+j*(w-.286)/14
    f.box(x,-.04,6.24,.076,.126,.754,oak)
    if(j%3===0)f.tube([[x,-.032,5.75],[x,-.284,6.556]],.064,oak,'paint',4)
  }
  f.tube([[.01,-.207,h-.056],[w,-.207,h-.056]],.078,zinc,'iron',10)
  f.pipe(.132,h)
  return f
}

function crossWindow(f,x,z,w,h,frame=lead){
  f.sash(x,z,w,h,2,frame)
  for(const s of [-1,1]){
    f.stone(x+s*(w+.136)/2,.026,z+h/2,.143,.183,h+.062,ivory)
    f.stone(x+s*(w+.18)/2,-.03,z+h-.155,.187,.219,.199)
  }
  f.stone(x,.071,z+h/2,.116,.196,h,ivory)
  f.stone(x,.052,z+h*.68,w+.041,.215,.104,ivory)
  f.drip(x,-.009,z-.127,w+.273)
  f.stone(x,-.031,z+h+.087,w+.35,.162,.178)
  f.drip(x,-.051,z+h+.131,w+.391,ivory)
}

export function agapes(){
  const w=4.002499,h=6.649
  const f=wall(w,h,[[2.015,.043,3.246,2.69],[2.091,3.675,1.552,2.064]],
    [0,-.013,-.027,-.04,-.056,-.073,-.09,-.114,-.143,-.187,-.23],-.2764,-.2488)
  const pewter=0x696563,grey=0x827d78
  for(const x of [.357,3.666]){
    f.box(x,-.078,1.411,.27,.273,2.915,pewter)
    f.box(x,-.22,1.42,.163,.032,2.265,grey)
    f.box(x,-.109,.102,.321,.282,.471,lead)
    for(const z of [2.557,2.651])f.box(x,-.131,z,.333,.244,.065,grey)
  }
  f.box(2.011,-.081,2.919,3.737,.295,.496,pewter)
  f.mould(2.011,-.203,3.148,3.73,[[0,0],[.095,0],[.147,.082],[.147,.123],[-.016,.123]],grey,'paint')
  f.box(2.011,-.153,2.667,3.65,.182,.068,lead)
  for(const z of [2.722,3.104])f.box(2.011,-.237,z,3.54,.02,.016,brass,'iron')
  glazedDoor(f,1.009,.043,1.055,2.609,pewter,true)
  f.box(2.529,-.007,.191,2.021,.18,.652,pewter)
  for(const x of [2.038,3.021]){
    f.box(x,-.111,.238,.865,.045,.367,lead)
    f.box(x,-.14,.238,.786,.021,.291,grey)
  }
  f.box(2.534,-.097,.525,2.047,.204,.069,grey)
  for(const x of [1.549,3.543])f.box(x,.065,1.563,.084,.173,2.202,pewter)
  f.box(2.545,.055,2.268,1.984,.163,.052,pewter)
  f.box(2.546,.045,2.477,.051,.131,.396,pewter)
  crossWindow(f,2.091,3.675,1.552,2.064)
  f.balcony(2.091,3.671,1.684,{h:.609})
  for(const s of [-1,1]){
    const x=2.091+s*1.121
    f.stone(x,-.067,5.468,.171,.171,.32)
    f.tube([[x,-.135,5.442],[x,-.184,5.525],[x,-.186,5.664]],[.039,.074,.113],ivory,'mineral',8)
  }
  channel(f,w,h,true)
  f.pipe(3.892,h,-.371)
  return f
}

export function passage(){
  const w=6.395311,h=6.149
  const f=wall(w,h,[[1.321,.793,1.038,1.562],[4.948,-.079,1.001,2.368],
    [1.321,3.618,1.038,1.556],[4.924,3.618,1.038,1.556]],[-.23,-.184,-.192,-.192,-.163],.249,0,'crepi',0xdccdb1)
  f.window(1.321,.793,1.038,1.562,{frame:linen})
  f.flowerBox(1.321,.867,.936)
  f.door(4.948,-.079,1.001,2.368,{col:plum,trimCol:oak,transom:false})
  threshold(f,4.948,-.079,1.001)
  for(const x of [1.321,4.924])f.window(x,3.618,1.038,1.556,{frame:linen,shutters:true,shutterCol:PAL.shutterGrey})
  channel(f,w,h)
  return f
}

// One wall, bent at the actual kink between survey edges 1 and 0.
export function remise(){
  const w=8.851509,h=4.294
  // Zero-height cut forces a full vertical edge at the surveyed turn.
  const f=wall(w,h,[[3.52566787,.732,.5,0],[1.51,.031,2.353,2.611],[4.699,.732,1.095,1.363],
    [7.017,-.136,1.048,2.108],[1.51,3.006,.733,.819],[5.074,3.006,.733,.819]],
    [-.179,-.219,-.256,-.3,-.338,-.347,-.402,-.462,-.574,-.607],.032,0,'crepi',0xcfc4ac)
  const sage=0x586752
  threshold(f,1.51,.031,2.353)
  for(let i=0;i<16;i++)f.box(.407+i*.147,.133,1.343,.142,.118,2.612,sage)
  for(const s of [-1,1]){
    for(const z of [.441,2.237])f.box(1.51+s*.629,.05,z,1.039,.062,.105,oak)
    f.mesh(oak,'paint').addStrokeXZ(1.51+s*1.121,.47,1.51+s*.109,2.21,.055,.018,.087)
  }
  f.stone(1.51,-.015,2.722,2.714,.185,.169)
  f.door(7.017,-.136,1.048,2.108,{col:sage,trimCol:0x747b64,transom:false})
  threshold(f,7.017,-.136,1.048)
  f.window(4.699,.732,1.095,1.363,{frame:linen,shutters:true,shutterCol:sage})
  for(const x of [1.51,5.074])f.window(x,3.006,.733,.819,{frame:sage})
  channel(f,w,h)
  f.pipe(8.617,h,-.62)
  return f
}

// No. 5. Two unequal steep gables, with the smaller one ending over the
// flat rear court. The narrow attic lights sit below the stone copings.
export function pignons(){
  const w=8.875246,h=7.913
  const holes=[[1.037,.044,1.207,2.846],[3.386,.744,1.403,2.037],[6.877,.683,1.489,2.087]]
  for(const x of [2.558,6.527])holes.push([x,3.829,1.455,2.062],[x,6.571,1.056,1.124])
  const f=wall(w,h,holes,[0,-.031,-.04,-.047,-.055,-.063,-.071,-.079,-.087,-.1,-.136],-.0287,-.0463)
  f.door(1.037,.044,1.207,2.846,{col:plum,trimCol:0x896046,transom:false})
  threshold(f,1.037,.044,1.207)
  for(const s of [-1,1])f.stone(1.037+s*.696,0,1.467,.187,.236,2.972,ivory)
  f.stone(1.037,0,2.946,1.685,.231,.201,ivory)
  f.drip(1.037,-.053,3.026,1.714)
  for(const [x,z,a,t] of holes.slice(1,3))crossWindow(f,x,z,a,t,plum)
  for(const [x,z,a,t] of holes.slice(3)){
    if(z<5){
      crossWindow(f,x,z,a,t,plum)
      f.shutters(x,z,a,t,{col:0xb1b5a5,slatCol:0xc5c4b3})
    }else f.window(x,z,a,t,{frame:plum,jambCol:limestone})
  }
  for(const z of [3.318,6.275]){
    f.stone(w/2,-.022,z,w,.136,.107,ivory)
    f.drip(w/2,-.045,z+.041,w-.163)
  }
  f.mesh(PAL.tuffeau,'stone').addPrismXZ([[0,h-.021],[w,h-.021],[6.473,11.284],[4.985,h],[2.593,11.715]],0,.279)
  for(const [a,b,x,z] of [[0,4.985,2.593,11.715],[4.985,w,6.473,11.284]]){
    for(const t of [a,b]){
      f.mesh(limestone,'mineral').addStrokeXZ(t,h,x,z,.099,-.116,.346)
      f.mesh(ash,'mineral').addStrokeXZ(t,h-.178,x,z-.178,.045,-.083,.177)
    }
    f.box(x,-.016,8.815,.661,.058,.98,lead)
    for(let j=0;j<8;j++)f.box(x,-.057,8.438+j*.106,.598,.075,.061,oak,'paint',{rotX:.45})
    f.drip(x,-.042,8.174,.684,ash)
    f.tube([[x,-.017,z-.113],[x,-.017,z+.141],[x,-.017,z+.389]],[.134,.109,.029],ivory,'mineral',8)
  }
  for(const x of [.143,4.964,8.697])f.pipe(x,h,-.23)
  f.box(6.877,-.142,.774,1.079,.242,.171,0x645450,'matte')
  f.box(6.877,-.144,.849,1.106,.266,.036,zinc,'iron')
  for(let i=0;i<14;i++){
    const x=6.391+.074*i,y=-.164+.064*cos(i*3),z=.957+.066*sin(i*7)
    f.tube([[x,y,.825],[x,y,z],[x,y,z+.089]],[.018,.081,.017],i%2?0x546c36:0x70834a,'matte',6)
    if(i%3)f.tube([[x,y-.05,z],[x,y-.05,z+.042],[x,y-.05,z+.086]],
      [.021,.056,.031],i%2?0xbc3560:0xcd694a,'matte',5)
  }
  return f
}

// A light canvas octagon, eight radial ribs and a cast pedestal.
export function parasol(){
  const f=new Front()
  f.tube([[0,0,-.06],[0,0,.056],[0,0,.103]],[.28,.28,.126],iron,'iron',8)
  f.tube([[0,0,.077],[0,0,2.711]],.032,oak,'paint',8)
  const ring=(r,z)=>Array.from({length:8},(_,j)=>[r*cos((j+.5)*PI/4),r*sin((j+.5)*PI/4),z])
  const edge=ring(1.394,2.213)
  f.mesh(0xe5d4bd,'matte').addLoft([ring(.088,2.613),ring(1.384,2.165),edge,ring(.092,2.648)],{capStart:true,capEnd:true})
  for(const [x,y,z] of edge){
    f.tube([[0,0,2.575],[x,y,z-.039]],.012,ash,'paint',5)
    f.tube([[0,0,1.963],[x*.552,y*.552,2.357]],.011,lead,'iron',5)
  }
  return f
}
