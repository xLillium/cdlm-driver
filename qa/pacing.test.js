import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameTimes} from '../src/pacing.js'

test('frame rate is frames per elapsed second and preserves large stalls',()=>{
  const meter=new FrameTimes()
  meter.record(5000)
  assert.equal(meter.fps,0)
  meter.record(5005)
  meter.record(5035)
  meter.record(5100)
  assert.equal(meter.fps,30)
  assert.deepEqual(meter.summary(),{samples:3,overBudget:2,overTwoFrames:1,worstMs:65})
  for(let i=1;i<=2000;i++)meter.record(5100+i*10)
  assert.equal(meter.fps,100)
  assert.equal(meter.count,100)
  meter.resume()
  meter.record(90500)
  meter.record(90520)
  assert.equal(meter.fps,50)
  assert.deepEqual(meter.summary(),{samples:2004,overBudget:3,overTwoFrames:1,worstMs:65})
})
