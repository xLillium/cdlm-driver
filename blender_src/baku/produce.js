import {Part,rgb,tone,mix,rng,tau} from './forms.js'

const {sin,cos,pow}=Math
// Profiles in millimetres. Close the skin around the dimples instead of
// collapsing a ring to a single vertex. Heights include the blossom end.
const types={
  Golden:[8,0x679127,0xeccd4d,[[1,13],[13,33],[43,46],[72,42],[86,23],[78,6]]],
  Gala:[8,0x83191b,0xf5ab39,[[0,14],[16,34],[49,45],[76,39],[84,24],[76,6]]],
  Poire:[8,0x73932b,0xf4c357,[[1,14],[14,38],[42,47],[65,39],[94,20],[117,13],[120,5]]],
  Tomate:[9,0x9e1912,0xf85621,[[0,17],[12,39],[38,50],[67,40],[78,23],[68,6]]],
  Abricot:[8,0xce4b1b,0xffb440,[[0,11],[14,32],[44,41],[70,32],[79,14],[77,4]]],
  Fraise:[6,0x941124,0xe33c1c,[[0,6],[24,24],[44,31],[54,23],[56,7]]],
  Courgette:[8,0x103919,0x71962e,[[0,17],[11,29],[69,32],[164,24],[203,20],[212,13],[228,10]]],
  Carotte:[7,0xc84810,0xff9a27,[[0,3],[32,9],[137,23],[168,24],[178,13]]]
}

function calyx(p,x,z,r,seed,count){
  for(let i=0;i<count;i++){
    const a=seed+tau*i/count,c=cos(a),s=sin(a)
    const length=r*(.86+.13*sin(i*7)), base=rgb(i%2?0x47722a:0x709430)
    // Pointed leaves have a dark underside and a pale central vein.
    const tip=p.point(x+length*c,length*s,z+r*(.26+.2*cos(i*4)),tone(base,.85))
    const start=p.point(x,0,z,base)
    const middle=(t,h,k)=>p.point(x+r*(c*.44-s*t),r*(s*.44+c*t),z+r*h,tone(base,k))
    const m=[middle(.2,.26,1),middle(0,.35,1.8),middle(-.2,.26,.89),middle(0,.21,.45)]
    for(let j=0;j<4;j++){
      const lo=m[j],hi=m[(j+1)%4]
      p.face([tip,lo,hi],true);p.face([start,hi,lo],true)
    }
  }
}

function stem(p,x,z,height,bend){
  const stem=rgb(height<.02?0x51752a:0x754221)
  p.loft([-.16,.52,1].map(t=>p.ring(4,a=>[x+bend*t*t+.004*t+cos(a)*.0024,
    sin(a)*.0024,z+t*height,tone(stem,1+.5*t)])))
}

function leaf(p,x,z){
  const base=rgb(0x51831d)
  const rings=[[0,.0007,0],[.019,.011,.008],[.043,.001,-.004]].map(([u,w,h])=>
    p.ring(4,(a,i)=>[x+u,w*cos(a)-.36*u,z+h+w*.36*sin(a)-.001*(i===2?1:0),tone(base,[.76,1.45,.8,.44][i])]))
  p.loft(rings,false)
}

export function fruit(name){
  const p=new Part(name),[n,lo,hi,profile]=types[name]
  const pear=name==='Poire',courgette=name==='Courgette',berry=name==='Fraise',tomato=name==='Tomate'
  const apple=name==='Gala'||name==='Golden'
  const random=rng(77),a0=rgb(lo),a1=rgb(hi)
  const rings=profile.map(([h,r],k)=>p.ring(n,(a,i)=>{
    const u=h/profile[profile.length-1][0]
    const flute=tomato? .106:apple?.042:courgette?.06:.023
    const radius=.001*r*(1+flute*cos(a*(tomato?5:4)+.43*u)+.022*random())
    const x=pear?.011*u*u:courgette?.024*sin(u*3.3):.002*sin(u*4)
    let tint=.44+.28*cos(a-1.6)+.14*sin(a*4+u*1.6)+.24*random()
    if(name==='Gala')tint=.12+.7*pow(.5+.5*cos(a-1.6),4)+.04*random()
    if(berry||tomato)tint=.27+.49*random()+.21*sin(a+1.6*u)
    if(courgette)tint=(i%2?.15:.52)+.08*random()
    if(name==='Carotte')tint=.26+.51*random()
    const shade=(.50+.55*Math.min(1,u*2.7))*(k===profile.length-1?.58:1)
    const indent=name==='Abricot'&&i===0? .79:1
    return [x+radius*cos(a)*indent,radius*sin(a),h*.001+(k===0?0:.0015*sin(k+a*3)),tone(mix(a0,a1,tint),shade)]
  }))
  p.loft(rings)
  if(apple||pear){
    const x=pear?.011:-.001, z=profile[profile.length-1][0]*.001
    stem(p,x,z,pear?.029:.022,pear?.004:-.009)
    if(pear||name==='Golden'){
      const d=pear?.55:.81
      leaf(p,x+(pear?.004:-.009)*d*d+.004*d,pear?.136:.096)
    }
  }else if(berry||tomato){
    const z=tomato?.068:.056
    calyx(p,0,z,tomato?.032:.026,.4,berry?4:5)
    if(tomato)stem(p,0,z,.016,-.001)
  }else if(name==='Carotte')calyx(p,0,.177,.034,1.3,4)
  return p
}
export const harvest=()=>Object.keys(types).map((name,i)=>[fruit(name),[(i%4)*.16-.24,.35+.21*Math.floor(i/4),0]])
