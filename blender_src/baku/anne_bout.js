// Rue Anne de Bretagne. Local X runs left to right from the pavement.
// The small offsets in each course are finished TIN samples, in metres
// above the left end. Preserve the camber past 29 and 32.
import {Front, PAL} from './langeais_kit.js'

const {limestone,ivory,tuffeau,glass,iron,zinc,slate,brass}=PAL
const {PI,cos,sin}=Math
const white=0xefe9dc,linen=0xdedbcf,pearl=0xc4c6bc,ash=0xb3a38e
const oak=0x613d2c,sage=0x637368,lead=0x43494b,blue=0x35485d
const widths=[7.990620,11.950314,11.101802,5.303772,9.334881,7.286288,14.427751,6.095900]
const cuts=[
  [.047033,.021839,[0,-8,-13,-24,-33,-39,-49,-56,-62]],
  [-.256296,-.005917,[0,-2,1,-4,-8,-14,-23,-31,-41]],
  [.037868,.067369,[0,23,50,76,96,113,129,145,157]],
  [-.026652,.013333,[0,7,14,21,29,36,42,50,59]],
  [.015152,.079058,[0,11,24,34,44,53,60,70,79]],
  [.034639,.047181,[0,7,13,17,22,27,31,35,39]],
  [.056719,.010689,[0,11,21,25,24,15,1,-22,-51]],
  [-.078826,-.001578,[0,-11,-23,-32,-41,-53,-65,-78,-92]]
]

function shell(i,h,holes,c=tuffeau,m='stone'){
  const f=new Front(),w=widths[i],[left,right,levels]=cuts[i]
  const mesh=f.mesh(c,m)
  f.wall(w,h,holes,0,-.8,m,c,.322)
  const p=mesh.pos
  for(let j=0;j<p.length;j+=3){
    const x=p[j],v=8*x/w,k=Math.min(7,Math.floor(v))
    // Mitre the ends at the surveyed side returns. A continuous buried
    // course also closes the sill on the downhill side of each doorway.
    if(x===0)p[j]+=left*p[j+1]
    if(x===w)p[j]+=right*p[j+1]
    if(p[j+2]<-.8)p[j+2]=(levels[k]+(v-k)*(levels[k+1]-levels[k]))*.001-.164
  }
  return f
}

function eave(f,w,h,dentils=false,from=0){
  const mid=(from+w)/2,a=w-from
  f.stone(mid,-.033,h-.194,a-.012,.166,.187)
  f.mould(mid,-.071,h-.213,a-.194,[[0,0],[.048,0],[.095,.055],[.144,.079],
    [.144,.121],[-.016,.134]],ivory)
  if(dentils){
    f.stone(mid,-.019,h-.401,a-.02,.127,.258,ivory)
    const n=Math.floor(a/.319)
    for(let i=0;i<n;i++)f.stone(from+(i+.5)*a/n,-.104,h-.318,.108,.146,.178)
  }
  f.tube([[from+.009,-.182,h-.063],[w-.009,-.182,h-.063]],.074,zinc,'iron',9)
}

function band(f,w,z,depth=.117){
  f.stone(w/2,-.028,z-.083,w-.022,.143,.183)
  f.mould(w/2,-.026,z-.071,w-.18,[[0,0],[.062,0],[depth,.07],[depth,.123],[0,.145]],ivory)
}

function shutters(f,[x,z,w,h],col=linen){
  // The narrow folded persiennes sit inside the reveal with the return
  // edge canted towards the street, leaving the casement unobstructed.
  for(const s of [-1,1]){
    const a=x+s*(w/2-.078),u=z+h/2
    f.box(a,.036,u,.163,.123,h-.03,col)
    f.box(a-s*.077,.026,u,.028,.157,h-.027,white)
    for(let j=0;j<12;j++)
      f.box(a,-.032,z+h-.101-j*.05,.119,.024,.027,0x93958e,'paint',{rotX:.36})
    for(const k of [.153,.706])f.box(a,-.032,z+h*k,.14,.026,.023,lead,'iron')
  }
}

function casing(f,x,z,w,h,top=true){
  for(const s of [-1,1])f.stone(x+s*(w+.164)/2,.028,z+h/2,.165,.149,h+.02,ivory)
  if(top)f.stone(x,.024,z+h+.085,w+.332,.16,.17,ivory)
}

function casement(f,bay,col=linen,rail=false){
  const [x,z,w,h]=bay
  f.sash(x,z,w,h,2,white)
  f.drip(x,0,z-.113,w+.217)
  casing(f,...bay)
  if(col)shutters(f,bay,col)
  if(rail)f.balcony(x,z,w,{h:.667,col:lead})
}

function entry(f,[x,b,w,h],col,n=1){
  const t=h-.45,a=w/n
  f.stone(x,.071,b-.124,w+.098,.4,.248,ash)
  f.box(x,.222,b+h/2,w+.024,.092,h+.028,col)
  f.box(x,.166,b+h-.212,w-.131,.031,.326,glass,'glass')
  f.box(x,.126,b+t,w+.035,.096,.092,col)
  for(let i=0;i<n;i++){
    const u=x-w/2+a*(i+.5)
    for(const [k,l] of [[.217,.308],[.681,.527]]){
      f.box(u,.144,b+k*t,a-.114,.077,l*t,lead)
      f.box(u,.107,b+k*t,a-.149,.065,l*t-.046,col)
      f.box(u,.069,b+k*t,a-.238,.032,l*t-.135,col)
    }
    f.box(u,.141,b+h-.212,.041,.067,.383,col)
    if(i)f.box(u-a/2,.111,b+h/2,.046,.078,h-.012,col)
  }
  f.box(x,.121,b+.104,w,.074,.071,lead,'iron')
  const px=x+(n===1?.36*w:.075)
  f.box(px,.127,b+1.094,.067,.042,.25,brass,'iron')
  f.tube([[px,.119,b+1.141],[px,.018,b+1.141],[px+.127,.018,b+1.141]],.021,brass,'iron',7)
}

function dormer(f,x,h,w,rise,round=false){
  const z=h+.048,top=z+rise,a=w/2+.239,reach=round?1.92:3.34
  f.box(x,reach/2+.072,z+rise/2,w+.402,reach,rise,slate)
  f.sash(x,z+.075,w,rise-.216,2,white,-.056)
  for(const s of [-1,1]){
    const u=x+s*(w+.175)/2
    f.stone(u,.029,z+rise/2,.179,.326,rise,ivory)
    f.stone(u,-.055,top-.226,.255,.327,.105)
    f.stone(u,-.052,z+.21,.241,.335,.418)
  }
  f.drip(x,-.158,z-.067,w+.451)
  f.stone(x,-.047,top-.083,w+.486,.374,.163)
  if(round){
    const arc=Array.from({length:15},(_,j)=>[x+a*cos(j*PI/14),top+.466*sin(j*PI/14)])
    f.mesh(ivory,'mineral').addPrismXZ(arc,-.181,reach)
    f.mesh(slate,'paint').addLoft(arc.map(([u,v])=>[[u,-.236,v-.011],[u,-.236,v+.056],
      [u,reach,v+.056],[u,reach,v-.011]]),{capStart:true,capEnd:true})
    f.stone(x,-.209,top+.137,.196,.129,.312)
  }else{
    f.mesh(ivory,'mineral').addPrismXZ([[x-a,top],[x+a,top],[x,top+.472]],-.181,reach)
    for(const s of [-1,1])
      f.mesh(slate,'paint').addStrokeXZ(x+s*(a+.046),top-.016,x,top+.509,.049,-.245,reach)
    f.tube([[x,-.18,top+.144],[x,-.237,top+.144]],.116,ash,'mineral',12)
  }
}

export function vingtHuit(){
  const w=widths[0],h=6.009
  const d=[5.994,.039,1.109,2.573],wide=[2.09,.065,2.93,2.66]
  const bays=[[1.987,3.443,1.28,1.718],[4.319,3.443,1.097,1.718],[6.649,3.443,1.055,1.718]]
  const f=shell(0,h,[wide,d,[4.345,.854,1.08,1.74],...bays],0xd6cbb5,'crepi')
  entry(f,d,oak);casing(f,...d)
  f.window(4.345,.854,1.08,1.74,{frame:pearl})
  // Twin plank leaves with a seam, strap hinges and a glazed top rail.
  const [x,b,a,t]=wide
  casing(f,...wide)
  f.stone(x,.121,b-.096,a+.12,.427,.192,ash)
  f.box(x,.242,b+t/2,a+.02,.11,t+.02,sage)
  for(let j=0;j<18;j++)f.box(x+a*((j+.5)/18-.5),.169,b+1.137,a/18-.009,.061,2.22,0x788475)
  for(const s of [-1,1]){
    const u=x+s*a/4
    f.box(u,.16,b+2.432,a/2-.135,.078,.304,glass,'glass')
    for(let j=-1;j<2;j++)f.box(u+.339*j,.106,b+2.432,.036,.058,.318,sage)
    for(const v of [.262,1.939])f.box(u+.297*s,.127,b+v,.833,.051,.056,iron,'iron')
  }
  f.box(x,.126,b+1.14,.073,.085,2.276,sage)
  for(const bay of bays)casement(f,bay,bay[0]<3?pearl:null)
  // The asymmetric gable reaches the street, adjoining the short lean-to at 26.
  const peak=10.545
  f.mesh(0xd6cbb5,'crepi').addPrismXZ([[.08,h],[7.38,h],[3.86,peak]],0,.322)
  for(const end of [.08,7.38])f.mesh(ivory,'mineral').addStrokeXZ(end,h,3.86,peak,.088,-.109,.064)
  f.tube([[3.86,-.009,8.117],[3.86,-.123,8.117]],.429,ivory,'mineral',16)
  f.tube([[3.86,-.121,8.117],[3.86,-.132,8.117]],.32,glass,'glass',16)
  f.box(3.86,-.136,8.117,.057,.058,.661,pearl)
  f.box(3.86,-.137,8.117,.666,.053,.055,pearl)
  eave(f,w,h,false,7.36)
  f.pipe(w-.151,h,-.168)
  return f
}

export function trenteDeux(){
  const w=widths[1],h=7.232
  const xs=[2.672,5.478,8.297,10.439],d=[5.478,.086,1.532,3.028]
  const above=xs.map(x=>[x,4.117,1.325,2.173])
  const below=[2.672,8.297,10.439].map(x=>[x,.812,1.356,2.305])
  const f=shell(1,h,[d,...above,...below],0xe1d6c1)
  entry(f,d,0x574638,2);casing(f,...d)
  for(const bay of below)casement(f,bay,pearl)
  for(const bay of above)casement(f,bay,linen,bay[0]===5.478)
  for(const x of [2.672,8.297])dormer(f,x,h,1.188,2.443,true)
  for(const side of [1,-1])f.quoins(side>0?.025:w-.025,.261,h-.5,{side,c1:ivory,c2:limestone})
  band(f,w,3.701)
  f.drip(5.478,-.047,3.269,1.905)
  f.box(4.351,-.025,1.331,.242,.081,.303,lead,'iron')
  f.box(4.351,-.074,1.38,.191,.026,.069,brass,'iron')
  eave(f,w,h,true);f.pipe(.529,h)
  return f
}

export function trenteSix(){
  const w=widths[2],h=7.653
  const xs=[1.876,5.028,8.217],one=[1.876,.105,1.184,2.911],two=[8.217,.206,1.482,2.811]
  const bays=xs.map(x=>[x,4.183,1.36,2.39])
  const shop=[5.028,.718,2.834,2.298]
  const f=shell(2,h,[...bays,one,two,shop],0xdacdb9,'crepi')
  for(const d of [one,two]){
    entry(f,d,d===one?lead:0x684338,d===one?1:2)
    casing(f,...d);f.drip(d[0],0,3.182,d[2]+.345)
  }
  f.window(...shop,{frame:lead,panes:4})
  f.box(5.028,.144,2.573,2.85,.064,.071,lead)
  for(const bay of bays){
    casement(f,bay,null,true)
    f.shutters(...bay,{col:0x9ca8a3,slatCol:0xb1bcb4})
    dormer(f,bay[0],h,1.071,2.031)
  }
  f.flowerBox(5.028,4.317,1.002)
  band(f,w,3.686);eave(f,w,h)
  f.pipe(w-.211,h)
  return f
}

// Linked stone houses on the corner. The plinth darkens under the
// three window boxes. The two cornices are level across the party line.
export function vingtTrois(){
  const w=widths[3],h=8.115
  const door=[1.232,.105,1.195,2.936],a=[3.652,.759,1.414,2.216],b=[3.652,4.45,1.448,2.596]
  const f=shell(3,h,[door,a,b],0xe2d6c0)
  entry(f,door,0x798075);casing(f,...door)
  casement(f,a,white);casement(f,b,white,true)
  f.drip(b[0],-.033,7.208,1.928)
  f.quoins(.022,.048,7.681,{c1:ivory,c2:limestone})
  band(f,w,3.977);eave(f,w,h)
  f.pipe(w-.145,h)
  return f
}

export function vingtCinq(){
  const w=widths[4],h=8.056
  const xs=[1.709,4.698,7.686],d=[xs[1],.125,1.48,2.984]
  const upper=xs.map(x=>[x,4.236,1.407,2.588])
  const lower=[xs[0],xs[2]].map(x=>[x,.779,1.351,2.339])
  const f=shell(4,h,[d,...upper,...lower],0xd3c6b0)
  entry(f,d,0x524535,2);casing(f,...d)
  f.box(5.748,-.033,1.293,.186,.095,.257,lead,'iron')
  f.box(5.748,-.084,1.336,.125,.021,.076,brass,'iron')
  for(const bay of lower)casement(f,bay,null)
  for(const bay of upper){
    casement(f,bay,pearl)
    f.flowerBox(bay[0],bay[1]+.137,.714,{blossomA:0x9c3546,blossomB:0xb4526d})
  }
  band(f,w,3.918);eave(f,w,h)
  f.pipe(w-.146,h)
  return f
}

// Shallow segmental voussoirs and radial glazing bars over the openings at 27.
function fanlight(f,x,z,w,r){
  const pt=(a,d=0)=>[x+(w/2+d)*cos(a),z+(r+d)*sin(a)]
  for(const s of [-1,1]){
    const cap=Array.from({length:7},(_,i)=>pt((s>0?i:12-i)*PI/12))
    cap[6][0]+=s*.004
    cap.push([x+s*w/2,z+r])
    f.mesh(limestone,'mineral').addPrismXZ(cap,-.004,.318)
  }
  for(let j=0;j<12;j++){
    const a=PI*j/12,b=a+PI/12
    f.mesh(j%2?ivory:limestone,'mineral').addPrismXZ([pt(a),pt(b-.006),
      pt(b-.006,.176),pt(a,.176)],-.091,.085)
  }
  f.mesh(glass,'glass').addPrismXZ(Array.from({length:13},(_,j)=>pt(PI*j/12)),.206,.234)
  for(let j=1;j<=5;j++)f.mesh(white).addStrokeXZ(x,z,...pt(PI*j/6),.017,.153,.211)
  f.mesh(ivory,'mineral').addPrismXZ([[x-.082,z+r-.026],[x+.082,z+r-.026],
    [x+.129,z+r+.236],[x-.129,z+r+.236]],-.128,.034)
}

export function vingtSept(){
  const w=widths[5],h=9.567,xs=[1.297,3.664,6.021]
  const bays=xs.map(x=>[x,4.728,1.255,2.994])
  const base=[[xs[0],1.064,1.298,2.248],[xs[1],.099,1.588,3.213],[xs[2],1.064,1.298,2.248]]
  const f=shell(5,h,[...bays,...base.map(([x,z,a,t])=>[x,z,a,t+.424])],0xd9cdb7)
  for(const [x,z,a,t] of base){
    if(x===xs[1])entry(f,[x,z,a,t],oak,2)
    else{
      f.sash(x,z,a,t,2,linen);f.drip(x,0,z-.118,a+.21)
      f.box(x,.123,z+t-.025,a,.131,.071,linen)
    }
    casing(f,x,z,a,t,false)
    fanlight(f,x,3.312,a,.424)
  }
  for(const bay of bays){
    casement(f,bay,pearl)
    f.drip(bay[0],-.092,7.901,1.667)
  }
  band(f,w,4.198,.161)
  for(const x of [.234,w-.234])f.stone(x,-.032,4.584,.396,.193,9.12)
  // Low relief stone panels of the raised centre pavilion.
  for(const x of xs){
    f.stone(x,-.063,8.666,1.668,.147,.74,ivory)
    f.stone(x,-.137,8.666,1.475,.048,.565,limestone)
    f.stone(x,-.169,8.666,1.294,.047,.427,ivory)
  }
  eave(f,w,h,true);f.pipe(.139,h)
  return f
}

export function vingtNeuf(){
  const w=widths[6],h=9.528,xs=[1.543,4.358,7.171,9.985,12.799]
  const upper=xs.map(x=>[x,4.637,1.395,3.028])
  const lower=xs.filter(x=>x!==xs[2]).map(x=>[x,1.13,1.436,2.398])
  const d=[xs[2],.109,1.766,3.419]
  const f=shell(6,h,[...upper,...lower,d],0xe8dbc4)
  for(const bay of upper){
    casement(f,bay,linen)
    f.stone(bay[0],-.017,7.902,1.851,.18,.107)
  }
  entry(f,d,0x35473f,2)
  casing(f,...d)
  f.drip(d[0],-.089,3.712,2.218)
  for(const [x,z,a,b] of lower){
    f.sash(x,z,a,b,2,linen)
    f.stone(x,-.04,z-.12,a+.424,.245,.201)
    for(const s of [-1,1])for(let i=0;i<6;i++)
      f.stone(x+s*(a+.247)/2,.022,z+.202+.4*i,.249,.174,.385,ivory)
    f.stone(x,-.018,z+b+.133,a+.498,.247,.251,ivory)
  }
  for(const x of [.317,w-.317]){
    f.stone(x,-.033,4.494,.546,.179,9.013,ivory)
    for(let i=0;i<10;i++)f.stone(x,-.117,.351+.385*i,.571,.096,.367)
  }
  band(f,w,4.159,.162);band(f,w,8.036,.096)
  eave(f,w,h,true);f.pipe(w-.167,h)
  return f
}

// The vertical COIFFURE blade in the 2016 view has a dark enamel field.
// Both faces receive Blender lettering, clear of the street-facing sash.
function blade(f){
  f.box(.434,-.07,5.234,.137,.15,1.955,iron,'iron')
  for(const z of [4.564,5.941]){
    f.box(.434,-.519,z,.066,.991,.062,iron,'iron')
    f.tube([[.434,-.106,z-.237],[.434,-.46,z]],.023,iron,'iron',6)
  }
  f.box(.434,-.71,5.258,.137,.622,1.725,linen)
  for(const s of [-1,1])f.box(.434+s*.076,-.71,5.258,.023,.559,1.653,blue)
}

const ivoryTile=0xe6ded0,wine=0x663e39,chrome=0xaca89e

function stylingChair(f,x,y){
  f.mesh(chrome,'iron').addLathe([x,y,.046],[[.281,0],[.327,.032],[.304,.066],
    [.114,.11],[.065,.149],[.065,.429],[.168,.451]],{segments:16})
  // Chairs face the mirrors, backed in oxblood vinyl. Cushions have a
  // rolled front edge and a slightly reclined back on chromed supports.
  const pad=f.mesh(wine,'piece')
  pad.addPrismXZ([[x-.299,.477],[x+.299,.477],[x+.332,.549],[x+.306,.636],
    [x+.267,.658],[x-.267,.658],[x-.306,.636],[x-.332,.549]],y-.284,y+.303)
  pad.addLoft([[.587,.304,.262],[.708,.326,.298],[1.028,.304,.384],[1.077,.257,.388]]
    .map(([z,a,d])=>[[x-a,y-d,z],[x-a,y-d-.097,z],[x+a,y-d-.097,z],[x+a,y-d,z]]),
    {capStart:true,capEnd:true})
  for(const s of [-1,1]){
    const u=x+s*.357
    f.tube([[u,y-.169,.526],[u,y-.213,.807],[u,y+.179,.807],[u,y+.198,.522],
      [x+s*.248,y+.193,.523]],.022,chrome,'iron',7)
    f.box(u,y,.831,.096,.479,.069,lead,'piece')
    f.tube([[x+s*.21,y+.236,.508],[x+s*.21,y+.543,.228],
      [x+s*.21,y+.621,.228]],.018,chrome,'iron',6)
  }
  f.box(x,y+.623,.223,.521,.12,.032,lead,'piece')
  f.box(x,y-.483,.881,.149,.023,.04,chrome,'iron')
}

function salonRoom(f){
  f.box(3.045,2.593,1.412,5.235,.097,2.807,0xc0ad95,'piece')
  for(const x of [.464,5.63])f.box(x,1.418,1.413,.083,2.351,2.785,ivoryTile,'piece')
  f.box(3.045,1.407,.015,5.223,2.325,.062,0x958477,'piece')
  f.box(3.045,1.413,2.816,5.243,2.43,.107,ivoryTile,'piece')
  for(const x of [1.341,4.74]){
    // Recessed mirrors, stepped timber frames, wall-mounted worktops.
    f.box(x,2.507,1.689,1.289,.123,1.812,oak,'piece')
    f.box(x,2.436,1.689,1.194,.036,1.702,brass,'iron')
    f.box(x,2.407,1.689,1.144,.035,1.656,0x829397,'piece')
    f.box(x,2.218,.916,1.454,.59,.071,oak,'piece')
    for(const s of [-1,1])f.box(x+s*.544,2.343,.815,.088,.32,.178,lead,'iron')
    stylingChair(f,x,1.204)
    for(const s of [-1,1])f.box(x+s*.525,.881,2.683,.187,.178,.177,lead,'iron')
    for(let i=0;i<3;i++){
      const u=x+.277+i*.098
      f.tube([[u,2.15,.948],[u,2.15,1.128-.023*i],[u,2.15,1.165-.023*i]],
        [.041,.041,.018],i===1?ivoryTile:0x9e664d,'piece',8)
      f.box(u,2.151,1.169-.023*i,.04,.04,.041,iron,'piece')
    }
  }
  // Slim retail shelving behind the recessed entry. Vary bottle necks
  // and cap heights so the silhouettes survive the glazing.
  for(const x of [2.484,3.615])f.box(x,2.352,1.287,.066,.361,2.465,oak,'piece')
  for(let k=0;k<4;k++){
    const z=.843+.429*k
    f.box(3.047,2.351,z,1.12,.355,.053,oak,'piece')
    for(let j=0;j<7;j++){
      const u=2.592+j*.151,h=.19+.028*((k+j)%4)
      f.tube([[u,2.278,z+.026],[u,2.278,z+h],[u,2.278,z+h+.044]],
        [.057,.057,.032],[0x718a84,ivoryTile,0xb47655][(k+j)%3],'piece',7)
      f.box(u,2.278,z+h+.066,.067,.067,.049,lead,'piece')
      f.box(u,2.224,z+.114,.071,.013,.067,white,'piece')
    }
  }
}

export function salon(){
  const w=widths[7],h=7.741,top=10.261
  const windows=[[1.581,4.035,1.19,2.518],[4.442,4.035,1.19,2.518]]
  const f=shell(7,h,[[3.045,.046,5.172,2.754],...windows],0xd4cab5,'crepi')
  f.mesh(0xd4cab5,'crepi').addPrismXZ([[0,h],[w,h],[w,h+.49],[3.432,top]],0,.322)
  for(const [a,b] of [[0,h],[w,h+.49]]){
    f.mesh(limestone,'mineral').addStrokeXZ(a,b,3.432,top,.079,-.096,.152)
    f.mesh(slate,'paint').addStrokeXZ(a,b+.088,3.432,top+.087,.037,-.159,.196)
  }
  for(const bay of windows)casement(f,bay,pearl)
  f.box(3.43,.008,8.751,.481,.049,.662,ash,'mineral')
  for(let j=0;j<8;j++)f.box(3.43,-.033,8.496+j*.076,.389,.072,.054,lead,'iron',{rotX:.31})
  band(f,w,7.587);f.pipe(w-.139,h+.43)
  blade(f)
  const frame=0x5b625e
  // Two display lights and a recessed centre door in the same stone aperture.
  f.stone(3.045,.141,-.078,5.216,.593,.248,ash)
  for(const x of [.509,2.439,3.651,5.582]){
    f.box(x,.076,1.426,.111,.201,2.772,frame)
    f.box(x,-.03,1.425,.063,.029,2.674,linen)
    if(x>1&&x<5)f.box(x,.283,1.426,.095,.281,2.772,frame)
  }
  for(const x of [1.474,4.617]){
    f.box(x,.067,.219,1.911,.176,.362,frame)
    f.box(x,-.046,.224,1.747,.04,.241,linen)
    f.box(x,-.076,.224,1.681,.029,.185,frame)
    for(const z of [.429,2.697])f.box(x,.052,z,1.939,.161,.081,linen)
  }
  for(const x of [2.53,3.56])f.box(x,.343,1.406,.083,.117,2.684,linen)
  for(const z of [.112,2.312,2.704])f.box(3.045,.345,z,1.058,.114,.093,linen)
  f.tube([[2.659,.35,.782],[2.659,.192,.782],[2.659,.192,1.431],[2.659,.35,1.431]],
    .023,brass,'iron',8)
  f.box(3.045,-.061,3.165,5.438,.237,.763,frame)
  f.box(3.045,-.183,3.162,5.34,.039,.63,blue)
  for(const z of [2.887,3.439])f.box(3.045,-.214,z,5.26,.027,.02,brass,'iron')
  f.drip(3.045,-.158,3.543,5.316,linen,'paint')
  f.box(3.045,-.169,2.794,5.41,.138,.049,lead,'iron')
  salonRoom(f)
  return f
}
