import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Vector3,Vector4} from 'three'
import {uniform} from 'three/tsl'
import {Grid,lineSegment,random} from '../src/math.js'
import {BeamFan,HEAD,TAIL,RIVE,SAMPLES} from '../src/beam-visibility.js'
import {PassingLights,lensPose} from '../src/passing-lights.js'
import {trafficSpecs} from '../src/vehicles.js'

const forward=new Vector3(0,-1,0)
const origin=new Vector3(0,40,0)
const lens=new Vector4(2,.65,.68,1)
function fan(back=false,pos=origin,axis=forward,slot=0){
  return new BeamFan().begin(new Uint8Array(2*SAMPLES*6),slot,back,pos,axis,lens)
}
const encoded=(f,j)=>f.bytes[f.offset+j*2]
const middle=f=>encoded(f,SAMPLES/2)
const metres=(f,k)=>encoded(f,k)*f.range/255

test('lamp fans match direct world-ray intersections through both clipping planes',()=>{
  const rng=random(37130)
  let hit=0,clear=0
  for(let k=0;k<200;k++){
    const yaw=rng()*Math.PI*2
    const {range,spread,setback}=k%2?HEAD:TAIL
    const f=fan(k%2===0,new Vector3(1130,45,-677),new Vector3(Math.sin(yaw),Math.cos(yaw),0),k%6)
    const {dx,dz}=f
    const x=(rng()*2-1)*range,z=(rng()*2-1)*range
    const u=(rng()*2-1)*range*2,v=(rng()*2-1)*range*2
    f.segment(f.x+x,f.z+z,u,v,38,53)
    for(let i=0;i<SAMPLES;i++){
      const lateral=((i+.5)*2/SAMPLES-1)*spread
      // Brute-force reference. Start at the virtual aperture and test
      // each ray in world space without clipping the wall to the beam.
      const ax=x+setback*dx,az=z+setback*dz
      const rx=dx-lateral*dz,rz=dz+lateral*dx
      const det=rx*v-rz*u
      const t=(ax*v-az*u)/det-setback
      const h=(ax*rz-az*rx)/det
      const blocked=h>=0&&h<=1&&t>=0&&t<range
      if(blocked)hit++
      else clear++
      assert.equal(encoded(f,i),blocked?Math.round(t*255/range):255)
    }
  }
  assert.ok(hit>2500&&clear>2500)
})

test('the first solid boundary shadows the beam at its own deck level',()=>{
  const f=fan(),walls=new Grid(12)
  const add=(z,y,top,id='Mur')=>walls.segment(lineSegment(-30,z,30,z,{base:y,top,id}),3.8)
  add(-21,39,55)
  add(-16,40,46)
  add(-12,33,38)
  add(-8,42,45)
  add(-6,40,41,'Clôture')
  f.survey(walls)
  assert.ok(Math.abs(metres(f,SAMPLES/2)-14)<.08)
  f.body(0,40,-9,.25,4.36,1.9)
  assert.ok(metres(f,SAMPLES/2)<6)
  assert.ok(metres(f,SAMPLES/2)>4)
  assert.ok(metres(f,5)>13)
  f.begin(f.bytes,0,false,origin,forward,lens)
  assert.equal(middle(f),255)
  f.survey(walls)
  assert.ok(Math.abs(metres(f,SAMPLES/2)-14)<.08)
})

test('uphill, downhill and rear spill respect grade, distance and independent storage',()=>{
  const f=fan(false,origin,new Vector3(0,-1,.1),3)
  f.segment(-3,-12,6,0,39,41.1)
  assert.equal(middle(f),255)
  f.segment(-3,-12,6,0,41.18,42)
  assert.ok(Math.abs(metres(f,SAMPLES/2)-10)<.08)
  const rear=new BeamFan().begin(f.bytes,3,true,origin,new Vector3(0,-1,.1),lens)
  rear.segment(-3,4,6,0,40,41)
  assert.ok(Math.abs(metres(rear,SAMPLES/2)-2)<.011)
  assert.ok(Math.abs(metres(f,SAMPLES/2)-10)<.08)
  const down=fan(false,origin,new Vector3(0,-1,-.1))
  down.segment(-3,-12,6,0,40,42)
  assert.equal(middle(down),255)
  down.segment(-3,-12,6,0,39,40)
  assert.ok(middle(down)<80)
})

test('projected emitter origins match the rotated lenses on all four cars',()=>{
  const unit=new Vector4()
  for(const spec of Object.values(trafficSpecs))for(const point of [spec.lamps,spec.tails]){
    for(const angle of [-.16,0,.135]){
      lensPose(unit,point,Math.sin(angle),Math.cos(angle),.8)
      const p=new Vector3(...point).applyAxisAngle(new Vector3(1,0,0),angle)
      assert.ok(Math.abs(unit.x-Math.abs(p.z))<1e-10)
      assert.ok(Math.abs(unit.y-p.y)<1e-10)
      assert.equal(unit.z,point[0])
      assert.equal(unit.w,.8)
    }
  }
})

test('the light budget follows the camera and clears immediately when traffic is disabled',()=>{
  const stage={camera:{position:new Vector3(0,42,0)},quality:'high',hour:1,
    optics:{wetness:uniform(1)},renderer:{initTexture(){}}}
  const field=new PassingLights(stage,{walls:new Grid(12)})
  const rows=new Map()
  for(const x of [25.1,-15,2,70,-8,-18,6,-5,98]){
    const root={position:new Vector3(x,41,0),rotation:{x:.08,y:0}}
    rows.set({x,id:'city',lights:true,brake:0},{root,spec:trafficSpecs.city,length:4,width:1.75})
  }
  for(const [quality,count] of [['ultra',6],['high',4],['performance',2]]){
    stage.quality=quality
    field.update(rows)
    assert.equal(field.count.value,count)
    assert.deepEqual(field.active.map(car=>car.x),[2,-5,6,-8,-15,-18].slice(0,count))
  }
  stage.camera.position.x=101
  field.update(rows)
  assert.deepEqual(field.active.map(car=>car.x),[98,70])
  const glow=field.data[3].w
  field.active[0].brake=1
  field.update(rows)
  assert.ok(field.data[3].w>glow*4)
  for(const actor of rows.keys()){actor.lights=false;actor.brake=0}
  field.update(rows)
  assert.equal(field.count.value,0)
  field.update(new Map())
  assert.equal(field.active.length,0)
})

test('clipping by grid cell preserves lamps, long boundary segments and later parking rows',()=>{
  const walls=new Grid(12),items=[],rng=random(1337)
  function add(x,z,u,v,feature){
    const s=lineSegment(x,z,u,v,feature)
    walls.segment(s,3.8)
    items.push(s)
  }
  for(let i=0;i<206;i++){
    const x=rng()*240-120,z=rng()*240-120
    add(x,z,x+145*rng()-74,z+132*rng()-66,{id:'batiment',h:7,base:36})
  }
  const field=fan(),ref=fan()
  for(let frame=0;frame<138;frame++){
    if(frame===62)add(-138,-19,141,7,{id:'Stationnement',base:39,top:45})
    const a=frame*.33
    const location=new Vector3(Math.sin(a*.75)*60,40,Math.cos(a*.94)*46)
    const dir=new Vector3(Math.cos(a),Math.sin(a),rng()*.18-.09)
    field.begin(field.bytes,0,false,location,dir,lens)
    ref.begin(ref.bytes,0,false,location,dir,lens)
    field.survey(walls)
    for(const s of items)ref.segment(s.x,s.z,s.dx,s.dz,s.feature.base,s.feature.top??43)
    assert.deepEqual(field.bytes,ref.bytes)
  }
})

test('the RIVE sees a car even when its own lamps are the only ones switched on',()=>{
  const body=new Object3D()
  body.position.set(-199,41.5,-35)
  const stage={camera:body,player:body,quality:'high',hour:0,
    optics:{wetness:uniform(0)},renderer:{initTexture(){}}}
  const field=new PassingLights(stage,{walls:new Grid(12)})
  const spot={intensity:400,position:new Vector3(0,.531,-2.276),colorNode:()=>{}}
  field.attach({root:body,body,headlights:spot})
  const other=new Object3D()
  other.position.copy(body.position)
  other.position.z-=15
  const cars=new Map([[{lights:false,brake:0},{root:other,spec:trafficSpecs.city,length:4,width:1.75}]])
  field.update(cars)
  const row=field.depth.image.height-1
  const distance=()=>field.bytes[2*row*SAMPLES+SAMPLES]/255*RIVE.range
  assert.ok(Math.abs(distance()-(15-2.276-4*.44))<.11)
  assert.equal(field.count.value,0)
  assert.equal(field.direction.value.w,1)
  other.position.x+=10
  field.update(cars)
  assert.equal(distance(),RIVE.range)
  spot.intensity=0
  field.update(cars)
  assert.equal(field.direction.value.w,0)
})
