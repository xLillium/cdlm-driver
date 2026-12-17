import {Part,rgb,tone} from './forms.js'
import {loaf} from './bread.js'
import {fruit} from './produce.js'

const {cos,sin,PI}=Math

// Place produce in the carrier in its own frame. Keep the rig origin at
// the apex of the handles, with space for the curled fingers in between.
function pack(p,part,x,y,z,yaw,lean,height){
  const first=p.pos.length/3
  for(let i=0;i<part.pos.length;i+=3){
    const u=part.pos[i],v=part.pos[i+1],h=part.pos[i+2]*height
    p.point(x+u*cos(yaw)-v*sin(yaw),y+u*sin(yaw)+v*cos(yaw)+lean*h,z+h,
      part.color.slice(4*i/3,4*i/3+3))
  }
  for(const id of part.ids)p.ids.push(first+id)
  p.sizes.push(...part.sizes)
  p.smooth.push(...part.smooth)
}

function ears(p,s){
  const wheat=rgb(0xffdf8f),green=rgb(0x28543e)
  const disc=(r,x,w,c)=>p.loft([x-w,x+w].map(t=>p.ring(26,a=>
    [t,r*cos(a),-.258+r*sin(a),c])))
  disc(.066,s*.089,.002,wheat)
  disc(.062,s*.091,.001,green)
  disc(.057,s*.092,.00076,wheat)
  disc(.055,s*.093,.0008,green)
  for(const k of [-1,0,1]){
    const x=s*.094,a=.58*k,b=-.294
    const base=k===0?0:-.005
    const axis=(u,v)=>[u*cos(a)+v*sin(a),b+base+v*cos(a)-u*sin(a)]
    function grain(offset,length,d,w){
      p.loft([0,.52,1].map(m=>p.ring(4,t=>{
        const r=w*(m===.52?1:.18)
        const [y,z]=axis(d*(.00085+m*.010)+r*sin(t),offset+m*length)
        return [x+r*.62*cos(t),y,z,wheat]
      })))
    }
    grain(0,.067,0,.0018)
    for(let i=0;i<4;i++)for(const d of [-1,1])grain(.023+.009*i,.014,d,.0041)
    grain(.06,.018,0,.0036)
  }
}

export function shopping(){
  const p=new Part('Cabas')
  const kraft=rgb(0xc38d56),rim=rgb(0xd4a671),paper=rgb(0xa87242)
  // Accordion folds at the ends. The double return at the mouth keeps
  // the darker inner face visible from above.
  const body=[[-.4,.079,.139,.002,.63],[-.385,.088,.148,.004,.84],
    [-.3,.088,.148,.011,.99],[-.153,.085,.149,.026,1],
    [-.132,.086,.15,.026,1.14],[-.132,.083,.147,.026,1.05],
    [-.154,.082,.146,.026,.64],[-.334,.08,.14,.006,.42]]
  p.loft(body.map(([z,w,d,g,k])=>[[-w,-d],[0,-d+g],[w,-d],[w,d],[0,d-g],[-w,d]]
    .map(([x,y])=>p.point(x,y,z,tone(kraft,(x===0?.57:1)*k)))),false)
  for(const s of [-1,1]){
    const handle=[]
    for(let i=0;i<=16;i++){
      const t=i/16*PI
      handle.push(p.ring(6,a=>[s*(.083-.077*sin(t))-.021*sin(t)+.0045*cos(a),
        -.059*cos(t)+.0045*cos(t)*sin(a),-.15+.157*sin(t)-.0045*sin(t)*sin(a),
        tone(paper,1+.32*sin(a+t*16))]))
    }
    p.loft(handle)
    for(const k of [-1,1])p.box(.087*s,k*.059,-.157,.005,.033,.039,rim)
    p.box(.089*s,0,-.357,.002,.292,.009,rgb(0x2a553c))
    p.box(.089*s,0,-.37,.002,.291,.003,rim)
    ears(p,s)
  }
  // The reinforced handle sits 21 mm inboard of the bag centre.
  p.loft([-.033,.033].map(y=>p.ring(8,a=>[-.021+.012*cos(a),y,.004-.008*sin(a),tone(paper,.8)])))
  // Both baguettes lean away from the hand, with their scores outside.
  const bread=loaf(true)
  pack(p,bread,.039,-.069,-.332,1.02,-.122,.748)
  pack(p,bread,-.043,-.063,-.332,-1.16,-.16,.671)
  p.box(0,.058,-.239,.158,.146,.165,tone(paper,.59))
  pack(p,fruit('Golden'),-.036,.018,-.159,.96,0,1)
  pack(p,fruit('Gala'),.035,.076,-.159,1.71,0,1)
  // The cut leaves of a leek fan out at the other end of the bag.
  for(let i=0;i<7;i++){
    const a=2.4*i,r=.042+.014*cos(i*4),length=.209+.068*sin(i*7)
    p.loft([0,.3,.62,1].map(t=>p.ring(5,b=>{
      const w=.009*(1+.48*t),u=.019*t*t
      const x=-.044+r*cos(a)*(.12+.88*t*t)+w*cos(b),y=.092+.027*t+r*sin(a)*(.12+.88*t*t)+.005*sin(b)
      return [x,y,-.217+t*length-u,tone(rgb(i%2?0x62994a:0x36642e),1.6-.81*t+.14*cos(b))]
    })))
  }
  return p
}

// Gilt-stamped binding with a stylised silhouette of the château.
// The hinge, spine and page block all turn with the existing palm.
export function novel(){
  const p=new Part('Livre')
  const cloth=rgb(0x793329),gold=rgb(0xdeae61)
  for(let i=0;i<6;i++)p.box((i-2.5)*.006,0,-.067,.006,.242+.001*cos(i*4),.178,
    tone(rgb(0xf6e6c6),.83+i%2*.16))
  for(const s of [-1,1]){
    p.box(s*.02,.004,-.067,.005,.244,.187,cloth)
    const x=s*.0228
    for(const k of [-1,1]){
      p.box(x,k*.11,-.067,.001,.0018,.164,gold)
      p.box(x,0,-.067+k*.082,.001,.221,.0018,gold)
      p.box(x,.044*k,-.079,.001,.024,.044,gold)
      p.loft([[-.057,.017],[-.023,.001]].map(([z,r])=>
        p.ring(6,a=>[x+.0016*cos(a),k*.044+r*sin(a),z,gold])))
      p.box(x,0,-.117+k*.004,.001,k<0?.11:.14,.002,gold)
    }
    p.box(x,0,-.085,.001,.074,.032,gold)
    p.box(x,0,-.126,.001,.052,.002,gold)
    for(const k of [-1,1])for(const a of [-1,1]){
      p.box(x,a*.097,-.067+k*.069,.001,.016,.002,gold)
      p.box(x,a*.097,-.067+k*.069,.001,.002,.016,gold)
    }
    for(let i=-2;i<=2;i++)p.box(x,i*.014,-.068,.001,.008,.01,gold)
    for(let k=-3;k<=3;k++)p.box(x+s*.0006,k*.014,-.086,.001,.005,.014,cloth)
  }
  p.loft([-.16,.026].map(z=>p.ring(14,a=>[.022*cos(a),-.12+.012*sin(a),z,cloth])))
  for(const z of [-.144,-.132,-.004,.008])p.loft([z,z+.004].map(t=>p.ring(14,a=>
    [.0228*cos(a),-.12+.0128*sin(a),t,gold])))
  p.box(.003,.073,-.155,.001,.012,.042,rgb(0x9e2520),.19)
  return p
}
