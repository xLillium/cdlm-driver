import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box2,MeshBasicMaterial,ShapeUtils,Vector2,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {loadMap} from '../qa/map.mjs'
import {geometryParts} from '../src/contact.js'
import {Driver,STEP} from '../src/driving.js'
import {angle,bearing,dist} from '../src/math.js'
import {Exploration} from '../src/navigation.js'
import {pilot} from '../src/pilot.js'
import {Walk} from '../src/walk.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const net=loadMap(),{quarters,buildings}=net.map
const blocks={
  anne_bout:[327485,327486,327488,327622,327620,327619,327621,327814],
  precept_dunois:[327565,327564,327656,327558,327556,327557,327559],
  foulques_nerra:[327649,327648,327647,327644,21602534,327732,327729,327728]
}
const site=asset=>quarters.find(q=>q.asset===asset)

for(const [asset,ids] of Object.entries(blocks))test(asset+' · every surveyed footprint has one collision owner',()=>{
  const block=site(asset)
  assert.deepEqual(block.buildings,ids)
  assert.equal(block.solids.length,ids.length)
  for(const [i,id] of ids.entries()){
    const original=buildings.find(b=>b.id==='batiment.'+id)
    const wall=block.solids[i]
    assert.equal(quarters.filter(q=>q.buildings.includes(id)).length,1)
    assert.deepEqual(new Set(wall.ring),new Set(original.pts.slice(0,-1)),original.id)
    for(const [x,z] of wall.ring){
      const nearby=net.walls.at(x,z)
      assert.ok(nearby.some(s=>s.feature===wall&&s.x===x&&s.z===z))
      assert.ok(!nearby.some(s=>s.feature===original))
      const road=net.nearest(x,z,{main:true,byEdge:true})
      if(road)assert.ok(road.edge>0,original.id+' encroaches on the carriageway')
    }
  }
})

// Test each concave footprint as a set of triangles. A shared party wall
// is legal. Earcut winds each triangle counterclockwise, so a neighbour
// on or to the right of any one edge has no interior overlap.
function footprint(ring){
  const pts=ring.map(p=>new Vector2(...p))
  const box=new Box2().setFromPoints(pts)
  const triangles=ShapeUtils.triangulateShape(pts,[]).map(t=>t.map(i=>pts[i]))
  assert.ok(triangles.length)
  return {box,triangles}
}
function separated(a,b){
  return a.some((p,i)=>{
    const edge=a[(i+1)%3].clone().sub(p)
    const cross=q=>edge.cross(q.clone().sub(p))
    return Math.max(...b.map(cross))<=1e-8
  })
}

test('the 23 walls do not overlap one another or neighbouring houses, terraces and château grounds',()=>{
  const replaced=new Set(quarters.flatMap(q=>q.buildings.map(n=>'batiment.'+n)))
  const others=[...net.map.grounds.solids,...net.map.terraces.solids,...quarters.flatMap(q=>q.solids),
    ...buildings.filter(b=>!replaced.has(b.id)).map(b=>({name:b.id,ring:b.pts}))]
  const current=Object.keys(blocks).flatMap(name=>site(name).solids).map(wall=>({wall,...footprint(wall.ring)}))
  for(const other of others){
    const bounds=new Box2().setFromPoints(other.ring.map(p=>new Vector2(...p)))
    for(const {wall,box,triangles} of current){
      if(wall===other||!box.intersectsBox(bounds))continue
      const neighbour=footprint(other.ring)
      for(const a of triangles)for(const b of neighbour.triangles)
        assert.ok(separated(a,b)||separated(b,a),wall.name+' overlaps '+other.name)
    }
  }
})

test('the procedural shop atlas keeps both names but no generated shop uses their panels',()=>{
  // The atlas reserves three rows for windows, doors and shutters. The
  // next seven rows are the four-column shop grid in shopfronts.py.
  const excluded=['marketplace','library','social_facility','school','post_office']
  const names=net.map.shops.filter(([x,z,,kind])=>x>-260&&x<388&&z>-208&&z<230&&!excluded.includes(kind))
    .slice(0,28).map(row=>row[2])
  const data=gunzipSync(read('public/map/houses.bin.gz'))
  const used=new Set()
  for(const {g,uv} of geometryParts(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))){
    if(g.m!=='facades')continue
    for(let i=0;i<uv.length;i+=2){
      const row=Math.floor((1-uv[i+1])*4096/384)-3
      if(row>=0)used.add(names[row*4+Math.floor(uv[i]*4)])
    }
  }
  for(const name of ['Le Salon by Gwen','Le Precept']){
    assert.ok(names.includes(name))
    assert.ok(!used.has(name),name)
  }
  assert.ok(used.has('Langeais Optique')&&used.has('Ma Bouquetterie'))
})

test('the Dunois block’s carriage gate follows the slope without a buried or high step',()=>{
  const {floors}=site('precept_dunois')
  assert.equal(floors.length,1)
  const [{ring:[a,b],plane:[u,v,w]}]=floors
  for(let i=0;i<=30;i++){
    const x=a[0]+(b[0]-a[0])*i/30,z=a[1]+(b[1]-a[1])*i/30
    const rise=u*x+v*z+w-net.contact.lookup(x,z).y
    assert.ok(rise>0&&rise<.22,'step '+rise)
  }
})

// Match the centre route checks. Drive both legs with the normal controls,
// then use the pin's exact drop-off to test the driver's side exit.
function drive(car,from,to){
  const route=net.routeTo(from,to)
  assert.ok(route?.length>0)
  car.place(route.at(0))
  const guide=pilot(route,car,.32)
  car.event=type=>assert.notEqual(type,'reset')
  let s=0
  for(let i=0;i*STEP<route.length*.6+60&&s<route.length-2.7;i++){
    const cmd=guide()
    car.step(cmd)
    s=cmd.s
  }
  assert.ok(s>=route.length-2.7,from.id+' to '+to.id)
  assert.equal(car.collisions,0)
}

for(const [query,id,way,s,dir,approach] of [
  ['Le Salon by Gwen','salon_gwen',39195357,122.29,1,[[-43.34,118.95]]],
  ['Le Precept','precept',1151011753,22.47,-1,[[-34.68,-152.17]]],
  ['Rue Foulques Nerra','foulques_nerra',348403001,46.6,1,[[-6.73,-33.16],[-5,-36.52]]]
])for(const model of ['clio','rive'])test(model+' · drive and walk to '+query+' and back',()=>{
  const car=new Driver(net,model),nav=new Exploration(net,car)
  const walker=new Walk({scene:{add(){}}},net,{root:{}},car,{reset(){}},()=>{})
  const target=nav.search(query)[0],castle=nav.places.find(p=>p.id==='chateau')
  assert.equal(target.id,id)
  assert.ok(target.access&&!target.access.way.private)
  assert.deepEqual([target.access.way.id,target.access.s,target.access.dir],[way,s,dir])
  assert.equal(target.onFoot[0],target.access)
  const walk=target.onFoot.slice(1)
  assert.deepEqual(walk.map(p=>[p.x,p.z]),approach)
  assert.equal(dist(target,walk.at(-1)),0)
  drive(car,castle,target)
  assert.ok(nav.travel(target))
  assert.ok(walker.exit())
  const door={x:walker.x,z:walker.z}
  for(const p of [...walk,...walk.slice(0,-1).reverse(),door]){
    let ticks=Math.ceil((dist(walker,p)+4)/STEP)
    while(ticks-->0&&dist(walker,p)>.103){
      walker.heading=bearing(p.x-walker.x,p.z-walker.z)
      const gas=Math.min(1,2*dist(walker,p))*Math.max(0,Math.cos(angle(walker.yaw-walker.heading)))
      const ground=walker.y
      walker.step({gas,steer:0,brake:0,lookX:0,lookY:0,moveZ:0,analog:false,run:false},[])
      assert.ok(Math.abs(walker.y-ground)<.22)
    }
    assert.ok(dist(walker,p)<.12,'blocked at '+walker.x+', '+walker.z)
  }
  walker.enter()
  assert.equal(walker.active,false)
  drive(car,target,castle)
})

// Each entry identifies a street-facing edge and its expected numbers
// of light and window quads. Dunois wraps around two sides of the corner.
for(const [asset,fronts] of [
  ['anne_bout',[['salon',0,4,3]]],
  ['precept_dunois',[['precept',0,6,2],['terrace',0,1,1],['terrace',1,8,1]]],
  ['foulques_nerra',[['quatre',0,1,0],['dix',1,1,0]]]
])test(asset+' · lamp and shop glass winding and split normals face the street',async()=>{
  const block=site(asset)
  const faces=fronts.map(([name,edge,lamps,panes])=>{
    const {ring}=block.solids.find(w=>w.name===name)
    const [[x,z],[u,v]]=ring.slice(edge,edge+2)
    return {out:new Vector3(z-v,0,u-x).normalize(),Lampes:2*lamps,Vitrine:2*panes}
  })
  const loader=new GLTFLoader().register(parser=>({
    name:'geometry',
    loadMaterial:i=>Promise.resolve(new MeshBasicMaterial({name:parser.json.materials[i].name}))
  }))
  const b=read('public/assets/landmark_'+asset+'.glb')
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const kind=mesh.material.name.split(' | ').at(-1)
    if(kind!=='Vitrine'&&kind!=='Lampes')return
    const {index,attributes:{position,normal}}=mesh.geometry
    for(let i=0;i<index.count;i+=3){
      const ids=[0,1,2].map(j=>index.getX(i+j))
      const [a,b,c]=ids.map(j=>new Vector3().fromBufferAttribute(position,j))
      const n=b.sub(a).cross(c.sub(a)).normalize()
      const face=faces.find(f=>f.out.dot(n)>.99999)
      assert.ok(face,kind+' triangle '+i/3)
      for(const j of ids)assert.ok(face.out.dot(new Vector3().fromBufferAttribute(normal,j))>.99999)
      face[kind]--
    }
  })
  for(const f of faces)assert.deepEqual([f.Lampes,f.Vitrine],[0,0])
})

test('all 72 reflection slots still belong to Gambetta and the original Anne block',()=>{
  const report=name=>JSON.parse(read('qa/landmarks/landmark_'+name+'.json'))
  assert.equal(report('gambetta').rooms.length,67)
  assert.deepEqual(Object.keys(report('anne').probes).map(Number),[67,68,69,70,71])
  for(const asset of Object.keys(blocks)){
    assert.equal(report(asset).probes,undefined)
    assert.equal(site(asset).probes,undefined)
  }
})
