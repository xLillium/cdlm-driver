import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {parseGlb} from '../pipeline/landmarks.mjs'
import {loadMap} from '../qa/map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {angle,bearing,dist} from '../src/math.js'
import {Exploration} from '../src/navigation.js'
import {Walk} from '../src/walk.js'

const net=loadMap()
const site=net.map.quarters.find(s=>s.asset==='anne')

test('Anne-de-Bretagne retains the measured walls and a clear carriageway',()=>{
  const way=net.byId.get(39195357)
  assert.ok(way.one)
  for(const id of [327775,327501,327499]){
    const footprint=net.map.buildings.find(b=>b.id==='batiment.'+id)
    assert.ok(site.buildings.includes(id))
    assert.ok(site.solids.some(({ring})=>ring.length===footprint.pts.length-1&&
      ring.every(([x,z])=>footprint.pts.some(([u,v])=>Math.hypot(u-x,v-z)<.001))))
  }
  for(const {ring} of site.solids)for(const [x,z] of ring){
    const road=net.nearest(x,z,{main:true,byEdge:true})
    if(road)assert.ok(road.edge>.42,'obstacle at '+x+', '+z)
  }
  for(const {ring,ceiling} of site.ceilings){
    const x=(ring[0][0]+ring[2][0])/2,z=(ring[0][1]+ring[2][1])/2
    assert.ok(Math.abs(ceiling-net.height(x,z)-2.223)<.002)
  }
})

test('The three cellar thresholds stay clear of the château bank',()=>{
  const length=Math.hypot(3.1,4.6)
  const c=3.1/length,s=4.6/length
  const height=(x,y)=>net.height(23.6+c*x-s*y,28.895-s*x-c*y)
  for(const x of [8.6,14.18,19.71]){
    const door=8.885-(x-5.018)*4.525/18.352
    for(const dx of [-1,0,1]){
      const h=height(x+dx,door-.246*dx-.4)
      assert.ok(h>41.44&&h<41.78,'cellar grade '+h)
    }
  }
  for(const x of [6.1,7,9,10.6,12.9]){
    for(const y of [-.122,3.346])
      assert.ok(Math.abs(height(x,y-.025)-height(x,y+.025))<.15,'terrace edge')
  }
})

test('Drive to both doors, walk from the driver’s seat and return',()=>{
  for(const model of ['clio','rive'])for(const [query,id] of [['Blanche Hermine','hermine'],['Renaissance','renaissance']]){
    const car=new Driver(net,model),nav=new Exploration(net,car)
    const walker=new Walk({scene:{add(){}}},net,{root:{}},car,{reset(){}},()=>{})
    const target=nav.search(query).find(p=>p.id===id)
    assert.ok(target?.access&&!target.way.private)
    for(const [a,b] of [[nav.places[0],target],[target,nav.places[0]]]){
      assert.ok(net.routeTo(a,b)?.length>0,query+' route')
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

test('Anne-de-Bretagne uses the remaining five probes with all eight windows facing the street',()=>{
  const read=file=>readFileSync(new URL('../'+file,import.meta.url))
  const {doc:model,bin:bytes}=parseGlb(read('public/assets/landmark_anne.glb'))
  const {probes}=JSON.parse(read('qa/landmarks/landmark_anne.json'))
  const values=id=>{
    const a=model.accessors[id],v=model.bufferViews[a.bufferView]
    assert.ok(!v.byteStride)
    const Type={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType]
    const size={SCALAR:1,VEC2:2,VEC3:3}[a.type]
    return new Type(bytes.buffer,bytes.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),a.count*size)
  }
  const counts={}
  for(const p of model.meshes[0].primitives){
    if(!/ \| (Logis|Veille)$/.test(model.materials[p.material].name))continue
    const points=values(p.attributes.POSITION),uv=values(p.attributes.TEXCOORD_0),idx=values(p.indices)
    for(let i=0;i<idx.length;i+=3){
      const ids=idx.slice(i,i+3)
      const [a,b,c]=Array.from(ids,j=>new Vector3().fromArray(points,3*j))
      const face=b.sub(a).cross(c.sub(a)).normalize()
      const key=Math.round(uv[ids[0]*2+1]/4)
      assert.ok(key>=67&&key<8*9)
      assert.ok(ids.every(j=>Math.round(uv[j*2+1]/4)===key))
      const {angle}=probes[key]
      assert.ok(face.dot(new Vector3(Math.sin(angle),0,Math.cos(angle)))>.999999,'winding '+key)
      counts[key]=(counts[key]??0)+1
    }
  }
  assert.deepEqual(counts,{67:2,68:2,69:4,70:4,71:4})
})
