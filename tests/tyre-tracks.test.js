import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,StorageBufferAttribute,Vector3} from 'three/webgpu'
import {storage} from 'three/tsl'
import {Driver} from '../src/driving.js'
import {wheelMotion} from '../src/chassis-feel.js'
import {TyreTracks,trackWords} from '../src/tyre-tracks.js'

// Keep a copy of only the words that would have reached the device. An
// invalid update range must not silently pass by reading the CPU array.
function rig(fps=60){
  const prefix=128,data=new Float32Array(prefix+trackWords)
  data.fill(37,0,prefix)
  const copy=data.slice(),attr=new StorageBufferAttribute(data,4)
  const backend={
    calls:0,largest:0,get:()=>({buffer:true}),
    updateAttribute(a){
      this.calls++
      let n=0
      for(const {start,count} of a.updateRanges){
        assert.ok(start>=prefix&&count>0&&start+count<=data.length)
        copy.set(a.array.subarray(start,start+count),start)
        n+=count
      }
      this.largest=Math.max(n,this.largest)
      a.clearUpdateRanges()
    }
  }
  const tracks=new TyreTracks({quality:'high',renderer:{backend}})
  tracks.bind(attr,storage(attr,'vec4',attr.count).toReadOnly())
  const car=new Driver({
    map:{bounds:[-1e4,-1e4,1e4,1e4]},getStart:()=>({x:0,z:0}),
    height:()=>46,nearest:()=>null,walls:{at:()=>[]},trees:{at:()=>[]},
    sample:()=>({y:46,asphalt:true,curb:false})
  })
  car.speed=18;car.gear=2
  const parent={matrixWorld:new Matrix4()}
  const wheels=car.wheels.map((_,i)=>{
    const right=(i%2?1:-1)*(i<2?.797:.82),forward=car.car.base*(i<2?.5:-.5)
    const radius=i<2?.345:.361
    const link={parent,position:new Vector3(right,radius,-forward)}
    return {link,right,forward,radius,tread:i<2?.082:.094,gap:0,contact:new Vector3()}
  })
  function run(frames,wet=0,input){
    for(let n=0;n<frames;n++){
      if(input)for(let k=0;k<120/fps;k++)car.step(input,wet)
      else {car.z-=car.speed/fps;wheelMotion(car)}
      parent.matrixWorld.makeRotationY(car.yaw).setPosition(car.x,car.y,car.z)
      for(const [i,w] of wheels.entries()){
        w.omega=car.wheelSpeeds[i]
        w.contact.copy(w.link.position).applyMatrix4(parent.matrixWorld)
        w.contact.y=car.wheels[i].y+w.gap
        w.contact.x+=w.tread*(n%2?1:-1) // the shoulder touching a crossfall can change sides
      }
      tracks.update(1/fps,car,wheels,wet)
    }
  }
  function rows(){
    assert.deepEqual(copy,data)
    assert.ok(data.subarray(0,prefix).every(x=>x===37))
    const list=[]
    for(let i=tracks.first-1;i<tracks.serial;i++){
      const start=i*12%tracks.records.length
      list.push(tracks.records.subarray(start,start+12))
    }
    return list
  }
  return {tracks,car,wheels,backend,run,rows}
}

test('real wheel slip deposits rubber only at the locked rear axle during a straight skid',()=>{
  for(const fps of [30,60,120]){
    const {tracks,car,wheels,backend,run,rows}=rig(fps)
    run(fps,0,{})
    assert.equal(backend.calls,0)
    run(fps,0,{hand:1})
    const marks=rows()
    assert.ok(marks.length>0&&marks[0][9]<.5&&marks.at(-1)[9]>.92)
    assert.ok(marks.every(r=>Math.abs(Math.abs(r[0])-.82)<.001&&r[3]<0&&r[6]>0))
    assert.ok(marks.some(r=>r[0]<0)&&marks.some(r=>r[0]>0))
    car.parked=true
    tracks.update(12,car,wheels,0)
    assert.ok(tracks.clock.value.x>=0)
    tracks.update(25,car,wheels,0)
    assert.equal(tracks.clock.value.x,-1)
  }
})

test('wet sweeps follow forward and reverse, freeze for a photograph and drain away at rest',()=>{
  for(const sign of [-1,1]){
    const {tracks,car,wheels,backend,run,rows}=rig()
    car.speed=sign*9
    run(60,1)
    const marks=rows()
    assert.ok(marks.length&&marks.every(r=>r[3]*sign<0&&r[6]<0))
    assert.equal(new Set(marks.map(r=>r[0])).size,4)
    const calls=backend.calls,t=tracks.time
    tracks.update(0,car,wheels,1)
    assert.equal(tracks.time,t)
    car.speed=0
    run(240,1)
    assert.equal(backend.calls,calls)
    assert.equal(tracks.clock.value.x,-1)
    assert.deepEqual(rows(),[])
  }
})

test('lost contact, kerbs, unsealed ground, elevation changes and travel break the path',()=>{
  const {tracks,car,wheels,backend,run,rows}=rig()
  wheels[0].gap=.09
  car.wheels[1].curb=true
  car.wheels[2].asphalt=false
  car.wheels[3].wet=true
  run(30,1)
  assert.equal(backend.calls,0)
  wheels[0].gap=0
  run(30,1)
  car.z+=400
  run(30,1)
  car.wheels[0].y=52
  run(30,1)
  const marks=rows()
  assert.ok(marks.length&&marks.every(r=>Math.abs(r[3])<1&&r[5]===0))
  assert.ok(marks.some(r=>r[4]===46)&&marks.some(r=>r[4]===52))
  tracks.reset()
  run(1,1)
  assert.deepEqual(rows(),[])
  tracks.stage.quality='performance'
  run(20,1)
  assert.equal(tracks.clock.value.x,-1)
})

test('an immediate reversal and a nearby driver recovery both start a fresh stroke',()=>{
  const {tracks,car,run,rows}=rig()
  car.speed=30
  run(20,1)
  const end=tracks.serial
  assert.ok(end>0)
  car.speed=-30
  run(1,1)
  assert.equal(tracks.serial,end)
  run(1,1)
  assert.ok(tracks.serial>end)
  car.place({x:car.x+.05,z:car.z,yaw:car.yaw})
  car.speed=-30
  run(1,1)
  assert.deepEqual(rows(),[])
})

test('the ring wraps, uploads sparse ranges and rebases links without touching surveyed lines',()=>{
  const {tracks,car,run,rows,backend}=rig()
  const capacity=tracks.records.length/12
  car.speed=32
  run(1500,1)
  assert.ok(tracks.serial>capacity)
  assert.ok(backend.largest<trackWords/10)
  assert.ok(rows().length<=capacity)
  const shift=2**23-capacity
  tracks.serial+=shift;tracks.first+=shift
  for(let i=0;i<tracks.heads.length;i++)if(tracks.heads[i])tracks.heads[i]+=shift
  for(let i=11;i<tracks.records.length;i+=12)if(tracks.records[i])tracks.records[i]+=shift
  run(5,1)
  const marks=rows()
  assert.ok(tracks.serial<2**23&&marks.length>0)
  assert.ok(marks.every((r,i)=>r[11]<i+tracks.first))
})
