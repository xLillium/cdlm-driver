import test from 'node:test'
import assert from 'node:assert/strict'
import {DAY,GOLD,NIGHT,Daylight} from '../src/daylight.js'
import {EveningDrive,EVENING_SECONDS,summerTime} from '../src/weather.js'

test('Summer clock crosses sunset and leaves the fixed night preset unchanged',()=>{
  const arc=new EveningDrive(),sky=new Daylight(),weather={rain:0}
  arc.begin(weather,GOLD)
  assert.equal(arc.elapsed,0)
  assert.equal(summerTime(weather.utc),'19:40')
  let last=weather.utc,firstCloud,firstRain
  for(let i=0;i<EVENING_SECONDS*60+2;i++){
    arc.step(weather,1/60)
    const {utc}=sky.step(1/60,weather)
    assert.ok(utc>=last-1e-8&&utc-last<.001)
    last=utc
    if(weather.overcast>.01&&!firstCloud)firstCloud=i/60
    if(weather.rain>.01&&!firstRain)firstRain=i/60
    assert.ok(weather.rain>=0&&weather.rain<=1&&weather.rain<=(weather.overcast??1))
  }
  assert.ok(firstRain-firstCloud>15)
  assert.equal(arc.active,false)
  assert.equal(weather.rain,1)
  assert.equal(weather.night,true)
  assert.equal(weather.utc,undefined)
  assert.equal(sky.utc,NIGHT)
  assert.equal(summerTime(last),'23:30')
})

test('Joining from day or rainy night is continuous and holding preserves the exact sky',()=>{
  for(const rain of [0,1])for(const start of [DAY,NIGHT,GOLD]){
    const weather={rain},arc=new EveningDrive()
    arc.toggle(weather,start)
    assert.equal(weather.utc,start)
    assert.equal(weather.rain,rain)
    arc.step(weather,(start===GOLD&&!rain?0:3.2)+92)
    assert.ok(weather.rain>0&&weather.rain<.6)
    const before={...weather}
    arc.toggle(weather,weather.utc)
    arc.step(weather,200)
    assert.deepEqual(weather,before)
    arc.toggle(weather,weather.utc)
    arc.step(weather,1)
    assert.ok(weather.utc>before.utc)
    arc.end(weather)
    assert.equal(arc.active,false)
    assert.equal(weather.utc,undefined)
    assert.equal(weather.overcast,undefined)
  }
})

test('Manual showers can override the timed front independently of sunlight',()=>{
  const arc=new EveningDrive(),weather={rain:0}
  arc.begin(weather,DAY)
  arc.step(weather,20)
  arc.overrideRain(weather)
  arc.step(weather,20)
  assert.equal(weather.rain,1)
  assert.equal(weather.overcast,undefined)
  arc.overrideRain(weather)
  arc.step(weather,200)
  assert.equal(weather.night,true)
  assert.equal(weather.rain,0)
  arc.begin(weather,NIGHT)
  arc.step(weather,200)
  assert.equal(weather.rain,1)
})
