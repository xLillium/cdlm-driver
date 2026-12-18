// Rue Anne-de-Bretagne, Langeais. See docs/anne-de-bretagne.md for the
// surveyed frames, Mérimée PA00097798 and the restaurant photographs.
// Metres, street towards -Y. Zero is the pavement at the middle of each bay.
import {MeshBuilder} from './mesh_kit.js'

const {sin,cos,PI}=Math
const limestone=0xe0d5bf,ash=0xb3a38b,zinc=0x6a7074,ivory=0xf0e4ce
const iron=0x343338,wood=0x795037,oak=0x523b2b,glass=0x354352

class Front {
  parts=new Map()
  mesh(col,mat='paint'){
    const k=mat+'_'+col.toString(16)
    if(!this.parts.has(k))this.parts.set(k,{mat,col,b:new MeshBuilder()})
    return this.parts.get(k).b
  }
  box(x,y,z,w,d,h,c,m,rot){
    this.mesh(c,m).addBox([x,y,z],[w,d,h],rot)
  }
  stone(x,y,z,w,d,h,c=limestone){
    this.box(x,y,z,w,d,h,c,'mineral')
  }
  tube(points,r,c=iron,mat='iron',segments=8){
    this.mesh(c,mat).addTube(points,r,{segments})
  }
  // Mitred cross-section along each horizontal edge of the moulding.
  mould(x,y,z,w,profile,c=limestone,m='mineral'){
    const rings=[-1,1].map(s=>profile.map(([d,h])=>[x+s*(w/2+d*.54),y-d,z+h]))
    this.mesh(c,m).addLoft(rings,{capStart:true,capEnd:true})
  }
  drip(x,y,z,w,c=limestone,m='mineral'){
    this.mould(x,y,z,w,[[-.024,0],[.025,0],[.115,.064],[.115,.097],[-.024,.112]],c,m)
    this.box(x,y-.05,z+.114,w+.154,.154,.019,zinc,'iron')
  }
  // Real apertures through the wall. The two bottom vertices of every
  // pier follow the surveyed longitudinal slope and enter the pavement.
  wall(w,h,holes,slope,base,finish='stone'){
    const cuts=[...new Set([0,w,...holes.flatMap(([x,z,a])=>[x-a/2,x+a/2])])].sort((a,b)=>a-b)
    const b=this.mesh(0xdacfb9,finish)
    const heights=[-1,...[...new Set([h,...holes.flatMap(([,z,,t])=>[z,z+t])])].sort((a,b)=>a-b)]
    const vertices=new Map()
    const vertex=(i,j,back)=>{
      const x=cuts[i],z=j?heights[j]:base+x*slope-.06
      const key=[i,j,back].join(',')
      if(!vertices.has(key))vertices.set(key,b.addVert(x,back*.325,z))
      return vertices.get(key)
    }
    const filled=(i,j)=>{
      if(i<0||j<0||i>=cuts.length-1||j>=heights.length-1)return false
      const u=(cuts[i]+cuts[i+1])/2,t=(heights[j]+heights[j+1])/2
      return !holes.some(([x,z,a,h])=>Math.abs(u-x)<a/2&&t>z&&t<z+h)
    }
    for(let i=0;i<cuts.length-1;i++)for(let j=0;j<heights.length-1;j++){
      if(!filled(i,j))continue
      const ring=side=>[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>vertex(i+u,j+v,side))
      const face=ring(0),back=ring(1)
      b.addFace(face)
      b.addFace([...back].reverse())
      for(const [k,[u,v]] of [[0,-1],[1,0],[0,1],[-1,0]].entries()){
        const next=(k+1)%4
        if(!filled(i+u,j+v))b.addFace([face[next],face[k],back[k],back[next]])
      }
    }
  }
  sash(x,z,w,h,panes,frame=oak,depth=.217){
    this.box(x,depth+.059,z+h/2,w+.022,.026,h+.022,glass,'glass')
    for(let i=0;i<=panes;i++)
      this.box(x+w*(i/panes-.5),depth,z+h/2,.055,.095,h,frame)
    for(const t of [0,.689,1])this.box(x,depth-.006,z+h*t,w+.05,.097,.06,frame)
  }
  pipe(x,h,bottom){
    this.tube([[x,-.068,bottom],[x,-.068,h-.44],[x,-.24,h-.21],[x,-.24,h]],.045,zinc)
    this.tube([[x,-.068,bottom],[x,-.068,.78],[x,-.068,.89]],[.071,.071,.055],iron)
    for(const z of [.77,1.56,3.55,5.92])
      this.tube([[x,-.068,z],[x,-.068,z+.037]],.061,iron)
  }
}

// The projecting spout is a single tapered shaft with a hollow mouth,
// brows, nostrils, swept ears and a weather-darkened underside.
function chimera(f,x,z){
  const ring=(y,w,h,d)=>Array.from({length:10},(_,i)=>{
    const a=PI*i/5
    return [x+w*cos(a),y,z+d+h*sin(a)]
  })
  const stone=f.mesh(ash,'mineral')
  stone.addLoft([ring(.06,.172,.165,0),ring(-.34,.16,.152,-.024),ring(-.74,.139,.137,-.047),
    ring(-.92,.166,.182,-.036),ring(-1.07,.145,.143,-.06),ring(-1.22,.136,.105,-.054),
    ring(-1.25,.122,.091,-.047),ring(-1.24,.088,.054,-.057),
    ring(-1.095,.077,.046,-.06)],{capStart:true,capEnd:true})
  for(const s of [-1,1]){
    f.tube([[x+s*.093,-.91,z+.046],[x+s*.149,-.872,z+.135],[x+s*.17,-.806,z+.217]],
      [.071,.048,.009],ash,'mineral',6)
    f.tube([[x+s*.151,-.96,z+.058],[x+s*.122,-1.092,z+.038]],.041,limestone,'mineral')
    f.tube([[x+s*.14,-.997,z+.007],[x+s*.152,-1.035,z+.004]],.027,0x574e40,'matte')
    f.tube([[x+s*.065,-1.159,z+.035],[x+s*.067,-1.21,z+.052]],.029,ash,'mineral')
  }
  f.tube([[x,-1.094,z-.06],[x,-1.11,z-.06]],[[.044,.076],[.044,.076]],iron,'matte')
}

function capital(f,x,z){
  f.stone(x,-.067,z-.12,.398,.193,.246,ash)
  for(const s of [-1,1]){
    const curl=Array.from({length:13},(_,i)=>{
      const a=i*.48,r=.086-i*.0052
      return [x+s*(.167+r*sin(a)),-.188,z-.116+r*cos(a)]
    })
    f.tube(curl,.023,limestone,'mineral',6)
    for(let j=0;j<3;j++){
      const a=x+s*(.022+j*.037)
      f.tube([[a,-.161,z-.245],[a+s*.024,-.212,z-.171],[a+s*.014,-.208,z-.088+j*.022]],
        [.008,.035,.005],ivory,'mineral',6)
    }
  }
  f.drip(x,-.115,z-.025,.39)
}

export function maison(){
  const f=new Front(),w=10.187
  const bays=[[4.002,.102,2.095,2.718],[6.104,.126,1.063,2.694],[8.49,.152,2.261,2.46]]
  const windows=[[4.085,4.088,1.94,2.328],[6.81,4.088,1.01,2.328]]
  f.wall(w,6.83,[...bays,...windows],.019,-.098)
  // Above the cornice the voussoirs follow a true semicircle. The ridge
  // runs back at a skew to the street, as on the IGN roof planes.
  const g=f.mesh(0xdacfb9,'stone'),ax=5.56,spring=8.348,r=.423
  const arch=Array.from({length:17},(_,i)=>[ax-r*cos(PI*i/16),spring+r*sin(PI*i/16)])
  // Annular shell from the rake of the roof to the arched opening.
  // Match each vertex on the outer edge so the reveal is fully closed.
  const inside=[[ax-r,7.352],[ax+r,7.352],...arch.slice().reverse()]
  const outside=[[.65,6.83],[9.416,6.83],...arch.map((_,i)=>{
    const t=Math.abs(i-8)*.104
    return [5.025+((i<8?9.416:.65)-5.025)*t,11.91-5.08*t]
  })]
  const rim=(ring,y)=>ring.map(([x,z])=>[x,y,z])
  g.addLoft([rim(outside,0),rim(outside,.34),rim(inside,.34),rim(inside,0)],{closedLoop:true})
  f.mesh(glass,'glass').addPrismXZ(inside,.184,.202)
  f.tube(arch.map(([x,z])=>[x,.162,z]),.028,oak,'paint',6)
  for(const s of [-1,1])f.box(ax+s*(r-.014),.16,7.85,.042,.044,1.016,oak)
  f.box(ax,.154,7.887,.023,.036,1.159,oak)
  f.box(ax,.155,8.35,2*r,.036,.039,oak)
  for(let i=0;i<16;i++){
    const u=i*PI/16+.004,v=(i+1)*PI/16-.004
    const pt=(a,d)=>[ax-(r+d)*cos(a),spring+(r+d)*sin(a)]
    f.mesh(i%4===0?limestone:ivory,'mineral').addPrismXZ([pt(u,0),pt(v,0),pt(v,.138),pt(u,.138)],-.197,.016)
  }
  for(const s of [-1,1])f.stone(ax+s*(r+.069),-.092,7.848,.138,.214,1.01)
  f.drip(ax,0,7.23,1.228)
  f.box(5.086,-.013,10.483,.236,.054,.336,oak)
  for(const [l,b,u,h] of [[.65,6.839,5.025,11.915],[5.025,11.915,9.416,6.839]]){
    f.mesh(ash,'mineral').addStrokeXZ(l,b,u,h,.065,-.076,.36)
    f.mesh(zinc,'iron').addStrokeXZ(l,b+.062,u,h+.062,.024,-.097,.371)
  }
  for(const x of [.254,2.713,5.284,9.938]){
    for(const [a,b] of [[.14,2.95],[3.14,6.696]]){
      const h=b-a
      f.stone(x,-.031,a+h*.5,.319,.113,h)
      // Broad flutes with carved round returns between each pair.
      for(let j=-2;j<=2;j++){
        const u=x+j*.052
        f.tube([[u,-.091,a+.125],[u,-.091,b-.26]],.017,ivory,'mineral',6)
      }
      f.stone(x,-.053,a+.091,.38,.16,.21,ash)
      capital(f,x,b-.099)
    }
  }
  for(const z of [2.912,3.937,6.6]){
    f.mould(w/2,0,z,w,[[0,0],[.04,0],[.087,.041],[.087,.074],[0,.076]])
    f.drip(w/2,-.048,z+.031,w)
  }
  for(const s of [-1,1])chimera(f,s<0?.248:9.928,6.578)
  for(const [i,[x,b,a,h]] of bays.entries()){
    if(i===1){
      f.box(x,.188,b+h/2,a+.02,.08,h+.03,wood)
      for(let j=-3;j<=3;j++)f.box(x+j*.148,.141,b+h/2,.007,.012,h-.036,oak)
      for(const p of [.23,2.4])f.box(x,.12,b+p,1,.05,.083,oak)
      f.tube([[x-.35,.15,1.17],[x-.35,.036,1.17]],.039,0xb59a62)
    }else{
      f.sash(x,b+.453,a,h-.45,3,wood)
      for(let j=-1;j<=1;j++){
        f.box(x+j*a/3,.209,b+.239,a/3-.004,.104,.48,oak)
        f.box(x+j*a/3,.152,b+.24,a/3-.104,.044,.33,wood)
      }
    }
    f.stone(x,-.01,b-.053,a+.082,.46,.115,ash)
  }
  for(const [i,[x,z,a,h]] of windows.entries()){
    f.sash(x,z,a,h,i?1:2)
    for(const s of [-1,1]){
      f.stone(x+s*(a+.082)/2,.048,z+h/2,.101,.251,h+.116)
      f.stone(x+s*(a+.195)/2,-.032,z+h/2,.038,.103,h+.154,ivory)
    }
    f.stone(x,.072,z+h*.689,a,.334,.148,ivory)
    if(!i)f.stone(x,.069,z+h/2,.143,.342,h,ivory)
    f.drip(x,0,z+h,a+.265)
  }
  f.pipe(w-.105,6.65,.002)
  return f
}


// Decorative iron loop and round hanging sign at the château end.
// The disk is turned across the pavement to face approaching traffic.
function bracket(f,x,z){
  const paths=[
    [[0,-.015],[0,-1.02]],
    Array.from({length:25},(_,j)=>{
      const t=j/24
      return [.216*sin(6.7*t)*(1-t)-.218*(1-t),-.224+.21*cos(6.7*t)*(1-t)]
    })
  ]
  f.box(x,-.012,z-.108,.097,.038,.391,iron,'iron')
  for(const path of paths)f.tube(path.map(([h,y])=>[x,y,z+h]),.019)
  for(const y of [-.5,-.87])f.tube([[x,y,z],[x,y,z-.256]],.014)
  const c=z-.532
  f.tube([[x-.036,-.685,c],[x+.036,-.685,c]],.354,oak,'paint',32)
  for(const s of [-1,1]){
    const a=x+s*.035
    f.tube([[a,-.685,c],[a+s*.008,-.685,c]],.315,0xd4b777,'paint',32)
    f.tube([[a+s*.007,-.685,c],[a+s*.015,-.685,c]],.269,0x354455,'paint',32)
    // Stylised hermine with a three-lobed tip.
    for(const j of [-1,0,1]){
      const u=a+s*.018
      f.tube([[u,-.685,c+.064],[u,-.685+j*.101,c-.146]],[.015,.043],ivory,'paint',6)
      f.tube([[u,-.685+j*.066,c+.108],[u,-.685+j*.084,c+.141+(j===0?.045:0)]],.027,ivory,'paint',6)
    }
  }
}

function flowers(f,x,z){
  f.box(x,-.139,z,.834,.258,.176,0x615347,'matte')
  f.box(x,-.135,z+.066,.871,.291,.052,zinc,'iron')
  for(let i=0;i<18;i++){
    const u=x-.383+.046*i,v=-.204-.084*sin(i*8.15),h=z+.144+.109*sin(i*3.59)
    f.tube([[u,-.192,z+.047],[u,v,h+.117],[u+.044,v-.052,h+.061]],
      [.023,.081,.017],i%3?0x445431:0x70834a,'matte',5)
    if(i%3!==0)
      f.tube([[u,v-.023,h+.081],[u,v-.086,h+.135],[u,v-.119,h+.167]],
        [.034,.066,.029],i%2?0xa3303c:0xdb5149,'matte',6)
  }
}

export function creperie(main){
  const f=new Front(),w=main?5.547:5.798
  const windows=main?[[1.664,4.232,1.005,1.896],[3.923,4.232,1.005,1.896]]:
                     [[1.502,4.287,1.154,1.873],[4.156,4.287,1.154,1.873]]
  const face=main?[[2.763,.075,4.896,2.878]]:[[3.455,.082,3.682,2.862],[.746,.126,.953,2.619]]
  f.wall(w,main?7.54:7.566,[...windows,...face],main?-.021:-.017,main?.057:.041,main?'stone':'crepi')
  const grey=0x938e86,trim=0xb3ada1,shade=0x605e5c
  const [x,b,width,h]=face[0],n=main?4:3,a=width/n
  // Projecting timber shop cases. Clear single-sheet glass and lit rooms
  // are inserted by the quartier baker, using the existing Vitrine shader.
  for(let i=0;i<=n;i++){
    const u=x-width/2+i*a
    f.box(u,-.064,b+h/2,.132,.264,h,grey)
    f.box(u,-.201,b+h/2,.096,.023,h-.065,trim)
    f.box(u,-.107,b+.095,.174,.259,.195,shade)
  }
  for(let j=0;j<n;j++){
    const u=x+a*(j-(n-1)/2),door=main?j===2:j===0
    f.box(u,-.068,b+.289,a-.108,.193,.589,grey)
    f.box(u,-.169,b+.293,a-.24,.039,.411,shade)
    f.box(u,-.194,b+.29,a-.295,.019,.369,grey)
    f.drip(u,-.121,b+.542,a-.16,trim,'paint')
    f.box(u,-.094,b+1.768,.047,.085,2.23,trim)
    f.box(u,-.097,b+2.35,a-.113,.096,.049,trim)
    if(door){
      const p=u-a/2+.116
      f.tube([[p,-.115,1.016],[p,-.25,1.016],[p,-.25,1.44],[p,-.115,1.44]],.023,0xd4c19e)
    }
  }
  f.box(x,-.093,3.232,width+.268,.338,.604,grey)
  f.mould(x,-.251,3.493,width+.24,[[0,0],[.045,0],[.117,.089],[.14,.165],[-.012,.166]],trim,'paint')
  f.box(x,-.27,3.508,width+.146,.033,.019,0xf5d9a1,'lampes')
  f.box(x,-.229,2.922,width+.195,.12,.068,shade)
  for(let i=0;i<n;i++)f.box(x+a*(i-(n-1)/2),-.19,2.881,.105,.093,.017,0xffe6bf,'lampes')
  if(!main){
    f.box(.746,.137,1.427,.991,.116,2.655,oak)
    for(const v of [.763,1.947]){
      f.box(.746,.063,v,.746,.055,1.02,wood)
      f.box(.746,.026,v,.644,.036,.915,oak)
    }
    for(const u of [1.672,5.235]){
      f.box(u,-.341,3.23,.158,.156,.372,iron,'iron')
      f.box(u,-.426,3.23,.099,.037,.27,0xffe3b2,'lampes')
      f.box(u,-.339,3.432,.196,.183,.043,iron,'iron')
    }
  }
  for(const [x,z,a,h] of windows){
    f.sash(x,z,a,h,2,main?grey:ivory)
    f.drip(x,0,z-.113,a+.206)
    if(main){
      for(const s of [-1,1]){
        f.stone(x+s*(a+.154)/2,.01,z+h/2,.154,.172,h+.16,ivory)
        f.mesh(limestone,'mineral').addStrokeXZ(x+s*.794,z+h+.112,x,z+h+.568,.069,-.182,.016)
        f.mesh(ash,'mineral').addStrokeXZ(x+s*.782,z+h+.04,x,z+h+.499,.049,-.129,.023)
      }
      f.stone(x,-.03,z+h+.051,a+.313,.135,.133,ivory)
      flowers(f,x,z+.096)
    }else{
      for(const s of [-1,1]){
        const v=x+s*.91
        f.box(v,-.034,z+h/2,.562,.082,h,0xc0b9a8)
        for(let i=0;i<18;i++)f.box(v,-.076,z+.063+i*.099,.485,.042,.049,0xaaa593,'paint',{rotX:.3})
        for(const t of [.22,h-.22])f.box(v,-.102,z+t,.443,.026,.032,iron,'iron')
      }
    }
  }
  f.drip(w/2,0,3.754,w-.162)
  f.drip(w/2,-.08,7.23,w-.162)
  if(main){
    for(let i=0;i<21;i++)f.stone(.146+.262*i,-.107,7.131,.109,.239,.21,ivory)
    bracket(f,w-.253,5.843)
  }
  f.box(w/2,-.135,7.43,w-.01,.319,.136,zinc,'iron')
  f.pipe(main?w-.069:.103,7.45,main?-.114:-.022)
  return f
}

// Wicker chairs and a tensioned octagonal parasol seen in the operator's
// terrace photo. Independent origin for fitting to the actual floor plane.
export function parasol(){
  const f=new Front(),canvas=[0xd5c4aa,0xe9dcc4]
  f.tube([[0,0,-.05],[0,0,.03],[0,0,.077]], [.31,.31,.248],iron,'iron',12)
  f.tube([[0,0,.056],[0,0,2.732]],.031,wood,'paint',10)
  const radial=(a,r,h)=>[r*cos(a),r*sin(a),h]
  for(let j=0;j<8;j++){
    const a=j*PI/4,b=a+PI/4
    const ring=(r,h)=>[radial(a,r,h),radial((a+b)/2,r*.92,h-.031*r),radial(b,r,h),
      radial(b,r,h-.024),radial((a+b)/2,r*.92,h-.031*r-.024),radial(a,r,h-.024)]
    f.mesh(canvas[j%2],'matte').addLoft([ring(.044,2.689),ring(.631,2.454),ring(1.233,2.274)],{capStart:true,capEnd:true})
    f.tube([radial(a,.021,2.624),radial(a,.64,2.414),radial(a,1.232,2.244)],.014,oak,'paint',6)
    f.tube([radial(a,.021,1.914),radial(a,.59,2.436)],.013,oak,'paint',6)
  }
  f.tube([[0,0,2.641],[0,0,2.71],[0,0,2.772]],[.084,.083,.026],oak,'paint')
  f.tube([[0,0,.685],[0,0,.728]],.44,0x395047,'paint',24)
  for(const s of [-1,1]){
    const x=s*.698
    for(const u of [-.218,.218])for(const v of [-.21,.21])
      f.tube([[x+u,v,-.048],[x+u*.88,v*.94,.451]],.021,iron,'iron',6)
    f.box(x,0,.438,.482,.49,.079,0x28313b)
    // The crêperie's woven tub chairs have a wrapped back and wide arms.
    const woven=0x323944
    for(const sy of [-1,1]){
      f.box(x+s*.014,sy*.224,.531,.455,.055,.208,woven)
      f.box(x+s*.006,sy*.224,.648,.466,.062,.032,0x49505b)
    }
    for(const u of [-.211,.211]){
      f.tube([[x-s*.082,u,.444],[x+s*.225,u,.665],[x+s*.272,u,.92]],.022,iron,'iron',6)
      f.tube([[x-s*.173,u,.43],[x-s*.188,u,.633],[x+s*.217,u,.643]],.021,iron,'iron',6)
    }
    f.box(x+s*.239,0,.694,.036,.493,.472,woven,'paint',{rotY:s*.156})
    for(let j=0;j<9;j++)f.box(x+s*(.188+j*.008),0,.493+j*.05,.023,.503,.023,0x414753,'paint',{rotY:s*.156})
  }
  return f
}
