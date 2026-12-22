import {RIVER_SLOPE} from './river-plane.js'
import {Grid, bearing, clamp, dist, lineSegment, mix, project, track} from './math.js'
import {indexControls} from './priority.js'

const bridgeCurb=deck=>Math.abs(deck.off)>3.005
const bridgeSurface=deck=>deck.y+(bridgeCurb(deck)?.141:0)

// All navigation, collision queries, vehicle spawns and traffic use the same ways.
// Three.js axes are (Lambert easting, NGF elevation, negative Lambert northing).
export class RoadNetwork {
  constructor(map,ground){
    this.map=map
    this.elevationHit={y:0,code:0}
    this.near={list:null,size:0,x:0,z:0,height:null,count:0,picks:[],distances:[]}
    this.deckHit={}
    this.heightHit={}
    this.nodes=new Map()
    this.roads=new Grid(12)
    this.walls=new Grid(12)
    this.floors=new Grid(8)
    this.ceilings=new Grid(12)
    const covers=(map.quarters??[]).flatMap(q=>q.ceilings??[])
    for(const obj of [...(map.railway?.underpasses??[]),...covers]){
      const xs=obj.ring.map(v=>v[0]),zs=obj.ring.map(v=>v[1])
      this.ceilings.rect(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),obj,7)
    }
    this.trees=map.trees.trunks??new Grid(20)
    this.links=[]
    this.byId=new Map()
    this.turns=new Map()
    const [west,north,east,south]=this.extent=map.extent??[-1500,-1500,1500,1500]
    this.width=(east-west)/2;this.depth=(south-north)/2
    this.ox=west+.5;this.oz=north+.5
    const count=this.width*this.depth
    if(ground.byteLength!==count*4)throw Error('Mismatched terrain and map. Reload after the build completes.')
    this.ground=new Int16Array(ground,0,count)
    this.water=new Uint8Array(ground,count*2,count)
    this.surface=new Uint8Array(ground,count*3,count)
    for (const [from,via,to,rule] of map.rules){
      let r=this.turns.get(via)
      if(!r)this.turns.set(via,r=[])
      r.push({from,to,only:rule.startsWith('only_')})
    }
    for (const w of map.ways){
      this.byId.set(w.id,w)
      w.route=track(w.p.map(([x,z,y])=>({x,z,y,way:w})))
      if(!w.route)continue
      let k=1
      for (let i=0;i<w.ns.length;i++){
        const key=w.ns[i],p=w.p[w.idx[i]]
        const centre=map.forks?.[key]??p
        if(!this.nodes.has(key))this.nodes.set(key,{id:key,x:centre[0],z:centre[1],y:p[2],out:[],incoming:[]})
      }
      w.forward=[];w.reverse=[]
      for(let j=1;j<w.ns.length;j++){
        const a=this.nodes.get(w.ns[j-1]),b=this.nodes.get(w.ns[j])
        const from=w.route.pts[w.idx[j-1]]?.s??0, to=w.route.pts[w.idx[j]]?.s??w.route.length
        if(to-from<.005)continue
        const link=(start,end,direction)=>{
          const e={start,end,direction,way:w,len:to-from,from:direction===1?from:to,to:direction===1?to:from,id:this.links.length}
          e.yaw=bearing(end.x-start.x,end.z-start.z)
          this.links.push(e)
          if(!w.private){start.out.push(e);end.incoming.push(e)}
          return e
        }
        w.forward[j]=link(a,b,1)
        if(!w.one)w.reverse[j]=link(b,a,-1)
      }
      for(const seg of w.route.edges){
        while(k+1<w.ns.length && seg.i>=w.idx[k])k++
        seg.way=w;seg.k=k
        // The survey is immutable. Keep the verge queries on the uniform
        // segment layout instead of walking heterogeneous OSM tags per tuft.
        seg.halfWidth=w.width*.5
        seg.square=w.name?.startsWith('Place ')===true
        seg.walk=this.hasWalk(w,seg.x,seg.z)
        this.roads.segment(seg,13)
        if(w.deck){
          const radius=w.width*.5+w.deck.walk
          const y=w.route.pts[seg.i].y
          const feature={id:'parapet',base:y-.2,top:y+1.05,way:w.id}
          for(const sign of [-1,1]){
            const x=seg.x-sign*seg.dz*radius/seg.len,z=seg.z+sign*seg.dx*radius/seg.len
            this.walls.segment(lineSegment(x,z,x+seg.dx,z+seg.dz,feature),3.8)
          }
        }
      }
    }
    const quarters=map.quarters??[]
    const replaced=new Set(quarters.flatMap(q=>q.buildings).map(n=>`batiment.${n}`))
    for (const b of map.buildings) {
      if(replaced.has(b.id))continue
      if(map.grounds&&b.id==='batiment.327502')continue
      for(const p of b.walls??[b.pts])for(let i=1;i<p.length;i++){
        const s=lineSegment(p[i-1][0],p[i-1][1],p[i][0],p[i][1],b)
        if(s.len>.02)this.walls.segment(s,3.8)
      }
    }
    // Measured projecting drawbridge and stair footprint outside the main walls.
    const stair=[[36.8,29.95],[39.25,30.97],[39.29,36.46],[37.42,41.2],[32.95,39.45],[32.31,40.86],
      [29.31,39.61],[29.68,38.47],[26.46,37.12],[28.28,32.47],[31.25,33.7],[31.73,32.88],[36.11,34.86]]
    if(!map.grounds)for(let i=0;i<stair.length;i++){
      const a=stair[i],b=stair[(i+1)%stair.length]
      this.walls.segment(lineSegment(a[0],-a[1],b[0],-b[1],{id:'drawbridge'}),3.8)
    }
    for(const obj of [...(map.grounds?.solids??[]),...(map.terraces?.solids??[]),...quarters.flatMap(q=>q.solids)]){
      const {ring}=obj
      obj.id=obj.name
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length]
        this.walls.segment(lineSegment(...a,...b,obj),3.8)
      }
    }
    for(const [x,z,u,v,radius,base,top,type] of map.enclosures?.segments??[]){
      const segment=lineSegment(x,z,u,v,{id:['Mur','Clôture','Haie'][type],base,top,radius})
      this.walls.segment(segment,3.8+radius)
    }
    for(const obj of [...(map.grounds?.floors??[]),...quarters.flatMap(q=>q.floors)]){
      const xx=obj.ring.map(v=>v[0]),zz=obj.ring.map(v=>v[1])
      this.floors.rect(Math.min(...xx),Math.min(...zz),Math.max(...xx),Math.max(...zz),obj)
    }
    if(!map.trees.trunks)for(const [x,z,y,h,r] of map.trees){
      const size=clamp(r*.059,.10,.46)
      this.trees.rect(x,z,x,z,{x,z,y,h,r:size},3.7)
    }
    const {bridge}=map
    this.deck=lineSegment(...bridge.start,...bridge.end,bridge)
    for(const side of [-1,1]){
      const {x,z,dx,dz,len}=this.deck
      const u=x-dz*side*3.93/len,v=z+dx*side*3.93/len
      const wall=lineSegment(u-dx*10/len,v-dz*10/len,u+dx*1.03,v+dz*1.03,{id:'bridge',base:45.14,top:47.99})
      this.walls.segment(wall,4)
      // Circular stone collars on the four pairs of suspension pylons.
      // The broadest course is at upper-body height above the walkway.
      for(const mid of [44.893,134.958,224.978,315.068]){
        const tube={id:'pylon',base:45.68,top:58}
        let a
        for(let i=-5;i<=5;i++){
          const arc=i*.092
          const s=mid+1.7774*Math.sin(arc),o=side*(5.55-1.7774*Math.cos(arc))
          const b=[x+(dx*s-dz*o)/len,z+(dz*s+dx*o)/len]
          if(a)this.walls.segment(lineSegment(...a,...b,tube),3.7)
          a=b
        }
      }
    }
    this.junctions=Array.from(this.nodes.values()).filter(n=>n.out.length||n.incoming.length)
    indexControls(this)
    const b=this.deck
    const ring=[[-1,-4.55],[b.len+1,-4.55],[b.len+1,4.55],[-1,4.55]].map(([s,d])=>
      [b.x+(b.dx*s-b.dz*d)/b.len,b.z+(b.dz*s+b.dx*d)/b.len])
    this.ceilings.rect(b.x,b.z,b.x+b.dx,b.z+b.dz,{ring,ceiling:45.05},8)
  }
  deckAt(x,z,height=null,out=null) {
    if(height!=null&&height<43.7)return null
    const b=this.deck,t=((x-b.x)*b.dx+(z-b.z)*b.dz)*b.inv
    const off=((z-b.z)*b.dx-(x-b.x)*b.dz)/b.len
    if(t<-.04/b.len||t>1+.04/b.len||Math.abs(off)>4.4)return null
    out??={}
    out.y=46.2101+2.6722*t-2.6387*t*t
    out.t=clamp(t,0,1);out.off=off
    return out
  }
  groundAt(x,z) {
    const w=this.width,a=clamp((x-this.ox)*.5,0,w-1.001),b=clamp((z-this.oz)*.5,0,this.depth-1.001)
    const i=a|0,j=b|0,d=i+w*j,tx=a-i,tz=b-j,h=this.ground
    return mix(mix(h[d],h[d+1],tx),mix(h[d+w],h[d+w+1],tx),tz)*.01
  }
  floorAt(x,z,h){
    const floors=this.floors.at(x,z)
    for(let k=0;k<floors.length;k++){
      const obj=floors[k]
      const p=obj.ring
      let inside=false
      for(let i=0,j=p.length-1;i<p.length;j=i++){
        const a=p[i],b=p[j]
        if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside
      }
      if(inside){
        const [u,v,w]=obj.plane
        h=Math.max(h,u*x+v*z+w)
      }
    }
    return h
  }
  // Return the underside of an overhead structure only for a camera whose
  // target is on the lower level. Feather a little before the portal.
  headroom(x,z,h){
    let limit=Infinity
    for(const obj of this.ceilings.at(x,z)){
      if(h>=obj.ceiling)continue
      const p=obj.ring
      let out=0
      for(let j=0;j<4;j++){
        const [u,v]=p[j],a=p[(j+1)%4][0]-u,b=p[(j+1)%4][1]-v
        out=Math.max(out,((x-u)*b-(z-v)*a)/Math.hypot(a,b))
      }
      if(out<7)limit=Math.min(limit,obj.ceiling-.34+out*out*.10)
    }
    return limit
  }
  index(x,z) {return clamp(Math.round((x-this.ox)*.5),0,this.width-1)+this.width*clamp(Math.round((z-this.oz)*.5),0,this.depth-1)}
  // A car and its wheels ask about the same few metres of road, step after
  // step. Keep the segments of one cell that can still win close to a point,
  // by centre distance or by verge. Queries outside search the whole cell.
  focus(x,z,height=null){
    const near=this.near,segments=this.roads.at(x,z)
    if(segments===near.list&&segments.length===near.size&&(x-near.x)**2+(z-near.z)**2<=DRIFT*DRIFT&&
      (height==null?near.height===null:Math.abs(height-near.height)<=LEVEL*.4))return
    const {picks,distances}=near
    let centre=Infinity,verge=Infinity
    for(let i=0;i<segments.length;i++){
      const s=segments[i],f=project(s,x,z)
      const d=distances[i]=Math.sqrt((s.x+s.dx*f-x)**2+(s.z+s.dz*f-z)**2)
      // Only a level no nearby query can reject may rule out other roads.
      if(height!=null&&!(Math.abs(height-s.feature.y)<=2.34-LEVEL))continue
      const far=d+REACH
      centre=Math.min(centre,far)
      verge=Math.min(verge,Math.max(0,far-s.halfWidth)+.001*far*far)
    }
    let count=0
    for(let i=0;i<segments.length;i++){
      const s=segments[i],least=Math.max(0,distances[i]-REACH)
      if(least<=centre+1e-6||Math.max(0,least-s.halfWidth)+.001*least*least<=verge+1e-6)picks[count++]=s
    }
    near.list=segments;near.size=segments.length;near.count=count
    near.x=x;near.z=z;near.height=height??null
  }
  // Scattering needs the winning segment and its verge, without heading,
  // elevation, longitudinal station or a full road record for each root.
  nearestSegment(x,z,options=null,height=null) {
    let segments=this.roads.at(x,z),count=segments.length
    const near=this.near
    if(segments===near.list&&count===near.size&&(options===null||options===EDGE)&&(x-near.x)**2+(z-near.z)**2<=REACH*REACH&&
      (height==null?near.height===null:Math.abs(height-near.height)<=LEVEL)){
      segments=near.picks;count=near.count
    }
    let e=null,best=Infinity
    for(let i=0;i<count;i++){
      const s=segments[i]
      const w=s.way
      if(options?.publicOnly && w.private)continue
      if(options?.main && w.kind==='service')continue
      const f=project(s,x,z)
      let d=(s.x+s.dx*f-x)**2+(s.z+s.dz*f-z)**2
      if(height!=null && d<450){
          const h=s.feature.y
        if(Math.abs(height-h)>2.35)continue
      }
        if(options?.byEdge)d=Math.max(0,Math.sqrt(d)-s.halfWidth)+.001*d
      if(d<best){best=d;e=s}
    }
    return e
  }
  nearest(x,z,options=null,height=null,out=null) {
    const e=this.nearestSegment(x,z,options,height)
    if(!e)return null
    const t=project(e,x,z)
    const w=e.way,px=e.x+e.dx*t,pz=e.z+e.dz*t
    const d=Math.hypot(x-px,z-pz)
    const a=w.route.pts[e.i],b=w.route.pts[e.i+1]
    out??={}
    out.x=px;out.z=pz;out.d=d;out.y=mix(a.y,b.y,t)
    out.s=e.start+t*e.len;out.way=w;out.k=e.k
    out.lateral=((z-pz)*e.dx-(x-px)*e.dz)/e.len
    out.yaw=bearing(e.dx,e.dz);out.edge=d-w.width/2
    return out
  }
  // Only the nested road escapes. Each wheel owns its own sample and road,
  // while all transient triangle and bridge queries can share two records.
  sample(x,z,height=null,out=null) {
    const deck=this.deckAt(x,z,height,this.deckHit)
    const n=this.nearest(x,z,EDGE,height,out?.road)
    out??={}
    out.road=n
    if(this.contact){
      if(deck){
        const curb=bridgeCurb(deck)
        out.y=bridgeSurface(deck);out.curb=curb;out.asphalt=!curb
        out.wet=false;out.gravel=false;out.bridge=true
        if('cobbles' in out)delete out.cobbles
        return out
      }
      const hit=this.contact.lookup(x,z,height,this.elevationHit)
      if(hit){
        const idx=this.index(x,z)
        const {code}=hit,curb=code===4
        const on=code===2||code===5||code===8
        const bridge=!!n?.way.deck&&n.edge<n.way.deck.walk+.3
        // The Loire envelope includes low-water sandbars. Resolve the
        // shoreline against the terrain triangles under the tyres or feet.
        const water=this.water[idx]
        // Preserve the contact threshold 15 mm above the visual waterline.
        const wet=water===1?hit.y<35.605+RIVER_SLOPE*x:water===4?hit.y<this.map.channelLevel:water>0
        out.y=this.floorAt(x,z,hit.y);out.curb=curb
        out.asphalt=on&&(n?.way.paved??true);out.wet=!on&&!bridge&&!curb&&wet
        out.gravel=code===3||code===6||!on&&this.surface[idx]===2
        out.bridge=bridge;out.cobbles=code===5
        return out
      }
    }
    const on=n && n.edge<=.025
    const over=n?.way.deck
    const curb=!!(n && n.edge>.025 && n.edge<(deck?1:over?.walk??1.55) && (deck||over||this.hasWalk(n.way,n.x,n.z)))
    let y=deck?deck.y:this.groundAt(x,z)
    if(over&&n.edge<over.walk+.2)y=n.y
    else if(!deck && n && n.edge<1.6){
      const f=clamp((n.edge+.6)/2.2,0,1)
      y=mix(n.y,y,f)
    }
    const idx=this.index(x,z)
    out.y=this.floorAt(x,z,y+(curb?(deck?.141:.108):0));out.curb=curb
    out.asphalt=on&&n.way.paved
    out.wet=!on&&!deck&&!curb&&this.water[idx]>0&&(this.water[idx]!==4||y<this.map.channelLevel)
    out.gravel=!on&&this.surface[idx]===2;out.bridge=!!(deck||over)
    if('cobbles' in out)delete out.cobbles
    return out
  }
  hasWalk(w,x,z){
    return w.kind!=='primary' && w.kind!=='service' && w.kind!=='track' && z<380 && z>-900 && x>-880 && x<1220
  }
  // Wheel tread, pedestrian feet and camera clearance only need a height.
  // A triangle already resolves the level under the bridge or railway.
  // Keep the full road fallback for holes and maps without a surface index.
  height(x,z,height=null) {
    if(this.contact){
      const deck=this.deckAt(x,z,height,this.deckHit)
      if(deck)return bridgeSurface(deck)
      const hit=this.contact.lookup(x,z,height,this.elevationHit)
      if(hit)return this.floorAt(x,z,hit.y)
    }
    return this.sample(x,z,height,this.heightHit).y
  }
  closestNode(x,z,filter=null) {
    let best=Infinity,ret=null
    for(const n of this.junctions){
      const d=(n.x-x)**2+(n.z-z)**2
      if(d<best&&(!filter||filter(n))){best=d;ret=n}
    }
    return ret
  }
  allowed(e,q) {
    if(q.end===e.start && e.end.out.length>1)return false
    const rules=this.turns.get(e.end.id)
    if(rules)for(const r of rules)if(e.way.id===r.from && (r.only ? q.way.id!==r.to:q.way.id===r.to))return false
    return true
  }
  // Edge states retain the incoming way so OSM no-turn and only-turn relations
  // are enforced even when multiple legal approaches share the same node.
  find(start,end,incoming=null,options={}) {
    if(!start||!end)return null
    if(start===end)return []
    // Directed link IDs are dense and immutable. Traffic and navigation
    // run synchronous searches on the same survey. Keep one scratch area
    // and return a new path so later searches cannot alter a live trip.
    const open=this.search??=new RouteSearch(this.links.length)
    const {costs,prev}=open
    open.reset()
    const consider=(q,p,base)=>{
      if(p&&!this.allowed(p,q))return
      if(options.avoid===q.way.id)return
      const w=q.way
      const penalty=w.kind==='service'?2.35:w.kind==='residential'?1.09:1
      const cost=base+q.len*penalty+(p&&p.way!==w&&p.way.name!==w.name?2:0)
      if(costs[q.id]<=cost)return
      costs[q.id]=cost
      prev[q.id]=p===incoming?-1:p.id
      open.push(q,cost+dist(q.end,end),cost)
    }
    for(const e of start.out)consider(e,incoming,0)
    while(open.size){
      const {item:e,cost}=open.pop()
      if(cost!==costs[e.id])continue
      if(e.end===end&&(!options.next||this.allowed(e,options.next))){
        const path=[]
        for(let i=e.id;i!==-1;i=prev[i])path.push(this.links[i])
        return path.reverse()
      }
      for(const q of e.end.out)consider(q,e,cost)
    }
    return null
  }
  path(linkList,offset=false) {
    const points=this.pathSamples(linkList,offset)
    return points?track(points,true):null
  }
  pathSamples(linkList,offset=false) {
    if(!linkList?.length)return null
    const points=[]
    for(const e of linkList){
      const n=Math.max(1,Math.ceil(e.len/1.8))
      const half=offset?laneOffset(e.way)*e.direction:0
      for(let j=0;j<=n;j++){
        const p=e.way.route.at(mix(e.from,e.to,j/n),half)
        if(j===0&&points.length && offset){
          const q=points.pop()
          p.x=(p.x+q.x)/2;p.z=(p.z+q.z)/2
        }
        points.push(p)
      }
    }
    // Keep the original neighbour for each smoothing pass. These are
    // newly interpolated points, never the source centreline vertices.
    if(offset)for(let k=0;k<2;k++){
      let x=points[0].x,z=points[0].z
      for(let i=1;i<points.length-1;i++){
        const p=points[i],b=points[i+1],px=p.x,pz=p.z
        p.x=(x+2*px+b.x)*.25;p.z=(z+2*pz+b.z)*.25
        x=px;z=pz
      }
    }
    return points
  }
  navigate(position,destination,lane=false){
    const end=destination.id!==undefined?destination:this.closestNode(destination.x,destination.z,n=>n.incoming.length)
    const near=this.nearest(position.x,position.z,{publicOnly:true},position.y)
    if(near && near.d<12){
      const choices=[]
      for(const e of [near.way.forward[near.k],near.way.reverse[near.k]]){
        if(!e)continue
        const rest=this.find(e.end,end,e)
        if(!rest)continue
        const first={...e,from:near.s,len:Math.abs(e.to-near.s)}
        const path=this.path([first,...rest],lane)
        if(!path)continue
        const turnCost=position.yaw!=null&&Math.cos(position.yaw-e.yaw)<-.35?26:0
        choices.push([path.length+turnCost,path])
      }
      if(choices.length)return choices.sort((a,b)=>a[0]-b[0])[0][1]
    }
    return this.path(this.find(this.closestNode(position.x,position.z,n=>n.out.length),end),lane)
  }
  // Route to the point selected on the map, including a partial first and last
  // segment. This matters for long ways, particularly the 360 m bridge deck.
  routeTo(position,target,lane=true){
    position=position.access??position
    target=target.access??target
    const a=this.nearest(position.x,position.z,{publicOnly:true},position.y)
    const b=target.way&&target.k?target:this.nearest(target.x,target.z,{publicOnly:true},target.y)
    if(!b)return null
    const starts=a?[a.way.forward[a.k],a.way.reverse[a.k]].filter(Boolean):[null]
    const ends=[b.way.forward[b.k],b.way.reverse[b.k]].filter(Boolean)
    let best=null,score=Infinity
    for(const first of starts)for(const last of ends){
      const start=first?.end??this.closestNode(position.x,position.z,n=>n.out.length)
      const destination=last.start
      const legs=[]
      if(first===last && (b.s-a.s)*first.direction>=0){
        legs.push({...first,from:a.s,to:b.s,len:Math.abs(b.s-a.s)})
      }else{
        if(start===destination&&first&&!this.allowed(first,last))continue
        const mid=this.find(start,destination,first,{next:last})
        if(!mid)continue
        // A short trip to the end of a two-way spur and straight back
        // can cost less than the initial heading penalty. Guide the
        // driver out directly, without a hairpin against the kerb.
        const next=mid[0]??last
        if(starts.length>1&&start.out.length===1&&next.way===first.way&&next.end===first.start)continue
        if(first)legs.push({...first,from:a.s,len:Math.abs(first.to-a.s)})
        legs.push(...mid,{...last,to:b.s,len:Math.abs(b.s-last.from)})
      }
      const cost=legs.reduce((s,e)=>s+e.len,0)+(first&&position.yaw!=null&&Math.cos(position.yaw-first.yaw)<-.35?36:0)
      if(cost>=score)continue
      const path=this.path(legs.filter(e=>e.len>.014),lane)
      if(path){best=path;score=cost}
    }
    return best
  }
  getStart() {
    const w=this.byId.get(171234697)
    return w.route.at(160,laneOffset(w))
  }
  get introDestination(){return this.closestNode(24,-56)}
  getIntro(lane=false){return this.navigate(this.getStart(),this.introDestination,lane)}
}
const EDGE={byEdge:true}
// Metres a query may stand from the focus, the focus may lag its car, and
// the levels may differ. Wheels sit within 1.7 m of the centre.
const REACH=2.8,DRIFT=.9,LEVEL=.5
export const laneOffset=w=>w.one||w.ring||w.width<4.2?0:Math.min(1.7,w.width*.236)
class RouteSearch {
  items=[]
  constructor(count){
    this.costs=new Float64Array(count)
    this.prev=new Int32Array(count)
  }
  reset(){
    this.costs.fill(Infinity)
    this.size=0
  }
  push(item,score,cost){
    const a=this.items
    let i=this.size++
    const entry=a[i]??{}
    entry.item=item;entry.score=score;entry.cost=cost
    while(i>0){const parent=(i-1)>>1;if(a[parent].score<=score)break;a[i]=a[parent];i=parent}
    a[i]=entry
  }
  pop(){
    const a=this.items,ret=a[0],n=--this.size,last=a[n]
    // The caller consumes item and cost before the next push reuses it.
    a[n]=ret
    if(n){let i=0
      while(i*2+1<n){let j=i*2+1;if(j+1<n&&a[j+1].score<a[j].score)j++
        if(last.score<=a[j].score)break
        a[i]=a[j];i=j
      }
      a[i]=last
    }
    return ret
  }
}
