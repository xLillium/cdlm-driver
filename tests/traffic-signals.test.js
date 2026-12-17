import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {track} from '../src/math.js'
import {RoadNetwork} from '../src/network.js'
import {approach,turnSignals,activeSignal} from '../src/priority.js'
import {Traffic} from '../src/traffic.js'
import {trafficFinish} from '../src/vehicle_traffic.js'
import {vehicleFactory,trafficSpecs} from '../src/vehicles.js'

function loadRealNetwork(){
  const map=JSON.parse(gunzipSync(readFileSync('public/map/world.json.gz')).toString('utf8'))
  const gbuf=gunzipSync(readFileSync('public/map/ground.bin.gz'))
  const ground=gbuf.buffer.slice(gbuf.byteOffset,gbuf.byteOffset+gbuf.byteLength)
  return {map,net:new RoadNetwork(map,ground)}
}

function makeWay(id,pts,{name='',ring=false,one=false}={}){
  const way={id,name,ring,one,width:6,kind:'residential'}
  way.route=track(pts.map(([x,z])=>({x,z,y:40,way})))
  return way
}

function makeLink(start,end,way,direction=1){
  const len=way.route.length
  const link={start,end,way,direction,from:direction>0?0:len,to:direction>0?len:0,len,
    yaw:Math.atan2(-(end.x-start.x),-(end.z-start.z))}
  start.out.push(link)
  end.incoming.push(link)
  return link
}

test('surveyed turn detection ignores non-branch bends and curving through-roads, signals real turns and roundabout exits in both directions',()=>{
  // 1. Sharp 90-degree curve with NO branch (choices === 1): must NOT blink
  const n0={id:0,x:0,z:0,out:[],incoming:[]},n1={id:1,x:0,z:-40,out:[],incoming:[]},n2={id:2,x:-40,z:-40,out:[],incoming:[]}
  const wA=makeWay(1,[[0,0],[0,-40]]),wB=makeWay(2,[[0,-40],[-40,-40]])
  const lA=makeLink(n0,n1,wA),lB=makeLink(n1,n2,wB)
  const curvePath=track([[0,0],[0,-20],[0,-40],[-20,-40],[-40,-40]].map(([x,z])=>({x,z,y:40,way:wA})))
  assert.deepEqual(turnSignals(curvePath,[lA,lB]),[])

  // 2. Through-road curving gently (26 deg right) with a 85 deg left side street:
  //    continuing on the main curve must NOT blink; turning left onto side street MUST blink LEFT (-1)
  const a0={id:10,x:0,z:0,out:[],incoming:[]},a1={id:11,x:0,z:-40,out:[],incoming:[]}
  const aThrough={id:12,x:18,z:-76,out:[],incoming:[]},aSide={id:13,x:-40,z:-43,out:[],incoming:[]}
  const wIn=makeWay(10,[[0,0],[0,-40]],{name:'Rue Gambetta'})
  const wThru=makeWay(11,[[0,-40],[18,-76]],{name:'Rue Gambetta'})
  const wSide=makeWay(12,[[0,-40],[-40,-43]],{name:'Rue Side'})
  const eIn=makeLink(a0,a1,wIn),eThru=makeLink(a1,aThrough,wThru),eSide=makeLink(a1,aSide,wSide)
  const thruPath=track([[0,0],[0,-20],[0,-40],[9,-58],[18,-76]].map(([x,z])=>({x,z,y:40,way:wIn})))
  assert.deepEqual(turnSignals(thruPath,[eIn,eThru]),[])
  const leftPath=track([[0,0],[0,-20],[0,-40],[-20,-41.5],[-40,-43]].map(([x,z])=>({x,z,y:40,way:wIn})))
  const leftTurns=turnSignals(leftPath,[eIn,eSide])
  assert.equal(leftTurns.length,1)
  assert.equal(leftTurns[0].side,-1)

  // Reverse direction from side street back onto main street: MUST blink RIGHT (+1)
  const eSideRev=makeLink(aSide,a1,wSide,-1),eInRev=makeLink(a1,a0,wIn,-1)
  const rightPath=track([[-40,-43],[-20,-41.5],[0,-40],[0,-20],[0,0]].map(([x,z])=>({x,z,y:40,way:wSide})))
  const rightTurns=turnSignals(rightPath,[eSideRev,eInRev])
  assert.equal(rightTurns.length,1)
  assert.equal(rightTurns[0].side,1)

  // 3. Roundabout exit: staying on ring = 0, exiting ring = RIGHT (+1)
  const r0={id:20,x:0,z:0,out:[],incoming:[]},r1={id:21,x:0,z:-25,out:[],incoming:[]}
  const r2={id:22,x:-20,z:-40,out:[],incoming:[]},rExit={id:23,x:20,z:-40,out:[],incoming:[]}
  const wRing1=makeWay(20,[[0,0],[0,-25]],{ring:true,one:true})
  const wRing2=makeWay(21,[[0,-25],[-20,-40]],{ring:true,one:true})
  const wOut=makeWay(22,[[0,-25],[20,-40]],{ring:false})
  const lR1=makeLink(r0,r1,wRing1),lR2=makeLink(r1,r2,wRing2),lOut=makeLink(r1,rExit,wOut)
  const stayPath=track([[0,0],[0,-25],[-20,-40]].map(([x,z])=>({x,z,y:40,way:wRing1})))
  const exitPath=track([[0,0],[0,-25],[20,-40]].map(([x,z])=>({x,z,y:40,way:wRing1})))
  assert.deepEqual(turnSignals(stayPath,[lR1,lR2]),[])
  const exitTurns=turnSignals(exitPath,[lR1,lOut])
  assert.equal(exitTurns.length,1)
  assert.equal(exitTurns[0].side,1)
  assert.equal(exitTurns[0].ring,true)

  // activeSignal lead/cancel envelope
  assert.equal(activeSignal([{s:100,side:-1,ring:false}],60,10),0)
  assert.equal(activeSignal([{s:100,side:-1,ring:false}],75,10),-1)
  assert.equal(activeSignal([{s:100,side:-1,ring:false}],104,10),-1)
  assert.equal(activeSignal([{s:100,side:-1,ring:false}],109,10),0)
})

test('real Langeais traffic routes have balanced turns, no bridge/corridor curve false positives, and full roundabout yield coverage',()=>{
  const {net}=loadRealNetwork()
  const traffic=new Traffic(net)

  // Routes 0 and 1 run the Loire bridge & D952/D57 bends: only the roundabout exit should signal
  for(const idx of [0,1]){
    const r=traffic.routes[idx]
    assert.equal(r.turns.length,1,`route ${idx} should only blink at the roundabout exit`)
    assert.equal(r.turns[0].ring,true)
    assert.equal(r.turns[0].side,1)
  }

  let left=0,right=0,ring=0
  for(const r of traffic.routes){
    for(const t of r.turns){
      if(t.side<0)left++; else right++
      if(t.ring)ring++
    }
  }
  assert.ok(left>=20&&right>=20&&ring>=10,`expected balanced surveyed turns, got L=${left} R=${right} ring=${ring}`)

  // Every previously missing two-way roundabout approach must now have a directional ring give_way
  for(const id of [110197392,300233366,1530865024,39195761,109508030]){
    const w=net.byId.get(id)
    assert.ok(w.controls.some(c=>c.kind==='give_way'&&c.rule==='ring'),`way ${id} (${w.name}) missing ring give_way`)
  }

  // Player circulating on a roundabout (road.way.ring, no route) must cause entering traffic to yield
  const entryWay=net.byId.get(171603655)
  const ctrl=entryWay.controls.find(c=>c.kind==='give_way'&&c.rule==='ring')
  assert.ok(ctrl)
  const entryPath=track(entryWay.route.pts.map(p=>({...p,way:entryWay})))
  const actor={speed:8,y:ctrl.y}
  const ringWay=net.byId.get(22745033)
  // Place player approaching control from the left on the ring
  const sideX=-Math.cos(ctrl.yaw),sideZ=Math.sin(ctrl.yaw)
  const player={
    x:ctrl.x+sideX*10,z:ctrl.z+sideZ*10,y:ctrl.y,
    yaw:Math.atan2(sideX,sideZ),speed:6,
    road:{way:ringWay}
  }
  const yielded=approach(entryPath,Math.max(0,ctrl.s-5),actor,[player],0,1/15,12)
  assert.ok(yielded<3,`expected traffic to yield to player on roundabout, got speed=${yielded}`)

  // Reversing player moving away from the junction should not falsely block it
  const reversingAway={...player,speed:-4}
  const clear=approach(entryPath,Math.max(0,ctrl.s-5),{speed:8,y:ctrl.y},[reversingAway],0,1/15,12)
  assert.ok(clear>yielded+2,`reversing away should not block entry (clear=${clear}, yielded=${yielded})`)
})

test('stopped traffic cars keep brake lights illuminated while waiting behind a stopped player',()=>{
  const {net}=loadRealNetwork()
  const traffic=new Traffic(net)
  const car=traffic.cars[0]
  assert.ok(car&&car.active)
  // Place a stopped player 7 m directly ahead on the car's lane
  const ahead=car.route.at(car.s+7)
  const player={x:ahead.x,z:ahead.z,y:ahead.y,yaw:ahead.yaw,speed:0}
  car.speed=0.2;car.accel=0;car.brake=0
  traffic.frame=0
  traffic.step(player,0,true)
  assert.equal(car.brake,1,'stopped car holding behind obstacle must keep brake light on')
})

test('WebGPU trafficFinish builds balanced left/right indicator masks on all 4 traffic GLBs while keeping WebGL2 frozen',async()=>{
  const loader=new GLTFLoader()
  const prototypes={rive:new T.Group()}
  const riveBuf=readFileSync('public/assets/Rive37.glb')
  prototypes.rive=(await new Promise((res,rej)=>loader.parse(riveBuf.buffer.slice(riveBuf.byteOffset,riveBuf.byteOffset+riveBuf.byteLength),'',res,rej))).scene
  for(const id of Object.keys(trafficSpecs)){
    const buf=readFileSync(`public/assets/vehicle_${id}_lod.glb`)
    const ab=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)
    const gltf=await new Promise((res,rej)=>loader.parse(ab,'',res,rej))
    prototypes[id+'_lod']=gltf.scene
  }
  const make=vehicleFactory(prototypes)
  const gpuStage={
    backend:'WebGPU',
    optics:{wetness:{value:0},rain:{value:0},night:{value:0},sunDir:{xz:{x:0,y:0}}},
    skylight:{sky:{mul(){return this}},openness:{oneMinus(){return this},mul(){return this},sub(){return this}}},
    skyIBL:{environment:{mul(){return this}},specular(){return {mul(){return this},add(){return this}}}},
    lamps:{sample:{xyz:null,w:0},color:{mul(){return this}}}
  }
  for(const id of Object.keys(trafficSpecs)){
    const glModel=make(id,true)
    const glFinish=trafficFinish(glModel,{backend:'WebGL2'})
    assert.ok(glFinish)
    assert.equal(glFinish.batch.geometry.getAttribute('lampSignal'),undefined,`WebGL2 ${id} must remain frozen without lampSignal`)
    glModel.update({signal:-1,blink:1,lights:false,brake:0},1/60)
    glFinish.batch.onBeforeRender()
    assert.equal(glFinish.batch.material.userData.lamps.z,0)
    assert.equal(glFinish.batch.material.userData.lamps.w,0)
    glFinish.dispose()

    // Inspect WebGPU join geometry directly (skipping full TSL stage mock by checking geometry via GPU-like finish)
    const model=make(id,true)
    model.update({signal:-1,blink:1,lights:false,brake:0},1/60)
    assert.equal(model.signals.left,1)
    assert.equal(model.signals.right,0)
    model.update({signal:1,blink:.5,lights:false,brake:0},1/60)
    assert.equal(model.signals.left,0)
    assert.equal(model.signals.right,.5)
    model.update({signal:1,blink:1,parked:true},1/60)
    assert.equal(model.signals.right,0)
  }
  // Verify exact vertex mask counts on all 4 GLBs via WebGPU join path (using a minimal TSL node stub for stage)
  const {uniform,vec3,vec4}=await import('three/tsl')
  const origDoc=globalThis.document
  const ctxStub=new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{}})
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctxStub})}
  try{
  const tslStage={
    backend:'WebGPU',
    optics:{wetness:uniform(0),rain:uniform(0),night:uniform(0),sunDir:uniform(new T.Vector3(0,1,0)),
      cloudShadow:()=>uniform(1),streetColor:()=>vec3(0),streetDepth:()=>uniform(0),skyColor:()=>vec3(0)},
    skylight:{sky:uniform(new T.Color()),openness:uniform(1)},
    skyIBL:{environment:vec3(0),specular:()=>vec3(0)},
    lamps:{sample:uniform(new T.Vector4()),color:uniform(new T.Color())}
  }
  for(const id of Object.keys(trafficSpecs)){
    const model=make(id,true)
    const fin=trafficFinish(model,tslStage)
    assert.ok(fin,`WebGPU trafficFinish failed for ${id}`)
    const sig=fin.batch.geometry.getAttribute('lampSignal')
    const pos=fin.batch.geometry.getAttribute('position')
    const lamp=fin.batch.geometry.getAttribute('lampColor')
    const finAttr=fin.batch.geometry.getAttribute('coachFinish')
    assert.ok(sig,`WebGPU ${id} missing lampSignal attribute`)
    let fl=0,fr=0,rl=0,rr=0,chmslLit=0,plateLit=0,cityBrakeLit=0,fogLit=0
    for(let i=0;i<sig.count;i++){
      const side=sig.getX(i),zone=sig.getY(i)
      if(zone>.35&&Math.abs(side)>.5){
        const px=-pos.getZ(i),py=pos.getY(i),pz=pos.getX(i)
        if(pz<0&&side<0)fl++
        else if(pz<0&&side>0)fr++
        else if(pz>=0&&side<0)rl++
        else rr++
        if(Math.abs(px)<.35&&py>1.2)chmslLit++
        if(Math.abs(px)<.2)plateLit++
        if(pz<0&&py<.48)fogLit++
        if(id==='city'&&(lamp.getX(i)>0||finAttr.getW(i)>0))cityBrakeLit++
      }
    }
    assert.ok(fl>0&&fr>0&&fl===fr,`${id} must have symmetric front L/R indicator verts (FL=${fl}, FR=${fr})`)
    assert.ok(rl>0&&rr>0&&rl===rr,`${id} must have symmetric rear L/R indicator verts (RL=${rl}, RR=${rr})`)
    assert.equal(chmslLit,0,`${id} must never blink CHMSL`)
    assert.equal(plateLit,0,`${id} must never blink license plate`)
    assert.equal(fogLit,0,`${id} must never blink low fog lamps`)
    assert.equal(cityBrakeLit,0,'city must blink dedicated upper AMBER lenses, never lower Brake/Headlamp')
    model.update({signal:-1,blink:1,lights:false,brake:0},1/60)
    fin.batch.onBeforeRender()
    assert.ok(fin.batch.material.userData.lamps.z>1.8&&fin.batch.material.userData.lamps.z<2.8&&fin.batch.material.userData.lamps.w===0)
    model.update({signal:1,blink:1,lights:false,brake:0},1/60)
    fin.batch.onBeforeRender()
    assert.ok(fin.batch.material.userData.lamps.w>1.8&&fin.batch.material.userData.lamps.w<2.8&&fin.batch.material.userData.lamps.z===0)
    fin.dispose()
  }
  }finally{globalThis.document=origDoc}
})
