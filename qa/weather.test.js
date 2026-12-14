import test from 'node:test'
import assert from 'node:assert/strict'
import {roadWater} from '../src/weather.js'
import {damp} from '../src/math.js'

const run=(fps,night=0,dusk=0)=>{
  let rain=0,wet=0
  const samples=[]
  for(let second=1;second<=80;second++){
    for(let i=0;i<fps;i++){
      const dt=1/fps
      rain=damp(rain,second<=10?1:0,1.4,dt)
      wet=roadWater(wet,rain,night,dusk,dt)
      assert.ok(wet>=0&&wet<=1)
    }
    samples.push({rain,wet})
  }
  return samples
}

test('rain fills standing water gradually, clearing sky leaves the carriageway wet',()=>{
  const seconds=run(60)
  assert.ok(seconds[0].wet>.22&&seconds[0].wet<seconds[0].rain)
  assert.ok(seconds[9].wet>.99)
  assert.ok(seconds[14].rain<.001&&seconds[14].wet>.8)
  for(let i=11;i<seconds.length;i++)assert.ok(seconds[i].wet<=seconds[i-1].wet)
  assert.ok(seconds[39].wet<.0005)
  assert.equal(roadWater(.4,1,0,0,0),.4)
})

test('warm surface dries faster, precipitation is stable across frame rates',()=>{
  const day=run(60),dusk=run(60,0,1),night=run(60,1)
  assert.ok(day[25].wet<dusk[25].wet&&dusk[25].wet<night[25].wet)
  assert.ok(night.at(-1).wet<.0005)
  for(const fps of [30,90,120,144]){
    const other=run(fps)
    for(let i=0;i<day.length;i++)assert.ok(Math.abs(day[i].wet-other[i].wet)<.006)
  }
})
