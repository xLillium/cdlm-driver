import {surveySteps} from './survey-steps.js'
import {layFlight,walkLanding} from './stone-steps.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {uv,vec2,vec3,float,fwidth,dFdx,dFdy,dot,normalMap,normalViewGeometry,normalWorldGeometry,
  positionViewDirection,positionWorld,texture,mix,smoothstep} from 'three/tsl'
import {Grid,clamp,random} from './math.js'
import {STREET_LAYER} from './survey.js'
import {copyPositions} from './landmark-streams.js'
import {footprints} from './grass.js'

const {min,max,abs,hypot,floor,round,ceil}=Math
const V=T.Vector3,up=new V(0,1,0)
const zinc=0,clay=1,stone=2,iron=3

function trimSheet([albedo,relief]){
  const n=256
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
  const active=existing?uv().y.abs().greaterThan(1.5).select(1,0):float(1)
  const fired=existing?uv().y.lessThan(-1.5).select(1,0):float(0)
  const ridge=kind==='capping'?uv().y.greaterThan(5).select(1,0):float(0)
  const t=existing?uv().y.sub(2).sub(ridge.mul(4)).max(0):uv().y
  const band=gate?float(iron):mix(t.floor(),stone,fired)
  // Keep the chisel grain at one physical scale on long courses, narrow
  // pier tops and headers of alternating length. Derive before wrapping.
  const n=normalWorldGeometry.abs()
  const plane=n.y.greaterThan(.75).select(p.xz,vec2(n.x.greaterThan(n.z).select(p.z,p.x),p.y))
  const local=vec2(uv().x,t.fract())
  const s=gate?plane.mul(2.4):band.equal(stone).select(plane.mul(1.83),local)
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
    // Alternate stretcher courses only on the terracotta shafts. Fade
    // each joint over its own pixel footprint before it can sparkle.
    const course=plane.y.mul(13),bond=plane.x.mul(4.39).add(course.floor().mul(.5))
    const beds=vec2(bond,course).add(.5).fract().sub(.5)
    const footprint=fwidth(plane).mul(vec2(4.39,13)).max(.003)
    const line=smoothstep(vec2(.006,.026),footprint.add(vec2(.036,.09)),beds.abs()).oneMinus()
      .mul(smoothstep(vec2(.12),vec2(.49),footprint).oneMinus())
    const brick=uv().y.lessThan(-3).select(1,0).mul(n.y.oneMinus())
    bevel=bevel.add(line.mul(beds.sign()).mul(brick.mul(.17)))
    mortar=mortar.max(line.x.max(line.y).mul(brick))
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
  let tone=hue.mul(patina).mul(wet.mul(-.11).add(gate?1.31:1)).mul(edge.mul(.55).add(1))
  let ageing=float(0)
  if(!gate){
    // Sample the rolled zinc grain independently of the loft UV. Its
    // long axis stays vertical through elbows, collars and quoin courses.
    const along=n.x.greaterThan(n.z).select(p.z,p.x)
    const flow=vec2(along.mul(1.37),p.y.mul(.087))
    const at=vec2(flow.x,flow.y.fract().mul(.195).add(.0275))
    const run=texture(sheet[0],at).grad(dFdx(flow).mul(scale),dFdy(flow).mul(scale))
    const tarnish=run.g.sub(.5).mul(1.83).add(b.r.sub(.5).mul(.47))
    const face=n.y.mul(-.68).add(1)
    const exposed=band.equal(zinc).select(1,0)
    const lime=band.equal(stone).and(fired.lessThan(.5)).select(1,0)
    const track=smoothstep(.12,.79,tarnish).oneMinus().mul(face)
    const oxide=track.mul(exposed)
    const drip=track.mul(lime).mul(normalWorldGeometry.y.max(0).mul(-.68).add(1))
    tone=tone.mul(vec3(.158,.071,.026).mul(oxide).add(vec3(.117,.139,.149).mul(drip)).oneMinus())
    ageing=oxide.mul(.166).add(drip.mul(.046)).sub(track.mul(wet).mul(.104).mul(exposed.add(lime)))
  }
  m.colorNode=mix(vec3(1),mix(tone,vec3(1.46,1.31,1.12),mortar),active)
  m.aoNode=mix(float(1),b.a,active).mul(mortar.mul(-.27).add(1))
  m.metalnessNode=b.b.mul(active).mul(mortar.oneMinus())
  m.roughnessNode=mix(float(.79),a.a.add(ageing),active).sub(wet.mul(.09)).sub(edge.mul(.06)).add(aa)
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
function letterbox(){
  // Folded return on the lid, recessed flap, porcelain name slip and
  // circular escutcheon. Local zero is the rear fixing plane on the pier.
  const rail=(width,profile,band,color)=>loft([[-width,profile],[width,profile]],band,color,3)
  const lock=Array.from({length:10},(_,i)=>[.011*Math.cos(.2*Math.PI*i),.011*Math.sin(.2*Math.PI*i)])
  return mergeGeometries([
    rail(.144,[[0,-.146],[.118,-.146],[.126,-.138],[.126,.137],[0,.137]],iron,0x354845),
    rail(.154,[[-.001,.134],[.139,.119],[.143,.127],[.143,.14],[0,.156]],iron,0x455b57),
    rail(.118,[[.126,.036],[.129,.036],[.129,.083],[.126,.083]],iron,0x171c1a),
    rail(.119,[[.126,.046],[.149,.048],[.146,.055],[.126,.087]],zinc,0xa9aea4),
    rail(.068,[[.126,-.042],[.132,-.04],[.132,-.013],[.126,-.013]],stone,0xf3ebd7),
    loft([[.126,lock],[.136,lock]],zinc,0xc0ad7b).rotateY(-Math.PI/2).translate(0,-.095,0)
  ])
}
function tread(){
  // A shallow dip and a rubbed, broken arris down the line of travel.
  const section=wear=>[[0,-1],[1,-1],[1,-.168],[1.026,-.143],[1.034-wear,-.121],
    [1.034-wear,-.029-wear],[1.01-wear,-wear],[.013,0],[0,-.021]]
  const g=loft([[0,section(0),.78],[.12,section(.002),.95],[.42,section(.009)],
    [.61,section(.012),1.04],[.87,section(.003),.96],[1,section(0),.78]],stone,0xe5d6bd,3)
  const {color,position}=g.attributes
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    const gain=y<-.9?.54:y<-.14?.76:y<-.12?.92:1
    color.setXYZ(i,color.getX(i)*gain,color.getY(i)*gain,color.getZ(i)*gain)
  }
  return g
}

// The measured lucarnes have a 1.20 m stone front and a 1.52 m folded
// roof. Return the zinc over the exposed rear arris as well as the front.
// One instance contains the two drips, rolled crown and standing seams.
function dormerCap(){
  const across=(profile,band,color,a=-1.16,b=.8)=>loft([[a,profile],[b,profile]],band,color,2)
    .rotateY(-Math.PI/2)
  const pieces=[across([[-.064,.617],[0,.655],[.064,.617],[.069,.636],[.023,.702],
    [0,.713],[-.023,.702],[-.069,.636]],zinc,0x899093)]
  for(const sign of [-1,1]){
    const side=profile=>sign<0?profile:profile.map(([x,y])=>[-x,y]).reverse()
    pieces.push(across(side([[.593,-.088],[.627,-.088],[.648,-.053],[.652,.001],
      [.613,.076],[.593,.076]]),stone,0xe5d6bc,-.59,.59))
    pieces.push(across(side([[.713,-.061],[.747,-.109],[.771,-.103],[.771,-.059],
      [.735,-.034],[.712,-.034]]),zinc,0x757e83))
    for(const z of [-1.144,-.622,-.102,.421,.778]){
      const fold=y=>[[z-.017,y-.013],[z+.017,y-.013],[z+.014,y+.022],[z,y+.03],[z-.014,y+.022]]
      const rings=[[0,fold(.68)],[.756*sign,fold(-.066)]]
      pieces.push(loft(sign>0?rings:rings.reverse(),zinc,0x7d8486))
    }
  }
  return mergeGeometries(pieces)
}
const kits={
  boite:letterbox,
  marche:tread,
  limon:()=>loft([[0,[[0,-1],[1,-1],[1,-.05],[.97,-.026],[0,-.026]],.78],
    [.105,[[0,-1],[1,-1],[1,-.05],[.97,0],[0,0]]],
    [.895,[[0,-1],[1,-1],[1,-.05],[.97,0],[0,0]]],
    [1,[[0,-1],[1,-1],[1,-.05],[.97,-.026],[0,-.026]],.78]],stone,0xd7c6a9),
  lucarne:dormerCap,
  ardoise:()=>ridge(false),tuile:()=>ridge(true),
  solin:()=>strip([[-.003,-.012],[.023,-.012],[.023,.133],[.041,.149],
    [.041,.169],[.017,.18],[-.003,.18]],zinc,0x777e81,5),
  bavette:()=>strip([[-.004,-.043],[.087,-.043],[.087,.008],[.079,.018],
    [.017,.022],[.017,.122],[.03,.136],[.023,.147],[-.004,.147]],zinc,0x858d92,3),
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
function catalogue(stage,material,groups=new Map()){
  const cell=16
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
        if(!(row instanceof Float32Array))group.set(id,new Float32Array(row))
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
    return {meshes:streams.map(({mesh})=>mesh),update(eye){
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
  return {put,install,groups}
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
const paired=(f,j)=>f[j+1]===f[j]+1&&f[j+2]===f[j]+2&&f[j+3]===f[j]&&f[j+4]===f[j+2]&&f[j+5]===f[j]+3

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
function meshRow(mesh,cache){
  if(cache.has(mesh))return cache.get(mesh)
  const box=mesh.worldBox??new T.Box3().setFromObject(mesh,true)
  const row={box,mesh,f:mesh.geometry.index?.array}
  cache.set(mesh,row)
  return row
}

function prepareTriangles(row){
  if(row.mesh){
    const a=row.mesh.geometry.attributes.position
    row.p=new Float32Array(3*a.count)
    copyPositions(row.p,0,a,row.mesh.matrixWorld)
  }
  const {p,f}=row,count=f?.length??p.length/3,step=192,point=new V()
  row.spans=[]
  for(let i=0;i<count;i+=step){
    const box=new T.Box3(),end=min(i+step,count)
    for(let j=i;j<end;j++)box.expandByPoint(point.fromArray(p,3*(f?f[j]:j)))
    row.spans.push({box,i,end})
  }
}

function landmarkClearance(sites,cache){
  const box=new T.Box3(),tri=new T.Triangle(),regions=[]
  for(const {high,box} of sites){
    const rows=[]
    high.traverse(m=>{if(m.worldBox&&m.layers.isEnabled(0))rows.push(meshRow(m,cache))})
    regions.push({box,rows})
  }
  return (a,b,r,low,high)=>{
    box.setFromPoints([a,b]).expandByScalar(r)
    box.min.y=low;box.max.y=high
    for(const region of regions)if(box.intersectsBox(region.box))for(const row of region.rows){
      if(!box.intersectsBox(row.box))continue
      if(!row.spans)prepareTriangles(row)
      const {p,f}=row
      for(const {box:span,i,end} of row.spans){
        if(!box.intersectsBox(span))continue
        for(let j=i;j<end;j+=3){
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
  const cache=new WeakMap(),offSite=landmarkClearance(stage.landmarks,cache)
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
      if(f[j+3]!==f[j]||mat==='gables'&&!paired(f,j)){j+=3;continue}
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
      }else if(rgb(c,k,33,28,25))continue // retired horizontal lead sleeve
      else if(!rgb(c,k,59,61,57)&&!rgb(c,k,25,25,25)){
        const brick=c[k]>c[k+1]*2
        for(let j=0;j<4;j++)q[i*2/3+2*j+1]=brick?-4:-2
        block(obstacles,a,e,min(a.y,b.y,d.y,e.y),max(a.y,b.y,d.y,e.y),.16)
        continue
      }
      if(!rgb(c,k,25,25,25))tag(q,i,a.distanceTo(b),terra||tile?clay:zinc,seam||terra)
    }
  }
  for(const {pos:p,color:c,uv:q} of parts('houses / gutter')){
    // Turned pots have triangular end fans among the quads. Preserve
    // the dark flue opening. Zinc is a run of four parallel folds.
    for(let i=0;i<c.length;i+=4)if(rgb(c,i,81,25,9)||rgb(c,i,110,39,16))q[i/2+1]=-2
    for(let i=0;i+47<p.length;i+=3){
      const k=i*4/3
      if(!rgb(c,k,59,61,57)||!rgb(c,k+48,59,61,57)||abs(p[i+10]-p[i+1]+.083)>.002)continue
      const a=point(p,i),b=point(p,i+3)
      gutters.add(edgeKey(plan(a),plan(b)))
      for(let j=i;j<i+48;j+=12)tag(q,j,a.distanceTo(b),zinc)
      i+=45
    }
  }
  return {walls,faces,starts,ends,flashing,parts,gutters,caps,obstacles,openings,clear,offSite,pavement,conflicts,block,cache}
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

async function ridgesAndEaves(s,put,yieldFrame){
  // Return a folded zinc upstand onto tall party walls. The first pair
  // follows the source facet, the second the opposing pitch. Reverse both
  // the run and its outward normal when the second pitch is higher.
  for(const {pos:p,index:f} of s.parts('houses / gables'))for(let j=0;j+5<f.length;j+=3){
    if(!paired(f,j))continue
    const i=3*f[j]
    j+=3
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
    await yieldFrame()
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
  let count=0
  for(const {a,b,d,e,normal} of edges.values()){
    if(++count%256===0)await yieldFrame()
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
  const gates=[]
  for(const {mid,w,width} of piers){
    const r=width*.5+.039
    if(heads.at(mid.x,mid.z).some(o=>hypot(o.mid.x-mid.x,o.mid.z-mid.z)<r+o.r))continue
    heads.rect(mid.x,mid.z,mid.x,mid.z,{mid,r},.96)
    if(abs(width-.324)<.001)gates.push({mid,w})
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
  return gates
}

// Test the complete volume in its own axes. Resolve all indexed faces
// (including triangle soups) and both landmark LODs. A lazy second level
// keeps a street-length batch from requiring a scan at each front door.
export function plotClearance(stage,net,cache=new WeakMap()){
  const grid=new Grid(12),reserved=new Grid(4),inside=footprints(net.map)
  const add=(box,item)=>grid.rect(box.min.x,box.min.z,box.max.x,box.max.z,item,3.5)
  const seen=new Set(),tiles=new Set(net.contact.tiles)
  function register(part,box){
    // Land/vista is the decimated copy of the ground, also a support
    // surface. Roads, kerbs, walls and the building skyline remain solid.
    if(part.g.m==='ground'||part.g.m==='vista'||seen.has(part))return
    seen.add(part)
    const surface=tiles.has(part)||['sidewalk','road','paving','kerb','cobbles','path','gravel','parking'].includes(part.g.m)
    add(box,{box,p:part.pos,f:part.index,surface,walk:part.g.m==='sidewalk'||part.g.m==='kerb'})
  }
  for(const {part,box} of stage.batches)register(part,box)
  for(const {x,z} of net.map.parked??[]){
    const box=new T.Box3(new V(x-3,-Infinity,z-3),new V(x+3,Infinity,z+3))
    add(box,{box,occupied:true})
  }
  for(const part of tiles)if(!seen.has(part)&&part.g.m!=='ground')register(part,new T.Box3().setFromArray(part.pos))
  for(const {high,low} of stage.landmarks)for(const model of [high,low])model?.traverse(mesh=>{
    if(!mesh.isMesh)return
    const row=meshRow(mesh,cache)
    add(row.box,row)
  })
  for(const q of net.map.quarters??[])for(const {ring,base,top} of q.solids){
    const p=[],f=[]
    for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],a=2*i,b=(a+2)%(2*ring.length)
      p.push(x,base,z,x,top,z)
      f.push(a,b,b+1,a,b+1,a+1)
    }
    const box=new T.Box3().setFromArray(p)
    add(box,{box,p,f})
  }
  const crowns=stage.plants?.groups.map(tiers=>{
    const box=new T.Box3()
    for(const {meshes} of tiers)for(const {geometry:g} of meshes){
      if(!g.boundingBox)g.computeBoundingBox()
      box.union(g.boundingBox)
    }
    return box
  })
  for(const cell of stage.plants?.cells.values()??[])for(const row of cell){
    const box=crowns[row.group].clone().applyMatrix4(row.matrix).expandByScalar(.08)
    add(box,{box,occupied:true})
  }
  const tri=new T.Triangle(),local=new T.Box3(),bounds=new T.Box3()
  const accepted=new T.Box3()
  function clear(c,u,n,w,d,lo,hi,pad,landing=false){
    const x=abs(u.x)*w+abs(n.x)*d,z=abs(u.z)*w+abs(n.z)*d
    const apron=pad*(abs(u.x)+abs(n.x))
    if(!Number.isFinite(lo+hi)||max(x,z)+apron>3.5||inside(c.x,c.z))return false
    bounds.min.set(c.x-x,lo,c.z-z);bounds.max.set(c.x+x,hi,c.z+z)
    for(const box of reserved.at(c.x,c.z))if(box.intersectsBox(bounds))return false
    const margin=bounds.clone().expandByScalar(apron)
    margin.min.y-=1.5
    function vertex(v,p,j){
      const dx=p[j]-c.x,dz=p[j+2]-c.z
      v.set(dx*u.x+dz*u.z,p[j+1],dx*n.x+dz*n.z)
    }
    for(const row of grid.at(c.x,c.z)){
      const test=row.surface?margin:bounds
      if(!test.intersectsBox(row.box))continue
      if(row.occupied)return false
      if(!row.spans)prepareTriangles(row)
      const {p,f}=row,r=row.surface?pad:0
      local.min.set(-w-r,test.min.y,-d-r);local.max.set(w+r,test.max.y,d+r)
      // The pavement's buried retaining face is in the kerb stream.
      // Admit only the measured toe joint, never a kerb across the run.
      if(landing&&row.walk)local.max.z-=Math.abs(landing.skew)+.035
      for(const {box,i,end} of row.spans)if(test.intersectsBox(box)){
        for(let j=i;j<end;j+=3){
          vertex(tri.a,p,3*(f?f[j]:j))
          vertex(tri.b,p,3*(f?f[j+1]:j+1))
          vertex(tri.c,p,3*(f?f[j+2]:j+2))
          const {a,b,c}=tri
          if(min(a.x,b.x,c.x)>w+r||max(a.x,b.x,c.x)<-w-r||min(a.z,b.z,c.z)>d+r||
            max(a.z,b.z,c.z)<-d-r||min(a.y,b.y,c.y)>test.max.y||max(a.y,b.y,c.y)<test.min.y)continue
          if(local.intersectsTriangle(tri))return false
        }
      }
    }
    // Sample road contact even below a wall-mounted fitting. The exact
    // triangle test above catches thin crossings between contact probes.
    const hit={},nx=ceil(2*w/.19),nz=ceil(2*d/.19)
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const a=(2*i/nx-1)*w,b=(2*j/nz-1)*d
      const x=c.x+u.x*a+n.x*b,z=c.z+u.z*a+n.z*b
      const code=net.contact.lookup(x,z,null,hit)?.code
      if((code!==1&&!(landing&&code===4))||net.deckAt(x,z)||net.water[net.index(x,z)])return false
      if(net.floorAt(x,z,hit.y)>hit.y+.02)return false
      for(const t of net.trees.at(x,z))if(hypot(x-t.x,z-t.z)<t.r+.17)return false
    }
    accepted.copy(bounds)
    return true
  }
  function reserve(){
    const b=accepted.clone().expandByScalar(.08)
    reserved.rect(b.min.x,b.min.z,b.max.x,b.max.z,b,3.5)
  }
  return {clear,reserve,crowns,reserved}
}

// The inset sill is a separate Wall.block, 165 mm from the render and
// 142 mm beyond the door card. Recover it from the triangles so an
// untrimmed entrance can also have a landing flush against the wall.
export function frontGardens(stage,net,s,put,gates,yieldFrame,shrubs){
  return surveySteps(gardenSteps(stage,net,s,put,gates,shrubs),yieldFrame)
}
function* gardenSteps(stage,net,s,put,gates,shrubs){
  let count=0
  const fit=plotClearance(stage,net,s.cache),thresholds=new Grid(3),doors=new Grid(4)
  const stats={stoops:0,treads:0,postboxes:0,shrubs:0}
  const gardens=[]
  for(const {pos:p,index:f} of s.parts('houses / detail')){
    for(let i=0;i+5<f.length;i+=3){
      const j=3*f[i]
      if(!paired(f,i)||abs(p[j+7]-p[j+1]-.108)>.001)continue
      const mid=between(point(p,j),point(p,j+3),.5)
      thresholds.rect(mid.x,mid.z,mid.x,mid.z,mid,.25)
    }
  }
  for(const {pos:p,uv:q} of s.parts('houses / facades'))for(let i=0;i<p.length;i+=12){
    if(++count%256===0)yield
    if(floor((1-q[i*2/3+1])*4096/384)!==1||p[i+7]-p[i+1]<1.76)continue
    const w=wall(point(p,i),point(p,i+3)),{u,n}=w
    const door=w.at(w.length*.5)
    doors.rect(door.x,door.z,door.x,door.z,door,3.5)
    if(w.length<.8||w.length>1.28)continue
    const sill=thresholds.at(door.x,door.z).some(a=>move(door,n,.142,-.082).distanceTo(a)<.002)
    const start=sill?.143:-.021,level=door.y+(sill?.014:-.025),width=w.length+.265
    const at=(d,t=0)=>move(move(door,n,d),u,t)
    const height=p=>net.contact.lookup(p.x,p.z)?.y
    const tread=.295,landing=.56
    const drop=level-height(at(start+landing))
    if(!(drop>.139&&drop<1.17))continue
    // Continue down a bank until the slope eases. Then back off whole
    // courses until even the nosing clears the walk and its root joint.
    const cross=d=>[-.5,0,.5].map(t=>height(at(start+d,t*width)))
    const rows=[cross(0)],options=[]
    for(let count=1;count<=7;count++){
      const run=landing+(count-1)*tread,front=cross(run)
      if(!front.every(Number.isFinite)||max(...front)-min(...front)>.186)break
      if(options.length&&rows.at(-1)[1]-front[1]<.066)break
      rows.push(front)
      const rise=(level-front[1])/count
      if(rise>.107&&rise<.187&&rows.every((row,i)=>max(...row)<=level-i*rise+.102))
        options.push({count,run,rise})
    }
    for(const {count,run,rise} of options.reverse()){
      let beds=rows.slice(0,count).map((back,i)=>min(...back,...rows[i+1])-.125)
      const base=min(...beds)
      const mid=at(start+run*.5+.01)
      if(!fit.clear(mid,u,n,width*.5,run*.5+.01,base,level,.14))continue
      // Retain a plain flight where the door or an overhang would
      // intersect raised cheeks. Never sacrifice a surveyed entrance.
      const cheeks=count>=3&&fit.clear(mid,u,n,width*.5,run*.5+.01,base,level+.092,.14)
      const high=level+(cheeks?.092:0)
      const origin=(d,t)=>at(start+d,t)
      let walk=walkLanding(net.contact,origin,width,run,level,count)
      if(walk){
        const going=tread+walk.extra/(count-1)
        const footings=beds.map((bed,i)=>min(bed,...cross(landing+i*going).map(y=>y-.125)))
        const half=(run+walk.extra+.02)*.5
        if(fit.clear(at(start+half),u,n,width*.5,half,min(...footings,walk.bed),high,0,walk))
          beds=footings
        else walk=null
      }
      fit.reserve()
      layFlight(put,origin,u,n,{width,landing,tread,level,beds,rise:walk?.rise??rise,walk,cheeks})
      gardens.push(w)
      stats.stoops++;stats.treads+=count
      break
    }
  }
  // Apartment entrance volumes and garden portals include their own
  // approach space, even where no concrete walk was mapped.
  for(const q of net.map.quarters??[])for(const {name,ring} of q.solids)
    if(name==='Hall'||name==='Portail')for(const [x,z] of ring)
      doors.rect(x,z,x,z,{x,z},3.5)
  const nearDoor=(p,r)=>doors.at(p.x,p.z).some(d=>hypot(d.x-p.x,d.z-p.z)<r)
  const mail=new Grid(5)
  for(const {mid,w} of gates){
    if(++count%32===0)yield
    if(nearDoor(mid,2.4)||mail.at(mid.x,mid.z).some(a=>a.distanceTo(mid)<5))continue
    const road=net.nearest(mid.x,mid.z,{byEdge:true})
    if(!road||road.edge>7)continue
    const side=Math.sign(w.depth(road)),u=w.u.clone().multiplyScalar(side),n=w.n.clone().multiplyScalar(side)
    const a=move(mid,n,.133)
    const ground=net.contact.lookup(a.x,a.z)
    if(ground?.code!==1||mid.y-ground.y<1.41)continue
    a.y=ground.y+1.068
    if(!fit.clear(move(a,n,.075),u,n,.156,.076,a.y-.15,a.y+.16,.32))continue
    fit.reserve()
    mail.rect(a.x,a.z,a.x,a.z,a,5)
    put('boite',a,u,up,n)
    stats.postboxes++
  }
  const rng=random(3804)
  function shrub(p){
    if(!stage.plants||nearDoor(p,2.25))return
    const hit=net.contact.lookup(p.x,p.z)
    if(hit?.code!==1)return
    const shape=rng()<.73?2:3,size=.24+.146*rng()
    const m=new T.Matrix4().makeRotationY(rng()*Math.PI*2)
    m.scale(new V(size,size*(.68+.34*rng()),size)).setPosition(p.x,hit.y-.053,p.z)
    const box=fit.crowns[shape].clone().applyMatrix4(m).expandByScalar(.11)
    const c=box.getCenter(new V()),span=box.getSize(new V()).multiplyScalar(.5)
    if(!fit.clear(c,new V(1,0,0),new V(0,0,1),span.x,span.z,box.min.y,box.max.y,.41))return
    fit.reserve()
    const color=new T.Color(.76,.87,.64).multiplyScalar(.88+.21*rng())
    stage.plants.add(shape,m,color)
    shrubs?.push([shape,m.elements,color.toArray()])
    stats.shrubs++
  }
  for(const w of gardens)for(const sign of [-1,1])if(rng()<.43)
    shrub(move(w.at(w.length*.5+sign*2.52),w.n,1.18))
  for(const q of net.map.quarters??[])if(['residence','motte'].includes(q.asset))
    for(const {ring,top,base} of q.solids)if(top-base>7)for(let i=0;i<ring.length;i++){
      yield
      const vertex=([x,z])=>new V(x,base,z)
      const w=wall(vertex(ring[i]),vertex(ring[(i+1)%ring.length]))
      for(let t=2;t<w.length-1.6;t+=4+rng()*6)for(const side of [-1,1]){
        const a=move(w.at(t),w.n,side*(2.62+rng()*.56))
        shrub(a);shrub(move(a,w.u,1.43))
      }
    }
  return {stats,plots:fit.reserved}
}

async function fittings(stage,net,seams,yieldFrame,s,put,shrubs){
  for(const {pos:p,dormers} of s.parts('houses / detail'))for(const id of dormers??[]){
    const w=wall(point(p,id*3+9),point(p,id*3+6))
    put('lucarne',move(w.at(w.length*.5),w.n,-.59),w.u,up,w.n)
  }
  for(const [a,b,grade] of seams){
    const start=new V(...a),run=axis(start,new V(...b)),out=lateral(run)
    out.y=grade
    put('bavette',start,run,up,out)
  }
  await ridgesAndEaves(s,put,yieldFrame)
  await yieldFrame()
  masonry(s,put)
  await yieldFrame()
  const gates=boundaries(s,put)
  await yieldFrame()
  return frontGardens(stage,net,s,put,gates,yieldFrame,shrubs)
}

export async function dressResidential(stage,net,seams,yieldFrame){
  const sheet=trimSheet(stage.rasters.trim),s=survey(stage,net)
  const saved=stage.fittings?.get('houses')
  const {put,install,groups}=catalogue(stage,finish(stage,sheet,'taille'),saved?.groups)
  await yieldFrame()
  // These two passes edit the source UVs and indices even on a cache hit.
  mouldings(s)
  const shrubs=[]
  let plots
  if(saved){
    for(const [shape,matrix,color] of saved.shrubs)
      stage.plants.add(shape,new T.Matrix4().fromArray(matrix),new T.Color().fromArray(color))
    plots={stats:saved.stats,plots:Object.assign(new Grid(),saved.plots)}
  }else plots=await fittings(stage,net,seams,yieldFrame,s,put,shrubs)
  await yieldFrame()
  for(const key of ['fretwork','gutter','capping']){
    const source=stage.mats[key]
    if(!source)continue
    const m=finish(stage,sheet,key)
    stage.mats[key]=m
    for(const {obj} of stage.batches)if(obj.material===source)obj.material=m
  }
  const streams=install()
  if(!saved)stage.fittings?.put('houses',{groups,shrubs,...plots})
  return {...streams,...plots}
}
