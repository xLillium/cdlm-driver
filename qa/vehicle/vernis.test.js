import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Vector3,RepeatWrapping,LinearMipmapLinearFilter} from 'three'
import {paintTextures,PaintRain,underCover} from '../../src/vernis.js'
import {catchment} from '../../src/shower.js'

const source=gunzipSync(readFileSync('public/textures/vernis.bin.gz'))
const raw=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength)
const data=paintTextures(raw)
function rig(){
  const car=new Vector3(5,32,1)
  const eye=new Vector3(0,34,2)
  const tunnel=catchment({ring:[[-2,-3],[2,-3],[2,4],[-2,4]],ceiling:35.8})
  const stage={rain:1,hour:0,player:{position:car},camera:{position:eye},
    shower:{roofs:[tunnel]},quality:'high'}
  const film=new PaintRain(data)
  const step=(dt,v=0)=>film.update(dt,stage,v)
  return {stage,film,car,eye,step}
}

test('The periodic water fields retain signed slopes and filter premultiplied coverage',()=>{
  assert.throws(()=>paintTextures(raw.slice(0,-1)),/Invalid water/)
  for(const [map,lo,hi] of [[data.caps,.15,.21],[data.tracks,.02,.05]]){
    assert.equal(map.wrapS,RepeatWrapping)
    assert.equal(map.wrapT,RepeatWrapping)
    assert.equal(map.minFilter,LinearMipmapLinearFilter)
    assert.ok(map.generateMipmaps)
    const bytes=map.image.data
    let x=0,y=0,coverage=0,excess=0
    for(let i=0;i<bytes.length;i+=4){
      x+=bytes[i]-128;y+=bytes[i+1]-128
      coverage+=bytes[i+2];excess+=bytes[i+3]>bytes[i+2]
    }
    const n=bytes.length/4
    assert.ok(Math.abs(x/n)<.1&&Math.abs(y/n)<.1)
    assert.ok(coverage/(255*n)>lo&&coverage/(255*n)<hi)
    assert.equal(excess,0)
  }
  assert.equal(data.exposure.count,16538)
  const weight=data.exposure.array
  assert.ok(weight.every(v=>v>=0&&v<=1))
  assert.ok(weight.filter(v=>v===0).length>5000)
  assert.ok(weight.filter(v=>v===1).length>7500)
  assert.equal(data.spacing,.312)
  assert.equal(data.stride,.406)
})

test('Deposits follow the car through a portal, regardless of which side the eye is on',()=>{
  const {stage,film,car,eye,step}=rig()
  assert.equal(underCover(stage.shower.roofs,eye),true)
  step(4)
  assert.ok(film.amount>.95)
  car.set(1,32,2);eye.set(-6,33,2)
  assert.equal(underCover(stage.shower.roofs,car),true)
  const was=film.amount,cycle=film.cycle.value
  assert.ok(cycle>0)
  step(12)
  assert.equal(film.cycle.value,cycle)
  assert.ok(film.amount<was&&film.amount>.5)
  car.y=36
  assert.equal(underCover(stage.shower.roofs,car),false)
  step(5)
  assert.ok(film.amount>.99)
})

test('Deposit and evaporation are independent of frame rate, faster with airflow, slower at night',()=>{
  const run=(hz,velocity,night)=>{
    const {film,stage,step}=rig()
    stage.hour=night
    for(let i=0;i<5*hz;i++)step(1/hz)
    stage.rain=0
    for(let i=0;i<10*hz;i++)step(1/hz,velocity)
    const level=film.amount
    step(420,velocity)
    assert.equal(film.amount,0)
    return level
  }
  const stopped=run(60,0,0)
  assert.ok(stopped>.5&&stopped<.8)
  assert.ok(Math.abs(stopped-run(144,0,0))<1e-12)
  assert.ok(run(60,0,1)>stopped)
  assert.ok(run(60,32,0)<stopped*.51)
})

test('Photo mode locks trails, retreating reverses the bonnet flow, quality only changes detail',()=>{
  const {stage,film,eye,step}=rig()
  film.reset(1)
  step(.32)
  assert.ok(film.down>0)
  assert.equal(film.back,0)
  step(.09,27)
  assert.ok(film.sweep>0&&film.back>0)
  const snapshot=film.water.value.clone(),cycle=film.cycle.value
  for(let i=0;i<180;i++)step(0,-24)
  assert.deepEqual(film.water.value,snapshot)
  assert.equal(film.cycle.value,cycle)
  step(.03,-24)
  assert.ok(film.back<snapshot.z)
  assert.ok(film.flow.value>.9)
  stage.quality='performance';step(0)
  assert.equal(film.flow.value,0)
  const water=film.amount
  eye.x=58;step(0)
  assert.equal(film.water.value.x,water)
  film.enabled=false;step(0)
  assert.equal(film.water.value.x,0)
  film.enabled=true
  stage.quality='high';eye.x=5;step(0)
  assert.equal(film.water.value.x,water)
  assert.ok(film.flow.value>.9)
})
