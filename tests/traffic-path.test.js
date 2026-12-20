import test from 'node:test'
import assert from 'node:assert/strict'
import {track} from '../src/math.js'
import {RoadNetwork} from '../src/network.js'
import {Traffic} from '../src/traffic.js'

test('traffic waits for an open door in its lane and proceeds when it shuts',()=>{
  const way={limit:50,width:6}
  const route=track([{x:0,z:0,y:41,way},{x:0,z:180,y:41,way}])
  route.controls=[]
  function approach(id,side,y){
    const player={id,x:side*2.9,z:34,y,yaw:0,speed:0,doorOpen:+(side>0),passengerDoorOpen:+(side<0)}
    const car={...route.at(0),route,s:0,speed:11,active:true,caution:1,stop:0,waiting:0}
    const traffic=Object.assign(Object.create(Traffic.prototype),{
      net:{},frame:0,observers:[],near:[],cars:[car],position:{},ahead:{},steering:{},
      crosswalk:{step(){},limit:(_,speed)=>speed}
    })
    for(let i=0;i<120*10;i++)traffic.step(player)
    if(y===41){
      assert.ok(car.z>27&&car.z<30&&car.speed<.05,id+' stops clear of the door')
      player.doorOpen=player.passengerDoorOpen=0
      for(let i=0;i<120*4;i++)traffic.step(player)
    }
    assert.ok(car.z>40&&car.speed>5,id+' can pass on a clear lane')
  }
  for(const id of ['clio','rive'])for(const side of [-1,1]){
    approach(id,side,41)
    approach(id,side,46)
  }
})

test('traffic samples retain the exact lane and axle heights across joins, jumps and stale cursors',()=>{
  const path=track(Array.from({length:47},(_,i)=>({
    x:Math.cos(i)*3,z:i*1.35,y:i%5,way:i
  })))
  const out={}
  for(const p of path.pts){
    for(const delta of [-100,-1.6,-1e-10,0,1e-10,1.6,100]){
      const d=p.s+delta
      const expected=path.at(d,.8)
      for(const hint of [-1,0,expected.i-1,expected.i,expected.i+1,36,45,57]){
        assert.equal(path.at(d,.8,out,hint),out)
        assert.deepEqual(out,expected)
        assert.equal(path.heightAt(d,hint),expected.y)
      }
    }
  }
})

test('reused route search isolates restrictions, unreachable trips and live paths',()=>{
  const coords=[[0,0],[4,0],[8,0],[4,5],[12,0],[12,5],[14,5]]
  const ways=[[0,1],[1,2],[1,3],[3,2],[2,4],[5,6]].map(([a,b],id)=>({
    id,p:[a,b].map(i=>[...coords[i],45]),idx:[0,1],ns:[a,b],one:true,
    kind:'residential',width:5,paved:true
  }))
  const map={extent:[-16,-16,16,16],ways,buildings:[],trees:[],rules:[[0,1,1,'no_left_turn']],
    bridge:{start:[0,0],end:[0,12]}}
  const net=new RoadNetwork(map,new ArrayBuffer(16*16*4))
  const [a,b,c,,d,e]=coords.map((_,i)=>net.nodes.get(i))
  const ids=path=>path.map(link=>link.id)
  const first=net.find(b,d)
  assert.deepEqual(ids(first),[1,4])
  for(let i=0;i<8;i++){
    assert.equal(net.find(a,e),null)
    assert.deepEqual(ids(net.find(b,c,net.links[0])),[2,3])
    assert.deepEqual(ids(net.find(b,c,null,{avoid:1})),[2,3])
    assert.deepEqual(ids(net.find(a,d)),[0,2,3,4])
    assert.deepEqual(ids(net.find(b,c)),[1])
    assert.deepEqual(net.find(a,a),[])
  }
  assert.deepEqual(ids(first),[1,4])
})

test('preparing a route keeps the random sequence and splices the actual arrival pose',()=>{
  const inbound={end:{x:0,z:100}},other={end:{x:0,z:100}}
  function run(prepare,arrive){
    const traffic=Object.create(Traffic.prototype)
    const route=track([{x:0,z:0,y:0},{x:0,z:100,y:0}])
    const nodes=traffic.nodes=[{x:0,z:400},{x:300,z:100}]
    const calls=[]
    const draws=[.72,.31,.52]
    traffic.rng=()=>draws.shift()
    traffic.net={
      find(start,end,from){
        calls.push(['find',from===inbound,nodes.indexOf(end)])
        return [{end,len:300}]
      },
      pathSamples([{end}]){
        calls.push(['sample'])
        return [{x:0,z:100,y:0},{x:end.x,z:end.z,y:0}]
      }
    }
    if(prepare){
      traffic.prepareRoute(inbound)
      assert.deepEqual(calls,[['find',true,1]])
      traffic.prepareRoute(inbound)
      traffic.prepareRoute(inbound)
      assert.equal(calls.length,2)
    }
    route.last=arrive
    const car={route,s:96.14}
    traffic.continueRoute(car,{x:0,z:0})
    assert.equal(car.s,0)
    assert.equal(car.route.pts[0].z,96.14)
    assert.equal(traffic.roll(),.31)
    assert.equal(calls.length,prepare&&arrive!==inbound?4:2)
    return car.route.pts
  }
  for(const arrival of [inbound,other])assert.deepEqual(run(true,arrival),run(false,arrival))
})
