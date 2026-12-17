import test from 'node:test'
import assert from 'node:assert/strict'
import {loadMap} from '../qa/map.mjs'
import {hall,marketLayout,SundayMarket} from '../src/market.js'
import {townRoutes,schedule,stepOuting} from '../src/errands.js'
import {project} from '../src/math.js'

const net=loadMap(),env={market:false,night:false,dusk:false,rain:0}
const centre={x:148,z:25}
const market=Object.assign(Object.create(SundayMarket.prototype),
  {net,active:false,group:{visible:false},...marketLayout(net)})

function count(){
  let count=0
  for(const bucket of net.walls.buckets.values())count+=bucket.length
  return count
}

export function checkPaths(rows){
  for(const r of rows){
    let last
    for(let s=0;s<r.path.length+.025;s+=.05){
      const {x,y,z}=r.path.at(s)
      const msg=r.visit+' at '+x.toFixed(2)+', '+z.toFixed(2)
      const q=net.sample(x,z)
      assert.ok(!q.wet,msg)
      assert.ok(last==null||Math.abs(last-y)<.17,msg+' step')
      last=y
      for(const a of net.walls.at(x,z)){
        if(a.feature.top!=null&&(a.feature.top<y+.08||a.feature.base>y+1.68))continue
        const f=project(a,x,z)
        assert.ok(Math.hypot(x-a.x-a.dx*f,z-a.z-a.dz*f)>(a.feature.radius||0)+.42,msg+' '+a.feature.id)
      }
      for(const a of net.trees.at(x,z))assert.ok(Math.hypot(x-a.x,z-a.z)>a.r+.42,msg+' tree')
    }
  }
}

test('Market tables have removable contacts and a clear aisle on the actual hall floor',()=>{
  const base=count(),rows=townRoutes(net)
  checkPaths(rows.filter(r=>!r.market))
  try{
    market.set(true)
    assert.equal(market.group.visible,true)
    assert.equal(market.anchors.length,8)
    const n=count()
    assert.ok(n>base)
    market.set(true)
    assert.equal(count(),n)
    for(let u=-10;u<23;u+=.25){
      const [x,z]=hall(u,0)
      for(const a of market.walls){
        const f=project(a,x,z)
        assert.ok(Math.hypot(x-a.x-a.dx*f,z-a.z-a.dz*f)>2.35)
      }
    }
    checkPaths(rows.filter(r=>!r.weekday))
  }finally{market.set(false)}
  market.set(false)
  assert.equal(count(),base)
  assert.equal(market.group.visible,false)
})

test('Outings respect the weekday, closing time and distance and keep their own clocks',()=>{
  const rows=townRoutes(net)
  schedule(rows,centre,1/30,env)
  assert.ok(rows.every(r=>r.active===!r.market))
  const vendor=rows.find(r=>r.visit==='vendor')
  const t=vendor.clock
  schedule(rows,centre,1/30,{...env,market:true})
  assert.equal(rows.filter(r=>r.active&&r.visit==='vendor').length,4)
  assert.ok(vendor.clock>t)
  schedule(rows,centre,1/30,{...env,night:true})
  assert.ok(rows.every(r=>r.active===false))
  schedule(rows,{x:1000,z:-400},1/30,env)
  assert.ok(rows.every(r=>r.active===false))
})

test('A shopper stops by a car and waits under cover in rain before walking back',()=>{
  const r=townRoutes(net).find(r=>r.visit==='square')
  const car=r.path.at(r.clock*r.speed),time=r.clock
  stepOuting(r,1/30,{...env,car})
  assert.equal(r.clock,time)
  assert.equal(r.pose.speed,0)
  for(let i=0;i<1200;i++)stepOuting(r,1/30,{...env,rain:1})
  const end=r.path.at(r.path.length)
  assert.ok(Math.hypot(end.x-r.pose.x,end.z-r.pose.z)<.01)
  assert.equal(r.pose.speed,0)
  for(let i=0;i<170;i++)stepOuting(r,1/30,env)
  assert.ok(r.pose.speed>0&&Number.isFinite(r.pose.yaw))
})
