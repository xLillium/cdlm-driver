// Guinguette Langeais-Loire. Period details interpreted from the town
// magazine (Le Langeaisien, Sept. 2025, p. 9) and the tourist office photo.
import {Part,rgb,tone,tau,rng} from './forms.js'
import {tube,lathe,hoop,rail,place,sag,iron,oak,dark,bronze,cream,rope} from './atelier.js'
import {terraceY,covers,piers,posts,barrels,pontoon} from './escale-layout.js'

const {sin,cos,PI}=Math
const sawn=rgb(0x94684c),cedar=rgb(0x72482c),honey=rgb(0xb38a62)
const linen=rgb(0xeee7d6),bone=rgb(0xe0d5bf),rouge=rgb(0xb72d24),vert=rgb(0x28594d)
const marine=rgb(0x1d403e),gold=rgb(0xffcb71),ink=rgb(0x22292c),lead=rgb(0x586365)
const steel=rgb(0xa6b1ae),tulip=rgb(0xe75737),walnut=rgb(0x5a3429)
const boxBeam=(p,a,b,r,c)=>tube(p,[a,b],r,c,4,false)

function decking(p,bounds,z,count,tall,rand){
  const [a,b,d,e]=bounds,x=(a+b)/2,y=(d+e)/2,w=b-a,l=e-d,step=l/count
  // The joists and split perimeter boards descend below sloping ground.
  p.box(x,y,z-tall/2-.078,w-.12,l-.13,tall,walnut)
  for(let i=0;i<count;i++){
    const v=d+(i+.5)*step,factor=.8+rand()*.31
    p.box(x,v,z-.042,w,step-.005,.084,tone(honey,factor))
  }
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      p.box(x,y+s*(l/2-.043),z-.168-i*.169,w+.012,.071,.165,tone(sawn,.98-.137*i))
      p.box(x+s*(w/2-.042),y,z-.162-i*.167,.083,l-.163,.163,tone(sawn,1-.142*i))
    }
    for(let i=0;i<=4;i++)p.box(a+.06+(w-.12)*i/4,y+s*(l/2-.012),z-.38,.103,.071,.58,cedar)
  }
}
function veranda(p){
  const r=rng(9812)
  decking(p,[-6,6,-2.5,2.5],0,27,.64,r)
  decking(p,pontoon,terraceY,23,.78,r)
  for(let i=0;i<3;i++){
    const z=-.14*(i+1),y=-2.65-i*.295
    p.box(0,y,z-.147,11.98,.293,.276,cedar)
    p.box(0,y-.012,z-.032,12.04,.294,.063,tone(honey,1-.09*i))
  }
  for(const x of piers){
    for(const s of [-1,1]){
      const y=s*2.28
      p.box(x,y,1.39,.163,.167,2.78,sawn)
      p.box(x,y,.173,.185,.189,.35,iron)
      for(const d of [-1,1]){
        if(Math.abs(x+.6*d)<6)boxBeam(p,[x+d*.048,y,2.088],[x+d*.584,y,2.642],.095,cedar)
        tube(p,[[x,y+d*.07,2.17],[x,y+d*.102,2.17]],.032,iron)
      }
      boxBeam(p,[x,y,2.09],[x,y-s*.815,2.747],.093,oak)
    }
    p.box(x,0,2.732,.161,5.11,.171,cedar)
  }
  // Twin shallow canvas pitches with timber ridge, rafters and metal drip edges.
  p.box(0,0,3.015,12.47,.182,.238,cedar)
  for(const s of [-1,1]){
    p.box(0,2.28*s,2.678,12.335,.212,.244,oak)
    p.box(0,2.633*s,2.767,12.566,.074,.146,bone)
    p.box(0,2.643*s,2.835,12.579,.089,.052,lead)
    for(let i=0;i<=12;i++){
      const x=-6.101+i*1.017
      boxBeam(p,[x,s*.036,3.065],[x,s*2.625,2.73],.103,i%4?oak:sawn)
    }
    const ends=[-6.28,6.28].map(x=>{
      const list=[[.003,3.157],[2.67,2.811],[2.67,2.864],[.003,3.21]]
      if(s<0)list.reverse()
      return list.map(([v,h])=>p.point(x,s*v,h,h>3?linen:bone))
    })
    p.loft(ends,false)
    for(let i=0;i<10;i++){
      const x=-5.66+i*1.255
      tube(p,[[x,s*.01,3.215],[x,s*2.662,2.873]],.012,bone,5)
    }
  }
  p.box(0,0,3.205,12.59,.102,.056,linen)
  // Low rails at the back and open end of the bar.
  for(const x of [-3.88,0,3.88]){
    p.box(x,2.276,1.045,3.82,.147,.106,honey)
    for(let i=0;i<14;i++)p.box(x-1.715+i*.264,2.277,.539,.066,.094,1.03,sawn)
  }
  for(const s of [-1,1])for(const h of [.46,1.013])p.box(s*5.79,0,h,.114,4.489,.106,honey)
  // A low rope guard and lashings on the river side.
  for(const [x,y] of posts){
    lathe(p,x,y,terraceY,[[-.63,.068,.66],[.82,.061],[3.57,.049],[3.62,.043]],sawn,9)
    for(const h of [.91,3.47])lathe(p,x,y,h+terraceY,[[0,.069],[.05,.069]],iron,9)
  }
  for(const [i,j] of [[0,2],[2,3],[3,1]]){
    const a=posts[i],b=posts[j]
    sag(p,[...a,.49],[...b,.49],.24,.026,rope)
  }
}

function counter(p){
  // Dark stained tongue-and-groove counter on a recessed plinth.
  const rand=rng(6520)
  p.box(2.16,.41,.511,6.73,.78,.997,walnut)
  for(let i=0;i<44;i++)p.box(-1.106+i*.152,.011,.522,.146,.069,.839,tone(sawn,.72+rand()*.46))
  p.box(2.159,-.008,.144,6.781,.112,.13,cedar)
  p.box(2.16,.403,1.055,6.986,1.017,.103,honey)
  p.box(2.16,-.102,1.034,6.985,.044,.058,bronze)
  for(const x of [-1.124,.542,2.187,3.824,5.437]){
    p.box(x,-.01,.596,.113,.11,.876,oak)
    tube(p,[[x,-.045,.205],[x,-.199,.205]],.024,iron)
  }
  tube(p,[[-1.16,-.195,.212],[5.49,-.195,.212]],.031,bronze)
  // Back bar, shelves, coolers, small blackboards.
  p.box(1.11,2.173,1.222,5.044,.229,2.386,cedar)
  for(let i=0;i<32;i++)p.box(-1.327+i*.157,2.041,1.219,.151,.078,2.33,tone(oak,.52+rand()*.22))
  for(const x of [-1.42,.51,1.714,3.65]){
    p.box(x,1.916,1.235,.108,.342,2.442,sawn)
  }
  const palette=[0x395b38,0x552f26,0x8c5426,0x22525a,0x6a2b29,0xa06e31].map(x=>rgb(x))
  for(const x of [-.453,2.682]){
    p.box(x,1.923,.587,1.78,.464,1.131,lead)
    for(const s of [-1,1]){
      p.box(x+s*.43,1.675,.576,.826,.072,1.071,steel)
      p.box(x+s*.43,1.636,.617,.718,.02,.858,marine)
      p.box(x+s*.109,1.599,.746,.028,.082,.29,lead)
    }
    for(const z of [1.124,1.589,2.055]){
      p.box(x,1.859,z,1.886,.449,.074,honey)
      for(let j=0;j<9;j++){
        const X=x-.747+.178*j+.034*rand(),Y=1.798+rand()*.156,Z=z+.037
        const h=.283+.079*rand(),c=palette[Math.floor(rand()*6)]
        lathe(p,X,Y,Z,[[0,.046,.64],[h*.62,.049],[h*.75,.023],[h,.02]],c,7)
        lathe(p,X,Y,Z+h*.16,[[0,.0501],[h*.32,.0502]],j%3===1?rouge:cream,7)
        lathe(p,X,Y,Z+h,[[0,.023],[.029,.023]],j%2?vert:gold,6)
      }
    }
  }
  p.box(1.11,1.902,1.686,1.16,.107,1.308,bronze)
  p.box(1.11,1.841,1.686,1.095,.035,1.236,ink)
  // Traditional polished brass beer engine with badges and drip tray.
  p.box(3.94,.274,1.114,.918,.525,.023,lead)
  p.box(3.94,.241,1.131,.817,.417,.027,iron)
  for(let i=0;i<11;i++)p.box(3.591+.07*i,.207,1.146,.021,.325,.01,steel)
  lathe(p,3.94,.43,1.117,[[0,.123],[.043,.114],[.066,.071],[.252,.069],[.307,.109],[.39,.079]],bronze)
  tube(p,[[3.557,.432,1.503],[4.32,.432,1.503]],.088,bronze,12)
  for(const x of [3.71,3.94,4.17]){
    tube(p,[[x,.43,1.495],[x,.232,1.478],[x,.197,1.451],[x,.197,1.402]],.022,steel)
    tube(p,[[x,.274,1.47],[x,.233,1.669]],.016,bronze)
    tube(p,[[x,.233,1.673],[x,.2,1.748]],.027,dark)
    tube(p,[[x,.437,1.66],[x,.38,1.666]],.09,bronze,12)
    tube(p,[[x,.387,1.666],[x,.377,1.666]],.078,x===3.94?rouge:cream,12)
  }
  // Framed painted sign and two hanging brackets.
  p.box(0,-2.588,2.564,3.645,.133,.666,cedar)
  p.box(0,-2.656,2.564,3.57,.03,.591,marine)
  for(const x of [-1.48,1.48])p.box(x,-2.52,2.75,.067,.256,.458,iron)
}

// Bent flat iron legs and individual slats. Chair back is along local
// -Y, the guests' faces turn inward towards the tabletop.
function chair(p,dye){
  for(const s of [-1,1]){
    const x=s*.195
    const leg=(y,z,u,h)=>tube(p,[[x,y,z],[x,u,h]],.0165,iron,5)
    leg(-.185,.018,.171,.437)
    tube(p,[[s*.173,.201,.015],[s*.173,-.188,.427],[s*.173,-.234,.882]],.017,iron,6)
    p.box(x,0,.423,.028,.413,.023,lead)
    tube(p,[[s*.173,.01,.217],[s*.217,.01,.217]],.023,bronze,6)
    for(const k of [-1,1])p.box(s*(k>0?.173:.195),k>0?.201:-.185,.012,.042,.044,.027,dark)
  }
  for(let i=0;i<5;i++)p.box(0,-.157+i*.079,.45,.439,.07,.02,tone(dye,.96+i*.031))
  for(let i=0;i<2;i++)p.box(0,-.202-i*.009,.727+.094*i,.461,.024,.078,dye)
  tube(p,[[-.189,-.092,.131],[.189,-.092,.131]],.0125,iron,5)
}

function bouquet(p,x,y,z,k){
  lathe(p,x,y,z,[[0,k*.73,.66],[k*1.6,k],[k*1.63,k*1.116],[k*1.91,k*1.09]],rgb(0xb65a3a),10)
  lathe(p,x,y,z+1.903*k,[[0,k*.96],[k*.024,k*.952]],dark,9)
  for(let i=0;i<10;i++){
    const a=2.401*i,h=k*(2.44+i%3*.48),w=k*(1.16-i%3*.37)
    const X=x+cos(a)*w,Y=y+sin(a)*w
    tube(p,[[x+.225*k*cos(a),y+.225*k*sin(a),z+1.66*k],[(x+X)/2,(y+Y)/2,z+h],[X,Y,z+h-.3*k]],
      [k*.085,k*.37,k*.068],i%2?vert:rgb(0x567439),4)
    if(i%3!==0)lathe(p,X,Y,z+h-.246*k,[[0,k*.18],[.268*k,k*.417],[.492*k,k*.24]],i%2?tulip:gold,5)
  }
}

function mobilier(p){
  const chairs=[rouge,vert,honey,vert,honey,rouge,linen,vert]
  let i=0
  for(const [x,y,z] of covers){
    for(const s of [-1,1]){
      const dye=chairs[i++]
      place(p,x+s*.548,y,z,s*PI/2,()=>chair(p,dye))
      for(const d of [-1,1]){
        tube(p,[[x+s*.196,y+d*.293,z+.018],[x+s*.196,y-d*.273,z+.699]],.019,iron,5)
        p.box(x+s*.196,y+d*.29,z+.019,.047,.052,.04,dark)
      }
    }
    for(let k=0;k<8;k++)p.box(x,y-.371+k*.106,z+.719,.694,.099,.042,tone(honey,k%2?.83:.97))
    for(const s of [-1,1])p.box(x+s*.217,y,z+.686,.038,.758,.038,iron)
    bouquet(p,x,y+.237,z+.74,.052)
  }
  for(const [x,y,z] of barrels){
    lathe(p,x,y,z,[[0,.283,.61],[.143,.317,.79],[.474,.355],[.818,.327],[.969,.282]],oak,15)
    for(let j=0;j<15;j++){
      const a=tau*j/15,c=cos(a),s=sin(a)
      tube(p,[[x+c*.282,y+s*.282,z],[x+c*.355,y+s*.355,z+.479],
        [x+c*.288,y+s*.288,z+.954]],.006,walnut,4)
    }
    for(const [h,r] of [[.049,.307],[.247,.343],[.675,.353],[.873,.326]])
      lathe(p,x,y,z+h,[[0,r],[.047,r]],iron,15)
    lathe(p,x,y,z+.932,[[0,.413,.83],[.046,.412],[.062,.401]],honey,20)
  }
  for(const x of [-5.37,5.395])bouquet(p,x,-2.015,0,.19)
  bouquet(p,-.729,.353,1.108,.103)
  bouquet(p,5.145,.327,1.108,.113)
  // Low brass and glass hurricane lamps.
  for(const [x,y,z] of barrels){
    lathe(p,x,y,z+.991,[[0,.083],[.028,.091],[.048,.068],[.17,.063],[.199,.074],[.221,.031]],bronze,8)
    lathe(p,x,y,z+1.043,[[0,.072],[.114,.069]],gold,8)
  }
}

function parasol(p,x,y,dye){
  const z=terraceY
  lathe(p,x,y,z,[[0,.258,.49],[.054,.253],[.084,.111],[.16,.057]],iron)
  lathe(p,x,y,z,[[.064,.038],[2.65,.029],[2.698,.018]],honey,10)
  // Facets are separate stitched panels. Lowered centre of each hem
  // gives the loose drop its scallop, with a narrow sewn border.
  for(let i=0;i<10;i++){
    const a=tau*i/10
    const panel=(th,d,k,edge)=>[
      [1.435,1.974-d,edge],[1.431,2.1-d*.33,k],[.914,2.321-d*.76,k],
      [.07,2.621-d*.06,k],[.067,2.582-d*.06,k],[.906,2.274-d*.76,k],
      [1.402,2.082-d*.33,k],[1.411,1.967-d,edge]
    ].map(([r,h,col])=>p.point(x+r*cos(th),y+r*sin(th),z+h,col)).reverse()
    const c=tone(dye,i%2?1:.925)
    p.loft([panel(a+.001,0,c,c),panel(a+tau/20,.083,c,c),panel(a+tau/10-.001,0,c,c)],false)
    tube(p,[[x+.043*cos(a),y+.043*sin(a),z+2.03],[x+.79*cos(a),y+.79*sin(a),z+2.321],
      [x+1.416*cos(a),y+1.416*sin(a),z+2.083]],.014,cream,5)
  }
  lathe(p,x,y,z+2.59,[[0,.198],[.067,.115],[.087,.047]],dye)
}

function festoon(p,lights,from,to,drop,count){
  sag(p,from,to,drop,.012,dark,count*2)
  const palette=[0xffce84,0xe34528,0xffd26e,0x42a386,0xffeac3,0xe8782f,0x508bb4]
  for(let i=0;i<count;i++){
    const t=(i+.5)/count,x=from[0]+t*(to[0]-from[0]),y=from[1]+t*(to[1]-from[1])
    const z=from[2]+t*(to[2]-from[2])-4*drop*t*(1-t)
    lathe(p,x,y,z,[[-.085,.024],[-.046,.031],[.007,.014]],dark,5)
    lathe(lights,x,y,z,[[-.184,.017,.83],[-.148,.053],[-.113,.047],[-.076,.023]],rgb(palette[i%7]),7)
  }
}

export function guinguette(){
  const p=new Part('Guinguette'),lights=new Part('Festons')
  veranda(p)
  counter(p)
  mobilier(p)
  parasol(p,-2.305,-10.491,rouge)
  const high=terraceY+3.51
  for(const [i,j] of [[0,2],[2,3],[3,1],[0,1]])festoon(p,lights,[...posts[i],high],[...posts[j],high],.316,7)
  for(const [i,x] of [[0,-5.796],[1,1.932]])festoon(p,lights,[x,-2.531,2.841],[...posts[i],high],.32,10)
  for(const s of [-1,1])festoon(p,lights,[s*1.874,-2.551,2.697],[s*5.859,-2.551,2.706],.28,7)
  festoon(p,lights,[-1.362,1.099,2.766],[5.763,1.099,2.736],.231,12)
  // Enamel pendant shades and the opal globes under their rims.
  for(const x of [-4.05,-.38,1.99,4.52]){
    const y=-.613
    tube(p,[[x,y,2.382],[x,y,2.991]],.014,iron,5)
    lathe(p,x,y,2.363,[[0,.211],[.021,.222],[.114,.061],[.168,.052]],marine,15)
    lathe(p,x,y,2.362,[[-.017,.204],[0,.218]],cream,15)
    lathe(lights,x,y,2.36,[[-.155,.036],[-.115,.096],[-.052,.109],[.003,.094]],gold,10)
  }
  return [p,lights]
}
