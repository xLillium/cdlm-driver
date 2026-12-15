import * as T from 'three/webgpu'
import {uv,vec2,vec3,float,fwidth,dFdx,dFdy,dot,normalMap,normalViewGeometry,normalWorldGeometry,
  positionViewDirection,positionWorld,texture,mix,smoothstep} from 'three/tsl'
import {Grid,clamp,random} from './math.js'
import {STREET_LAYER} from './survey.js'
import {copyPositions} from './landmark-streams.js'

const {min,max,abs,hypot,floor,round,ceil}=Math
const V=T.Vector3,up=new V(0,1,0)
const zinc=0,clay=1,stone=2,iron=3

// Four strips, two fetches. Linear RGB + roughness, tangent XY + metal
// coverage + cavity. Guard rows keep even oblique gradients on one finish.
function trimSheet(){
  const n=256,rng=random(3718),albedo=new Uint8ClampedArray(n*n*16),relief=new Uint8ClampedArray(albedo.length)
  const field=new Float32Array(n*n)
  const at=(x,y)=>(x&255)+n*(y&255)
  for(let i=0;i<field.length;i++)field[i]=rng()-.5
  const noise=(x,y,s)=>{
    const a=floor(x/s),b=floor(y/s),u=x/s-a,v=y/s-b
    return (field[at(a,b)]*(1-u)+field[at((a+1)%(n/s),b)]*u)*(1-v)
      +(field[at(a,b+1)]*(1-u)+field[at((a+1)%(n/s),b+1)]*u)*v
  }
  for(let row=0;row<4;row++){
    const height=new Float32Array(n*n)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=at(x,y),j=4*(row*n*n+i),grain=field[i],tool=noise(x,y,4)
      const cloud=noise(x,y,32)*.65+noise(x,y,8)*.35
      const d=min(x,n-x),joint=max(0,1-d/5),bead=max(0,1-abs(d-6)/3)
      let value,rough,metal,stain=0,ao=1
      if(row===stone){
        const pore=max(0,grain-.34)*4
        stain=clamp((cloud+tool*.26-.18)*2.1,0,.49)
        value=.89+.16*grain+.16*tool+.16*cloud-.29*pore
        height[i]=.33*tool+.21*grain-.47*pore
        rough=.85+.12*grain;metal=0;ao=1-.32*pore
      }else if(row===clay){
        value=.89+.18*cloud+.13*grain+.16*tool
        height[i]=.12*grain+.24*tool-.54*joint+.12*bead
        rough=.74+.14*tool;metal=.01;ao=1-.52*joint
      }else if(row===zinc){
        value=.86+.19*cloud+.08*grain+.14*tool+.15*bead
        height[i]=.05*grain+.12*tool+.31*bead-.14*joint
        rough=.54+.17*cloud+.09*tool;metal=.64-.19*cloud;ao=1-.28*joint
      }else{
        value=.87+.17*grain+.12*tool
        height[i]=.14*grain+.05*tool
        rough=.51+.16*grain+.09*tool;metal=.48-.12*grain
      }
      albedo[j]=255*value*(1-stain*.59)
      albedo[j+1]=255*value*(1-stain*.42)
      albedo[j+2]=255*value*(1-stain*.83)
      albedo[j+3]=255*rough;relief[j+2]=255*metal;relief[j+3]=255*ao
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const j=4*(row*n*n+at(x,y))
      relief[j]=128+97*(height[at(x-1,y)]-height[at(x+1,y)])
      relief[j+1]=128+97*(height[at(x,y-1)]-height[at(x,y+1)])
    }
  }
  function map(data,name){
    const t=new T.DataTexture(new Uint8Array(data.buffer),n,4*n)
    t.name='Touraine / '+name;t.wrapS=T.RepeatWrapping
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
    t.anisotropy=4;t.needsUpdate=true
    return t
  }
  return [map(albedo,'teinte'),map(relief,'relief')]
}

// Compress just the shoulder of reflected radiance before exposure. Keep
// chromaticity through the knee, including wet zinc at grazing incidence.
class TrimLight extends T.PhysicalLightingModel {
  finish(builder){
    super.finish(builder)
    const rgb=builder.context.outgoingLight
    const peak=rgb.r.max(rgb.g).max(rgb.b)
    const excess=peak.sub(.74).max(0)
    rgb.mulAssign(excess.div(excess.add(.31)).mul(excess).div(peak.max(.001)).oneMinus())
  }
}

function finish(stage,sheet,kind){
  const gate=kind==='fretwork',existing=kind==='capping'||kind==='gutter'
  const m=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide,name:'Touraine / '+kind})
  const p=positionWorld
  // Existing presses retain their source vertex colours. Only tagged
  // strips use metal or ceramic response, never brick flues or mortar.
  const active=existing?uv().y.greaterThan(1.5).select(1,0):float(1)
  const ridge=kind==='capping'?uv().y.greaterThan(5).select(1,0):float(0)
  const t=existing?uv().y.sub(2).sub(ridge.mul(4)).max(0):uv().y
  const band=gate?float(iron):t.floor()
  // Keep the chisel grain at one physical scale on long courses, narrow
  // pier tops and headers of alternating length. Derive before wrapping.
  const n=normalWorldGeometry.abs()
  const plane=n.y.greaterThan(.75).select(p.xz,vec2(n.x.greaterThan(n.z).select(p.z,p.x),p.y))
  const local=vec2(uv().x,t.fract())
  const s=gate?plane.mul(2.4):existing?local:band.equal(stone).select(plane.mul(1.83),local)
  const st=vec2(s.x,band.add(s.y.fract().mul(.78).add(.11)).mul(.25))
  const scale=vec2(1,.195)
  const sample=map=>texture(map,st).grad(dFdx(s).mul(scale),dFdy(s).mul(scale))
  const a=sample(sheet[0]),b=sample(sheet[1])
  let edge=float(0),bevel=vec2(0),mortar=float(0)
  if(kind==='capping'){
    // Round the light across existing paired ridge planes, leaving their
    // survey silhouette in charge. Resolve the lime bed only up close.
    const phase=s.x.add(.5).fract().sub(.5),width=fwidth(s.x)
    const resolve=smoothstep(.08,.47,width).oneMinus().mul(ridge)
    mortar=smoothstep(.009,width.mul(.46).add(.039),phase.abs()).oneMinus().mul(resolve)
    bevel=vec2(mortar.mul(phase.sign()).mul(.17),s.y.sub(.48).mul(.61).mul(ridge))
  }
  if(gate){
    const d=uv().sub(.5),w=fwidth(uv()).max(.0001)
    const rim=smoothstep(vec2(0),w.mul(1.16).min(.095),d.abs().oneMinus().sub(.5)).oneMinus()
    const cut=rim.mul(smoothstep(.15,.55,w).oneMinus())
    bevel=cut.mul(d.sign()).mul(.29)
    edge=cut.x.max(cut.y)
  }
  const slope=b.rg.sub(.5).mul(active).add(bevel)
  const aa=fwidth(normalViewGeometry).length().mul(.29).add(fwidth(slope).length().mul(.42)).min(.29)
  const fresnel=dot(normalViewGeometry,positionViewDirection).abs().oneMinus().clamp().pow2()
  const wet=stage.optics.wetness
  const lichen=band.equal(stone).select(normalWorldGeometry.y.max(0),1)
  const hue=mix(vec3(a.g),a.rgb,lichen)
  const patina=band.equal(zinc).select(vec3(1.15,1.19,1.18),vec3(1))
  const tone=hue.mul(patina).mul(wet.mul(-.11).add(gate?1.31:1)).mul(edge.mul(.55).add(1))
  m.colorNode=mix(vec3(1),mix(tone,vec3(1.46,1.31,1.12),mortar),active)
  m.aoNode=mix(float(1),b.a,active).mul(mortar.mul(-.27).add(1))
  m.metalnessNode=b.b.mul(active).mul(mortar.oneMinus())
  m.roughnessNode=mix(float(.79),a.a,active).sub(wet.mul(.09)).sub(edge.mul(.06)).add(aa)
    .max(fresnel.mul(.22).add(.45)).min(.99)
  m.normalNode=normalMap(vec3(slope.add(.5),1))
  m.setupLightingModel=()=>new TrimLight()
  return m
}

// Loft successive (depth, height) sections down local X. Each arris is
// split for a hard normal. The intermediate rings are the real cut bevel,
// not a highlight painted on an infinitely thin face.
function loft(rings,band,tint,repeats=1,closed=true){
  const p=[],uvs=[],colors=[],idx=[],color=new T.Color(tint)
  const n=rings[0][1].length
  function vertex(x,[z,y],u,v,gain){
    p.push(x,y,z);uvs.push(u,band+.025+.95*v)
    colors.push(color.r*gain,color.g*gain,color.b*gain)
  }
  for(let i=1;i<rings.length;i++){
    const [x,a,k=1]=rings[i-1],[u,b,l=1]=rings[i]
    for(let j=0;j<(closed?n:n-1);j++){
      const next=(j+1)%n,base=p.length/3
      const v=j/n,w=(j+1)/n
      vertex(x,a[j],x*repeats,v,k);vertex(u,b[j],u*repeats,v,l)
      vertex(u,b[next],u*repeats,w,l);vertex(x,a[next],x*repeats,w,k)
      idx.push(base,base+1,base+2,base,base+2,base+3)
    }
  }
  if(closed)for(const end of [0,rings.length-1]){
    const [x,ring]=rings[end],base=p.length/3
    for(const q of ring)vertex(x,q,q[0],clamp(.5+q[1]*.45,0,1),.87)
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring.map(q=>new T.Vector2(...q)),[]))
      idx.push(base+a,base+(end?c:b),base+(end?b:c))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  g.setIndex(idx);g.computeVertexNormals()
  return g
}
const strip=(section,band,color,repeat)=>loft([[0,section],[1,section]],band,color,repeat)
function ridge(terra){
  const arc=r=>Array.from({length:9},(_,i)=>{
    const t=i*Math.PI/8
    return [r*Math.cos(t),r*Math.sin(t)-.024]
  })
  const tile=r=>[[-r,-.071],[r,-.071],...arc(r)]
  return loft([[0,tile(.105),.63],[.055,tile(.121),1.11],[.14,tile(.121)],[.18,tile(.11)],[1,tile(.105)]],
    terra?clay:zinc,terra?0xc4774c:0x72787b)
}
function pillar(){
  const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]]
  return loft([[0,square(.44),.52],[.017,square(.5),.72],[.066,square(.5)],
    [.084,square(.471)],[.089,square(.437),.79],[.11,square(.437)],[.202,square(.048),1.08]],stone,0xe6d6b7)
    .rotateZ(Math.PI/2)
}
function quoin(){
  // After rotation the corner sits at x=z=0, with the masonry in +X,+Z.
  const block=d=>[[-.077+d,-1+d],[.014,-1+d],[.014,-.014],[1-d,-.014],
    [1-d,.077-d],[-.045+d,.077-d],[-.077+d,.045-d]]
  return loft([[0,block(.017),.68],[.026,block(0)],[.974,block(0)],[1,block(.017),.79]],stone,0xead8b9)
    .rotateZ(Math.PI/2)
}
function pipe(){
  const circle=r=>Array.from({length:10},(_,i)=>[r*Math.cos(i*Math.PI/5),r*Math.sin(i*Math.PI/5)])
  return loft([[0,circle(.044),.55],[.13,circle(.044),.68],[.14,circle(.037)],
    [.98,circle(.037)],[1,circle(.043)]],zinc,0x899193,5).rotateZ(Math.PI/2)
}
const kits={
  ardoise:()=>ridge(false),tuile:()=>ridge(true),
  solin:()=>strip([[-.003,-.012],[.023,-.012],[.023,.133],[.041,.149],
    [.041,.169],[.017,.18],[-.003,.18]],zinc,0x777e81,5),
  rive:()=>strip([[-.014,-.169],[.024,-.169],[.043,-.149],[.043,-.033],[.055,-.028],[.055,0],[-.014,0]],zinc,0x64686a,4),
  larmier:()=>strip([[-.083,-.092],[-.019,-.092],[.002,-.071],[.002,-.034],[.018,-.028],[.018,0],[0,0],[-.083,-.054]],zinc,0x998473,4),
  corniche:()=>strip([[0,-.157],[.042,-.157],[.056,-.142],[.056,-.116],[.046,-.104],
    [.052,-.08],[.077,-.055],[.108,-.049],[.108,-.014],[.092,0],[0,0]],stone,0xead8b4,6),
  gouttiere:()=>strip([[0,0],[.008,-.051],[.035,-.079],[.071,-.091],[.112,-.079],[.138,-.048],
    [.143,-.019],[.153,-.014],[.153,0],[.129,0],[.126,-.035],[.104,-.066],[.069,-.076],[.031,-.059],[.014,0]],zinc,0x979f9f,5),
  descente:pipe,
  collier:()=>{
    const ring=Array.from({length:11},(_,i)=>[.049*Math.cos((i-5)*.51),.049*Math.sin((i-5)*.51)])
    ring.push([-.132,.014],[-.132,-.014])
    return strip(ring,zinc,0x646a67,1).rotateZ(Math.PI/2)
  },
  chaperon:()=>strip([[-.46,0],[.46,0],[.5,.015],[.5,.064],[.474,.079],[0,.145],[-.474,.079],[-.5,.064],[-.5,.015]],stone,0xdecdb0,3),
  chapeau:pillar,chaine:quoin,
  socle:()=>strip([[0,0],[.037,0],[.048,.08],[.048,.92],[.04,1],[0,1]],stone,0xdac6a6),
  bandeau:()=>strip([[0,-.071],[.039,-.071],[.064,-.048],[.064,.012],[.086,.027],[.086,.059],[0,.077]],stone,0xead8b8,7)
}

// One instance stream per section, shared between the driver and the sun.
// The map is immutable. Repack only when crossing a 16 m cell boundary,
// with a capacity computed from the actual densest neighbourhood.
function catalogue(stage,material){
  const groups=new Map(),cell=16
  const key=(x,z)=>floor(x/cell)+65536*floor(z/cell)
  const matrix=new T.Matrix4()
  function put(name,p,x,y,z){
    matrix.makeBasis(x,y,z).setPosition(p)
    let group=groups.get(name)
    if(!group)groups.set(name,group=new Map())
    const id=key(p.x+x.x*.5,p.z+x.z*.5)
    let row=group.get(id)
    if(!row)group.set(id,row=[])
    matrix.toArray(row,row.length)
  }
  function install(){
    const streams=[]
    for(const [name,group] of groups){
      const radius=name==='collier'?3:['chaine','socle','bandeau'].includes(name)?5:6
      const offsets=[],counts=new Map()
      for(let x=-radius;x<=radius;x++)for(let z=-radius;z<=radius;z++)
        if(x*x+z*z<=radius*radius)offsets.push(x+65536*z)
      let capacity=0
      for(const [id,row] of group){
        group.set(id,new Float32Array(row))
        for(const q of offsets){
          const n=(counts.get(id+q)??0)+row.length/16
          counts.set(id+q,n);capacity=max(capacity,n)
        }
      }
      const mesh=new T.InstancedMesh(kits[name](),material,capacity)
      mesh.name='Touraine / '+name
      mesh.layers.set(STREET_LAYER)
      mesh.receiveShadow=true
      mesh.castShadow=!['collier','bandeau','descente'].includes(name)
      mesh.matrixAutoUpdate=mesh.frustumCulled=mesh.visible=false
      stage.scene.add(mesh)
      streams.push({mesh,group,offsets})
    }
    let previous
    return {update(eye){
      const id=key(eye.x,eye.z)
      if(id===previous)return
      previous=id
      for(const {mesh,group,offsets} of streams){
        const buffer=mesh.instanceMatrix
        let n=0
        for(const offset of offsets){
          const row=group.get(id+offset)
          if(row){buffer.array.set(row,n);n+=row.length}
        }
        mesh.visible=n>0;mesh.count=n/16
        if(n){
          buffer.clearUpdateRanges();buffer.addUpdateRange(0,n)
          buffer.needsUpdate=true
        }
      }
    }}
  }
  return {put,install}
}

const point=(p,i)=>new V().fromArray(p,i)
const lateral=d=>new V(-d.z,0,d.x).normalize()
const between=(a,b,t)=>a.clone().lerp(b,t)
const move=(a,n,d,y=0)=>a.clone().addScaledVector(n,d).addScaledVector(up,y)
const axis=(a,b)=>b.clone().sub(a)
const plan=p=>p.x+','+p.z
const vertex=p=>plan(p)+','+p.y
const edgeKey=(a,b)=>a<b?a+'|'+b:b+'|'+a
const rgb=(c,k,r,g,b)=>c[k]===r&&c[k+1]===g&&c[k+2]===b

// Work in the facade's own metre frame. An axis-aligned bounding box
// cannot tell an opening from a return on a diagonal corner.
function wall(a,b){
  const d=axis(a,b);d.y=0
  const length=d.length(),u=d.normalize(),n=lateral(u)
  return {a,b,u,n,length,at:t=>between(a,b,t/length),
    along:p=>(p.x-a.x)*u.x+(p.z-a.z)*u.z,
    depth:p=>(p.x-a.x)*n.x+(p.z-a.z)*n.z}
}

// One landmark material can span an entire neighbourhood. Build a lazy
// second level over short runs of adjacent triangles, then test the actual
// survey mesh. Release the index with the rest of the fitting data.
function landmarkClearance(sites){
  const box=new T.Box3(),tri=new T.Triangle(),regions=[]
  for(const {high,box} of sites){
    const rows=[]
    high.traverse(m=>{if(m.worldBox&&m.layers.isEnabled(0))rows.push({m})})
    regions.push({box,rows})
  }
  const step=192
  function prepare(row){
    const {geometry:g,matrixWorld}=row.m
    const position=g.attributes.position
    const p=row.p=new Float32Array(position.count*3)
    copyPositions(p,0,position,matrixWorld)
    const f=row.f=g.index?.array
    row.count=f?f.length:position.count
    row.boxes=[]
    const point=new V()
    for(let i=0;i<row.count;i+=step){
      const bounds=new T.Box3(),end=min(i+step,row.count)
      for(let j=i;j<end;j++)bounds.expandByPoint(point.fromArray(p,3*(f?f[j]:j)))
      row.boxes.push(bounds)
    }
  }
  return (a,b,r,low,high)=>{
    box.setFromPoints([a,b]).expandByScalar(r)
    box.min.y=low;box.max.y=high
    for(const region of regions)if(box.intersectsBox(region.box))for(const row of region.rows){
      if(!box.intersectsBox(row.m.worldBox))continue
      if(!row.boxes)prepare(row)
      const {p,f,boxes,count}=row
      for(let i=0;i<boxes.length;i++){
        if(!box.intersectsBox(boxes[i]))continue
        const end=min((i+1)*step,count)
        for(let j=i*step;j<end;j+=3){
          tri.a.fromArray(p,3*(f?f[j]:j))
          tri.b.fromArray(p,3*(f?f[j+1]:j+1))
          tri.c.fromArray(p,3*(f?f[j+2]:j+2))
          if(box.intersectsTriangle(tri))return false
        }
      }
    }
    return true
  }
}

function survey(stage,net){
  const walls=new Grid(8),openings=new Grid(6),caps=new Grid(6),obstacles=new Grid(6)
  const starts=new Map(),ends=new Map(),faces=[],flashing=new Map(),gutters=new Set()
  const parts=name=>stage.batches.filter(b=>b.obj.name===name).map(b=>b.part)
  const offSite=landmarkClearance(stage.landmarks)
  // Check the actual contact surface under the centre and outer edge
  // of each span. Reject a raised road deck or kerb through the profile.
  const hit={}
  function clear(a,b,r,low,high){
    if(!offSite(a,b,r,low,high))return false
    const dx=b.x-a.x,dz=b.z-a.z,length=hypot(dx,dz)
    const steps=max(1,ceil(length)),scale=r/(length||1)
    for(let i=0;i<=steps;i++)for(let side=-1;side<=1;side++){
      const x=length?a.x+dx*i/steps-side*dz*scale:a.x+side*r
      const z=length?a.z+dz*i/steps+side*dx*scale:a.z+(2*i-1)*r
      const surface=net.contact?.lookup(x,z,low,hit)
      if(surface&&surface.y>=low-.01)return false
    }
    return true
  }
  function pavement(p){
    const hit=net.contact?.lookup(p.x,p.z)
    return hit&&![2,5,7].includes(hit.code)?net.height(p.x,p.z):null
  }
  function block(grid,a,b,lo,hi,r){
    grid.rect(a.x,a.z,b.x,b.z,{a,b,lo,hi,r},r+.64)
  }
  // Project each candidate against all nearby panels, including deep
  // shop signs and shutter leaves, not just windows on the same house.
  function conflicts(w,l,r,low,high,depth,grid=openings,back=0){
    const steps=ceil((r-l)/.9)
    for(let i=0;i<steps;i++){
      const t=l+(r-l)*(i+.5)/steps
      for(const o of grid.at(w.a.x+w.u.x*t,w.a.z+w.u.z*t)){
        if(high<o.lo||low>o.hi)continue
        const u=w.along(o.a),v=w.along(o.b)
        if(min(u,v)>r+o.r||max(u,v)<l-o.r)continue
        const a=w.depth(o.a),b=w.depth(o.b)
        if(min(a,b)<=depth+o.r&&max(a,b)>=-back-o.r)return true
      }
    }
    return false
  }
  for(const {pos:p,uv:q} of parts('houses / facades'))for(let i=0;i<p.length;i+=12){
    const shutter=floor((1-q[i*2/3+1])*4096/384)===2
    const margin=shutter?.027:.158
    block(openings,point(p,i),point(p,i+3),p[i+1]-margin,p[i+7]+margin,margin)
  }
  for(const mat of ['render','stone','gables'])for(const {pos:p,index:f} of parts('houses / '+mat)){
    for(let j=0;j<f.length;){
      const i=f[j]*3
      if(f[j+3]!==f[j]){j+=3;continue}
      j+=6
      const a=point(p,i),b=point(p,i+3),base=min(a.y,b.y)
      a.y=max(a.y,p[i+10]);b.y=max(b.y,p[i+7])
      const w=wall(a,b)
      if(w.length<.05)continue
      w.mat=mat;w.base=base
      walls.rect(a.x,a.z,b.x,b.z,w,.36)
      if(mat==='gables')continue // internal roof steps are not exterior corners
      faces.push(w)
      for(const [map,k] of [[starts,plan(a)],[ends,plan(b)]])
        map.set(k,map.has(k)?null:w)
    }
  }
  for(const {pos:p,color:c,uv:q} of parts('houses / capping')){
    for(let i=0;i<p.length;i+=12){
      const k=i*4/3,a=point(p,i),b=point(p,i+3),e=point(p,i+6),d=point(p,i+9)
      const slate=rgb(c,k,18,22,26),tile=rgb(c,k,64,20,10)
      const seam=rgb(c,k,64,60,51),terra=rgb(c,k,129,44,20)
      if(slate||tile){
        flashing.set(edgeKey(vertex(a),vertex(b)),{a,b,d,e})
      }else if(rgb(c,k,37,42,45)){
        // A valley is stored across the 154 mm pan first, unlike a
        // ridge. Reserve the entire centreline, including both ends.
        block(caps,between(a,b,.5),between(d,e,.5),min(a.y,d.y)-.09,max(a.y,d.y)+.09,.1)
        const u=a.distanceTo(d)/1.75
        q.set([0,2.07,0,2.91,u,2.91,u,2.07],i*2/3)
        continue
      }else if(seam||terra){
        block(caps,d,e,min(a.y,b.y,d.y,e.y)-.09,max(a.y,b.y,d.y,e.y)+.09,.16)
      }else if(!rgb(c,k,59,61,57)&&!rgb(c,k,25,25,25)){
        block(obstacles,a,e,min(a.y,b.y,d.y,e.y),max(a.y,b.y,d.y,e.y),.16)
        continue
      }
      if(!rgb(c,k,25,25,25))tag(q,i,a.distanceTo(b),terra||tile?clay:zinc,seam||terra)
    }
  }
  for(const {pos:p,color:c,uv:q} of parts('houses / gutter')){
    // Flues have triangular end fans among the quads. Their untagged UVs
    // are left alone. Zinc is a run of four parallel surveyed folds.
    for(let i=0;i+47<p.length;i+=3){
      const k=i*4/3
      if(!rgb(c,k,59,61,57)||!rgb(c,k+48,59,61,57)||abs(p[i+10]-p[i+1]+.083)>.002)continue
      const a=point(p,i),b=point(p,i+3)
      gutters.add(edgeKey(plan(a),plan(b)))
      for(let j=i;j<i+48;j+=12)tag(q,j,a.distanceTo(b),zinc)
      i+=45
    }
  }
  return {walls,faces,starts,ends,flashing,parts,gutters,caps,obstacles,openings,clear,offSite,pavement,conflicts,block}
}

// Preserve the source tint and index layout. Encode the physical seam
// spacing in the otherwise unused unit UVs of folded flashing.
function tag(q,i,length,band,ridge=false){
  const u=length/(ridge?.39:1.75),v=(ridge?6:2)+band+.07
  q.set([0,v,u,v,u,v+.84,0,v+.84],i*2/3)
}

// The former downpipe was two open three-face boxes, placed at the
// nominal storey height even on a rake. Retire only that exact pair.
// Keep the original vertex stream and all other moulding faces intact.
function mouldings(s){
  for(const part of s.parts('houses / detail')){
    const {index:f,color:c,pos:p,uv:q}=part
    let write=0
    for(let j=0;j<f.length;){
      const id=f[j],i=id*3,k=id*4
      // Pavement has already located the real top of the plinth. End
      // the chain there, including on rising ground at the opposite end.
      if(q[id*2+1]<-4096&&f[j+1]===id+1){
        const a=point(p,i),b=point(p,i+3),mid=between(a,b,.5)
        for(const w of s.walls.at(mid.x,mid.z)){
          if(w.along(mid)<0||w.along(mid)>w.length||abs(w.depth(mid)-.016)>.002)continue
          if(abs(w.depth(a)-w.depth(b))<.003)w.plinth=p[i+7]
        }
      }
      if(j+35<f.length&&f[j+35]===id+23&&rgb(c,k,40,45,46)&&rgb(c,k+48,8,11,11)
        &&abs(hypot(p[i+3]-p[i],p[i+5]-p[i+2])-.07)<.001
        &&abs(p[i+43]-p[i+37]-.58)<.001){
        j+=36
      }else{
        f[write++]=f[j++];f[write++]=f[j++];f[write++]=f[j++]
      }
    }
    part.index=f.subarray(0,write)
    part.g.i=write
  }
}

function rainwater(s,put,w,a,b){
  const lo=max(.145,w.along(a)+.145),hi=min(w.length-.145,w.along(b)-.145)
  if(hi-lo<1.6)return
  for(const t of [lo,hi,lo+.31,hi-.31]){
    const seat=w.at(t),foot=move(seat,w.n,.132)
    const top=between(a,b,(t-w.along(a))/(w.along(b)-w.along(a)))
    const y=s.pavement(foot)
    if(y===null||top.y-y<1.88||y<w.base-.04||top.y>seat.y+.12)continue
    // Allow a pipe seated on a pavement, never a post in the walking
    // path. The whole offset and shoe remain within the roof projection.
    const rim=s.pavement(move(foot,w.n,.047))
    if(rim===null||abs(rim-y)>.025||!s.offSite(seat,top,.073,y,top.y)||s.conflicts(w,t-.061,t+.061,y,top.y,.42)
      ||s.conflicts(w,t-.083,t+.083,y,top.y,.42,s.obstacles))continue
    foot.y=y
    const elbow=foot.clone();elbow.y=top.y-.245
    put('descente',foot,w.u,axis(foot,elbow),w.n)
    put('descente',elbow,w.u,axis(elbow,top),w.n)
    const n=ceil((elbow.y-y)/2.05)
    for(let i=0;i<=n;i++){
      const collar=between(foot,elbow,.12+.81*i/n)
      put('collier',collar,w.u,new V(0,.044,0),w.n)
    }
    s.block(s.obstacles,foot,foot,y,top.y,.14)
    return
  }
}

function ridgesAndEaves(s,put){
  // Return a folded zinc upstand onto tall party walls. The first pair
  // follows the source facet, the second the opposing pitch. Reverse both
  // the run and its outward normal when the second pitch is higher.
  for(const {pos:p} of s.parts('houses / gables'))for(let i=0;i+11<p.length;i+=12){
    const a=p[i+1]-p[i+10],b=p[i+4]-p[i+7]
    if(a*b<=0||min(abs(a),abs(b))<.32)continue
    const start=point(p,i+(a>0?6:0)),end=point(p,i+(a>0?9:3))
    const w=wall(start,end),lo=min(start.y,end.y),hi=max(start.y,end.y)+.18
    if(w.length<.6||w.length>36||abs(end.y-start.y)>1.65*w.length)continue
    if(!s.clear(start,end,.05,lo,hi)||s.conflicts(w,0,w.length,lo,hi,.06))continue
    put('solin',start,axis(start,end),up,w.n)
  }
  const edges=new Map()
  for(const mat of ['slate','tiles'])for(const {pos:p,normal:n} of s.parts('houses / '+mat)){
    for(let i=0;i<p.length;i+=9){
      const normal=new V().fromArray(n,4*i/3).normalize()
      if(normal.y<.08)continue
      const tri=[point(p,i),point(p,i+3),point(p,i+6)]
      for(let j=0;j<3;j++){
        const a=tri[j],b=tri[(j+1)%3],c=tri[(j+2)%3]
        const id=edgeKey(vertex(a),vertex(b)),other=edges.get(id)
        if(!other){edges.set(id,{a,b,normal});continue}
        edges.delete(id)
        // The opposite facet lies below the extended pitch on a convex
        // fold. Valleys, coplanar triangulation and steps stay open.
        if(other.normal.dot(normal)>=.975||other.normal.dot(axis(a,c))>=-.002)continue
        const w=wall(a,b),length=a.distanceTo(b)
        if(w.length<.23||length>90||abs(a.y-b.y)>w.length*1.65)continue
        const low=min(a.y,b.y),high=max(a.y,b.y)
        if(!s.clear(a,b,.14,low-.13,high+.13))continue
        const count=max(1,round(length/.41)),x=axis(a,b).divideScalar(count)
        const y=w.n.clone().cross(x).normalize()
        for(let k=0;k<count;k++){
          const start=a.clone().addScaledVector(x,k)
          const u=k*w.length/count,v=(k+1)*w.length/count
          const h=start.y+x.y
          if(s.conflicts(w,u,v,min(h,start.y)-.13,max(h,start.y)+.13,.14,s.caps,.14)
            ||s.conflicts(w,u,v,min(h,start.y)-.13,max(h,start.y)+.13,.14,s.obstacles,.14)
            ||s.conflicts(w,u,v,min(h,start.y)-.13,max(h,start.y)+.13,.14,s.openings,.14))continue
          put(mat==='tiles'?'tuile':'ardoise',start,x,y,w.n)
        }
      }
    }
  }
  // Fitted eaves are split at the wall survey cuts, which need not
  // coincide with the Delaunay edges (especially on adjoining roofs).
  for(const [id,cap] of s.flashing)edges.set(id,cap)
  for(const {a,b,d,e,normal} of edges.values()){
    const edge=wall(a,b),mid=between(a,b,.5)
    if(edge.length<.34||edge.length>90||abs(a.y-b.y)>1.65*edge.length)continue
    // A real exterior wall must support the run. Match both elevation
    // and plan, accounting for the 128/167 mm buffered roofs.
    const w=s.walls.at(mid.x,mid.z).find(f=>f.mat!=='gables'&&f.u.dot(edge.u)>.999
      &&f.along(a)>-.34&&f.along(b)<f.length+.34&&f.depth(mid)>-.012&&f.depth(mid)<.215
      &&abs(f.at(f.along(mid)).y-mid.y)<.31)
    if(!w)continue
    const left=d??a,right=e??b
    const run=axis(left,right),low=min(left.y,right.y),high=max(left.y,right.y)
    const old=s.gutters.has(edgeKey(plan(left),plan(right)))
    const level=abs(run.y)<edge.length*.18&&(d?d.y<a.y-.012:normal.dot(w.n)>.08)
    if(!s.clear(left,right,.22,low-.27,high+.04))continue
    if(old)rainwater(s,put,w,move(left,w.n,.095,-.078),move(right,w.n,.095,-.078))
    // Test the swept rake against openings at their own elevations.
    // A window up by the peak may still clear the sloped verge easily.
    const steps=ceil(abs(run.y)/.075)+1
    const start=w.along(left),stride=(w.along(right)-start)/steps
    let blocked=false
    for(let k=0;k<steps;k++){
      const u=start+k*stride,y=left.y+run.y*k/steps,h=y+run.y/steps
      if(s.conflicts(w,u,u+stride,min(y,h)-.2,max(y,h),.38)){
        blocked=true;break
      }
    }
    if(blocked)continue
    let drop=.19
    if(d){
      // The surveyed 100 mm metal face stops at this arris. Return
      // the timber fillet under it instead of putting a second face over it.
      // The short 126 mm projection can already have a 99 mm stone
      // moulding underneath. Keep the fillet inside its outer 22 mm.
      const depth=w.depth(left)
      put('larmier',move(left,up,-.1),run,up,depth<.15?w.n.clone().multiplyScalar(.26):w.n)
      if((old||level)&&w.mat==='render'&&w.depth(left)>.184&&low-w.base>4
        &&!s.conflicts(w,0,w.length,low-.27,high,.14)){
        put('corniche',move(a,up,left.y-a.y-.1),run,up,w.n)
        drop=.26
      }
    }else{
      // Fitted flashing may be divided differently from the triangles.
      // Never lay a new board on an unbuffered fitted roof.
      if(w.depth(mid)<.1)continue
      put('rive',left,run,up,w.n)
    }
    // Reserve room for the stone header below the lower of the two
    // cornice ends, including the first 56 cm of any falling rake.
    const fall=run.y*min(1,.56/edge.length)
    w.headL=left.y+min(0,fall)-drop
    w.headR=right.y-max(0,fall)-drop
    if(old||!level)continue
    const offset=d?0:.055
    put('gouttiere',move(left,w.n,offset,-.009),run,up,w.n)
    const seat=p=>move(p,w.n,offset+.071,-.1)
    rainwater(s,put,w,seat(left),seat(right))
  }
}

// Exterior corners only. The two measured wall tangents form the axes
// of one L-shaped stone. A recessed joint and alternating headers avoid
// both coplanar returns and a continuous vertical seam down the arris.
function masonry(s,put){
  for(const [key,w] of s.starts){
    const prev=s.ends.get(key)
    if(!w||!prev||w.mat!=='render'||prev.mat!=='render'||w.length<.88||prev.length<.88)continue
    if(prev.u.dot(w.n)<.965||abs(w.a.y-prev.b.y)>.16)continue
    const a=w.a,ground=s.pavement(a)
    if(ground===null||ground<max(w.base,prev.base)-.025)continue
    const top=min(w.headL??w.a.y-.27,prev.headR??prev.b.y-.27)
    const bottom=max(ground+.07,prev.plinth??0,w.plinth??0),height=top-bottom
    if(height<3.15||height>15||bottom>ground+.89)continue
    const span=(f,reverse)=>{
      for(const size of [.56,.425,.32,.222]){
        const end=reverse?f.length:0
        const other=f.at(end+(reverse?-size:size))
        if(!s.conflicts(f,end-(reverse?size:.045),end+(reverse?.045:size),bottom,top,.09)
          &&s.clear(a,other,.065,bottom,top))return size
      }
      return 0
    }
    const l=span(prev,true),r=span(w,false)
    if(!l||!r)continue
    // On a slope the uphill plinth can meet the corner a half course
    // higher. Seat the first header on a cut stone on the lower face.
    for(const f of [prev,w]){
      if(f.plinth==null||bottom-f.plinth<.065||bottom-f.plinth>.37)continue
      const from=f===prev?f.length-l:-.014,to=f===prev?f.length+.014:r*.63
      const p=f.at(from),q=f.at(to)
      if(s.conflicts(f,from,to,f.plinth,bottom,.09)||!s.clear(p,q,.055,f.plinth,bottom))continue
      p.y=f.plinth
      put('socle',p,f.u.clone().multiplyScalar(to-from),new V(0,bottom-p.y-.004,0),f.n)
    }
    const courses=round(height/.34),rise=height/courses
    for(let i=0;i<courses;i++){
      const anchor=new V(a.x,bottom+rise*i,a.z)
      const x=prev.u.clone().multiplyScalar(-l*(i%2?.63:1))
      const z=w.u.clone().multiplyScalar(r*(i%2?1:.63))
      put('chaine',anchor,x,new V(0,rise-.005,0),z)
    }
    prev.end=l;w.start=r
  }
  // Rejoin a gable split at the ridge before choosing a string course.
  // Stop at a change of direction or a step down onto a lower wing.
  const runs=[],starts=new Map(),ends=new Map()
  const straight=(a,b)=>a&&b&&a.mat===b.mat&&a.u.dot(b.u)>.99999
    &&abs(a.base-b.base)<.02&&abs(a.b.y-b.a.y)<.22
  for(const first of s.faces){
    if(first.mat!=='render'||straight(s.ends.get(plan(first.a)),first))continue
    let last=first,limit=min(first.a.y,first.b.y)
    while(straight(last,s.starts.get(plan(last.b)))){
      last=s.starts.get(plan(last.b));limit=min(limit,last.a.y,last.b.y)
    }
    const w=wall(first.a,last.b)
    w.base=first.base;w.start=first.start;w.end=last.end;w.limit=limit
    const {a,b,length}=w
    if(length<2.1||length>28||limit-w.base<5.55)continue
    starts.set(plan(a),w);ends.set(plan(b),w);runs.push(w)
    // Pick the gap above a real row of window heads. Continue across a
    // blind return only at the same storey datum as its adjoining facade.
    const rows=[]
    for(let i=0;i<length;i+=2){
      const p=w.at(i)
      for(const o of s.openings.at(p.x,p.z)){
        if(abs(w.depth(o.a))>.12||abs(w.depth(o.b))>.12||w.along(o.a)<-.01||w.along(o.b)>length+.01)continue
        const y=o.hi+.24
        if(y>w.base+2.7&&y<limit-1.04&&!rows.some(v=>abs(v-y)<.54))rows.push(y)
      }
    }
    w.rows=rows.filter(y=>!s.conflicts(w,0,length,y-.09,y+.09,.12))
  }
  for(const w of runs){
    let rows=w.rows
    if(!rows.length)rows=ends.get(plan(w.a))?.rows
    if(!rows?.length)rows=starts.get(plan(w.b))?.rows??[]
    for(const y of rows){
      const l=w.start??0,r=w.length-(w.end??0)
      if(y<w.base+2.7||y>w.limit-.54||s.conflicts(w,l,r,y-.09,y+.09,.12)
        ||!s.clear(w.a,w.b,.11,y-.09,y+.09))continue
      const start=w.at(l);start.y=y
      put('bandeau',start,w.u.clone().multiplyScalar(r-l),up,w.n)
    }
  }
}

function boundaries(s,put){
  const piers=[],runs=[],heads=new Grid(2)
  for(const mat of ['gardenWall','rubble'])for(const {pos:p} of s.parts('enclosures / '+mat)){
    // Each survey prism has four returns and a lid. Identify the measured
    // 89 mm coping bed and 92 mm pier tablet, excluding fence footings,
    // the buried plinth and the narrow shadow mould below each tablet.
    for(let i=60;i+59<p.length;i+=60){
      const thickness=p[i+10]-p[i+1]
      const pier=abs(thickness-.092)<.0002
      if(!pier&&abs(thickness-.089)>.0002)continue
      const j=i+48,a=between(point(p,j),point(p,j+3),.5),b=between(point(p,j+6),point(p,j+9),.5)
      const width=hypot(p[j+3]-p[j],p[j+5]-p[j+2]),w=wall(a,b)
      const bed=between(point(p,j-60),point(p,j-54),.5)
      const mid=between(a,b,.5)
      if(hypot(mid.x-bed.x,mid.z-bed.z)>.002||abs(mid.y-bed.y-(pier?.082:.061))>.002)continue
      const low=min(a.y,b.y),high=max(a.y,b.y)+.22,r=width*.5+.042
      if(width<.14||width>.85||!s.clear(a,b,r,low,high)
        ||s.conflicts(w,-.04,w.length+.04,low,high,r,s.openings,r)
        ||s.conflicts(w,-.04,w.length+.04,low,high,r,s.obstacles,r))continue
      if(pier){
        if(abs(width-w.length)<.002&&width>.29&&width<.55)piers.push({mid,w,width})
      }else if(w.length>.48&&abs(a.y-b.y)<w.length*.55)runs.push({w,width})
    }
  }
  // Shared gate / wall ends can carry two overlapping survey tablets.
  // Crown the highest support once. Stop the coping at the pier shaft.
  piers.sort((a,b)=>b.mid.y-a.mid.y)
  for(const {mid,w,width} of piers){
    const r=width*.5+.039
    if(heads.at(mid.x,mid.z).some(o=>hypot(o.mid.x-mid.x,o.mid.z-mid.z)<r+o.r))continue
    heads.rect(mid.x,mid.z,mid.x,mid.z,{mid,r},.96)
    put('chapeau',mid,w.u.clone().multiplyScalar(2*r),up,w.n.clone().multiplyScalar(2*r))
  }
  for(const {w,width} of runs){
    let l=.002,r=w.length-.002
    for(const p of [w.a,w.b])for(const o of heads.at(p.x,p.z)){
      if(abs(w.depth(o.mid))>width*.5+o.r)continue
      const t=w.along(o.mid)
      if(t<-.5||t>w.length+.5)continue
      if(t<w.length*.5)l=max(l,t+o.r-.065)
      else r=min(r,t-o.r+.065)
    }
    if(r-l<.23)continue
    const a=w.at(l),b=w.at(r)
    put('chaperon',a,axis(a,b),up,w.n.clone().multiplyScalar(width+.073))
  }
}

export function dressResidential(stage,net){
  const sheet=trimSheet(),s=survey(stage,net)
  const {put,install}=catalogue(stage,finish(stage,sheet,'taille'))
  mouldings(s)
  ridgesAndEaves(s,put)
  masonry(s,put)
  boundaries(s,put)
  for(const key of ['fretwork','gutter','capping']){
    const source=stage.mats[key]
    if(!source)continue
    const m=finish(stage,sheet,key)
    stage.mats[key]=m
    for(const {obj} of stage.batches)if(obj.material===source)obj.material=m
  }
  return install()
}
