import {Grid,lineSegment,project,random,smooth} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

const {min,max,ceil,floor,hypot}=Math

// Nose and tail of each disconnected sidewalk pour at the approaches
// to the two junctions. The diagonal excludes the adjoining footway.
const splitters=[
  [2.64,306.78,4.32,302.18],[9.5,307.28,4.38,310.02],
  [20.5,279.48,21.1,287.88],[23.64,293.52,61.38,271.98],
  [-247.16,392.22,-234.36,384.8],[-212.12,396.26,-216,388.14],[-192.02,367,-209,372]
]
export function splitterAt(x,z){
  if(z<271||z>397||x< -248||x>62)return
  if(z>302&&z<307&&x>2&&x<5.4)return splitters[0]
  if(z>307&&z<311&&x>4&&x<10)return splitters[1]
  if(z>279&&z<288&&x>19.6&&x<23)return splitters[2]
  if(z>271.5&&z<295&&x>23.4&&z>302-.56*x)return splitters[3]
  if(z>382&&z<393&&x< -233)return splitters[4]
  if(z>388&&x> -219&&x< -212)return splitters[5]
  if(z>366&&z<375&&x> -211&&x< -191)return splitters[6]
}

export function boundaryEdges({index,g},visit){
  const rim=new Set()
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=index[i+k],b=index[i+(k+1)%3]
    const id=Math.min(a,b)*g.v+Math.max(a,b)
    if(!rim.delete(id))rim.add(id)
  }
  for(const id of rim)visit(Math.floor(id/g.v),id%g.v)
}

// Flush paving is densely subdivided at the change of UV frame. Join
// collinear boundary segments before inserting them in the street grid.
// Keep corners, branches, changes of grade and the original TIN intact.
export function boundaryRuns(part,visit){
  const {pos:p}=part,links=new Map()
  function link(a,b){
    if(!links.has(a))links.set(a,new Set())
    links.get(a).add(b)
  }
  boundaryEdges(part,(a,b)=>{link(a,b);link(b,a)})
  const junctions=new Set()
  for(const [a,neighbours] of links)if(neighbours.size!==2)junctions.add(a)
  function unlink(a,b){links.get(a).delete(b);links.get(b).delete(a)}
  function extend(a,b){
    const x=p[3*a],z=p[3*a+2],dx=p[3*b]-x,dz=p[3*b+2]-z
    const len=hypot(dx,dz)
    if(len<.005)return b
    const slope=(p[3*b+1]-p[3*a+1])/len
    let last=len
    while(!junctions.has(b)&&links.get(b).size===1){
      const c=links.get(b).values().next().value
      const u=p[3*c]-x,v=p[3*c+2]-z,d=(u*dx+v*dz)/len
      if(d<=last||d>4||Math.abs(u*dz-v*dx)>.004*len||Math.abs(p[3*c+1]-p[3*a+1]-slope*d)>.025)break
      unlink(b,c)
      b=c;last=d
    }
    return b
  }
  for(const [a,list] of links)for(const b of list){
    unlink(a,b)
    const end=extend(a,b)
    visit(extend(end,a),end)
  }
}

// The half-metre D952 verge is a path triangle. At the lake asphalt
// meets ground directly. Classify both sides of actual open edges so
// neither an interior chord nor a raised kerb can collect verge dust.
function margins(net,seats){
  const {contact}=net,hit={},edges=[]
  for(const part of contact.tiles){
    const {g,pos,code}=part
    const walk=g.m==='sidewalk'&&(!g.finish||g.finish==='sidewalk')
    const paved=!walk&&(code===4||code===5)
    if(!walk&&!paved&&(g.finish||![2,3,6].includes(code)))continue
    boundaryEdges(part,(a,b)=>{
      a*=3;b*=3
      const x=pos[a],z=pos[a+2],y=pos[a+1]
      const dx=pos[b]-x,dz=pos[b+2]-z,len=hypot(dx,dz)
      if(len<.02)return
      const u=dx/len,v=dz/len,h=(pos[b+1]+y)*.5
      const side=s=>contact.lookup(x+dx*.5-v*s,z+dz*.5+u*s,h,hit)?.code
      const left=side(.042),right=side(-.042)
      const other=left===code?right:right===code?left:0
      if(other!==1&&!(code===2&&(other===3||other===6)))return
      const list=paved?seats:edges
      list.push({x,z,y,u,v,len,grade:(pos[b+1]-y)/len,road:code===2,walk:walk||paved,soil:other===1,sign:left===code?-1:1})
    })
  }
  return edges
}

// Use the ground mesh's two obsolete thatch UVs as continuous yard and
// rail weights. No new fragment sampler. The roots query the same metric
// segments, including the back gardens beyond the first pavement strip.
export function lawnSurvey(net,edges,bake=true){
  const town=new Grid(12),rail=new Grid(16)
  const add=(a,b)=>town.segment(lineSegment(...a,...b),12)
  for(const {walk,x,z,u,v,len} of edges)if(walk)add([x,z],[x+u*len,z+v*len])
  const plot=ring=>{
    for(let i=1;i<ring.length;i++)add(ring[i-1],ring[i])
    if(ring.length)add(ring.at(-1),ring[0])
  }
  for(const b of net.map.buildings)if(b.h>2.65)plot(b.pts)
  for(const q of net.map.quarters??[])if(['residence','motte'].includes(q.asset))
    for(const s of q.solids)if(s.top-s.base>3)plot(s.ring)
  for(const axis of net.map.railway.axes)for(let i=1;i<axis.length;i++){
    const [x,z]=axis[i-1],[a,b]=axis[i]
    rail.segment(lineSegment(x,z,a,b),18)
  }
  // Adjacent soil probes frequently sit inside the same pavement buffer.
  // Reuse only a proven full weight. Outside the inner radius the exact
  // nearest distance still comes from the complete survey.
  let lastTown,lastRail
  function near(grid,x,z,inner,outer){
    const last=grid===town?lastTown:lastRail
    if(last){
      const t=project(last,x,z)
      if((last.x+t*last.dx-x)**2+(last.z+t*last.dz-z)**2<=inner*inner)return 1
    }
    let best=outer*outer
    const segments=grid.at(x,z)
    for(let i=0;i<segments.length;i++){
      const s=segments[i]
      const t=project(s,x,z)
      best=min(best,(s.x+t*s.dx-x)**2+(s.z+t*s.dz-z)**2)
      if(best<=inner*inner){
        if(grid===town)lastTown=s
        else lastRail=s
        return 1
      }
    }
    return 1-smooth(inner,outer,Math.sqrt(best))
  }
  const lawn=(x,z,y,bank)=>{
    const fall=y-RIVER_LEVEL-x*RIVER_SLOPE
    if(fall<=4.4||bank>=1)return 0
    if(bank===undefined)bank=near(rail,x,z,12,18)
    return smooth(4.4,8,fall)*(1-bank)*near(town,x,z,6,12)
  }
  // Every relevant segment is already padded by its full outer radius.
  lawn.town=town
  if(bake)for(const {g,pos:p,uv:q} of net.contact.tiles)if(g.m==='ground'){
    for(let i=0;i<g.v;i++){
      const x=p[3*i],z=p[3*i+2],bank=near(rail,x,z,12,18)
      q[i*2]=lawn(x,z,p[3*i+1],bank)
      q[i*2+1]=bank
    }
  }
  return lawn
}

// Short oblique washouts push limestone onto asphalt and, on the other
// side of a gravel path, soil into gravel. Retain the surveyed lip beneath
// them so a bite never moves grass roots into the traffic lane.
export function shoulderWear(edges){
  const worn=[]
  for(const {road,soil,walk,x,z,u,v,len,grade,y,sign} of edges){
    if(walk||!(road||soil)||len<.34)continue
    const rand=random(Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663))
    const spacing=road&&soil?5.8:3.1
    for(let s=.07+rand()*spacing;s<len-.27;s+=spacing*(.72+rand())){
      const span=min(len-s,.24+rand()**2*.91),bite=.094+rand()*.157
      const dx=u*span+v*sign*bite,dz=v*span-u*sign*bite,length=hypot(dx,dz)
      worn.push({road,x:x+u*s,z:z+v*s,y:y+s*grade,u:dx/length,v:dz/length,
        len:length,grade:grade*span/length})
    }
  }
  return worn
}

// CSR lists are shared by the asphalt, loose mineral and grass passes.
// Pad by the entire blend width. The vertical test separates stacked ways.
function marginField(net,edges){
  const [west,north,east,south]=net.extent,size=5,pad=1.36
  const nx=ceil((east-west)/size),nz=ceil((south-north)/size)
  const starts=new Uint32Array(nx*nz+1)
  let data
  for(let pass=0;pass<2;pass++){
    for(const {x,z,y,u,v,len,grade,road,walk} of edges){
      const a=max(0,floor((x-west+min(0,u*len)-pad)/size))
      const b=min(nx-1,floor((x-west+max(0,u*len)+pad)/size))
      const c=max(0,floor((z-north+min(0,v*len)-pad)/size))
      const d=min(nz-1,floor((z-north+max(0,v*len)+pad)/size))
      for(let j=c;j<=d;j++)for(let k=j*nx+a;k<=j*nx+b;k++){
        if(pass){
          const i=--starts[k]*8
          data[i]=x;data[i+1]=z;data[i+2]=u;data[i+3]=v
          data[i+4]=len;data[i+5]=y;data[i+6]=grade;data[i+7]=walk?2:road?1:0
        }else starts[k]++
      }
    }
    if(!pass){
      for(let i=1;i<starts.length;i++)starts[i]+=starts[i-1]
      data=new Float32Array(max(1,starts.at(-1))*8)
    }
  }
  return {starts,data,nx,nz,west,north,size,pad}
}

// No Three objects cross this boundary. UVs are baked into the original
// land archive before it is handed back to the main thread.
export function vergeSurvey(net){
  const seats=[],edges=margins(net,seats)
  const lawn=lawnSurvey(net,edges)
  // The square suppresses the loose gravel transition. Keep the true
  // grass-side path lip in the soil-only channel as well: its humus
  // blend reaches half strength at 26 cm. Never extend the lawn survey
  // itself, or spread the washout chords across the turf.
  for(const e of edges)if(e.soil&&!e.walk&&!e.road&&
    lawn(e.x+e.u*e.len*.5,e.z+e.v*e.len*.5,e.y+e.grade*e.len*.5)>.08)
    seats.push({...e,walk:true})
  return {edges,field:marginField(net,edges.concat(shoulderWear(edges),seats))}
}
