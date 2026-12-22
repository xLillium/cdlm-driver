import test from 'node:test'
import assert from 'node:assert/strict'
import {loadMap} from '../qa/map.mjs'
import {STEP} from '../src/driving.js'
import {Traffic,followRoute} from '../src/traffic.js'
import {angle,random} from '../src/math.js'

const net=loadMap()

test('one walk along the lane gives the exact route pose and axle heights, whatever edge it starts from',()=>{
  const rng=random(11),{routes}=new Traffic(net)
  for(const path of routes)for(let k=0;k<400;k++){
    // Ends, joins between edges and both axle offsets from a join.
    const joint=path.pts[Math.floor(rng()*path.pts.length)].s
    const s=k%4===0?joint+[0,1.6,-1.6,1e-10][Math.floor(rng()*4)]:rng()*(path.length+8)-4
    const i=[undefined,-1,path.at(s+rng()*4-2).i,Math.floor(rng()*path.edges.length*1.4)][k%4]
    const car={route:path,s,i,yaw:rng()*7-3.5}
    const p=path.at(s),yaw=car.yaw+angle(p.yaw-car.yaw)*(1-Math.exp(-STEP*14))
    const pitch=Math.atan2(path.heightAt(s+1.6)-path.heightAt(s-1.6),3.2)
    followRoute(car)
    assert.deepEqual([car.x,car.y,car.z,car.i,car.yaw,car.pitch],[p.x,p.y,p.z,p.i,yaw,pitch])
  }
})

test('road queries near a focus match a search of the whole cell',()=>{
  const rng=random(5),path=net.getIntro(true)
  const whole=query=>{
    const {list}=net.near
    net.near.list=null
    const result=query()
    net.near.list=list
    return result
  }
  let narrowed=0
  for(let s=0;s<path.length;s+=1.7){
    const p=path.at(s),x=p.x+rng()*16-8,z=p.z+rng()*16-8
    const level=rng()<.1?null:p.y+(rng()<.8?rng()*.4-.2:rng()*8-4)
    net.focus(x,z,level)
    if(net.near.count<net.near.size)narrowed++
    for(let k=0;k<6;k++){
      const u=x+rng()*4-2,v=z+rng()*4-2,h=level===null?null:level+rng()-.5
      for(const query of [()=>net.sample(u,v,h),()=>net.nearest(u,v,null,h)])assert.deepEqual(query(),whole(query))
    }
  }
  assert.ok(narrowed>path.length/4)
})
