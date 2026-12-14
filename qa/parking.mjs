import {loadMap} from './map.mjs'
import {trafficSpecs} from '../src/vehicles.js'
import {project} from '../src/math.js'
import assert from 'node:assert/strict'
const net=loadMap()
const problems=[]
let road=Infinity,gap=Infinity,warp=0
for(const [i,p] of net.parked.entries()){
  const spec=trafficSpecs[p.id],c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const point=(u,v)=>[p.x+u*c-v*s,p.z-u*s-v*c]
  const closest=new Map()
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=a*spec.width*.433,y=b*spec.wheelbase*.5
    const [u,v]=point(x,y)
    const error=Math.abs(net.height(u,v)+(p.lift??0)-p.y-y*Math.tan(p.pitch)-x*Math.tan(p.roll))
    warp=Math.max(warp,error)
    if(error>.036)closest.set('height',error)
  }
  for(const a of [-1,0,1])for(let b=-1;b<1.01;b+=.1){
    const [u,v]=point(a*spec.width*.491,b*spec.length*.486)
    const way=net.nearest(u,v,{main:true,byEdge:true})
    if(way){
      road=Math.min(road,way.edge)
      if(way.edge<.01)closest.set('road',Math.min(way.edge,closest.get('road')??99))
    }
    const test=(label,d)=>{
      gap=Math.min(gap,d)
      if(d<.09)closest.set(label,Math.min(d,closest.get(label)??99))
    }
    for(const wall of net.walls.at(u,v)){
      if(wall.feature.id==='Stationnement'){
        if(!a&&b>-.05&&b<.05)continue
        const ring=wall.feature.ring
        if(Math.hypot((ring[0][0]+ring[4][0])/2-p.x,(ring[0][1]+ring[4][1])/2-p.z)<.09)continue
      }
      const t=project(wall,u,v)
      test(wall.feature.id,Math.hypot(u-wall.x-wall.dx*t,v-wall.z-wall.dz*t)-(wall.feature.radius||0))
    }
    for(const tree of net.trees.at(u,v))test('tree',Math.hypot(u-tree.x,v-tree.z)-tree.r)
  }
  if(closest.size)problems.push([i,p.id,p.x,p.z,Object.fromEntries(closest)])
}
console.log('Parked',net.parked.length,'closest lane',road.toFixed(3),'clearance',gap.toFixed(3),'max wheel residual',warp.toFixed(3))
if(problems.length)console.log(problems)
assert.equal(problems.length,0)
