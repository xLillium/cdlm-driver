import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera} from 'three'
import {Grid,lineSegment,project,random} from '../src/math.js'
import {boomReach,contact} from '../src/boom.js'
import {CameraRig} from '../src/camera.js'

const point=(x,y,z)=>new Vector3(x,y,z)
const place=()=>({walls:new Grid(12),trees:new Grid(20),headroom:()=>Infinity,deckAt:()=>null,height:()=>0})
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,Math.abs(x-y)+' difference '+x+' vs '+y)
const add=(net,z,wall={base:0,h:15},x=-3,u=3)=>net.walls.segment(lineSegment(x,z,u,z,wall),3.7)
const origin=point(0,1,0)

test('chase sweep respects wall height, wall thickness, roofline and overhang',()=>{
  const net=place()
  const finish=point(0,1,8)
  add(net,3,{base:0,h:.7})
  add(net,4,{base:2,top:4})
  add(net,6,{base:0,h:4,radius:.4})
  near(boomReach(net,origin,finish),(6-.4-.30)/8)
  near(boomReach(net,origin,point(0,4,8)),3.7/8)
  near(boomReach(net,point(0,7,0),point(0,6,8)),1)
  near(boomReach(net,point(0,7,0),point(0,1,8)),(7-4.17)/6)
  near(boomReach(net,point(0,.5,0),point(0,.5,8)),2.7/8)
})

test('camera cannot slip through a thin wall, round corner, tree or van between samples',()=>{
  const net=place()
  const finish=point(0,1,38)
  add(net,18.42,{base:0,h:8},.2,.3)
  near(boomReach(net,origin,finish),(18.42-Math.sqrt(.3**2-.2**2))/38)
  net.trees.rect(0,9,0,9,{x:0,z:9,y:0,h:6,r:.25},3.7)
  near(boomReach(net,origin,finish),(9-.55)/38)
  near(boomReach(net,origin,finish,.3,[{x:0,y:0,z:6,yaw:0,active:true,id:'van'}]),(6-1.67-1.30)/38)
  near(boomReach(net,origin,finish,.3,[{x:0,y:-4,z:6,yaw:0,active:true,id:'van'}]),(9-.55)/38)
})

test('oblique sweeps agree with a fine brute-force reference including cap grazes',()=>{
  const rng=random(2613),gap=.33
  for(let i=0;i<1400;i++){
    const a=()=>rng()*5-2.5
    const px=a(),pz=a(),dx=a()*2,dz=a()*2,s=lineSegment(a(),a(),a(),a(),null)
    const gapAt=t=>{
      const x=px+dx*t,z=pz+dz*t,k=project(s,x,z)
      return (x-s.x-k*s.dx)**2+(z-s.z-k*s.dz)**2
    }
    const hit=contact(px,pz,dx,dz,s.x,s.z,s.dx,s.dz,s.len,gap,0,1)
    if(gapAt(0)<=gap**2)continue
    for(let j=0;j/2400<hit-1e-8;j++)assert.ok(gapAt(j/2400)>=gap**2-1e-8)
    if(hit<1)near(gapAt(hit),gap*gap)
  }
})

test('close compression lifts the chase view, clears low roofs, and recovers at a consistent rate',()=>{
  const run=hz=>{
    const net=place(),cam=new PerspectiveCamera(),rig=new CameraRig(cam,net)
    add(net,2.52)
    net.headroom=()=>3.15
    const car={x:0,y:0,z:0,yaw:0,speed:0,slip:0,omega:0,damagePulse:0,rough:0,ay:0,elapsed:0,roadPitch:0}
    const step=()=>rig.driving(1/hz,car,car)
    step()
    near(cam.position.z,2.19)
    assert.ok(cam.position.y>=2.7&&cam.position.y<=3.15)
    net.walls=new Grid(12)
    step()
    assert.ok(cam.position.z>2.19&&cam.position.z<2.19+30/hz)
    for(let i=1;i<hz/2;i++)step()
    assert.ok(cam.position.z>6.36&&cam.position.z<6.63)
    return cam.position.z
  }
  near(run(30),run(60));near(run(60),run(144))
})

test('photo orbit stays independent of the retraction used while driving',()=>{
  const net=place(),rig=new CameraRig(new PerspectiveCamera(),net)
  add(net,1.94)
  const target=point(0,2,7)
  rig.avoid(origin,target)
  near(target.z,1.73);near(rig.reach,1)
  rig.avoid(origin,point(0,2,7),1/60,null,true)
  near(rig.reach,1.75/7)
  const raised=point(0,37,2)
  rig.avoid(origin,raised)
  near(raised.z,2)
})
