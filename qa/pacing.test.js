import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {FrameTimes,presentationLoop} from '../src/pacing.js'
import {samplePresentedFrames,collectFrameTimes} from './frame-times.mjs'
import {parseReferenceArgs,DEFAULT_VIEWS} from './reference-views.mjs'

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

function makeFakeGame(queue){
  const stage={
    backend:'WebGPU',
    fastDrive:false,
    stats:{tris:120000,calls:420},
    optics:{fx:true,atmosphere:{update(){}}},
    sun:{shadow:{autoUpdate:true}},
    renderer:{samples:4,domElement:{width:1280,height:720},backend:{device:{queue}}}
  }
  const game={
    state:'play',
    hold:true,
    frame:10,
    stage,
    async setShot(){this.hold=true},
    diagnostics(){return {backend:'WebGPU',quality:'high',street:'Rue Gambetta',loadMs:1200,textures:200,geometries:500,vramMB:2900}},
    loop(){if(this.hold)return;this.frame++}
  }
  return game
}

test('samplePresentedFrames measures true presented intervals when presentationLoop sheds 144 Hz slots',async()=>{
  const waits=[]
  const queue={onSubmittedWorkDone:()=>new Promise(resolve=>waits.push(resolve))}
  const game=makeFakeGame(queue)
  const originalLoop=game.loop
  let now=0
  const draw=presentationLoop(game,()=>now)
  const pauseLog=[]
  const sampling=samplePresentedFrames({
    state:'at1466dusk',count:8,warm:6,timeoutMs:5000,game,
    setPaused:p=>{pauseLog.push(p);game.hold=!!p}
  })

  // Drive at 144 Hz (6.944 ms vblanks) while GPU completes 1 frame every 2 vblanks (~13.89 ms = 72 fps).
  const stepMs=1000/144
  for(let tick=0;tick<50;tick++){
    now=tick*stepMs
    if(tick>0&&tick%2===0&&waits.length){
      waits.shift()()
      await Promise.resolve()
    }
    draw(now)
    await Promise.resolve()
    if(pauseLog.at(-1)===true)break
  }

  const row=await sampling
  assert.equal(row.advancing,8)
  assert.equal(row.count,8)
  assert.equal(row.frames,14)
  assert.equal(row.overBudget,0)
  // Every measured interval reflects the actual ~13.89 ms presented cadence, not fake 6.94 ms rAF ticks.
  assert.ok(row.ms.every(v=>v>=13.8&&v<=14.0),`expected ~13.89ms intervals, got ${row.ms}`)
  assert.equal(row.medianMs,13.89)
  assert.equal(row.avgFps,72)
  assert.equal(game.loop,originalLoop)
  assert.deepEqual(pauseLog,[false,true])
})

test('samplePresentedFrames anchors warm=0 without NaN and rejects cleanly on a stalled loop',async()=>{
  const waits=[]
  const queue={onSubmittedWorkDone:()=>new Promise(resolve=>waits.push(resolve))}
  const game=makeFakeGame(queue)
  const originalLoop=game.loop
  const sampling=samplePresentedFrames({
    state:'at335',count:3,warm:0,timeoutMs:2000,game,
    setPaused:p=>{game.hold=!!p}
  })
  await Promise.resolve()
  for(const t of [100,110,120,130])game.loop(t)
  const row=await sampling
  assert.equal(row.advancing,3)
  assert.deepEqual(row.ms,[10,10,10])
  assert.equal(row.avgFps,100)
  assert.equal(game.loop,originalLoop)
  assert.equal(game.hold,true)

  // Stalled loop (never called) must reject with a clear error and restore state.
  const pauseLog=[]
  await assert.rejects(
    samplePresentedFrames({
      state:'stalled',count:4,warm:1,timeoutMs:60,game,
      setPaused:p=>{pauseLog.push(p);game.hold=!!p}
    }),
    /Frame loop stalled on stalled: captured 0\/4 frames/
  )
  assert.equal(game.loop,originalLoop)
  assert.deepEqual(pauseLog,[false,true])
})

test('parseReferenceArgs supports --diff, --frames, --frames=subset, and QA_WITH_FRAMES',()=>{
  assert.deepEqual(parseReferenceArgs(['--diff','a','b'],{}),{mode:'diff',before:'a',after:'b'})
  assert.deepEqual(parseReferenceArgs(['at850','mairie'],{}),{mode:'capture',names:['at850','mairie'],frameStates:null})
  assert.deepEqual(parseReferenceArgs(['--frames','at850','mairie'],{}),{mode:'capture',names:['at850','mairie'],frameStates:['at850','mairie']})
  assert.deepEqual(parseReferenceArgs(['--frames=at335,at1466dusk','at850','mairie'],{}),{mode:'capture',names:['at850','mairie'],frameStates:['at335','at1466dusk']})
  assert.deepEqual(parseReferenceArgs(['at850'],{QA_WITH_FRAMES:'1'}),{mode:'capture',names:['at850'],frameStates:['at850']})
  assert.deepEqual(parseReferenceArgs(['at850','mairie'],{QA_WITH_FRAMES:'at1466dusk'}),{mode:'capture',names:['at850','mairie'],frameStates:['at1466dusk']})
  assert.deepEqual(parseReferenceArgs([],{}),{mode:'capture',names:DEFAULT_VIEWS,frameStates:null})
  assert.throws(()=>parseReferenceArgs(['../bad'],{}))
  assert.throws(()=>parseReferenceArgs(['--frames=../bad','at850'],{}))
})

test('collectFrameTimes writes frames.json schema and enforces advancing and strict checks',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-ft-test-'))
  try{
    const fakePage={
      async evaluate(fn,arg){
        if(!arg)return {webgpu:'RTX 2080 Ti',webgl2:'ANGLE'}
        return {
          state:arg.state,width:1280,height:720,renderer:'WebGPU',quality:'high',fx:true,street:'Rue Gambetta',
          frames:arg.warm+arg.count,warm:arg.warm,count:arg.count,advancing:arg.count,
          avgFps:90,medianMs:11.1,p95Ms:13.9,p99Ms:14.2,worstMs:15.1,overBudget:arg.state==='late'?2:0,overTwoFrames:0,
          cpuMs:1.5,cpu95Ms:2.2,cpuWorstMs:3.1,loadingMs:35000,textures:200,geometries:500,drawCalls:420,triangles:120000,vramMB:2900,includesMSAA:4,ms:[11.1]
        }
      }
    }
    const ev=await collectFrameTimes(fakePage,['at850','mairie'],{width:1280,height:720,out:dir,browserVersion:'Chromium-test',count:16,warm:4,strict:true})
    assert.equal(ev.states.length,2)
    assert.equal(ev.adapter.webgpu,'RTX 2080 Ti')
    const written=JSON.parse(readFileSync(join(dir,'frames.json'),'utf8'))
    assert.deepEqual(written.states.map(s=>s.state),['at850','mairie'])
    assert.equal(written.browser,'Chromium-test')

    await assert.rejects(
      collectFrameTimes(fakePage,['late'],{width:1280,height:720,out:dir,count:16,warm:4,strict:true}),
      /late had 2 frame intervals beyond 16\.67 ms/
    )
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})
