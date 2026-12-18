// Langeais, measured street edges. See docs/anne-flanks.md.
// Local X runs left to right, positive Y enters the house, Z is height
// above the left end of the finished pavement. Dimensions in metres.
import {Front, PAL} from './langeais_kit.js'

const {ivory,limestone,tuffeau,ash,zinc,iron,brass,bordeaux,glass,slate}=PAL
const {PI,sin,cos}=Math
const white=0xeee9dd,lead=0x48494c,shutter=0xbbb5a9

// The nominal ground is sampled along the street edge, not at the parcel
// centroid (several metres up the castle bank). The masonry end cuts meet
// the raking dividing walls through the full depth of each reveal.
function masonry(w,h,holes,heights,left,right,mat='stone',colour=tuffeau){
  const f=new Front()
  f.wall(w,h,holes,0,-.8,mat,colour)
  const p=f.mesh(colour,mat).pos,limit=Math.min(...holes.map(b=>b[1]))-.045
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1]
    if(p[i+2]<-.8){
      const t=x/w*(heights.length-1),k=Math.min(Math.floor(t),heights.length-2)
      p[i+2]=Math.min(limit,heights[k]+(heights[k+1]-heights[k])*(t-k)-.09)
    }
    if(x===0)p[i]+=left*y
    if(x===w)p[i]+=right*y
  }
  return f
}

function eave(f,w,z,ornate=false){
  f.drip(w/2,-.067,z-.236,w-.162)
  f.stone(w/2,-.036,z-.278,w-.012,.15,.104)
  if(ornate){
    f.stone(w/2,-.023,z-.399,w-.012,.114,.146,ivory)
    f.stone(w/2,-.053,z-.493,w-.012,.148,.046)
  }
  f.tube([[.004,-.163,z-.073],[w-.004,-.163,z-.073]],.089,zinc,'iron',10)
}

function guard(f,x,z,w,h=.36){
  const y=-.119
  for(const a of [z,z+h]){
    f.box(x,y,a,w+.14,.042,.032,iron,'iron')
    for(const s of [-1,1])f.box(x+s*(w+.1)/2,y/2,a,.029,-y+.035,.029,iron,'iron')
  }
  const n=Math.ceil(w*7)
  for(let i=0;i<=n;i++)f.box(x+w*(i/n-.5),y,z+h/2,.017,.021,h,iron,'iron')
}

// Narrow concertina shutters turn back inside the masonry, leaving the
// street face clear. Others are opened flat against the plaster.
function folds(f,x,z,w,h,c=shutter){
  for(const s of [-1,1]){
    const a=x+s*(w/2-.078)
    f.box(a,.051,z+h/2,.152,.176,h,c)
    for(let i=0;i<15;i++)f.box(a,-.045,z+h-.097-i*.048,.122,.023,.023,0x928e85,'paint',{rotX:.37})
    for(const t of [.18,.77])f.box(a,-.046,z+t*h,.139,.029,.024,lead,'iron')
  }
}

function keyStone(f,x,z,w){
  f.mesh(ivory,'mineral').addPrismXZ([[x-.093,z-.023],[x+.093,z-.023],
    [x+.139,z+w],[x-.139,z+w]],-.116,.031)
}

// Segmental arch cut through a rectangular head. The moulding returns
// over the reveal instead of an arch applied to the glass.
function arch(f,x,z,w,rise,band){
  const n=14,a=w/2
  const p=(j,d=0)=>[x+(a+d)*cos(j*PI/n),z+(rise+d)*sin(j*PI/n)]
  for(const s of [-1,1]){
    const shape=Array.from({length:8},(_,j)=>p(s<0?n-j:j))
    shape[7][0]+=s*.009 // narrow mortar joint below the central key
    shape.push([x+s*a,z+rise])
    f.mesh(white,'mineral').addPrismXZ(shape,-.003,.325)
  }
  for(const [lo,hi,y,c] of [[0,.17,-.072,limestone],[.147,band,-.101,ivory]]){
    const rings=Array.from({length:n+1},(_,i)=>[[lo,y],[hi,y],[hi,.017],[lo,.017]]
      .map(([d,b])=>{const [u,h]=p(i,d);return [u,b,h]}))
    f.mesh(c,'mineral').addLoft(rings,{capStart:true,capEnd:true})
  }
  keyStone(f,x,z+rise,band+.054)
}

function closed(f,x,z,w,h){
  const cream=0xe0dace
  f.box(x,.169,z+h/2,w,.065,h,cream)
  for(const s of [-1,1]){
    const a=x+s*w*.25
    f.box(a,.125,z+h*.641,w*.5-.115,.039,h*.659,0xa69f91)
    for(let i=0;i<23;i++){
      const b=z+h*(.337+i*.0278)
      f.box(a,.099,b,w*.5-.094,.049,h*.021,cream,'paint',{rotX:.49})
    }
    f.box(a,.118,z+h*.161,w*.5-.112,.036,h*.22,0xcac3b6)
    for(const t of [.17,.56,.87])f.box(x+s*(w/2-.048),.092,z+h*t,.086,.061,.039,lead,'iron')
  }
  f.box(x,.112,z+h/2,.043,.063,h,white)
  f.box(x,.078,z+h*.648,w,.054,.072,cream)
}

// Stone lucarne with a continuous cheek, visible inset face and a curved
// crown, extending behind the steep break in the Mansart roof.
function lucarne(f,x,z,w,h,round=true){
  const top=z+h
  f.box(x,.885,z+h/2,w+.28,1.31,h,slate)
  f.sash(x,z+.092,w,h-.172,2,white,.138)
  for(const s of [-1,1]){
    f.stone(x+s*(w/2+.088),.123,z+h/2,.184,.396,h+.05,ivory)
    f.stone(x+s*(w/2+.121),.128,z+.23,.246,.419,.526)
  }
  f.drip(x,-.01,z-.023,w+.395)
  if(round){
    for(const [d,b,c,y] of [[-.055,.108,limestone,-.116],[.103,.178,ivory,-.181],[.176,.205,zinc,-.195]]){
      const rings=Array.from({length:11},(_,i)=>[[d,y],[b,y],[b,.97],[d,.97]]
        .map(([a,v])=>[x+(w/2+.216+a)*cos(i*PI/10),v,top+.211*sin(i*PI/10)+a]))
      f.mesh(c,c===zinc?'iron':'mineral').addLoft(rings,{capStart:true,capEnd:true})
    }
    f.mesh(ivory,'mineral').addPrismXZ(Array.from({length:11},(_,i)=>
      [x+(w/2+.209)*cos(i*PI/10),top+.206*sin(i*PI/10)]),-.06,.901)
    f.stone(x,.11,top-.041,w+.29,.37,.11)
  }else{
    f.stone(x,.16,top-.026,w+.45,.519,.131,ivory)
    f.box(x,.841,top+.033,w+.49,1.944,.084,slate,'paint',{rotX:-.094})
  }
}

function daisy(f,x,z,r){
  for(let i=0;i<10;i++){
    const a=i*PI/5
    f.mesh(ivory,'paint').addPrismXZ(Array.from({length:8},(_,j)=>{
      const u=r*.189*cos(j*PI/4),v=r*(.595+.395*sin(j*PI/4))
      return [x+u*cos(a)+v*sin(a),z+v*cos(a)-u*sin(a)]
    }),-.322,-.276)
  }
  f.tube([[x,-.293,z],[x,-.341,z]],r*.314,brass,'iron',14)
}

// Two unequal shop windows and a setback door. The Pierre pass inserts
// optical panes, the display room, garments and the type on the fascia.
export function marguerite(){
  const w=Math.hypot(4.4,6.3),h=7.49
  const bays=[[2.046,4.217,1.244,2.035],[5.519,4.217,1.244,2.035]]
  const f=masonry(w,h,[[2.405,.091,3.98,2.601],[6.006,.091,2.658,2.601],...bays],
    [0,-.015,-.032,-.048,-.064,-.082,-.102],.93/4.431,.482/5.947,'crepi',0xded7c9)
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{shutters:true,shutterCol:0x9e9d92,jambCol:limestone})
    f.drip(x,-.027,z+b+.139,a+.419)
    guard(f,x,z+.174,a,.252)
  }
  f.drip(w/2,0,4.026,w-.165)
  eave(f,w,h,true)
  f.pipe(.122,h-.021,-.085)
  const wood=0x843d41,dark=0x482229
  for(const x of [.357,4.54,7.387]){
    f.box(x,-.054,1.412,.218,.221,2.822,bordeaux)
    f.tube([[x,-.159,.081],[x,-.159,2.885]],.089,wood,'paint',12)
    for(const a of [.177,2.474,2.602])f.tube([[x,-.159,a],[x,-.159,a+.034]],.104,brass,'iron',12)
    f.box(x,-.075,.114,.241,.351,.322,dark)
  }
  const sill=.395,head=2.648
  for(const [x,a,y,door] of [[2.405,3.98,.067,false],[5.235,1.116,.366,true],[6.558,1.543,.067,false]]){
    const bottom=door?.217:sill
    for(const s of [-1,1])f.box(x+s*(a/2-.045),y,1.391,.099,.156,2.595,bordeaux)
    f.box(x,y,(bottom+.065)/2,a,.137,bottom-.065,bordeaux)
    if(!door){
      const count=a>2?3:1
      for(let j=0;j<count;j++){
        const u=x+a*((j+.5)/count-.5)
        f.box(u,y-.074,.221,a/count-.145,.054,.204,dark)
        f.box(u,y-.103,.221,a/count-.211,.037,.155,wood)
        if(j)f.box(x+a*(j/count-.5),y-.022,1.509,.048,.118,2.24,wood)
      }
      f.box(x,y-.07,sill,a,.215,.058,wood)
    }else{
      f.tube([[x-.316,y,1.008],[x-.316,y-.144,1.008],[x-.316,y-.144,1.403],[x-.316,y,1.403]],.023,brass,'iron')
    }
    for(const a0 of [2.208,head])f.box(x,y-.017,a0,a,.13,.079,bordeaux)
  }
  // Returns into the recess at the edge of the fixed pane.
  for(const x of [4.733,5.785])f.box(x,.203,1.387,.093,.423,2.593,wood)
  f.stone(3.887,-.007,-.059,7.089,.83,.30,ash)
  f.box(3.882,-.063,3.054,7.31,.353,.809,bordeaux)
  f.box(3.882,-.249,3.053,7.058,.032,.611,dark)
  f.box(3.882,-.269,3.053,6.983,.032,.546,bordeaux)
  for(const z of [2.733,3.378])f.box(3.882,-.264,z,7.167,.053,.025,brass,'iron')
  f.drip(3.882,-.214,3.429,7.262,wood,'paint')
  for(const x of [1.052,6.712])daisy(f,x,3.047,.195)
  for(const x of [1.633,3.88,6.127]){
    f.tube([[x,.014,3.645],[x,-.362,3.727],[x,-.561,3.715],[x,-.604,3.62]],.017,iron,'iron',6)
    f.mesh(lead,'iron').addLathe([x,-.604,3.612],[[.113,-.086],[.105,-.051],[.041,.019]],{segments:10})
    f.box(x,-.604,3.523,.142,.133,.018,PAL.lampWarm,'lampes')
  }
  return f
}

// Separate roller tubes, striped canvas and scalloped valance on the two
// adjoining shop bays. The front rail stays above the walking clearance.
function store(f,x,w,z,drop,out,cols){
  const n=Math.round(w/.14),a=w/n,b=z-drop
  for(let i=0;i<n;i++){
    const u=x-w/2+(i+.5)*a,c=cols[i%2]
    f.box(u,-.151-out/2,z-drop/2,a,Math.hypot(out,drop),.031,c,'matte',{rotX:Math.atan2(drop,out)})
    f.mesh(c,'matte').addPrismXZ([[u-a/2,b],[u+a/2,b],[u+a/2,b-.135],
      [u+a*.24,b-.163],[u-a*.24,b-.163],[u-a/2,b-.135]],-.163-out,-.144-out)
  }
  for(const [y,h] of [[-.135,z],[-.158-out,b]])
    f.tube([[x-w/2,y,h],[x+w/2,y,h]],.041,shutter,'iron')
  for(const s of [-1,1]){
    const a=x+s*(w/2-.133)
    f.tube([[a,.014,z-.381],[a,-.442,z-.382],[a,-out-.133,b-.018]],.019,zinc,'iron',6)
  }
}

export function huit(){
  const w=Math.hypot(6.1,8.7),h=7.13
  const bays=[[1.965,3.994,1.176,2.079],[5.146,3.994,1.176,2.079],[8.503,3.926,1.183,2.174]]
  const f=masonry(w,h,[[3.459,.099,6.192,2.801],[7.723,.054,1.091,2.719],
    [9.539,.054,1.254,2.192],...bays],[0,-.022,-.039,-.055,-.075,-.094,-.117],-.123/11.15,.923/4.433,'crepi',0xe8e3d6)
  for(const [i,[x,z,a,b]] of bays.entries()){
    f.window(x,z,a,b,{jambs:i===2,lintel:i===2,frame:white})
    if(i===2){
      f.drip(x,-.027,z+b+.127,a+.426)
      f.box(x,.104,z+b-.205,a,.108,.41,shutter)
      for(let j=0;j<7;j++)f.box(x,.041,z+b-j*.057,a,.022,.017,0x939183)
    }else{
      for(const d of [.285,.597])f.box(x,.064,z+d,a+.036,.031,.026,lead,'iron')
    }
  }
  for(const x of [6.844,10.289]){
    f.stone(x,-.021,3.741,.268,.124,6.294)
    for(const z of [.331,3.252,6.477])f.stone(x,-.054,z,.343,.215,.127,ivory)
  }
  eave(f,w,h,true)
  f.pipe(6.656,h-.022,-.154)
  f.door(7.723,.054,1.091,2.719,{col:0x283831,trimCol:0x405147})
  f.door(9.539,.054,1.254,2.192,{col:0x454447,trimCol:0x565557,transom:false})
  for(const [x,a] of [[7.723,1.176],[9.539,1.35]])f.stone(x,-.01,-.128,a,.427,.167,ash)
  f.box(7.723,.069,2.533,.928,.035,.337,glass,'glass')
  f.box(7.723,.036,2.533,.046,.037,.356,0x405147)
  f.box(8.562,-.051,2.842,.247,.111,.168,0x364b59)
  f.box(9.54,.047,1.041,.325,.043,.07,iron,'iron')
  const frame=0x46524e
  for(const x of [.352,4.994,6.549]){
    f.box(x,-.05,1.485,.143,.198,2.968,frame)
    f.box(x,-.164,1.48,.088,.034,2.831,0x65746d)
  }
  for(const x of [1.907,3.435,5.964])f.box(x,.111,1.505,.082,.135,2.794,white)
  for(const z of [.178,2.414,2.837])f.box(3.46,.079,z,6.129,.105,.082,white)
  f.box(2.667,.019,.221,4.523,.182,.407,frame)
  f.box(5.768,.038,.112,1.424,.143,.196,frame)
  f.stone(3.454,-.041,-.027,6.314,.415,.26,ash)
  f.box(3.472,-.136,3.046,6.289,.319,.314,lead,'iron')
  store(f,3.468,6.16,3.077,.371,1.121,[0x578e82,0xe3e2cc])
  f.box(6.096,-.482,3.52,.131,.786,.663,white)
  f.box(6.096,-.068,3.518,.109,.191,.538,iron,'iron')
  lucarne(f,5.374,h+.028,1.072,1.617,false)
  for(const x of [2.019,8.479]){
    f.box(x,.784,h+.597,.897,1.083,.122,zinc,'iron',{rotX:.641})
    f.box(x,.743,h+.654,.773,.945,.057,glass,'glass',{rotX:.641})
  }
  return f
}

export function huitbis(){
  const w=Math.hypot(6.2,7.9),h=7.332
  const bays=[[1.842,4.016,1.136,2.061],[5.018,4.016,1.136,2.061],[8.046,4.016,1.136,2.061]]
  const f=masonry(w,h,[[1.101,.113,1.153,2.751],[5.858,.113,7.136,2.751],...bays],
    [0,-.033,-.056,-.086,-.108,-.124,-.148],3.695/19.426,-.724/11.127)
  f.drip(w/2,0,3.906,w-.17)
  f.drip(w/2,-.019,3.195,w-.17)
  for(const [x,z,a,b] of bays){
    f.window(x,z,a,b,{jambs:false,lintel:false,frame:white})
    folds(f,x,z,a,b,white)
  }
  for(const x of [4.689,7.715])f.flowerBox(x,4.057,.687,{blossomA:0xdf8688,blossomB:0xedd4e4})
  eave(f,w,h)
  f.pipe(9.799,h-.017,-.243)
  f.box(1.101,.148,1.487,1.183,.067,2.775,lead)
  f.box(1.101,.096,1.687,.975,.052,2.153,glass,'glass')
  f.box(1.101,.074,.389,.326,.047,.061,brass,'iron')
  f.box(1.457,.028,1.145,.192,.094,.035,iron,'iron')
  for(const x of [1.997,9.561]){
    f.box(x,-.026,1.491,.361,.329,2.974,lead)
    f.box(x,-.202,1.488,.261,.052,2.914,0x596068)
  }
  for(const x of [2.342,3.464,6.584,8.673,9.366])f.box(x,.037,1.483,.098,.167,2.743,white)
  for(const z of [.18,1.127,2.614,2.818])f.box(5.858,.041,z,7.089,.125,.129,white)
  for(const [x,a] of [[2.902,1.03],[5.024,3.022],[7.628,1.988]]){
    f.box(x,.068,.655,a,.086,.849,shutter)
    for(let i=0;i<16;i++)f.box(x,.012,.279+i*.05,a,.039,.028,0xcacccd,'paint',{rotX:.38})
  }
  f.stone(5.785,-.023,-.067,7.523,.578,.363,ash)
  f.stone(1.101,-.017,.015,1.239,.456,.201,ash)
  f.box(5.801,-.047,2.956,7.788,.254,.257,lead)
  store(f,5.796,7.652,3.029,.542,1.004,[0x36726d,0x488b8a])
  return f
}

export function quinzeBis(){
  const w=Math.hypot(6.5,9.1),h=8.088
  const bays=[2.064,4.814,8.604]
  const holes=bays.flatMap((x,i)=>[[x,i===2?.165:1.079,i===2?1.787:1.346,i===2?3.079:2.165],
    [x,4.554,1.346,2.467]])
  const f=masonry(w,h,holes,[0,.012,.028,.041,.051,.072,.103],1.0774,.488/7.231,'crepi',0xe4ddca)
  for(const [j,[x,z,a,b]] of holes.entries()){
    const door=j===4,upper=j%2===1
    for(const s of [-1,1]){
      f.stone(x+s*(a+.154)/2,.027,z+(b-.21)/2,.154,.172,b-.21,ivory)
    }
    arch(f,x,z+b-.21,a,.21,.211)
    if(door){
      // Narrow raised panels with a dark fanlight under the segmental head.
      f.box(x,.204,z+b/2,a+.02,.11,b+.018,0x252326)
      for(const s of [-1,1]){
        for(const [cz,ch] of [[.698,.746],[1.967,1.587]]){
          f.box(x+s*.424,.136,cz,.681,.056,ch,0x493a31)
          f.box(x+s*.424,.094,cz,.578,.041,ch-.103,0x302929)
        }
        f.tube([[x+s*.083,.121,1.083],[x+s*.083,.041,1.083]],.037,brass,'iron')
      }
      f.stone(x,-.026,.074,a+.213,.523,.19,ash)
      f.box(x,.105,2.898,a,.079,.102,lead)
    }else{
      closed(f,x,z,a,b)
      if(upper)guard(f,x,z+.062,a,.375)
    }
  }
  for(const [x,a] of [[3.844,7.677],[10.345,1.648]]){
    f.stone(x,.008,.479,a,.144,1.099,0xc9bda5)
    f.drip(x,-.024,.957,a-.151)
    f.stone(x,-.031,.333,a,.157,.082,ash)
  }
  for(const x of [.191,w-.194])f.stone(x,-.037,h/2,.378,.155,h,limestone)
  for(const z of [3.825,4.287,4.457])f.drip(w/2,-.021,z,w-.165,ivory)
  f.stone(w/2,-.029,4.159,w-.02,.13,.338,limestone)
  eave(f,w,h,true)
  for(const x of bays)lucarne(f,x,h-.019,1.032,1.923)
  f.box(6.885,-.038,3.033,.239,.084,.173,ivory)
  return f
}

// Pale, nearly blind return on Allée des Trois Rois.
export function retour(){
  const w=Math.hypot(10.8,9),h=8.088
  const f=masonry(w,h,[[5.77,3.795,.884,1.766]],[0,-.04,.002,0],.089,-1.0774,'crepi',0xd1cabb)
  f.window(5.77,3.795,.884,1.766,{frame:white,jambCol:limestone})
  f.pipe(5.053,h-.021,-.207)
  f.pipe(w-.117,h-.021,-.183)
  f.stone(w-.199,-.026,h/2,.391,.111,h,limestone)
  f.stone(w/2,.024,h-.517,w,.138,.796,ivory)
  eave(f,w,h)
  f.box(6.547,.317,h+1.285,1.284,1.707,.137,lead,'iron',{rotX:1.276})
  f.box(6.547,.234,h+1.313,1.098,1.525,.064,glass,'glass',{rotX:1.276})
  return f
}

export function quinze(){
  const w=Math.hypot(8.3,7.4),h=5.697
  const bays=[1.926,5.98,9.276].map(x=>[x,3.456,.928,1.284])
  const f=masonry(w,h,[[1.926,.111,2.794,2.414],[5.98,.239,1.209,2.286],
    [9.276,1.158,1.157,1.367],...bays],
    [-.119,-.308,-.387,-.384,-.245,.021,.212,.285,.311,.357,.421,.428,.389],
    -.038/3.048,-.106/4.327,'crepi',0xcebfa5)
  for(const a of bays)f.window(...a,{frame:shutter})
  f.window(9.276,1.158,1.157,1.367,{shutters:true,shutterCol:PAL.shutterGreen})
  f.door(5.98,.239,1.209,2.286,{col:0x36554a,trimCol:0x627261})
  f.stone(5.98,-.01,.021,1.299,.429,.227,ash)
  f.box(5.98,.067,2.283,1.044,.037,.329,glass,'glass')
  f.box(5.98,.041,2.283,.048,.031,.356,0x627261)
  f.stone(1.926,.002,2.669,3.151,.179,.309)
  f.stone(1.926,.006,-.306,2.942,.487,.837,ash)
  f.box(1.926,.196,1.314,2.832,.13,2.44,0x39463f)
  for(let i=0;i<18;i++)f.box(.625+i*.153,.118,1.32,.145,.051,2.403,0x526450)
  for(const s of [-1,1]){
    for(const z of [.49,2.149])f.box(1.926+s*.751,.069,z,1.18,.047,.052,iron,'iron')
    f.tube([[1.926+s*.108,.128,1.161],[1.926+s*.108,-.027,1.161]],.04,iron)
  }
  eave(f,w,h)
  f.pipe(10.94,h-.021,.163)
  return f
}
