import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {parseGlb} from '../pipeline/landmarks.mjs'
import {loadMap} from '../qa/map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {angle,bearing,dist,project} from '../src/math.js'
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

for(const [asset,ids] of [
  ['anne_flanks',[327493,327489,327483,327776,327780]],
  ['saint_jean',[327651,327653,327654,327655,327636,327637,327638,327639]],
  ['boyer_ouest',[328853,328854,328855,25205356]],
  ['brosse_coeur',[327718,327504,327782,327784,327788]],
  ['anne_sud',[327478,327479,327484,327481,327482,327623,327624,327627]],
  ['saint_jean_nord',[327693,327694,327695,327734,327657,327650,327640]]
])test(asset+' · survey footprints use only the authored collision walls',()=>{
  const block=net.map.quarters.find(s=>s.asset===asset)
  assert.deepEqual(new Set(block.buildings),new Set(ids))
  for(const id of ids){
    const original=net.map.buildings.find(b=>b.id==='batiment.'+id)
    // Two returns of the courtyard wing clear the existing hotel sills.
    const points=original.pts.slice(0,-1).map(([x,z])=>{
      if(id===25205356&&x===227.1&&z===-258.905)return [227.2,-258.9233]
      if(id===25205356&&x===226.2&&z===-262.905)return [226.46,-262.9527]
      return [x,z]
    })
    const wall=block.solids.find(s=>s.ring.length===points.length&&
      points.every(([x,z])=>s.ring.some(([u,v])=>Math.hypot(u-x,v-z)<.001)))
    assert.ok(wall,original.id)
    for(const [x,z] of wall.ring){
      const nearby=net.walls.at(x,z)
      assert.ok(nearby.some(s=>s.feature===wall&&s.x===x&&s.z===z))
      assert.ok(!nearby.some(s=>s.feature===original))
    }
  }
})

test('Atelier steps clear the bank and the former fence up to the terrace',()=>{
  const boyer=net.map.quarters.find(s=>s.asset==='boyer_ouest')
  const steps=boyer.floors.filter(f=>f.name==='Marches')
  assert.equal(steps.length,4)
  for(const {ring,plane:[,,top]} of steps){
    for(const [x,z] of ring)assert.ok(net.contact.lookup(x,z).y<top,'buried tread')
    const x=(ring[0][0]+ring[2][0])/2,z=(ring[0][1]+ring[2][1])/2
    assert.equal(net.height(x,z),top)
    for(const s of net.walls.at(x,z)){
      if(!s.feature.radius)continue
      const t=project(s,x,z)
      assert.ok(Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)>.31+s.feature.radius,'enclosure')
    }
  }
  assert.equal(net.height(167.11,-273.76),46.9597)
})

test('Le Pont Levis awning and Les Agapes parasol leave room above the terrace tables',()=>{
  const {ceilings}=net.map.quarters.find(s=>s.asset==='brosse_coeur')
  assert.equal(ceilings.length,2)
  for(const [x,z,ceiling] of [[25.69,-61.94,44.89],[28.38,-59.83,44.89],[51.38,-13.76,44.38]]){
    const ground=net.height(x,z)
    assert.ok(ceiling-ground>2.1)
    assert.equal(net.headroom(x,z,ground),ceiling-.34)
  }
})

test('The three treads at 7 place Saint-Jean rise from the pavement to the front door',()=>{
  const {floors}=net.map.quarters.find(s=>s.asset==='saint_jean_nord')
  assert.deepEqual(floors.map(f=>f.plane[2]),[43.171,43.306,43.442])
  for(const {ring,plane:[,,top]} of floors){
    const x=(ring[0][0]+ring[2][0])/2,z=(ring[0][1]+ring[2][1])/2
    assert.ok(net.contact.lookup(x,z).y<top)
    assert.equal(net.height(x,z),top)
  }
})

test('Shop pins keep the public drop-off and every turn of the walk to the door',()=>{
  const nav=new Exploration(net,new Driver(net,'clio'))
  for(const [query,id,way,s,walk] of [
    ['Les Agapes','agapes',542274871,15.5,[[49.17,-15.55],[52.14,-15.95]]],
    ['AXA','axa',39195357,65.37,[[-2.34,75.31],[-5.41,73.13],[-8.40,74.81]]],
    ['Eve conduite','eve_conduite',338055455,59.7,[[-12.97,-138.13]]]
  ]){
    const target=nav.search(query)[0]
    assert.equal(target.id,id)
    assert.deepEqual([target.access.way.id,target.access.s,target.access.dir],[way,s,1])
    assert.deepEqual(target.onFoot.slice(1).map(p=>[p.x,p.z]),walk)
  }
})

test('Bar du Marché keeps its public door at the hotel, separate from the courtyard',()=>{
  const nav=new Exploration(net,new Driver(net,'clio'))
  const bar=nav.search('bar du marche')[0]
  assert.equal(bar.id,'bar_marche')
  assert.equal(bar.way.id,1474693713)
  assert.ok(net.map.quarters.find(s=>s.asset==='halles_boyer').buildings.includes(328993))
  assert.deepEqual([bar.x,bar.z],[214.34,-254.76])
  assert.equal(nav.search('marche')[0].id,'marche')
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

for(const [query,id] of [
  ['Blanche Hermine','hermine'],['Renaissance','renaissance'],['Marguerite','marguerite'],
  ["Boulangerie de l'Eglise",'boulangerie_eglise'],['ami James','ami_james'],
  ["Cafe Restaurant de l'Eglise",'cafe_eglise'],['Atelier Gourmand','atelier'],['Bar du Marché','bar_marche'],
  ['Les Agapes','agapes'],['AXA','axa'],['Eve conduite','eve_conduite']
])test(query+' · drive, walk from the driver’s seat to the door and return',()=>{
  for(const model of ['clio','rive']){
    const car=new Driver(net,model),nav=new Exploration(net,car)
    const walker=new Walk({scene:{add(){}}},net,{root:{}},car,{reset(){}},()=>{})
    const target=nav.search(query).find(p=>p.id===id)
    assert.ok(target?.access&&!target.way.private)
    assert.equal(target.onFoot[0],target.access)
    assert.equal(dist(target,target.onFoot.at(-1)),0)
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
