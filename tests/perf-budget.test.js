import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,DirectionalLight,Matrix4,Group} from 'three'
import {Grid,track} from '../src/math.js'
import {RoadNetwork} from '../src/network.js'
import {SurfaceIndex} from '../src/contact.js'
import {TrafficModels} from '../src/traffic.js'
import {FrameBudget,SKY,REGION,MIRROR,PAINT,WATER,VALLEY} from '../src/frame-budget.js'
import {GrassRegion} from '../src/grass.js'
import {SkyCadence} from '../src/sky-ibl.js'
import {sunSplits} from '../src/sun-splits.js'
import {Mix,levels} from '../src/sound/mix.js'
import UniformsGroup from 'three/src/renderers/common/UniformsGroup.js'
import {NumberNodeUniform,Matrix4NodeUniform} from 'three/src/renderers/common/nodes/NodeUniform.js'
import {renderStorage,UniformRanges} from '../src/render-storage.js'

test('WebGPU retains uniform ranges without uploading stale indices when changes shrink',()=>{
  const backend={isWebGPUBackend:true,createUniformBuffer(g){return g.buffer}}
  renderStorage(backend)
  const a=new UniformsGroup('stock'),b=new UniformsGroup('retained')
  const nodes=Array.from({length:12},(_,i)=>({name:'n'+i,type:'float',value:0}))
  for(const node of nodes){
    a.addUniform(new NumberNodeUniform(node))
    b.addUniform(new NumberNodeUniform(node))
  }
  const matrix={name:'view',type:'mat4',value:new Matrix4()}
  a.addUniform(new Matrix4NodeUniform(matrix))
  b.addUniform(new Matrix4NodeUniform(matrix))
  assert.equal(backend.createUniformBuffer(b).length,a.buffer.length)
  assert.ok(b.values instanceof Float64Array)
  assert.ok(b.updateRanges instanceof UniformRanges)
  for(const n of [12,2,0,9,1]){
    for(let i=0;i<n;i++)nodes[i].value++
    if(n)matrix.value.makeRotationY(n/13)
    assert.equal(a.update(),b.update())
    assert.equal(b.update(),false)
    assert.deepEqual(a.buffer,b.buffer)
    assert.deepEqual(a.updateRanges,[...b.updateRanges])
    assert.equal(b.updateRanges[b.updateRanges.length],undefined)
    a.clearUpdateRanges()
    b.clearUpdateRanges()
  }
})

test('spatial misses share an immutable bucket, hits retain their own entries',()=>{
  const a=new Grid(),b=new Grid(12),empty=a.at(-120,33)
  assert.equal(empty,b.at(200,20))
  assert.ok(Object.isFrozen(empty))
  assert.throws(()=>empty.push(1),TypeError)
  a.rect(0,0,1,1,42)
  assert.deepEqual(a.at(0,0),[42])
  assert.equal(b.at(0,0),empty)
})

function network(){
  const way={id:1,p:[[-12,-5,45],[12,-5,45]],idx:[0,1],ns:[4,5],kind:'residential',width:5,paved:true}
  const map={extent:[-16,-16,16,16],ways:[way],buildings:[],trees:[],rules:[],
    bridge:{start:[0,0],end:[0,12]}}
  const net=new RoadNetwork(map,new ArrayBuffer(16*16*4))
  net.contact={lookup(x,z,height,out){
    if(x>9)return null
    out.y=45
    out.code=x<0?5:1
    return out
  }}
  return net
}

test('road, deck, route and surface scratch records match independently owned results across hits and misses',()=>{
  const net=network(),surface={},deck={},road={},edge={byEdge:true}
  for(const [x,z,h] of [[-2,-5,45],[1,4,46],[3.5,4,46],[1,4,38],[11,-4,45],[150,70,10],[-3,-5,45]]){
    const n=net.nearest(x,z,edge,h,road)
    if(n)assert.equal(n,road)
    assert.deepEqual(n,net.nearest(x,z,edge,h))
    const d=net.deckAt(x,z,h,deck)
    if(d)assert.equal(d,deck)
    assert.deepEqual(d,net.deckAt(x,z,h))
    const result=net.sample(x,z,h,surface)
    assert.equal(result,surface)
    assert.deepEqual(result,net.sample(x,z,h))
  }
  const own=net.sample(-3,-5,45),nested=surface.road
  net.sample(2,-5,45,surface)
  assert.equal(surface.road,nested)
  assert.notEqual(own.road,nested)
  assert.equal(own.road.x,-3)
  assert.equal(own.cobbles,true)
  assert.equal(surface.cobbles,false)
  assert.notEqual(own,net.sample(-3,-5,45))
  assert.notEqual(net.deckAt(0,4),net.deckAt(0,4))
  const route=track([{x:0,z:0,y:0},{x:0,z:10,y:1}]),point={}
  assert.equal(route.nearest(2,5,0,10,point),point)
  assert.deepEqual(point,route.nearest(2,5))
})

test('surface scratch queries preserve height and code across hits and misses',()=>{
  const index=new SurfaceIndex([{g:{m:'ground'},pos:[0,1,0,4,3,0,0,2,4],index:[0,1,2]}],[0,0,4,4])
  const q={y:0,code:0}
  assert.equal(index.lookup(1,1,null,q),q)
  assert.deepEqual(q,index.lookup(1,1,null))
  assert.deepEqual(q,{y:1.75,code:1})
  assert.equal(index.lookup(4,1,null,q),null)
  assert.equal(index.lookup(4,1,null),null)
})

test('grass jumps stream by cell, frozen shots drain the visible disk and recycled roots are exact',()=>{
  const ground={groundAt:()=>45,index:()=>0,water:[0],deckAt:()=>null,floorAt:()=>45,
    walls:new Grid(),roads:new Grid(),nearestSegment:()=>null,
    contact:{lookup(x,z,h,out){out.code=1;out.y=45;return out}}}
  const landscape={lawn:()=>0,blocked:()=>false}
  const cover={data:new Uint8Array(130*130*4).fill(255),at(x,z){this.u=x;this.v=z;return this}}
  const field=new GrassRegion(ground,landscape,cover,cover),eye=new Vector3()
  field.populate(eye,true,0)
  assert.equal(field.cells.filter(c=>c.ready).length,1)
  assert.ok(field.queue.some(c=>c.d<=2))
  const first=field.cells.find(c=>c.ready)
  const {x,z,level}=first
  const block=first.blocks.find(Boolean)
  const original=block.data.slice(0,block.count*11)
  field.populate(eye,false,0)
  assert.ok(field.cells.every(c=>c.ready))
  assert.ok(field.queue.every(c=>c.d>2))
  for(let i=1;i<=5;i++){
    field.populate(eye.set(360*i,0,180*i),true,0)
    assert.ok(field.cache.size<=1200)
    assert.equal(field.cells.filter(c=>c.ready).length,1)
  }
  field.populate(eye.set(0,0,0),false,0)
  const next=field.cells.find(c=>c.x===x&&c.z===z&&c.level===level).blocks.find(Boolean)
  assert.deepEqual(next.data.slice(0,next.count*11),original)
  assert.equal(next.layout,-1)
})

test('prewarmed traffic rigs leave the active graph between runs and return without respawning',()=>{
  const stage={backend:'WebGPU',scene:new Group()},fleet=new TrafficModels(stage)
  let created=0
  fleet.create=()=>{created++;return {root:new Group(),update(){}}}
  fleet.prepare()
  fleet.finishPreparation()
  assert.equal(stage.scene.children.length,0)
  const warm=created,driver={x:0,z:0}
  const traffic={near:Array.from({length:6},(_,x)=>({x,z:1,y:0,yaw:0,id:'city',active:true}))}
  const extra=[{x:0,z:0,y:0,yaw:0,id:'van',active:true}]
  const list=fleet.list
  for(let i=0;i<5;i++){
    fleet.update(0,driver,traffic,extra)
    assert.equal(stage.scene.children.length,7)
    assert.equal(fleet.active.size,7)
    assert.equal(fleet.list,list)
    fleet.update(0,driver,{near:[]})
    assert.equal(stage.scene.children.length,0)
    assert.equal(fleet.active.size,0)
    assert.equal(created,warm)
  }
})

const passes=[SKY,REGION,MIRROR,PAINT,WATER,VALLEY]
test('one live slot with fair service, expired requests and immediate cuts and stills',()=>{
  const budget=new FrameBudget(),counts=passes.map(()=>0)
  for(let i=0;i<60;i++){
    budget.begin(true)
    const granted=passes.filter(p=>budget.claim(p))
    assert.equal(granted.length,1)
    counts[granted[0]]++
  }
  assert.deepEqual(counts,[10,10,10,10,10,10])
  for(const [live,cut] of [[true,true],[false,false]]){
    budget.begin(live,cut)
    assert.ok(passes.every(p=>budget.claim(p)))
  }
  budget.begin(true)
  assert.ok(budget.claim(PAINT))
  assert.equal(budget.claim(WATER),false)
  budget.begin(true)
  budget.begin(true)
  assert.ok(budget.claim(MIRROR))
})

test('denied sky and far shadow requests do not consume their baselines',()=>{
  const budget=new FrameBudget()
  const stage={budget,time:0,sun:new DirectionalLight(),transport:{span:true,reuse:true},
    daylight:{sun:new Vector3(1,0,0),moon:new Vector3(0,1,0)},hour:0,dusk:0,rain:0,overcast:0,
    optics:{atmosphere:{phase:{value:0},cover:{value:1},flowTime:0,revision:1}}}
  const sky=new SkyCadence(),split=sunSplits(stage),point=new Vector3()
  const refresh=()=>{
    split.update(stage.daylight.sun,point)
    return split.far.shadow.autoUpdate
  }
  budget.begin(true,true)
  assert.ok(sky.due(stage,1/60))
  assert.ok(refresh())
  budget.begin(true)
  stage.time=1/60
  point.x=1
  assert.equal(refresh(),false)
  budget.begin(true)
  stage.time=.1
  stage.rain=.1
  assert.ok(budget.claim(MIRROR))
  assert.equal(sky.due(stage,1/60),false)
  assert.equal(refresh(),false)
  budget.begin(true)
  assert.ok(sky.due(stage,1/60))
  assert.equal(refresh(),false)
  budget.begin(true)
  assert.ok(refresh())
  budget.begin(true,true)
  assert.ok(refresh())
})

test('mixer accumulates sub-threshold motion, preserves ramps, and closes sends exactly',()=>{
  const calls=[]
  const param=()=>({
    cancelAndHoldAtTime(t){calls.push(['hold',t])},
    setTargetAtTime(v,t,tau){calls.push([v,t,tau])}
  })
  const node=()=>({connect(){},gain:param()})
  const ctx={sampleRate:8000,currentTime:1,createGain:node,createConvolver:node,createWaveShaper:node,
    createBuffer:(n,size)=>({getChannelData:()=>new Float32Array(size)}),
    createPanner:()=>({connect(){},positionX:param(),positionY:param(),positionZ:param()})}
  const mix=new Mix(ctx,node(),true)
  const voice={x:1,y:0,z:-10,gain:1},frame={voices:[voice],room:0,street:0,valley:0}
  mix.position(frame)
  assert.equal(calls.length,6)
  calls.length=0
  for(let i=0;i<4;i++){voice.x+=.01;mix.position(frame)}
  assert.deepEqual(calls,[])
  ctx.currentTime=2
  voice.x=1.07
  mix.position(frame)
  assert.deepEqual(calls,[['hold',2],[1.07,2,.019]])
  calls.length=0
  voice.gain=0;voice.z=22;frame.street=.005
  mix.position(frame)
  frame.street=.004;mix.position(frame)
  frame.street=0;mix.position(frame)
  assert.deepEqual(calls,[['hold',2],[.005*.32,2,.069],['hold',2],[0,2,.069]])
  mix.route(levels,true)
  calls.length=0
  mix.route(levels,true)
  mix.route(levels,false)
  assert.deepEqual(calls,[['hold',2],[0,2,.009]])
})
