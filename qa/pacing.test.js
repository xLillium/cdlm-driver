import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameTimes,presentationLoop} from '../src/pacing.js'

test('a fast drive may fill one extra slot until the oldest GPU job is two ticks old',async()=>{
  const waits=[],ticks=[]
  const queue={onSubmittedWorkDone:()=>new Promise(resolve=>waits.push(resolve))}
  const stage={backend:'WebGPU',fastDrive:true,renderer:{backend:{device:{queue}}}}
  const game={state:'play',frame:0,stage,loop(t){ticks.push(t);this.frame++}}
  let now=0
  const draw=presentationLoop(game,()=>now)
  const step=t=>{now=t;draw(t-4)}
  const complete=async()=>{waits.shift()();await Promise.resolve()}
  for(const t of [0,5,10,15,16])step(t)
  assert.deepEqual(ticks,[-4,1,6,11])
  await complete()
  step(22)
  assert.equal(waits.length,3)
  await complete()
  step(23)
  step(24)
  assert.deepEqual(ticks,[-4,1,6,11,19,20])
  await complete()
  stage.fastDrive=false
  step(25)
  stage.fastDrive=true
  game.state='pause'
  step(26)
  assert.equal(waits.length,3)
  game.state='play'
  step(27)
  assert.equal(waits.length,4)
})

test('120 Hz diagnostics count a missed refresh and a double miss independently',()=>{
  const meter=new FrameTimes(120)
  for(const now of [0,7,21,42])meter.record(now)
  assert.deepEqual(meter.summary(),{samples:3,overBudget:2,overTwoFrames:1,worstMs:21})
})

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
