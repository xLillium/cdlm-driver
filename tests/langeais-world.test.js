import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadMap} from '../qa/map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {Exploration} from '../src/navigation.js'
import {Walk} from '../src/walk.js'
import {angle,bearing,dist,project} from '../src/math.js'
import {catchment} from '../src/shower.js'
import {underCover} from '../src/vernis.js'
import {parseGlb} from '../pipeline/landmarks.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const net=loadMap()
const neighbourhood=name=>net.map.quarters.find(s=>s.asset===name)
const near=(x,z)=>{
  const y=net.height(x,z)
  let d=Infinity
  for(const s of net.walls.at(x,z)){
    if(s.feature.top!=null&&(s.feature.top<y+.08||s.feature.base>y+1.68))continue
    const t=project(s,x,z)
    d=Math.min(d,Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz)-(s.feature.radius??0))
  }
  for(const p of net.trees.at(x,z))d=Math.min(d,Math.hypot(x-p.x,z-p.z)-p.r)
  return d
}

test('the published survey uses the authored roofs for the camera and rain',()=>{
  const covers=[]
  for(const name of ['piscine','preau','parc_lac','halles','fourchine']){
    const source=JSON.parse(read('blender_src/quartier_'+name+'.json'))
    const q=neighbourhood(name)
    assert.deepEqual(q.ceilings,source.ceilings)
    assert.ok(q.ceilings.length)
    for(const roof of q.ceilings){
      const x=roof.ring.reduce((v,p)=>v+p[0],0)/4,z=roof.ring.reduce((v,p)=>v+p[1],0)/4
      assert.equal(roof.ring.length,4)
      assert.ok(net.headroom(x,z,roof.ceiling-1)<=roof.ceiling-.34+.0001)
      const plane=catchment(roof)
      assert.ok(plane.planes.every(p=>p.x*x+p.y+p.z*z<-.5),name)
      assert.ok(underCover([plane],{x,z,y:roof.ceiling-1.6}))
      assert.ok(!underCover([plane],{x,z,y:roof.ceiling}))
      covers.push(plane)
    }
  }
  for(const [x,z] of [[992.95,-514],[132.8,25.1],[1483.95,-884.86],[1487.30,-886.86]]){
    assert.ok(underCover(covers,{x,z,y:net.height(x,z)}))
    assert.ok(near(x,z)>.85)
  }
  assert.ok(!underCover(covers,{x:972.6,z:-526,y:40}))
  assert.equal(net.height(992.95,-514).toFixed(3),'40.207')
  assert.equal(near(992.95,-514)>5,true)
})

test('the terrain stays below the lake surface throughout the interior',()=>{
  const lake=net.map.waters.find(w=>w.outer.some(([x,z])=>x>760&&x<970&&z<-409&&z>-522))
  assert.ok(lake&&lake.h>38&&lake.h<39)
  let samples=0
  for(let x=692;x<=980;x+=2)for(let z=-510;z<-262;z+=2){
    // Exclude the dry shoulder and the path at the edge of the mask.
    if([[0,0],[0,-3],[0,3],[-3,0],[3,0]].some(([u,v])=>net.water[net.index(x+u,z+v)]!==2))continue
    const height=net.height(x,z)
    assert.ok(height>37&&height<lake.h-.05,'bed at '+x+', '+z)
    samples++
  }
  assert.ok(samples>8000)
})

test('the two pool surfaces are level 25 by 12.5 m quads in one material',()=>{
  assert.equal(neighbourhood('piscine').solids.filter(s=>s.symbol==='pool').length,2)
  assert.equal(neighbourhood('parc_lac').floors.filter(f=>f.symbol==='court').length,2)
  const {doc,bin}=parseGlb(read('public/assets/landmark_piscine.glb'))
  const water=doc.meshes.flatMap(m=>m.primitives).filter(p=>doc.materials[p.material].name.endsWith(' | Bassin'))
  assert.equal(water.length,1)
  const {attributes,indices}=water[0]
  assert.equal(doc.accessors[indices].count,12)
  const a=doc.accessors[attributes.POSITION],v=doc.bufferViews[a.bufferView]
  assert.equal(a.count,8)
  const p=new Float32Array(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),24)
  const sides=[]
  for(let i=0;i<8;i++){
    assert.ok(Math.abs(p[3*i+1]-1.725)<.001)
    for(let j=0;j<i;j++)sides.push(Math.hypot(p[3*i]-p[3*j],p[3*i+2]-p[3*j+2]))
  }
  for(const size of [25,12.5])assert.equal(sides.filter(d=>Math.abs(d-size)<.001).length,4)
  assert.equal(doc.accessors[attributes.TEXCOORD_0].count,8)
})

test('public approaches are routable both ways, with space to park and finish on foot',()=>{
  const car=new Driver(net),nav=new Exploration(net,car)
  const walker=new Walk({scene:{add(){}}},net,{root:{}},new Driver(net),{reset(){}},()=>{})
  const queries={halles:'Les Halles',bibliotheque:'bibliothèque',pointp:'Point P',
    piscine:'piscine',preau:'preau du lac',tennis:'tennis du lac',
    camping:'camping municipal',carrefour:'Carrefour Market',brico:'Mr Bricolage',station:'station essence',galerie:'galerie de la fourchine'}
  for(const [id,query] of Object.entries(queries)){
    const target=nav.search(query).find(p=>p.id===id)
    assert.ok(target,query)
    assert.ok(!target.way.private)
    for(const [a,b] of [[nav.places[0],target],[target,nav.places[0]]]){
      const route=net.routeTo(a,b)
      assert.ok(route?.length>20,query)
    }
    assert.ok(nav.travel(target))
    assert.ok(near(car.x,car.z)>1.65,query)
    if(!target.onFoot)continue
    assert.ok(target.access.name&&target.access.name!==target.name)
    const [start,...walk]=target.onFoot
    const {x,z}=start,y=net.height(x,z)
    Object.assign(walker,{x,z,y,yaw:bearing(walk[0].x-x,walk[0].z-z),active:true,speed:0,turn:0,viewY:y})
    for(const p of [...walk,...target.onFoot.slice(0,-1).reverse()]){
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
  }
})

test('both forecourt lanes remain clear beside the pump island',()=>{
  for(const [x,z,u,v] of [[1479.06,-893.1,1488.4,-877.1],[1482.54,-895.4,1492.11,-878.46]]){
    for(let i=0;i<=200;i++)assert.ok(near(x+(u-x)*i/200,z+(v-z)*i/200)>1.08)
  }
})

test('GPS exits two-way spurs directly and still serves a destination ahead',()=>{
  const car=new Driver(net),nav=new Exploration(net,car)
  const find=id=>nav.places.find(p=>p.id===id)
  for(const [id,goal] of [['halles','piscine'],['pointp','carrefour'],['preau','carrefour']]){
    const stop=find(id)
    nav.travel(stop)
    const exit=net.routeTo(car,find(goal))
    assert.ok(exit&&Math.cos(exit.at(0).yaw-car.yaw)<-.95,id+' should start back out')
    const ahead=nav.place('ahead','Destination',stop.way,stop.s+stop.dir*1.6,stop.dir)
    const short=net.routeTo(car,ahead)
    assert.ok(short&&short.length<3&&Math.cos(short.at(0).yaw-car.yaw)>.9,id+' same edge')
  }
})
