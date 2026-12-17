import {Part,tone,mix,rgb,rng} from './forms.js'

// The greigne is cut through the crust. Raise the lip on the baked side
// and recess the pale crumb. Skew the whole station towards the far edge.
export function loaf(long){
  const b=new Part(long?'Tradition':'Campagne')
  const {sin,cos,pow,max,abs}=Math
  const flour=rgb(0xffde9b), inside=rgb(0xf0af61)
  const crust=rgb(long?0xc47731:0x9b491d),toast=rgb(0x743118)
  const rand=rng(long?897:333)
  const n=long?4:3,N=long?9:13
  const L=long?.637:.233, W=long?.040:.082, H=long?.038:.056
  const stations=[[-.50],[-.479],[-.436]]
  for(let i=0;i<n;i++){
    const t=((i+.5)/n-.5)*.81,r=.81/n
    stations.push([t-.29*r,1],[t-.16*r,2],[t+.13*r,3],[t+.23*r,4],[t+.40*r])
  }
  stations.push([.45],[.483],[.5])
  const rings=stations.map(([t,cut])=>b.ring(N,(a,i)=>{
    const roof=max(0,sin(a)),scar=pow(roof,3)
    const shape=pow(max(.002,1-pow(abs(2*t),long?5.8:2.55)),long?.38:.58)
    const band=(cut===2?-.21:cut===3?-.128:cut===4?.108:cut===1?.052:0)
    const swell=1+.016*sin(i*3+t*31)+.03*sin(t*24-a*1.1)
    const skew=(cos(a)*roof*(long?.044:.021)+.0016*rand()+sin(a*5)*.003)*Math.min(1,(.5-abs(t))*10)
    const x=t*L+skew
    const y=W*(cos(a)*shape*swell+.075*sin(t*7))
    const z=H*(max(-.72,sin(a)*shape*(swell+band*scar))+.738+.015*cos(t*18))
    let colour=mix(crust,toast,.25+.28*cos(t*21+a*3)+.21*rand())
    colour=mix(colour,inside,.08+roof*.26+.10*rand())
    if(cut===2||cut===3)colour=mix(colour,cut===2?inside:flour,Math.min(1,scar*1.9))
    else if(cut===4)colour=mix(colour,toast,.85*scar)
    else if(!long)colour=mix(colour,flour,roof*(.12+.32*rand()))
    colour=tone(colour,.67+roof*.26+.27*rand()+.11*sin(i*4))
    return long?[-y,H*.74-z,x+L/2,colour]:[x,y,z,colour]
  }))
  b.loft(rings)
  return b
}

export function croissant(){
  const p=new Part('Croissant')
  const {sin,cos,abs,pow}=Math
  const amber=rgb(0xd57722),edge=rgb(0xffc666),dark=rgb(0x86350f)
  // Dough tapers at both horns. Each turn overlaps the preceding seam.
  const stations=[[0,.94,0]]
  for(const [u,w] of [[.23,1],[.51,.91],[.75,.72],[.96,.45]]){
    stations.push([u-.082,w,2],[u-.019,w*.98,3],[u,w*.74,1])
  }
  stations.push([1.019,.15,2])
  const both=stations.slice(1).reverse().map(([u,w,k])=>[-u,w,k]).concat(stations)
  const rings=both.map(([t,w,k])=>p.ring(8,(a,i)=>{
    const u=t*1.33
    const y=.023*w*cos(a)
    const x=(.069+y)*sin(u),d=(.062+y)*cos(u)-.031
    const z=.001+.023*w*(.97+sin(a))+.002*(1-w)
    const c=k===1?dark:k===3?edge:k===2?amber:rgb(0xb24a17)
    const color=tone(mix(c,edge,.15+.17*cos(a*3+t*11)),.72+.35*Math.max(0,sin(a))+.15*sin(i*11+t*43))
    return [x,d,z,color]
  }))
  p.loft(rings)
  return p
}
