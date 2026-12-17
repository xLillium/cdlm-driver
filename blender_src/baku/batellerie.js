// A flat-bottomed toue and a smaller open fishing boat at the Langeais slip.
// Local X points upstream, Y towards the shore, Z=0 at the waterline.
import {Part,rgb,tone,rng,tau} from './forms.js'
import {tube,lathe,hoop,rail,place,sag,iron,oak,dark,bronze,cream,rope} from './atelier.js'
const {cos,sin,abs}=Math
const pitch=rgb(0x282620),paint=rgb(0x1d554e),bright=rgb(0x357672)
const ochre=rgb(0xe4ac4f),red=rgb(0xb13728),spruce=rgb(0xbd8b58)
const strakes=[
  [-6.65,.83,.66,.42],[-6.23,1.15,.62,.07],[-5.65,1.39,.60,-.18],
  [-4.33,1.52,.59,-.19],[-2.24,1.57,.58,-.19],[1.35,1.58,.58,-.19],
  [3.8,1.50,.62,-.18],[4.92,1.37,.76,-.07],[5.85,1.24,.98,.30],
  [6.95,1.04,1.21,.96]
]

function hull(p,small){
  const dye=small?bright:pitch,r=rng(5932)
  // The hard chine runs up at each end. Stack bevelled carvel boards
  // with a dark core, a pale rubbing rail and a continuous brass stripe.
  p.loft(strakes.map(([x,w,top,k])=>[[-w+.23,k],[w-.23,k],[w-.037,top-(small?.395:.16)],[-w+.037,top-(small?.395:.16)]]
    .map(([y,z])=>p.point(x,y,z,tone(dye,.53)))),false)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const colour=i===4?paint:tone(dye,.89+i*.067)
      const list=strakes.map(([x,w,t,k])=>{
        const dz=(t-k)/5
        return [x,s*(w-.036*(4-i)),k+dz*(i+.504),.048+.002*i,dz*.48]
      })
      rail(p,list,colour)
    }
    const chine=(z,d,h,color)=>rail(p,strakes.map(([x,w,t])=>[x,w*s,t+z,d,h]),color)
    chine(-.093,.067,.017,ochre)
    chine(-.047,.07,.022,paint)
    chine(.016,.09,.044,small?spruce:oak)
    chine(.067,.098,.012,spruce)
    // The seams of the caulked flat deck converge at the stem.
    for(let i=0;i<8;i++){
      rail(p,strakes.map(([x,w,t])=>[x,s*(i+.5)*(w-.055)/8,t-(small?.376:.141),(w-.065)/16,.039]),
        tone(small?oak:spruce,.59+.38*r()))
    }
  }
  for(const [x,w,t,k] of [strakes[0],strakes.at(-1)]){
    p.box(x,0,k+(t-k)*.49,.12,2*w,(t-k)*1.01,dye)
    p.box(x,0,t+.03,.17,2*w+.18,.09,oak)
    p.box(x,0,t+.082,.186,2*w+.198,.019,spruce)
  }
  for(const s of [-1,1]){
    for(const [x,y,z] of [[-5.22,1.33,.60],[3.82,1.33,.62],[5.77,1.08,.96]]){
      const o=[x,s*y,z]
      p.box(x,y*s,z+.12,.114,.104,.51,oak)
      tube(p,[o.map((k,j)=>k+[0,-.116,.245][j]),[x,s*y+.116,z+.245]],.028,dark,7)
      p.box(x,s*y,z+.383,.124,.12,.028,bronze)
    }
  }
}

function cabin(p){
  const wood=rgb(0x714026),shade=rgb(0x162725),trim=rgb(0x603a28)
  const grain=rng(34)
  // Deck rises 1 cm under the aft corners. The sole hides this change.
  p.box(-2.01,0,.561,3.98,2.185,.193,trim)
  p.box(-2.01,0,1.438,3.887,2.093,1.67,wood)
  for(const s of [-1,1]){
    const panel=(x,z,l,h,d,y,c)=>p.box(x,s*y,z,l,d,h,c)
    for(let i=0;i<29;i++)panel(-3.856+i*.132,.932,.129,.711,.074,1.066,tone(oak,.62+.51*grain()))
    panel(-2,1.264,3.987,.075,.137,1.089,spruce)
    panel(-2,.65,4.0,.147,.13,1.065,paint)
    panel(-2,.584,4.011,.019,.138,1.075,ochre)
    panel(-2,2.272,3.994,.15,.123,1.113,paint)
    // Recessed windows with two reflected sky tones, putty beads,
    // brass latches and a short gathered curtain at each end.
    for(let i=0;i<4;i++){
      const x=-3.43+i*.95
      panel(x,1.751,.93,.91,.047,1.079,shade)
      for(const k of [-1,1]){
        const u=x+.211*k
        const pane=(z,c)=>{
          const ids=[[-1,1.1],[1,1.1],[1,1.108],[-1,1.108]].map(([j,y])=>p.point(u+j*.198,s*y,z,c))
          return s>0?ids:ids.reverse()
        }
        p.loft([pane(1.34,rgb(0x162829)),pane(1.69,rgb(0x293d3d)),pane(2.139,rgb(0x557174))],false)
        panel(x+.443*k,1.76,.062,.885,.11,1.112,trim)
        if((i===0&&k<0)||(i===3&&k>0)){
          for(let a=0;a<4;a++)panel(u+k*(.16-a*.044),1.743,.041,.777,.022,1.128,tone(cream,a%2?.61:.87))
        }
      }
      panel(x,1.753,.032,.834,.053,1.129,spruce)
      panel(x,2.057,.836,.026,.057,1.131,spruce)
      panel(x,1.38,.074,.073,.04,1.16,bronze)
    }
    for(const x of [-3.956,-.05])panel(x,1.449,.115,1.791,.142,1.119,paint)
    panel(-2.01,2.378,4.388,.117,.127,1.25,wood)
    panel(-2.01,2.394,4.407,.026,.136,1.256,cream)
    // Handrail and hanging fenders.
    for(const x of [-3.91,-2.14,-.128]){
      panel(x,1.11,.048,.224,.198,1.194,iron)
      const y=s*1.715
      tube(p,[[x,s*1.296,1.17],[x,s*1.601,.71],[x,y,.608]],.013,rope,5)
      lathe(p,x,y,.152,[[0,.049],[.046,.098],[.356,.095],[.42,.066],[.464,.028]],cream,10)
      lathe(p,x,y,.479,[[0,.098],[.037,.098]],paint,10)
    }
    tube(p,[[-4.035,s*1.317,1.179],[.021,s*1.317,1.179]],.032,oak,8)
    for(let j=0;j<3;j++){
      panel(.02,1.314,.134,1.43,.144,.45+.205*j,tone(oak,1-j*.103))
    }
    // Sliding cabin doors with recessed timber panels.
    for(const x of [-3.992,-.032]){
      const pos=x<-1?-1:1
      if(s>0)p.box(x,0,1.444,.078,1.064,1.75,paint)
      p.box(x+pos*.047,s*.243,1.805,.04,.382,.694,rgb(0x25424b))
      p.box(x+pos*.072,s*.243,1.727,.015,.405,.027,spruce)
      p.box(x+pos*.049,s*.244,1.038,.036,.365,.54,bright)
      p.box(x+pos*.091,s*.046,1.348,.056,.031,.18,bronze)
    }
    // End bargeboards follow the camber of the metal-clad roof.
    for(let i=0;i<11;i++){
      const y=(i+.5)*.117,h=2.476-.098*y*y
      panel(-2,h,4.313,.102,.127,y,tone(rgb(0xc9bb99),.94+.08*grain()))
      if(i%2===0)panel(-2,h+.048,4.319,.042,.016,y,cream)
      for(const x of [-4.189,.183])panel(x,h-.124,.083,.281,.12,y,paint)
    }
  }
  // Chimney, cap, opened hatch and rain lip.
  lathe(p,-3.236,.442,2.41,[[0,.21],[.135,.19],[.156,.098],[.749,.088],[.812,.109]],iron)
  lathe(p,-3.236,.442,3.206,[[0,.189],[.024,.191],[.100,.042]],bronze)
  p.box(-1.129,-.14,2.548,1.121,.697,.173,trim)
  p.box(-1.13,-.14,2.65,1.172,.759,.044,bright)
  for(const s of [-1,1])p.box(-1.13,-.14+.24*s,2.686,1.163,.044,.061,oak)
}

function rings(p,x,y,z){
  hoop(p,x,y,z,.294,.065,i=>i%8<3?cream:rgb(0xe24b24),true,32)
  hoop(p,x,y,z,.386,.011,rope,true,32)
  for(const s of [-1,1])p.box(x+s*.296,y*.966,z,.071,.149,.046,bronze)
}

function stern(p){
  // A long suspended steering oar with an iron collar at the transom.
  p.box(-6.295,0,.994,.166,.134,.905,oak)
  tube(p,[[-6.28,0,.998],[-6.28,0,1.097]],.153,iron,10)
  tube(p,[[-7.96,-.06,.176],[-6.31,0,1.072],[-4.36,.18,1.315]],[.109,.078,.042],oak,9)
  rail(p,[[-8.37,-.073,-.038,.052,.098],[-7.93,-.068,.17,.052,.274],
    [-7.195,-.046,.511,.054,.139],[-6.96,-.039,.637,.053,.041]],tone(oak,.6))
  for(const s of [-1,1])p.box(-4.907,s*.77,.728,.97,.45,.47,paint)
  for(const s of [-1,1])p.box(-4.907,s*.77,.983,1.043,.539,.061,spruce)
}

function tackle(p){
  const mast=1.77
  lathe(p,mast,0,.474,[[0,.162],[.59,.131],[6.58,.084],[8.49,.058]],spruce,13)
  for(const z of [.621,1.083,5.84,8.666,8.916])lathe(p,mast,0,z,[[0,z<2?.169:.092],[.068,z<2?.169:.092]],iron,11)
  lathe(p,mast,0,8.94,[[0,.066],[.076,.105],[.14,.074],[.172,.03]],bronze,10)
  for(const s of [-1,1]){
    p.box(mast,s*.187,1.087,.272,.106,1.19,oak)
    p.box(mast,s*.246,1.507,.249,.031,.104,iron)
    p.box(mast,s*.509,.782,.116,.63,.443,paint)
    p.box(mast,s*.512,1.028,.137,.649,.064,spruce)
    for(const [x,y,z] of [[-5.22,1.33,.81],[3.82,1.33,.85]]){
      sag(p,[x,s*y,z],[mast,s*.052,8.69],.067,.014,tone(rope,.76))
      tube(p,[[x,s*y,z],[x+(mast-x)*.072,s*y*.928,z+.551]],[.046,.024],bronze,7)
    }
  }
  sag(p,[6.903,0,1.268],[mast,0,8.886],.097,.017,dark)
  // Reefed red canvas still on its yard. Bound folds keep the boat
  // plausible at its mooring. Broad shadows separate the canvas gores.
  const wine=rgb(0x98232a),light=rgb(0xcb4536)
  const yard=t=>[mast+6.84*(t-.443),.22,3.48+3.26*t]
  tube(p,[yard(-.025),yard(.45),yard(1.025)],[.052,.101,.054],oak,11)
  const cloth=[]
  for(let i=0;i<=72;i++){
    const t=i/72,[x,y,z]=yard(t),f=sin(PI*t),r=.053+(.116+.083*abs(sin(t*PI*6)))*f
    cloth.push(p.ring(11,(a,j)=>{
      const h=(.88+.113*sin(a*5+.36*i))*r
      const k=.74+.25*cos(a*3+i*.51)+.14*sin(a*6+t*13)
      return [x,y+h*cos(a),z-r*.94+h*sin(a)*1.18,tone(j%4===0?light:wine,k)]
    }))
  }
  p.loft(cloth)
  for(let i=0;i<=6;i++){
    const t=i/6,[x,y,z]=yard(t),r=.053+.116*sin(PI*t)
    tube(p,[[x-.026,y,z-r-.014],[x+.026,y,z-r+.014]],r*1.235+.016,rope,10)
  }
  for(const [t,h] of [[.06,5.86],[.92,8.69],[.45,8.75]])sag(p,yard(t),[mast,0,h],.05,.014,rope)
  for(const [t,u] of [[1,5.77],[0,-4.91]])sag(p,yard(t),[u,-1.04,1.04],.309,.011,rope)
  // A tricolour burgee with folded fabric, tapering downwind.
  for(let k=0;k<3;k++){
    const dyed=rgb([0x203965,0xf6f1dc,0xc5272e][k])
    const conf=[]
    for(let j=0;j<=4;j++){
      const t=(k+j/4)/3, z=8.54-.118*t+.113*sin(t*4.29)
      const y=-.231*sin(t*4.79)+.111*sin(t*9.312)
      conf.push([mast-1.837*t-.016*k,y,z,.009,.345-.217*t])
    }
    rail(p,conf.reverse(),dyed)
  }
}
const PI=Math.PI

function coil(p,x,y,z,r){
  for(let k=0;k<5;k++)hoop(p,x,y,z+.031*k,r+.014*sin(k*8),.019,rope,false,15)
}

export function toue(){
  const p=new Part('Toue')
  hull(p,false)
  cabin(p)
  for(const s of [-1,1])rings(p,-3.375,s*1.369,1.252)
  stern(p)
  tackle(p)
  coil(p,2.298,.746,.511,.258)
  coil(p,4.439,-.612,.631,.187)
  // Removable thwarts and covered bow stowage.
  for(const x of [.564,3.22]){
    p.box(x,0,.84,.368,2.693,.079,spruce)
    for(const s of [-1,1])p.box(x,s*1.138,.65,.306,.102,.338,trimWood)
  }
  rail(p,[[4.762,0,.82,1.217,.073],[5.88,0,1.068,1.106,.084],[6.81,0,1.269,.971,.06]],paint)
  for(let j=0;j<4;j++)p.box(5.074+j*.404,0,.988+j*.079,.091,2.026,.111,oak)
  return p
}
const trimWood=rgb(0x78512f)

export function futreau(){
  const p=new Part('Futreau')
  hull(p,true)
  for(let i=0;i<p.pos.length;i+=3){
    p.pos[i]*=.37;p.pos[i+1]*=.42;p.pos[i+2]*=.62
  }
  // Oak thwarts rest on the inner cleats. Stow the sculls diagonally
  // across both, with one blade overhanging the stern.
  for(const x of [-1.52,-.30,.98]){
    const w=x< -1.3?.587:.641
    for(const s of [-1,1]){
      p.box(x,w*s,.226,.083,.073,.245,oak)
      p.box(x,w*s,.316,.252,.132,.058,paint)
    }
    p.box(x,0,.365,.277,w*2,.058,spruce)
    p.box(x,0,.394,.245,w*1.95,.008,rope)
    for(const s of [-1,1])lathe(p,x,w*s*.86,.396,[[0,.013],[.007,.011]],bronze,6)
  }
  for(const s of [-1,1])place(p,-.47,.175*s,.424,s*.109,()=>{
    tube(p,[[-1.77,0,0],[-1.24,0,0],[.94,0,0],[1.54,0,0]],[.018,.034,.027,.02],spruce,9)
    rail(p,[[-1.81,0,0,.052,.014],[-1.75,0,0,.081,.017],[-1.41,0,0,.06,.02],[-1.22,0,0,.018,.016]],paint)
    rail(p,[[-1.684,0,0,.078,.018],[-1.63,0,0,.075,.019]],ochre)
    tube(p,[[.54,0,0],[.77,0,0]],.0325,dark,8)
  })
  // Willow creel, tarred iron ribs and a float.
  const x=.344,y=.314,z=.159
  lathe(p,x,y,z,[[0,.15,.45],[.05,.189,.77],[.196,.177],[.228,.13],[.261,.069]],rope,12)
  for(let i=0;i<5;i++)hoop(p,x,y,z+.04+i*.036,.188-i*.0021,.007,oak,false,12)
  for(let i=0;i<10;i++){
    const a=tau*i/10,c=cos(a),s=sin(a)
    tube(p,[[x+.15*c,y+.15*s,z],[x+.193*c,y+.193*s,z+.055],[x+.185*c,y+.185*s,z+.19],
      [x+.07*c,y+.07*s,z+.259]],.008,oak,4)
  }
  lathe(p,x,y,z+.259,[[0,.065],[.004,.061]],dark,9)
  lathe(p,-.99,-.33,.16,[[0,.08],[.087,.134],[.171,.116],[.221,.056],[.24,.029]],red)
  hoop(p,-.99,-.33,.282,.127,.016,cream,false,14)
  return p
}

export function amarres(){
  const p=new Part('Amarres')
  for(const [x,y,h] of [[-13.31,3.54,.87],[-6.3,3.14,1.04],[4.77,3.58,1.03]]){
    lathe(p,x,y,0,[[-.64,.133,.45],[.062,.128,.52],[.196,.124,.81],[h,.116,1.2]],oak)
    for(const k of [.28,h-.069])lathe(p,x,y,k,[[0,.13],[.047,.131]],iron)
    lathe(p,x,y,h,[[-.015,.116],[.028,.105]],spruce)
    for(const k of [.41,.456])hoop(p,x,y,k,.136,.024,rope,false,12)
  }
  const knot=(x,y,u,v,z,d)=>sag(p,[x,y,.442],[u,v,z],d,.024,rope,11)
  knot(-6.3,3.14,-5.22,1.33,.802,.263)
  knot(4.77,3.58,3.82,1.33,.822,.25)
  for(const [x,y,u,v] of [[-13.31,3.54,-5.22,1.33],[-6.3,3.14,5.77,1.08]]){
    const c=cos(-.16),s=sin(-.16)
    knot(x,y,-10.3+c*u*.37-s*v*.42,1.6+s*u*.37+c*v*.42,u<0?.49:.704,.164)
  }
  return p
}
