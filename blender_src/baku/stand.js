import {Part,rgb,tone,rng,tau} from './forms.js'
const {cos,sin}=Math

// Slatted poplar crates with cut-out handles, corner posts, steel staples
// and a recessed floor. A shallow paper-lined tray holds the pastries.
export function crate(low){
  const b=new Part(low?'Plateau':'Cagette')
  const rand=rng(low?240:1117)
  const pine=rgb(0xdba46a),steel=rgb(0x646059),edge=rgb(0xb8834c)
  const slat=()=>tone(pine,.78+rand()*.28)
  const top=low?.073:.156
  b.box(0,0,.013,.545,.788,.026,edge)
  for(const s of [-1,1]){
    for(const k of [-1,1]){
      b.box(s*.256,k*.378,top*.5+.0055,.029,.035,top+.011,edge)
    }
    const rows=low?1:3
    for(let i=0;i<rows;i++){
      const h=low?.070:.046,z=low?.036:.024+i*.054
      b.box(s*.279,0,z,.016,.79,h,slat())
      if(i===2){
        // The finger opening is continuous through both end boards.
        const cut=[[-.286,-.023],[-.081,-.023],[-.074,-.005],[-.062,.003],
          [.062,.003],[.074,-.005],[.081,-.023],[.286,-.023],[.286,.023],[-.286,.023]]
        const color=slat()
        b.loft([.0075,-.0075].map(d=>cut.map(([x,h])=>
          b.point(x,s*.403+d,z+h,tone(color,1+h*4)))),false)
      }else b.box(0,s*.403,z,.572,.015,h,slat())
      for(const k of [-1,1]){
        b.box(k*.256,s*.411,z,.011,.002,.003,steel)
      }
    }
    if(!low){
      b.box(0,s*.411,.019,.473,.0015,.002,rgb(0xb27b43))
      b.box(0,s*.411,.074,.281,.0013,.002,rgb(0xb07944))
    }
  }
  // The trade bed is under the fruit. Leave the top slat opening clear.
  if(!low)b.box(0,0,.055,.532,.766,.061,rgb(0x705038))
  else{
    b.box(0,0,.028,.534,.752,.004,rgb(0xeddcaf))
    for(const s of [-1,1])for(const x of [.217,.231]){
      b.box(s*x,0,.0305,.008,.725,.001,rgb(0xbc694e))
    }
  }
  return b
}

export function hamper(){
  const p=new Part('Vannerie')
  const base=rgb(0x87602f),rush=rgb(0xc89351)
  const rand=rng(8817)
  const rx=.210,ry=.268
  const rim=.255,rows=9
  // A low floor and staves below the tightly woven split-willow sides.
  p.loft([.003,.022].map(z=>p.ring(32,a=>[rx*cos(a),ry*sin(a),z,tone(base,.64)])))
  for(let i=0;i<16;i++){
    const a=tau*i/16,c=cos(a),s=sin(a)
    p.loft([.005,rim].map(h=>p.ring(4,b=>[(rx+h*.16)*c+.007*cos(b),
      (ry+h*.16)*s+.007*sin(b),h,tone(rush,.66+.15*cos(b))])))
  }
  // Each course passes on alternate sides of the staves. The material
  // gets darker inside the weave and under the overhanging lip.
  for(let k=0;k<rows;k++){
    const bands=[],h=.016+k*.0271
    for(let j=0;j<32;j++){
      const a=tau*j/32,side=cos(a*8+k*Math.PI),offset=.009*side
      const color=tone(rush,.68+.28*rand()+.17*side)
      const points=[[0,-.013,.55],[.006,.002,1.08],[0,.013,1.1],[-.006,0,.62]]
      bands.push(points.reverse().map(([r,v,m])=>{
        const z=h+v,d=z*.16+r+offset
        return p.point((rx+d)*cos(a),(ry+d)*sin(a),z,tone(color,m))
      }))
    }
    p.loft(bands,true,true)
  }
  // The two twisted rods protect the upper edge.
  for(let i=0;i<2;i++){
    const braid=[]
    for(let j=0;j<64;j++){
      const a=tau*j/64,t=16*a+i*Math.PI
      const h=rim+.005*sin(t),w=.04+.006*cos(t)
      braid.push(p.ring(5,b=>[(rx+w+.009*cos(b))*cos(a),(ry+w+.009*cos(b))*sin(a),
        h-.009*sin(b),tone(i?rush:rgb(0xe4b267),.89-.17*sin(b))]))
    }
    p.loft(braid,true,true)
  }
  return p
}

export function punnet(){
  const p=new Part('Barquette')
  const inside=rgb(0x356450),outside=rgb(0x619c82)
  const rings=[[.096,.092,0,inside],[.12,.112,.069,outside],[.112,.104,.069,rgb(0xb7d2ab)],
    [.09,.086,.016,inside]].map(([x,y,z,c])=>[[-x,-y],[x,-y],[x,y],[-x,y]].map(([u,v])=>p.point(u,v,z,c)))
  p.loft(rings,false)
  return p
}

// A stack of flat kraft sacks with folded sides and a rolled top seam.
export function paper(){
  const p=new Part('Sachet')
  const base=rgb(0xc08a4d)
  const profile=[[0,.112,.062],[.17,.102,.056],[.246,.112,.016],[.269,.107,.006]]
  p.loft(profile.map(([z,w,d],i)=>[
    [-w,-d], [w,-d], [w*.84,0], [w,d], [-w,d],[-w*.84,0]
  ].map(([x,y],n)=>p.point(x,y,z+.003*(i>0?cos(i+n):0),tone(base,(.82+i*.14)*(y===0?.6:1))))),false)
  p.box(.002,-.006,.261,.219,.016,.018,tone(base,1.18),.012)
  for(const s of [-1,1])p.box(0,s*.063,.024,.219,.002,.006,rgb(0x46673f))
  return p
}

// The skirt is a settled Blender cloth simulation. Store the weave as a
// linear mask shared between the eight stalls. Add a thin returned lining
// so the hem and the reverse read correctly when walking behind a table.
export function skirt({nx,ny,pos}){
  const p=new Part('Toile'),w=nx+1,k=w*(ny+1)
  for(let n=0;n<2;n++)for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const a=3*(j*w+i)
    const y=j===0?-.518:Math.min(j===1?-.518:-.501,-.52+(pos[a+1]+.52)*.64)
    p.point(pos[a],y+n*.003,j===0?.847:pos[a+2],[1,1,1])
  }
  const paint=[]
  function face(ids,value){
    p.face(ids,true)
    for(const id of ids){
      const f=1-.26*Math.max(0,1-Math.floor((id%k)/w)*.63)
      paint.push(value*f,value*f,value*f,1)
    }
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const a=j*w+i,b=a+1,c=b+w,d=a+w
    const tint=(i%2+j%2)*.49+.01
    face([d,c,b,a],tint)
    face([a+k,b+k,c+k,d+k],tint)
    if(i===0)face([d+k,d,a,a+k],.5)
    if(i===nx-1)face([b+k,b,c,c+k],.5)
    if(j===0)face([a+k,a,b,b+k],.24)
    if(j===ny-1)face([c+k,c,d,d+k],.19)
  }
  p.color=paint
  p.domain='CORNER'
  return p
}
