import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {loadMap} from '../qa/map.mjs'
import {Boarding} from '../src/boarding.js'
import {doorways,Visits} from '../src/visits.js'
import {Driver,STEP} from '../src/driving.js'
import {riverside} from '../src/escale.js'
import {angle,bearing,dist} from '../src/math.js'
import {Exploration} from '../src/navigation.js'
import {Seating} from '../src/seating.js'
import {Walk} from '../src/walk.js'

const net=loadMap()
riverside(net,[])
const ids=['chateau','gare','boulangerie_eglise','optician']
test('A single searchable entrance serves each interior and keeps the existing place IDs',()=>{
  const nav=new Exploration(net,new Driver(net))
  for(const query of ['inside','visit','intérieur']){
    assert.deepEqual(nav.search(query).map(place=>place.id),ids)
  }
  for(const [i,query] of ['guardroom','salle d’attente','bakery','opticien'].entries()){
    const p=nav.search(query)[0]
    assert.equal(p.id,ids[i])
    const {x,y,z}=doorways.find(d=>d.id===(p.id==='boulangerie_eglise'?'bakery':p.id))
    assert.deepEqual(p.onFoot.at(-1),{x,y,z})
    assert.equal(p.onFoot[0],p.access)
    assert.ok(!p.access.way.private)
    assert.ok(net.routeTo(p,net.getStart())?.length>500)
  }
})

test('GPS arrival keeps only the last walking leg until cleared or driven away from',()=>{
  const car=new Driver(net),nav=new Exploration(net,car)
  for(const target of nav.search('visit')){
    car.place(net.getStart())
    assert.ok(nav.go(target))
    assert.equal(nav.footGoal,null)
    const path=nav.route
    nav.progress=path.length-15
    car.place(path.at(path.length-12))
    nav.step(STEP)
    assert.equal(nav.route,path)
    car.place(path.at(path.length-3))
    nav.step(STEP)
    assert.equal(nav.route,null)
    assert.equal(nav.goal,null)
    assert.equal(nav.footGoal,target)
    nav.clear()
    assert.equal(nav.footGoal,null)
    nav.travel(target)
    assert.equal(nav.footGoal,target)
    car.place(net.getStart())
    nav.step(STEP)
    assert.equal(nav.footGoal,null)
  }
  nav.travel(nav.addresses[0])
  assert.equal(nav.footGoal,null)
})

function follow(walk,to){
  let ticks=Math.ceil((dist(walk,to)+4)/STEP)
  while(ticks-->0&&dist(walk,to)>.1){
    walk.heading=bearing(to.x-walk.x,to.z-walk.z)
    const gas=Math.min(1,2*dist(walk,to))*Math.max(0,Math.cos(angle(walk.yaw-walk.heading)))
    const ground=walk.y
    walk.step({gas,steer:0,brake:0,lookX:0,lookY:0,moveZ:0,analog:false,run:false},[])
    assert.ok(Math.abs(walk.y-ground)<.22,'step at '+walk.x+', '+walk.z)
  }
  assert.ok(dist(walk,to)<.11,'blocked at '+walk.x+', '+walk.z+' aiming for '+to.x+', '+to.z)
}

function transfer(boarding,entering){
  assert.ok(boarding.start(entering))
  for(let i=0;i<5/STEP&&boarding.active;i++)boarding.step(STEP)
  assert.equal(boarding.active,false)
}

for(const id of [...ids,'guinguette'])test(id+' · driver’s door to the entrance and back in both cars',()=>{
  for(const model of ['clio','rive']){
    const car=new Driver(net,model),nav=new Exploration(net,car)
    const stage={backend:'WebGPU',scene:{add(){}},camera:new PerspectiveCamera()},cam={reset(){}}
    const walk=new Walk(stage,net,{root:{}},car,cam,assert.fail)
    const game={car,net,stage,cam,walk,traffic:{near:[]},notify:assert.fail}
    const boarding=new Boarding(game)
    nav.travel(nav.places.find(p=>p.id===id))
    const target=nav.footGoal
    transfer(boarding,false)
    const start={x:walk.x,z:walk.z},path=target.onFoot.slice(1)
    for(const point of path)follow(walk,point)
    if(target.visit){
      assert.ok(Math.abs(walk.y-target.y)<.06)
      assert.match(new Visits(game).target()?.label,/^Enter /)
    }
    if(id==='guinguette')assert.equal(new Seating(game).target()?.label,'Sit at the guinguette')
    for(const point of path.slice(0,-1).reverse())follow(walk,point)
    follow(walk,start)
    transfer(boarding,true)
    assert.equal(walk.active,false)
  }
})
