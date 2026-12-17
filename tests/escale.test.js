import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshStandardMaterial,Scene,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshoptEncoder} from 'meshoptimizer'
import {packLandmark} from '../pipeline/landmarks.mjs'
import {uniform} from 'three/tsl'
import {loadMap} from '../qa/map.mjs'
import {propShapes} from '../src/street-props.js'
import {Driver,STEP} from '../src/driving.js'
import {angle,bearing,dist} from '../src/math.js'
import {Exploration} from '../src/navigation.js'
import {Walk} from '../src/walk.js'
import {catchment} from '../src/shower.js'
import {underCover} from '../src/vernis.js'
import {cafe,riverside,LoireStop,pitches} from '../src/escale.js'
import {RIVER_LEVEL,RIVER_SLOPE} from '../src/river-plane.js'
import {GroundLayer} from '../src/thicket.js'

const raw=readFileSync(new URL('../public/assets/escale.glb',import.meta.url))
const load=async data=>propShapes((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene)
const shapes=await load(raw)
const net=loadMap(),guests=[]
riverside(net,guests)

test('The river and campsite share a bounded lossless catalogue, including the oak UVs',async()=>{
  await MeshoptEncoder.ready
  const maps=new Map(),packed=packLandmark(raw,maps)
  assert.ok(packed.length<2*1024*1024)
  assert.equal(maps.size,0)
  const decoded=await load(packed)
  assert.deepEqual(Object.keys(decoded).sort(),['Amarres','Bivouac','Caravane','Festons','Futreau',
    'Guinguette','Tente','TenteOcre','Toue'])
  let count=0
  for(const [name,g] of Object.entries(shapes)){
    count+=g.index.count/3
    assert.deepEqual(decoded[name].index.array,g.index.array)
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    if(['Amarres','Futreau','Guinguette','Toue'].includes(name))assert.ok(g.attributes.uv)
    for(const [key,a] of Object.entries(g.attributes)){
      assert.ok(a.array.every(Number.isFinite),name)
      assert.deepEqual(decoded[name].attributes[key].array,a.array,name+' '+key)
    }
  }
  assert.ok(count<72000)
})

test('All four pitches, including guy ropes and the drawbar, stay off the three service lanes',()=>{
  const roads=[222773648,222773653,222773752].map(id=>net.byId.get(id))
  for(const {model,x,z,yaw} of pitches){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const v=new Vector3(),p=shapes[model].attributes.position
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i)
      const u=x+c*v.x+s*v.z,w=z-s*v.x+c*v.z
      for(const road of roads)assert.ok(road.route.nearest(u,w).dist>road.width*.5+.4,model+' '+road.id)
    }
  }
})

test('Six seats meet their floor. The walkway stays open and the canopy catches rain',()=>{
  assert.equal(guests.length,6)
  for(const {seat} of guests)assert.equal(net.height(seat.x,seat.z),seat.y)
  const [x,z]=cafe(.45,-1.34)
  const roofs=net.ceilings.at(x,z).map(catchment)
  assert.ok(underCover(roofs,{x,z,y:net.height(x,z)}))
  for(let u=-12;u<=9;u+=.25){
    const [x,z]=cafe(u,-5.13),y=net.height(x,z)
    assert.ok(!underCover(roofs,{x,z,y}))
    assert.equal(net.floorAt(x,z,0),0)
    assert.ok(!net.sample(x,z).wet)
  }
})

test('Both new bookmarks have a two-way drive and a walk to the dry destination and back',()=>{
  for(const model of ['clio','rive'])for(const [query,id] of [['Guinguette','guinguette'],['bateaux de Loire','cale']]){
    const car=new Driver(net,model),nav=new Exploration(net,car)
    const walker=new Walk({scene:{add(){}}},net,{root:{}},car,{reset(){}},()=>{})
    const target=nav.search(query).find(p=>p.id===id)
    assert.ok(target?.access&&!target.way.private)
    for(const [a,b] of [[nav.places[0],target],[target,nav.places[0]]]){
      assert.ok(net.routeTo(a,b)?.length>20)
    }
    assert.ok(nav.travel(target))
    assert.ok(walker.exit())
    const door={x:walker.x,z:walker.z},walk=target.onFoot.slice(1)
    for(const p of [...walk,...walk.slice(0,-1).reverse(),door]){
      let ticks=Math.ceil((dist(walker,p)+4)/STEP)
      while(ticks-->0&&dist(walker,p)>.103){
        walker.heading=bearing(p.x-walker.x,p.z-walker.z)
        const gas=Math.min(1,2*dist(walker,p))*Math.max(0,Math.cos(angle(walker.yaw-walker.heading)))
        const ground=walker.y
        walker.step({gas,steer:0,brake:0,lookX:0,lookY:0,moveZ:0,analog:false,run:false},[])
        assert.ok(Math.abs(walker.y-ground)<.22,query+' step')
      }
      assert.ok(dist(walker,p)<.12,query+' blocked at '+walker.x+', '+walker.z)
    }
    walker.enter()
    assert.equal(walker.active,false)
  }
})

test('Selective vegetation clearance keeps the original IDs of adjacent plants',()=>{
  const layer=new GroundLayer(new Uint16Array([1,0,1,1,1,1,2,0,2,1,1,1,3,0,3,1,1,1,4,0,4,1,1,1]).buffer,[0,0])
  const eye={x:0,z:0},ids=[]
  layer.clearPatch(eye,1,x=>x>.15&&x<.35)
  layer.visit(eye,1,(...p)=>ids.push(p.at(-1)))
  assert.deepEqual(ids,[0,18])
})

test('The hulls float above the surveyed bed throughout their sway cycle',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(before)Object.defineProperty(globalThis,'document',before);else delete globalThis.document})
  const ctx=new Proxy({},{get:()=>()=>{}})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const stage={scene:new Scene(),hour:0,dusk:0,optics:{night:uniform(0),dusk:uniform(0)},
    woodland:{coppice:{clearPatch(){}}}}
  const stop=new LoireStop(net,stage,new MeshStandardMaterial({vertexColors:true}),shapes)
  const v=new Vector3()
  for(let i=0;i<8;i++){
    stop.update(i*.93,stage)
    for(const hull of [stop.toue,stop.futreau]){
      const p=hull.geometry.attributes.position
      hull.updateMatrix()
      let immersed=0
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(hull.matrix)
        if(v.y>RIVER_LEVEL+RIVER_SLOPE*v.x)continue
        const hit=net.sample(v.x,v.z,36)
        assert.ok(hit.wet&&v.y>hit.y+.035,hull.name+' keel clearance')
        immersed++
      }
      assert.ok(immersed>10)
    }
  }
})
