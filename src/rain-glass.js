import * as T from 'three/webgpu'
import {attribute,normalGeometry,positionGeometry,screenCoordinate,texture,textureLoad,sampler,uniform,
  vec2,vec4,ivec2,varying,wgslFn,globalId,storageTexture} from 'three/tsl'
import {underCover} from './vernis.js'

const {clamp,lerp}=T.MathUtils
const tau=2*Math.PI
const width=1.68,height=2.2
const sweepWidth=1024,sweepHeight=768
const spacing=.004,trail=22,pointSize=5
const population=2640,spares=64
const cell=.018,stride=Math.ceil(width/cell)+2
const lipSamples=7

// Work in the sprung GLB's native frame (metres, +X aft, +Z driver's left).
// Recover the windscreen and both front door lights by connected component.
// The Clio also has rear quarter windows behind the B pillars.
function panes(model){
  const clio=model.spec.id==='clio'
  const panel=model.native.getObjectByName(clio?'Chassis':'RIVE_37_GT_Surface')
  const glass=panel.children.find(o=>clio?o.material?.name==='Glass':o.material?.name.startsWith('13 '))
  const {index,attributes:{position:p,normal:n}}=glass.geometry
  const owner=Uint16Array.from({length:p.count},(_,i)=>i)
  const root=i=>{
    while(owner[i]!==i)i=owner[i]=owner[owner[i]]
    return i
  }
  for(let i=0;i<index.count;i+=3){
    const a=root(index.getX(i))
    owner[root(index.getX(i+1))]=a
    owner[root(index.getX(i+2))]=a
  }
  const ends=new Map()
  for(let i=0;i<p.count;i++){
    const id=root(i)
    ends.set(id,Math.min(ends.get(id)??Infinity,p.getX(i)))
  }
  const chart=new T.BufferAttribute(new Float32Array(3*p.count),3)
  const point=new T.Vector3(),fixed=[],driver=[],passenger=[]
  const {cockpit,shift}=model.spec,eyeX=cockpit[2]-shift
  const regulator=glass.geometry.userData.doorSpec
  // The GT has a short fixed quarter light on each side behind the cut.
  // Keep the rear windscreen out of this three-pane optical pass.
  const rear=!clio&&regulator?regulator.rear-shift+.001:0
  const pitch=Math.tan(.055)
  const halfWidth=clio ? .699 : .649,centre=clio ? -.13 : .205,belt=clio ? 1.085 : .96
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),end=ends.get(root(i))
    if(end<-.8)chart.setXYZ(i,z,model.glass.station(x,y,z,point),0)
    else if(end<rear){
      // Constant fore/aft X leans aft in projection as the lower glass
      // flares out. Unroll each side onto its vertical mid-height plane
      // along rays from the nominal seat. Keep U attached to the pane
      // when looking around, lowering a window or swinging a door.
      const door=Math.sign(z)
      const scale=(door*halfWidth+cockpit[0])/(z+cockpit[0])
      const u=eyeX+(x-eyeX+(y-cockpit[1])*pitch)*scale
      chart.setXYZ(i,u-centre,(door>0?1.32:1.89)+(y-belt)*1.06,door)
    }
  }
  for(let i=0;i<index.count;i+=3){
    const j=index.getX(i),end=ends.get(root(j))
    if(end>=rear)continue
    const faces=end<-.8||end>=0?fixed:chart.getZ(j)>0?driver:passenger
    faces.push(j,index.getX(i+1),index.getX(i+2))
  }
  const geometry=new T.BufferGeometry()
  // Share the actual deformed surface, including its rotated normals.
  // The exterior tint mesh is hidden from the cockpit but still moves.
  geometry.setAttribute('position',p)
  geometry.setAttribute('normal',n)
  geometry.setAttribute('glassChart',chart)
  geometry.setIndex(fixed.concat(driver,passenger))
  const left=[...new Set(driver)],right=[...new Set(passenger)],fixedCount=fixed.length
  let driverDrop=0,passengerDrop=0
  function lower(ids,centre,amount){
    // Sample the original material height. The runnels ride down with
    // the glass instead of compressing into the space above the sill.
    const drop=amount*regulator.drop
    for(const i of ids)chart.setY(i,centre+(p.getY(i)+drop-belt)*1.06)
    chart.needsUpdate=true
  }
  function windows(car){
    if(!regulator)return
    const l=car.windowOpen??0,r=car.passengerWindowOpen??0
    if(l===driverDrop&&r===passengerDrop)return
    if(l!==driverDrop)lower(left,1.32,l)
    if(r!==passengerDrop)lower(right,1.89,r)
    // Exclude the submerged surface completely at the lower end stop.
    // A folded edge can otherwise still refract a thin band of pixels.
    if((driverDrop===1)!==(l===1)||(passengerDrop===1)!==(r===1)){
      const indices=geometry.index
      let count=fixedCount
      if(l!==1){indices.array.set(driver,count);count+=driver.length}
      if(r!==1){indices.array.set(passenger,count);count+=passenger.length}
      indices.needsUpdate=true
      geometry.setDrawRange(0,count)
    }
    driverDrop=l;passengerDrop=r
  }
  return {geometry,glass,windows}
}

// Trace the projected silhouette of every rubber cross-section onto the
// surveyed glass once. This accounts for the stand-off of the blade and the
// off-centre driver's seat. Subsequent head rotation needs no reprojection.
function contactLines(model,geometry){
  const {cockpit,shift}=model.spec
  const eye=new T.Vector3(cockpit[2]-shift,cockpit[1],-cockpit[0])
  const ray=new T.Ray(eye),hit=new T.Vector3(),weights=new T.Vector3()
  const chart=geometry.attributes.glassChart
  const point=new T.Vector3()
  // Bin windshield triangles by direction from the seat. Testing the
  // entire GLB for each rubber vertex would stall loading on the CPU.
  const vertices=Array.from({length:chart.count},(_,i)=>
    new T.Vector3().fromBufferAttribute(geometry.attributes.position,i).sub(eye))
  const binX=d=>Math.floor(-24*d.z/d.x),binY=d=>Math.floor(-24*d.y/d.x)
  const bins=new Map(),index=geometry.index
  for(let i=0;i<index.count;i+=3){
    if(chart.getZ(index.getX(i))!==0)continue
    const points=[vertices[index.getX(i)],vertices[index.getX(i+1)],vertices[index.getX(i+2)]]
    const x=points.map(binX),y=points.map(binY)
    for(let j=Math.min(...y);j<=Math.max(...y);j++)for(let k=Math.min(...x);k<=Math.max(...x);k++){
      const id=j*256+k
      if(!bins.has(id))bins.set(id,[])
      bins.get(id).push(i)
    }
  }
  for(const p of vertices)p.add(eye)
  const project=(pose,id)=>{
    const d=ray.direction.fromArray(pose,3*id).sub(eye).normalize()
    for(const i of bins.get(binY(d)*256+binX(d))??[]){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
      if(!ray.intersectTriangle(vertices[a],vertices[b],vertices[c],false,hit))continue
      const {x,y,z}=T.Triangle.getBarycoord(hit,vertices[a],vertices[b],vertices[c],weights)
      return new T.Vector2(chart.getX(a)*x+chart.getX(b)*y+chart.getX(c)*z,
        chart.getY(a)*x+chart.getY(b)*y+chart.getY(c)*z)
    }
    return new T.Vector2(pose[id*3+2],model.glass.station(pose[id*3],pose[id*3+1],pose[id*3+2],point))
  }
  const result=model.glass.bladeTracks.map(({keys,side,onBlade})=>{
    const span=i=>keys[0][3*i+2]*side
    const ids=Array.from({length:keys[0].length/3},(_,i)=>i).filter(i=>onBlade(keys[0][3*i+2]))
    ids.sort((a,b)=>span(a)-span(b))
    const rings=[]
    for(let i=0;i<ids.length;i++){
      if(!i||span(ids[i])-span(ids[i-1])>.012)rings.push([])
      rings.at(-1).push(ids[i])
    }
    return keys.map(pose=>{
      const hulls=rings.map(ring=>ring.map(id=>project(pose,id)))
      const line=hulls.map(hull=>hull.reduce((sum,p)=>sum.add(p),new T.Vector2()).divideScalar(hull.length))
      for(let i=0;i<line.length;i++){
        const axis=new T.Vector2().subVectors(line[Math.min(i+1,line.length-1)],line[Math.max(0,i-1)]).normalize()
        const p=line[i]
        p.nx=-side*axis.y;p.ny=side*axis.x
        p.radius=Math.max(...hulls[i].map(q=>Math.abs((q.x-p.x)*p.nx+(q.y-p.y)*p.ny)))
      }
      return line
    })
  })
  return result
}

// Inverse stroke map. Store both crossing times where the inner end folds
// back on its path. No frame-by-frame erosion, even at a very long timestep.
// Sample in shaft time, so the blade's cosine dwell at reversal is retained.
function crossings(lines){
  const w=sweepWidth,h=sweepHeight
  const data=new Float32Array(2*w*h)
  for(let i=0;i<data.length;i+=2)data[i]=1
  const triangle=(a,b,c)=>{
    const u=b.x-a.x,v=b.y-a.y,s=c.x-a.x,t=c.y-a.y
    const area=u*t-v*s
    if(Math.abs(area)<1e-6)return
    const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),right=Math.min(w-1,Math.floor(Math.max(a.x,b.x,c.x)))
    const top=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),bottom=Math.min(h-1,Math.floor(Math.max(a.y,b.y,c.y)))
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const l=((x-a.x)*t-(y-a.y)*s)/area,r=((y-a.y)*u-(x-a.x)*v)/area
      if(l<0||r<0||l+r>1)continue
      const value=a.k+(b.k-a.k)*l+(c.k-a.k)*r
      const at=Math.acos(clamp(1-2*value,-1,1))/tau,i=2*(x+y*w)
      data[i]=Math.min(data[i],at)
      data[i+1]=Math.max(data[i+1],at)
    }
  }
  for(const poses of lines){
    let last
    for(let j=0;j<poses.length;j++){
      const line=poses[j].map(({x,y})=>({x:(x/1.4+.5)*w-.5,y:y*h-.5,k:j/(poses.length-1)}))
      if(j)for(let i=1;i<line.length;i++){
        triangle(last[i-1],last[i],line[i-1])
        triangle(last[i],line[i],line[i-1])
      }
      last=line
    }
  }
  const map=new T.DataTexture(data,w,h,T.RGFormat,T.FloatType)
  map.name='RIVE · wiper crossings'
  map.needsUpdate=true
  return map
}

// Sub-millimetre stationary nuclei. Premultiply slopes and impact order by
// area before mip filtering. An undersampled cap converges to a faint film,
// never a white point. Neither this map nor the runoff atlas contains light.
function nuclei(){
  const size=1024,bytes=new Uint8Array(size*size*4)
  let seed=37039
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<4180;i++){
    const x=rand()*size,y=rand()*size,r=.84+3.85*rand()**3
    const stretch=.9+.45*rand(),tilt=(rand()-.5)*.51
    const order=rand(),range=Math.ceil(1+r*1.5)
    for(let j=Math.floor(y)-range;j<=y+range;j++)for(let k=Math.floor(x)-range;k<=x+range;k++){
      const v=(j-y)/(r*stretch),u=((k-x)/r-v*tilt)*(1+.12*v)
      const coverage=clamp(.5+(1-Math.sqrt(u*u+v*v))*r,0,1)
      const a=4*((j&1023)*size+(k&1023))
      if(coverage*255<=bytes[a+3])continue
      bytes[a]=255*coverage*clamp(.5+.5*u,0,1)
      bytes[a+1]=255*coverage*clamp(.5+.5*v,0,1)
      bytes[a+2]=255*coverage*order
      bytes[a+3]=255*coverage
    }
  }
  const map=new T.DataTexture(bytes,size,size)
  map.name='RIVE · nucleation'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Variable-width capsule in the *material chart*. Heads are convex in two
// axes. The filament joining successive contact points is cylindrical, with
// a pair of round end caps. The RG channels hold the surface normal in the
// chart basis, B the optical power and A the covered fraction.
const profile=wgslFn(`
fn waterProfile(local: vec2f, stroke: vec4f, shape: vec4f) -> vec4f {
  let r = shape.x;
  let segment = length(stroke.zw);
  let axis = stroke.zw / segment;
  let width = 1.17*r + .0004;
  let p = local*vec2f(width,segment+width);
  let head = step(.8,shape.y);
  let v = (p.y-clamp(p.y,-segment,segment))/r;
  let u = (p.x/r+shape.w*v*v)*(1.-head*v*.132);
  let d = vec2f(u,v);
  let slope = vec2f(axis.y,-axis.x)*u + axis*v*mix(.18,1.,head);
  let coverage = saturate(.5+(1.-length(d))*(r/.00068));
  return vec4f(saturate(.5+.5*slope),shape.y,coverage*shape.z);
}`)

function runoff(lines){
  const lips=lines.reduce((n,poses)=>n+(poses[0].length-1)*lipSamples*2,0)
  const capacity=(population+spares)*(trail+1)+lips
  const geo=new T.InstancedBufferGeometry()
  geo.instanceCount=0
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0],3))
  // The atlas has a top-left origin, so the vertex transform inverts Y.
  geo.setIndex([0,2,1,1,2,3])
  const field=name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
    a.setUsage(T.DynamicDrawUsage)
    geo.setAttribute(name,a)
    return a
  }
  const centers=field('stroke'),sizes=field('shape')
  // Both streams upload the same populated prefix. The renderer clears
  // each range list after submission, so retain the descriptor here.
  const range={start:0,count:0}
  const m=new T.NodeMaterial()
  m.transparent=true;m.depthTest=m.depthWrite=false
  const stroke=attribute('stroke','vec4'),shape=attribute('shape','vec4')
  const local=positionGeometry.xy
  const guard=shape.x.mul(1.17).add(.0004),axis=stroke.zw.normalize()
  const across=vec2(axis.y,axis.x.negate()).mul(guard.mul(local.x))
  const along=stroke.zw.add(axis.mul(guard)).mul(local.y)
  const p=stroke.xy.add(across).add(along)
  m.vertexNode=vec4(p.mul(vec2(2/width,-2/height)).add(vec2(0,1)),0,1)
  m.fragmentNode=profile(varying(local),stroke,shape)
  const mesh=new T.Mesh(geo,m)
  mesh.frustumCulled=false
  const strokes=centers.array,shapes=sizes.array
  let count=0
  return {
    mesh,
    clear(){count=0},
    mark(x,y,dx,dy,r,power,alpha,bend=0){
      if(r<.00028||alpha<=.001)return
      const i=4*count++
      strokes[i]=x;strokes[i+1]=y;strokes[i+2]=dx;strokes[i+3]=dy||.000001
      shapes[i]=r;shapes[i+1]=power;shapes[i+2]=alpha;shapes[i+3]=bend
    },
    finish(){
      geo.instanceCount=count
      if(!count)return
      range.count=4*count
      centers.updateRanges[0]=sizes.updateRanges[0]=range
      centers.needsUpdate=sizes.needsUpdate=true
    },
    dispose(){geo.dispose();m.dispose()}
  }
}

// Mobile drops stick until gravity or aerodynamic drag wins over contact
// hysteresis. Integrate in glass coordinates, recording the actual path at
// fixed spatial intervals so a change of speed bends an existing stream.
function flow(p,water){
  if(p.r<=.0022){p.vx=p.vy=0;return}
  const {air,pressure}=water
  const mobility=clamp((p.r-.0022)*235,0,1)
  // The glass texture is sampled along the path at fixed intervals.
  // Air pressure and the drop's radius still change between samples.
  if(p.flowPath!==p.path){
    p.flowPath=p.path
    p.drift=Math.sin(p.seed+p.path*111)+.46*Math.sin(p.seed*3+p.path*287)
    p.release=.68+.32*Math.sin(p.seed*7+p.path*150)
  }
  const {drift,release}=p
  const force=mobility*(.22+.78*mobility)*release
  if(p.door){
    const belt=(p.door>0?1.32:1.89)-p.y
    // The slipstream converges towards the belt line. Its small upward
    // component below the belt counters the widening perspective aft.
    p.vx=force*(air*.49+(.004+pressure*.019)*drift)
    p.vy=force*(-.074+pressure*(.014+.85*belt+.03*drift))
  }else{
    p.vy=force*(-.052+air*(.39-.13*p.x*p.x))
    p.vx=force*(air*p.x*.43+(.018+pressure*.063)*drift)
  }
}

function drained(p){
  return p.door?Math.abs(p.y-(p.door>0?1.32:1.89))>.246||Math.abs(p.x)>.8:
    p.y<0||p.y>1.01||Math.abs(p.x)>.682
}

// A point on a filament stops moving as soon as the head passes it.
// Resolve both blade crossings once, from the rounded chart coordinates
// actually stored in the trail. Phase and speed remain live on every tick.
function crossingAge(a,b,p,frequency,previousRest){
  if(a>.5||!frequency)return Infinity
  const elapsed=Math.min(p>=a?p-a:p-a+1,p>=b?p-b:p-b+1,
    p+a>=1?p+a-1:p+a,p+b>=1?p+b-1:p+b)
  // Until the first pass reaches this point, the last real crossing
  // predates the stop. Never erase a drop ahead of the restarting blade.
  return elapsed/frequency+(elapsed>p?previousRest:0)
}

export class Water {
  constructor(map,lines,blades){
    this.crossings=map.image.data
    this.blades=blades
    this.lines=lines
    this.lips=lines.map(poses=>new Float32Array(poses[0].length))
    // Both sweeps read memory once per drop, and the rest of a frame has
    // evicted it by the next one. Keep what they need small and in drop order.
    this.bins=new Int16Array(stride*(Math.ceil(height/cell)+2))
    this.near=new Float64Array(3*(population+spares))
    this.texel=new Int32Array(population+spares).fill(-1)
    this.under=new Float32Array(2*(population+spares))
    this.drops=Array.from({length:population+spares},(_,i)=>({
      door:i<population?i%4<2?0:i%4===2?1:-1:0,tail:new Float32Array(pointSize*trail),
      x:0,y:0,r:0,vx:0,vy:0,lastX:0,lastY:0,path:0,seed:0,age:0,life:0,
      delay:0,head:0,n:0,bend:0,flowPath:NaN,drift:NaN,release:NaN
    }))
  }
  random(){
    this.seed=Math.imul(this.seed,1664525)+1013904223>>>0
    return this.seed/4294967296
  }
  wipeAge(x,y){
    if(y>=1||y<0||Math.abs(x)>=.7||!this.blades.frequency)return Infinity
    const i=2*(Math.floor((x/1.4+.5)*sweepWidth)+sweepWidth*Math.floor(y*sweepHeight))
    return crossingAge(this.crossings[i],this.crossings[i+1],this.blades.phase,this.blades.frequency,this.blades.previousRest)
  }
  // wipeAge for drop i. Most beads stay on one texel of the 6 MB map for
  // many frames, and its two crossing times never change.
  dropAge(i,x,y){
    const {frequency,phase,previousRest}=this.blades
    if(y>=1||y<0||Math.abs(x)>=.7||!frequency)return Infinity
    const k=2*(Math.floor((x/1.4+.5)*sweepWidth)+sweepWidth*Math.floor(y*sweepHeight))
    const {texel,under}=this
    if(texel[i]!==k){texel[i]=k;under[2*i]=this.crossings[k];under[2*i+1]=this.crossings[k+1]}
    return crossingAge(under[2*i],under[2*i+1],phase,frequency,previousRest)
  }
  leave(p,j,x,y){
    const t=p.tail,o=j*pointSize
    t[o]=x;t[o+1]=y;t[o+2]=.34+.127*Math.cos(p.path*238+p.seed)
    if(p.door)return
    x=t[o];y=t[o+1]
    if(y>=1||y<0||Math.abs(x)>=.7){t[o+3]=1;return}
    const i=2*(Math.floor((x/1.4+.5)*sweepWidth)+sweepWidth*Math.floor(y*sweepHeight))
    t[o+3]=this.crossings[i];t[o+4]=this.crossings[i+1]
  }
  spawn(p,seeded){
    p.x=(this.random()-.5)*(p.door?1.57:1.32)
    p.y=p.door?(p.door>0?1.32:1.89)+(this.random()-.5)*.489:this.random()
    p.r=.00135+.0024*this.random()**1.8
    if(this.random()<.117)p.r=.0037+this.random()**2*.00285
    p.seed=this.random()*tau
    p.flowPath=NaN
    p.bend=.115*Math.sin(p.seed)
    p.path=0;p.n=0;p.head=0
    p.age=seeded?1.9*this.random()+.12:0
    p.life=2.2+this.random()*7
    p.delay=0
    if(seeded){
      const age=this.wipeAge(p.x,p.y)
      if(age<(p.r>.0037?.44:.068)+this.random()*.87){
        p.delay=this.random()*.82
        return
      }
      // Back-integrate to populate existing runnels on the very first frame.
      if(p.r>.0031){
        const x=p.x,y=p.y
        flow(p,this)
        const n=Math.min(trail,Math.floor(Math.hypot(p.vx,p.vy)*Math.min(p.age,age)/spacing))
        for(let j=0;j<n;j++){
          const step=spacing/Math.max(.0001,Math.hypot(p.vx,p.vy))
          p.x-=step*p.vx;p.y-=step*p.vy;p.path-=spacing
          if(drained(p))break
          this.leave(p,j,p.x,p.y)
          p.n++
          flow(p,this)
        }
        p.x=x;p.y=y;p.path=0
      }
    }
    p.lastX=p.x;p.lastY=p.y
    flow(p,this)
  }
  start(rain,air){
    this.seed=0x7137fac
    this.amount=rain;this.air=air;this.pressure=Math.abs(air);this.clock=0
    this.cover=0;this.open=2
    this.phase=this.blades.phase
    this.shed=0
    for(const lip of this.lips)lip.fill(rain*.72)
    for(let i=0;i<this.drops.length;i++){
      const p=this.drops[i]
      if(i<population&&this.random()<rain)this.spawn(p,true)
      else p.delay=.02+this.random()*1.7
    }
  }
  collect(p){
    // Project the intercepted volume onto the nearest rubber section. A
    // large drop makes a local bulge which travels with that blade, even
    // after the wiped point has disappeared from the wet-film atlas.
    // Only the opposed blades can use the side of the drop as a shortcut.
    // The passenger blade on the Clio travels across the centre line.
    const first=this.blades.opposed&&p.x>0?1:0
    const end=this.blades.opposed?first+1:this.lines.length
    let best=Infinity,at=0,lip
    for(let b=first;b<end;b++){
      const poses=this.lines[b],line=poses[Math.round(this.blades.swept*(poses.length-1))]
      for(let i=0;i<line.length;i++){
        const dx=line[i].x-p.x,dy=line[i].y-p.y
        const d=dx*dx+dy*dy
        if(d<best){best=d;at=i;lip=this.lips[b]}
      }
    }
    lip[at]=Math.min(2,lip[at]+p.r*p.r*p.r*1.1e7)
  }
  advance(dt,rain,air,covered){
    // Only the directed drag changes sign. Belt convergence, agitation
    // and drying depend on wind strength through a change of direction.
    const response=-Math.expm1(-5*dt)
    this.air+=response*(air-this.air)
    this.pressure+=response*(Math.abs(air)-this.pressure)
    if(covered){
      if(this.open)this.cover=0
      this.cover+=dt;this.open=0
    }else{
      this.open+=dt
      this.clock=(this.clock+dt*rain*.098)%1
    }
    const supply=covered?0:rain
    this.amount+=(-Math.expm1(-dt*(covered?.22+.34*this.pressure:1.7)))*(supply-this.amount)
    const travel=Math.abs(this.blades.swept-(.5-.5*Math.cos(tau*this.phase)))
    const drain=Math.exp(-2.2*dt)
    for(const lip of this.lips)for(let i=lip.length-1;i>=0;i--){
      // Sheet water swept per unit of arc, plus transport towards the tip.
      const carried=lerp(lip[i],lip[Math.max(i-1,0)],Math.min(1,travel*3.1))
      lip[i]=Math.min(2,carried*drain+travel*supply*(.22+.56*i/lip.length))
    }
    const {bins,near,drops}=this
    bins.fill(-1)
    for(let i=0;i<this.drops.length;i++){
      const p=this.drops[i]
      if(p.delay>0){
        if(!supply||i>=population)continue
        p.delay-=dt*supply
        if(p.delay>0)continue
        this.spawn(p,false)
      }
      p.age+=dt
      flow(p,this)
      p.x+=dt*p.vx;p.y+=dt*p.vy
      const wiped=!p.door&&this.dropAge(i,p.x,p.y)<dt+.007
      if(wiped||drained(p)||p.age>p.life){
        if(wiped)this.collect(p)
        p.delay=.035+this.random()*.88
        continue
      }
      p.r*=1+dt*(.03*supply-.104*(1-supply))
      const dx=p.x-p.lastX,dy=p.y-p.lastY
      if(dx*dx+dy*dy>=spacing*spacing){
        const distance=Math.sqrt(dx*dx+dy*dy),fraction=spacing/distance
        for(let s=spacing;s<=distance;s+=spacing){
          p.head=(p.head+trail-1)%trail
          this.leave(p,p.head,p.lastX,p.lastY)
          p.lastX+=dx*fraction;p.lastY+=dy*fraction
          p.n=Math.min(trail,p.n+1)
          p.path+=spacing
        }
      }
      // Local capture conserves volume. A merger can unpin the larger
      // bead and initiate a runnel. Drain excess above the shedding radius.
      const k=1+Math.floor((p.x+width*.5)/cell)+(1+Math.floor(p.y/cell))*stride
      for(let y=k-stride;y<=k+stride;y+=stride)for(let j=y-1;j<=y+1;j++){
        const id=bins[j]
        if(id<0)continue
        // A binned bead is finished for this tick, so its copy stays exact.
        const rx=near[3*id]-p.x,ry=near[3*id+1]-p.y,qr=near[3*id+2]
        if(rx*rx+ry*ry>(qr+p.r)**2*.81)continue
        const q=drops[id],a=p.r*p.r*p.r,b=qr*qr*qr
        p.x+=rx*b/(a+b);p.y+=ry*b/(a+b)
        p.r=Math.min(.0072,Math.cbrt(a+b))
        q.delay=.12+this.random()*.8
        bins[j]=-1
      }
      bins[k]=i
      near[3*i]=p.x;near[3*i+1]=p.y;near[3*i+2]=p.r
    }
    if(this.phase<.5&&this.blades.phase>=.5&&this.amount>.12){
      for(let side=0;side<this.lines.length;side++){
        const line=this.lines[side].at(-1),lip=this.lips[side]
        for(let i=1;i<line.length;i++){
          if(lip[i]<.17||this.random()>.52*lip[i])continue
          const point=line[i]
          const p=this.drops[population+this.shed++%spares]
          this.spawn(p,false)
          const d=point.radius+.004+this.random()*.011
          p.x=p.lastX=point.x+d*point.nx
          p.y=p.lastY=point.y+d*point.ny
          p.r=.0039*Math.cbrt(lip[i])
          lip[i]*=.35
        }
      }
    }
    this.phase=this.blades.phase
  }

  deposit(field){
    field.clear()
    const {swept,phase,frequency,previousRest}=this.blades
    for(const p of this.drops){
      if(p.delay>0)continue
      const fade=Math.min(1,p.age*23,(p.life-p.age)*3,this.amount*3)
      const r=p.r*Math.sqrt(Math.max(0,fade))
      if(r<.0004)continue
      let x=p.x,y=p.y
      const t=p.tail
      let index=pointSize*p.head
      for(let j=0;j<p.n;j++){
        if(!p.door&&crossingAge(t[index+3],t[index+4],phase,frequency,previousRest)<.055){p.n=j;break}
        const u=t[index],v=t[index+1],taper=(1-j/trail)*t[index+2]
        field.mark((x+u)*.5,(y+v)*.5,(x-u)*.5,(y-v)*.5,r*taper,.59,fade*.9)
        x=u;y=v
        index+=pointSize
        if(index===pointSize*trail)index=0
      }
      const length=r*.17/Math.sqrt(.0009+p.vx*p.vx+p.vy*p.vy)
      field.mark(p.x,p.y,p.vx*length,p.vy*length-r*.074,r,.93,fade,p.bend)
    }
    if(frequency&&this.amount>.01)for(let blade=0;blade<this.lines.length;blade++){
      const poses=this.lines[blade],lip=this.lips[blade]
      const f=swept*(poses.length-1),k=Math.min(poses.length-2,Math.floor(f))
      const a=poses[k],b=poses[k+1]
      // Interpolate the actual leading lip, switching edges only at dwell.
      // Corrugation and small satellites gather towards the outer tip.
      const side=phase<.5?1:-1
      const speed=Math.min(1,Math.abs(Math.sin(tau*phase))*3.8)
      const t=f-k
      let x0,y0,nx0,ny0,r0
      for(let i=0;i<a.length;i++){
        const x1=lerp(a[i].x,b[i].x,t),y1=lerp(a[i].y,b[i].y,t)
        const nx1=lerp(a[i].nx,b[i].nx,t),ny1=lerp(a[i].ny,b[i].ny,t)
        const r1=lerp(a[i].radius,b[i].radius,t)
        if(i)for(let s=0;s<lipSamples;s++){
          const v=(s+.5)/lipSamples
          const charge=lerp(lip[i-1],lip[i],v)
          const mass=speed*Math.min(1,charge*2.18)
          const u=lipSamples*i+s+(blade?0:67)
          const ripple=.5+.3*Math.sin(u*1.418+swept*5)+.2*Math.sin(u*3.449)
          const r=(.00192+.0036*ripple*ripple*ripple)*Math.sqrt(.36+charge)
          const edge=lerp(r0,r1,v)+.0058+r*.82
          const nx=lerp(nx0,nx1,v)*side,ny=lerp(ny0,ny1,v)*side
          const x=lerp(x0,x1,v)+edge*nx,y=lerp(y0,y1,v)+edge*ny
          field.mark(x,y,(x1-x0)/lipSamples*.5,(y1-y0)/lipSamples*.5,r,1,mass*(.77+.23*ripple))
          if(ripple>.67)field.mark(x+nx*.007,y+ny*.007,0,-.00015,r*.5,.99,mass)
        }
        x0=x1;y0=y1;nx0=nx1;ny0=ny1;r0=r1
      }
    }
    field.finish()
  }
}

// Integrate an 8x8 angular footprint before refracting it. A lamp smaller
// than a droplet's sample spacing still contributes its measured colour.
// Do not let an instrument or a mirror become a virtual light source.
const radiance=wgslFn(`
fn glassRadiance(p: vec2i, src: texture_2d<f32>, tap: sampler,
                  outMap: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p>=vec2i(textureDimensions(outMap)))) { return; }
  let size = vec2f(textureDimensions(src));
  var sum = vec4f(0);
  for (var i=0; i<16; i++) {
    let pixel = vec2f(p*8+vec2i(i&3,i>>2)*2+1);
    let s = textureSampleLevel(src,tap,pixel/size,0.);
    let c = clamp(s.rgb,vec3f(0),vec3f(24));
    let peak = max(c.r,max(c.g,c.b));
    let w = smoothstep(1.16,1.68,s.a);
    sum += vec4f(c*(1.+min(4.,peak)*.63),1.)*w;
  }
  textureStore(outMap,p,sum/max(5.,sum.a));
}`)

// Low-frequency irradiance for the much wider scatter lobe. Keep the
// colour of the strongest source in each cone (not three channel maxima)
// so the unresolved red lamp beside a white one stays red.
const scatter=wgslFn(`
fn glassScatter(p: vec2i, low: texture_2d<f32>,
                dst: texture_storage_2d<rgba16float, write>) -> void {
  if (any(p>=vec2i(textureDimensions(dst)))) { return; }
  var flux = vec3f(0);
  var hot = vec4f(0);
  for (var i=0; i<16; i++) {
    let c = textureLoad(low,p*4+vec2i(i&3,i>>2),0).rgb;
    let peak = max(c.r,max(c.g,c.b));
    let lobe = c*smoothstep(.04,.57,peak);
    flux += lobe;
    if (peak>hot.a) { hot = vec4f(lobe,peak); }
  }
  textureStore(dst,p,vec4f(flux*.0625+hot.rgb*.055,0));
}`)

// Solve the two interfaces of a water cap in eye space. Glass is a parallel
// slab: its index cancels between the flat entry and the water layer. At
// the curved exit k < 0 is total internal reflection. Compress only the
// outer angular field where the transmitted ray runs out of screen data.
const glassLight=wgslFn(`
fn glassLight(pixel: vec2f, pos: vec3f, normal: vec3f, axis: vec3f, q: vec3f,
              focal: vec2f, storm: vec4f, wipe: vec4f, rest: vec2f,
              src: texture_2d<f32>, low: texture_2d<f32>, wide: texture_2d<f32>, tap: sampler,
              fine: texture_2d<f32>, repeatTap: sampler, runs: texture_2d<f32>,
              crossing: texture_2d<f32>) -> vec4f {
  let size = vec2f(textureDimensions(src));
  let p = vec2i(pixel);
  let at = pixel/size;
  let c = textureLoad(src,p,0);
  let side = abs(q.z)>.5;
  let pattern = q.xy*vec2f(2.78,2.57) + .009*sin(q.yx*53.+q.xy*24.) + q.z*.43;
  let gx = dpdx(pattern);
  let gy = dpdy(pattern);

  // The HDR resolve carries positive, linear eye depth, including the
  // MSAA street when it occupies a reduced viewport. Expand the test past
  // the rubber stand-off and exterior mirror, also guarding silhouette AA.
  let limit = -pos.z + select(.105,.57,side);
  if (c.a<limit) { return c; }
  let hi = vec2i(size)-1;
  let d0 = min(textureLoad(src,max(p-vec2i(1,0),vec2i(0)),0).a,
               textureLoad(src,min(p+vec2i(1,0),hi),0).a);
  let d1 = min(textureLoad(src,max(p-vec2i(0,1),vec2i(0)),0).a,
               textureLoad(src,min(p+vec2i(0,1),hi),0).a);
  if (min(d0,d1)<limit) { return c; }

  let amount = storm.x;
  let night = storm.y;
  var film = amount;
  var wet = amount;
  var streak = 0.;
  if (!side && wipe.y>0. && q.y>=0. && q.y<1.) {
    let coord = vec2f(q.x/1.4+.5,q.y)*vec2f(textureDimensions(crossing));
    let t = textureLoad(crossing,vec2i(coord),0).rg;
    if (t.x<=.5) {
      let elapsed = fract(wipe.x + vec4f(-t,t));
      let since = min(min(elapsed.x,elapsed.y),min(elapsed.z,elapsed.w));
      // Let the last pass refill progressively while parked. On restart
      // include stationary time only for the yet untouched glass.
      let age = since/wipe.y + rest.x + select(0.,rest.y,since>wipe.x);
      // Subtract only the sheltered part of this particular interval.
      let rainTime = age-clamp(age-wipe.w,0.,wipe.z);
      wet *= smoothstep(.039,.96,rainTime);
      film *= smoothstep(.08,1.16,rainTime);
      streak = amount*exp2(-age*12.)*(.54+.46*sin(t.x*3024.));
    }
  }

  let pins = textureSampleGrad(fine,repeatTap,pattern,gx,gy);
  let threshold = pins.b/max(.003,pins.a);
  let cycle = fract(threshold*.96+storm.z);
  let impact = smoothstep(0.,.052,cycle)*(1.-smoothstep(wet-.039,wet+.008,cycle));
  let drops = textureSampleLevel(runs,tap,q.xy/vec2f(${width},${height})+vec2f(.5,0),0.);
  let mist = pins.a*impact*(1.-drops.a);
  let coverage = mist+drops.a;
  if (film+streak<=.002 && coverage<=.009) { return c; }
  var light = c.rgb;
  let blurred = textureSampleLevel(low,tap,pixel/(8.*vec2f(textureDimensions(low))),0.).rgb;
  let wideScale = size/(32.*vec2f(textureDimensions(wide)));
  let halo = textureSampleLevel(wide,tap,at*wideScale,0.).rgb*night;
  if (film+streak>.002) {
    // Forward scattering in the unswept film. A short elliptical kernel
    // preserves broad scene contrast and decays rapidly in the blade wake.
    let a = vec2f(1.92,.74)/size;
    let b = vec2f(-.92,2.42)/size;
    let local = (textureSampleLevel(src,tap,at+a,0.).rgb +
                 textureSampleLevel(src,tap,at-a,0.).rgb +
                 textureSampleLevel(src,tap,at+b,0.).rgb +
                 textureSampleLevel(src,tap,at-b,0.).rgb)*.25;
    light = mix(light,local,film*.213+streak*.041);
    light += (blurred-light)*(film*(.081+.056*night)+streak*.011) + halo*film*.074;
  }
  if (coverage>.009) {
    let slopes = (drops.rg*2.-drops.a)+(pins.rg*2.-pins.a)*impact*(1.-drops.a);
    let slope = slopes/max(.065,coverage);
    let power = (drops.b+mist*.62)/coverage;
    let tangent = normalize(axis-normal*dot(axis,normal));
    let vertical = cross(normal,tangent)*select(1.,q.z,side);
    let cap = slope*min(.965,.62+.35*power);
    let dome = normalize(normal*sqrt(max(.001,1.-dot(cap,cap)))+tangent*cap.x+vertical*cap.y);
    let ray = normalize(pos);
    let index = 1.333;
    let water = refract(ray,-normal,1./index);
    let mu = saturate(dot(water,dome));
    let k = 1.-index*index*(1.-mu*mu);
    let transmitted = index*water+(sqrt(max(k,0.))-index*mu)*dome;
    let swing = (transmitted.xy/max(.32,-transmitted.z) -
                 ray.xy/max(.32,-ray.z))*focal*vec2f(.5,-.5);
    let offset = swing*power/(1.+1.72*abs(swing));
    let uv = at+offset;
    let inset = min(uv,1.-uv);
    let sample1 = textureSampleLevel(src,tap,uv,0.);
    let direct = smoothstep(.0,.043,min(inset.x,inset.y))*smoothstep(1.08,1.43,sample1.a);
    let shortRay = textureSampleLevel(src,tap,at+offset*.29,0.);
    let nearLight = mix(c.rgb,shortRay.rgb,smoothstep(.91,1.28,shortRay.a));
    let lens = mix(nearLight,sample1.rgb,direct);
    let focus = textureSampleLevel(low,tap,uv,0.).rgb;
    let caustic = textureSampleLevel(wide,tap,(at+offset*.72)*wideScale,0.).rgb*night;
    let rimLight = textureSampleLevel(low,tap,at-offset*.43-vec2f(0,.067),0.).rgb;
    let radius = dot(slope,slope);
    let glancing = smoothstep(.35,.94,radius);
    let fresnel = .02037+.97963*pow(1.-sqrt(saturate(k)),5.);
    let tir = 1.-smoothstep(-.075,.055,k);
    // At the critical angle flux returns through the opposite shoulder
    // of the cap. Trade the transmitted ray for that broader cone instead
    // of absorbing it. The local cone also fills the underside in flat sky.
    let fill = smoothstep(.034,.32,dot(c.rgb,vec3f(.213,.715,.072)));
    let shadow = smoothstep(.24,.91,-slope.y)*(.33-.14*fill);
    let refracted = mix(lens,focus,(.22+.16*night)*direct);
    let internal = mix(rimLight,blurred,.51+.21*fill);
    let reflected = mix(internal,c.rgb,.18+.21*fill);
    let body = mix(mix(refracted,c.rgb,.13+.25*fill),reflected,max(tir,fresnel));
    // Only the moving meniscus and its satellites reach unit optical
    // power. Focus existing lamp/sky radiance on the convex shoulder.
    let ridge = smoothstep(.954,.99,power)*smoothstep(.31,.78,drops.a);
    let crest = ridge*smoothstep(.04,.44,radius)*(1.-smoothstep(.65,1.,radius));
    let highlight = rimLight*(.112*glancing+.53*crest) +
                    caustic*(.35+.7*glancing+crest)*direct + halo*(.06+.21*glancing+.53*crest);
    var waterLight = body*(1.-shadow-.12*tir)+highlight;
    if (crest>.001 && night>.01) {
      // The cylindrical bow wave gathers a wider cone than a round bead.
      // Sample up the street towards the horizon, never the instruments.
      let arc = vec2f(at.x+offset.x*.54,at.y*.52+.093);
      let spill = textureSampleLevel(wide,tap,arc*wideScale,0.).rgb;
      waterLight += spill*crest*night*1.53;
    }
    let limited = min(waterLight,vec3f(1.089+night*23.));
    light = mix(light,limited,saturate(.91*drops.a+.71*mist)*storm.w);
  }
  return vec4f(clamp(light,vec3f(0),vec3f(1.089+night*23.)),c.a);
}`)

// One wet-film atlas and one isolated RGB+eye-depth resolve. These never
// participate in the street's MRT, lighting, mirrors or motion-vector pass.
export class RainGlass {
  active=false
  constructor(model){
    this.blades=model.glass
    const {geometry,glass,windows}=panes(model)
    this.geometry=geometry;this.glass=glass;this.windows=windows
    const lines=contactLines(model,geometry)
    this.map=crossings(lines)
    this.water=new Water(this.map,lines,this.blades)
    this.field=runoff(lines)
    this.storm=uniform(new T.Vector4())
    this.wipe=uniform(new T.Vector4())
    this.rest=uniform(new T.Vector2())
  }
  reset(wetCockpit){
    this.active=false
    this.locked=false
    this.ready=false
    // Shot cuts start with a known crank position. Five settling frames
    // put a storm halfway up the glass. Live camera changes never reset it.
    this.blades.pose(wetCockpit ? .168 : 0)
  }
  update(dt,stage,car,photo=false){
    this.active=car.cockpit&&stage.rain>.001
    this.locked=this.active&&photo&&dt===0
    if(!this.active){
      if(dt>0||stage.rain<=.001)this.ready=false
      return
    }
    const {water,blades}=this
    this.windows(car)
    if(!this.ready||dt>0){
      const air=Math.sign(car.speed)*Math.min(1.38,(car.speed/22)**2)
      const rain=stage.rain**.76*(.79+.21*stage.wetness)
      const covered=underCover(stage.shower.roofs,stage.player.position)
      if(!this.ready)water.start(covered?Math.min(rain,stage.paintRain?.amount??stage.wetness):rain,air)
      else water.advance(dt,rain,air,covered)
      this.ready=true
      water.deposit(this.field)
      this.wipe.value.set(blades.phase,blades.filmRate,water.cover,water.open)
      this.rest.value.set(blades.rest,blades.previousRest)
      this.storm.value.set(water.amount,stage.hour,water.clock,Math.min(1,stage.rain*7))
    }
  }
  connect(stage,image,hdr){
    const {renderer,camera}=stage
    const view=uniform(new T.Matrix4()),focal=uniform(new T.Vector2())
    const projection=uniform(camera.projectionMatrix)
    const source=texture(hdr.value)
    const film=new T.RenderTarget(2560,3360,{depthBuffer:false})
    film.texture.name='Glass · runoff'
    const negative=new T.RenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
    negative.texture.name='Glass · refraction'
    const low=new T.StorageTexture(1,1),grid=[1,1,1]
    const wide=new T.StorageTexture(1,1),coarse=[1,1,1]
    low.generateMipmaps=wide.generateMipmaps=false
    low.type=wide.type=T.HalfFloatType
    low.name='Glass · radiance'
    wide.name='Glass · scatter'
    const runs=texture(film.texture),tap=sampler(runs)
    const integrate=[
      radiance(ivec2(globalId.xy),source,tap,storageTexture(low).toWriteOnly()).compute(grid,[8,8,1]),
      scatter(ivec2(globalId.xy),texture(low),storageTexture(wide).toWriteOnly()).compute(coarse,[8,8,1])
    ]
    integrate.name='Glass · angular radiance'
    const fine=texture(nuclei())
    const chart=attribute('glassChart','vec3')
    const local=view.mul(vec4(positionGeometry,1))
    const normal=view.mul(vec4(normalGeometry,0)).xyz
    const sideAxis=view.element(1).xyz.cross(normal).mul(chart.z)
    const axis=chart.z.abs().greaterThan(.5).select(sideAxis,view.element(2).xyz)
    const optical=new T.NodeMaterial()
    optical.side=T.DoubleSide
    optical.depthWrite=optical.depthTest=false
    optical.vertexNode=projection.mul(local)
    optical.fragmentNode=glassLight(screenCoordinate.xy,varying(local.xyz),varying(normal).normalize(),
      varying(axis),chart,focal,this.storm,this.wipe,this.rest,source,texture(low),texture(wide),tap,fine,sampler(fine),runs,texture(this.map))
    const windows=new T.Mesh(this.geometry,optical)
    windows.frustumCulled=false
    windows.renderOrder=1

    // Exact point copy for pixels outside the three panes. Submit in the
    // same render pass so the transfer is included in GPU timestamp queries.
    const copy=new T.NodeMaterial()
    copy.depthWrite=copy.depthTest=false
    copy.vertexNode=vec4(positionGeometry,1)
    copy.fragmentNode=textureLoad(source,ivec2(screenCoordinate.xy))
    const triangle=new T.BufferGeometry()
    triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    const backing=new T.Mesh(triangle,copy)
    backing.frustumCulled=false
    const scene=new T.Scene(),atlas=new T.Scene(),eye=new T.OrthographicCamera(),state={}
    scene.add(backing,windows)
    atlas.add(this.field.mesh)
    this.prepare=async()=>{
      T.RendererUtils.resetRendererState(renderer,state)
      try{
        await renderer.compileComputeAsync(integrate)
        renderer.setRenderTarget(film)
        await renderer.compileAsync(atlas,eye)
        renderer.setRenderTarget(negative)
        await renderer.compileAsync(scene,eye)
      }finally{T.RendererUtils.restoreRendererState(renderer,state)}
      // Bind the live-size storage textures and exercise real runnels.
      // start() reseeds all droplets at the actual first wet camera cut.
      this.water.start(1,0)
      this.water.deposit(this.field)
      this.render(hdr.value)
    }
    this.render=street=>{
      const {width:w,height:h}=hdr.renderTarget
      source.value=street
      // Compose in double precision before upload, just like the rigid
      // cabin. The driver may be several kilometres from the world origin.
      view.value.multiplyMatrices(camera.matrixWorldInverse,this.glass.matrixWorld)
      const m=camera.projectionMatrix.elements
      focal.value.set(m[0],m[5])
      negative.setSize(w,h)
      low.setSize(Math.ceil(w/8),Math.ceil(h/8))
      wide.setSize(Math.ceil(w/32),Math.ceil(h/32))
      grid[0]=Math.ceil(w/64);grid[1]=Math.ceil(h/64)
      coarse[0]=Math.ceil(w/256);coarse[1]=Math.ceil(h/256)
      T.RendererUtils.resetRendererState(renderer,state)
      try{
        renderer.compute(integrate)
        renderer.setClearColor(0,0)
        renderer.setRenderTarget(film)
        renderer.render(atlas,eye)
        renderer.setRenderTarget(negative)
        renderer.render(scene,eye)
      }finally{T.RendererUtils.restoreRendererState(renderer,state)}
      return negative.texture
    }
    image.addEventListener('dispose',()=>{
      this.field.dispose();this.map.dispose();fine.value.dispose()
      film.dispose();negative.dispose();low.dispose();wide.dispose()
      for(const node of integrate)node.dispose()
      this.geometry.dispose();optical.dispose();triangle.dispose();copy.dispose()
    })
  }
}
