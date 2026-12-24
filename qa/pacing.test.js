import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createReadStream,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import http from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PNG} from 'pngjs'
import {PerspectiveCamera} from 'three'
import {FrameTimes,presentationLoop} from '../src/pacing.js'
import {samplePresentedFrames,collectFrameTimes} from './frame-times.mjs'
import {
  parseReferenceArgs,parseCameraFlag,loadCamerasFile,resolveCropBoxes,
  captureCustomCameraInPage,collectCombinedFrames,computePhotometry,formatPhotometryLine,
  buildContactSheet,buildVisualEvidence,validateCapturePaths,prepareCaptureOutput,DEFAULT_VIEWS,
  hasWebglParam,buildWebglCheckUrl,WGSL_SAMPLED_TEX_RE,stripWgslComments,
  extractWgslSampledTextures,countWgslSampledTextures,
  installBindingProbeInPage,collectBindingAuditInPage,runWebglFallbackCheck
} from './reference-views.mjs'
import {attachPageMonitors,buildQaUrl,serveDist} from './session.mjs'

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

test('QA_ISOLATE=fx validates visual FX before isolation, restores stage.optics.fx, and still catches real fallbacks',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-fx-test-'))
  try{
    const queue={onSubmittedWorkDone:()=>Promise.resolve()}
    const game=makeFakeGame(queue)
    game.stage.wind={speed:{value:0}}
    const seenFxDuringSample=[]
    const baseLoop=game.loop
    game.loop=function(t){
      if(!this.hold)seenFxDuringSample.push(this.stage.optics.fx)
      return baseLoop.call(this,t)
    }

    // 1. Standalone samplePresentedFrames with variant='fx' disables FX during sampling and restores it afterward.
    const sampling=samplePresentedFrames({
      state:'at850',count:3,warm:0,variant:'fx',timeoutMs:2000,game,
      setPaused:p=>{game.hold=!!p}
    })
    await Promise.resolve()
    for(const t of [100,110,120,130])game.loop(t)
    const row=await sampling
    assert.equal(row.fx,false)
    assert.ok(seenFxDuringSample.length>0&&seenFxDuringSample.every(v=>v===false))
    assert.equal(game.stage.optics.fx,true)

    // 2. Restores FX even when sampling rejects (stalled loop).
    await assert.rejects(
      samplePresentedFrames({
        state:'stalled',count:2,warm:0,variant:'fx',timeoutMs:40,game,
        setPaused:p=>{game.hold=!!p}
      }),
      /Frame loop stalled/
    )
    assert.equal(game.stage.optics.fx,true)

    // 3. Never fabricates fx=true if stage.optics.fx was already false.
    game.stage.optics.fx=false
    const samplingAlreadyOff=samplePresentedFrames({
      state:'at850',count:2,warm:0,variant:'fx',timeoutMs:2000,game,
      setPaused:p=>{game.hold=!!p}
    })
    await Promise.resolve()
    for(const t of [200,210,220])game.loop(t)
    await samplingAlreadyOff
    assert.equal(game.stage.optics.fx,false)

    // 4. Without variant='fx', a real fallback during sampling remains false for session post-check.
    game.stage.optics.fx=true
    const origLoop=game.loop
    game.loop=function(t){
      if(!this.hold)this.stage.optics.fx=false
      return origLoop.call(this,t)
    }
    const samplingFallback=samplePresentedFrames({
      state:'at850',count:2,warm:0,variant:'',timeoutMs:2000,game,
      setPaused:p=>{game.hold=!!p}
    })
    await Promise.resolve()
    for(const t of [300,310,320])game.loop(t)
    const fallbackRow=await samplingFallback
    assert.equal(fallbackRow.fx,false)
    assert.equal(game.stage.optics.fx,false)
    game.loop=origLoop

    // 5. Combined collectCombinedFrames with QA_ISOLATE=fx passes visual FX pre-check and leaves fx=true for session.mjs.
    game.stage.optics.fx=true
    const prevWindow=globalThis.window
    globalThis.window={
      langeais:game,
      __THREE_GAME_TEST_HOOKS__:{setPausedForScreenshot:p=>{game.hold=!!p}}
    }
    try{
      const fakePage={
        async evaluate(fn,arg){
          if(fn===samplePresentedFrames){
            const p=samplePresentedFrames({...arg,timeoutMs:2000})
            await Promise.resolve()
            for(const t of [400,410,420,430])game.loop(t)
            return p
          }
          if(arg===undefined&&fn.toString().includes('requestAdapter'))return {webgpu:'RTX 2080 Ti',webgl2:'ANGLE'}
          return fn(arg)
        }
      }
      const log={errors:[],warnings:[]}
      const ev=await collectCombinedFrames(fakePage,['at850'],{
        savedWind:2.5,width:1280,height:720,out:dir,browserVersion:'Chromium-test',
        env:{QA_ISOLATE:'fx',QA_FRAMES:'3',QA_WARM:'0'},log
      })
      assert.equal(game.stage.wind.speed.value,2.5)
      assert.equal(ev.states[0].fx,false)
      assert.equal(game.stage.optics.fx,true)
      assert.equal(log.frames.length,1)

      // 6. Real post-processing fallback during visual capture still fails before isolation runs.
      game.stage.optics.fx=false
      await assert.rejects(
        collectCombinedFrames(fakePage,['at850'],{
          savedWind:2.5,width:1280,height:720,out:dir,browserVersion:'Chromium-test',
          env:{QA_ISOLATE:'fx',QA_FRAMES:'3',QA_WARM:'0'},log
        }),
        /Post-processing fell back to the basic renderer/
      )
    }finally{
      if(prevWindow===undefined)delete globalThis.window
      else globalThis.window=prevWindow
    }
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('collectFrameTimes overwrites stale frames.json when adapter evaluation rejects',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-stale-test-'))
  try{
    const framesPath=join(dir,'frames.json')
    writeFileSync(framesPath,JSON.stringify({
      width:1920,height:1080,states:[{state:'stale_previous_run',avgFps:144}],errors:[],warnings:[]
    }))
    let writeCalls=0
    const fakePage={
      async evaluate(){
        throw Error('Target page, context or browser has been closed')
      }
    }
    const errors=['runtime-error']
    await assert.rejects(
      collectFrameTimes(fakePage,['at850'],{
        width:1280,height:720,out:dir,browserVersion:'Chromium-test',
        errors,warnings:['warn-1'],onWrite:()=>{writeCalls++}
      }),
      /Target page, context or browser has been closed/
    )
    assert.equal(writeCalls,1)
    const written=JSON.parse(readFileSync(framesPath,'utf8'))
    assert.deepEqual(written.states,[])
    assert.deepEqual(written.adapter,{})
    assert.equal(written.error,'Target page, context or browser has been closed')
    assert.deepEqual(written.errors,['runtime-error'])
    assert.deepEqual(written.warnings,['warn-1'])
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('attachPageMonitors in session.mjs records HTTP >= 400 responses, pageerrors, and console messages',()=>{
  const page=new EventEmitter()
  const errors=[],warnings=[]
  attachPageMonitors(page,errors,warnings)
  page.emit('response',{status:()=>200,url:()=>'http://127.0.0.1/ok.js'})
  page.emit('response',{status:()=>304,url:()=>'http://127.0.0.1/cached.js'})
  page.emit('response',{status:()=>400,url:()=>'http://127.0.0.1/bad-request'})
  page.emit('response',{status:()=>404,url:()=>'http://127.0.0.1/missing.bin'})
  page.emit('response',{status:()=>500,url:()=>'http://127.0.0.1/server-error'})
  page.emit('pageerror',{stack:'Error: boom'})
  page.emit('console',{type:()=>'error',text:()=>'console boom'})
  page.emit('console',{type:()=>'warning',text:()=>'console warn'})
  page.emit('console',{type:()=>'log',text:()=>'ignored log'})
  assert.deepEqual(errors,[
    [400,'http://127.0.0.1/bad-request'],
    [404,'http://127.0.0.1/missing.bin'],
    [500,'http://127.0.0.1/server-error'],
    'Error: boom',
    'console boom'
  ])
  assert.deepEqual(warnings,['console warn'])
})

test('serveDist serves static dist files on an ephemeral 127.0.0.1 port with no-store and traversal protection',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-dist-test-'))
  try{
    await assert.rejects(()=>serveDist(dir),/missing index\.html/)
    writeFileSync(join(dir,'index.html'),'<!doctype html><title>ok</title>')
    writeFileSync(join(dir,'app.js'),'console.log(1)\n')
    const srv=await serveDist(dir)
    try{
      assert.match(srv.url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
      const rootRes=await fetch(srv.url)
      assert.equal(rootRes.status,200)
      assert.equal(rootRes.headers.get('cache-control'),'no-store')
      assert.match(rootRes.headers.get('content-type')||'',/text\/html/)
      assert.equal(await rootRes.text(),'<!doctype html><title>ok</title>')

      const jsHead=await fetch(srv.url+'app.js',{method:'HEAD'})
      assert.equal(jsHead.status,200)
      assert.match(jsHead.headers.get('content-type')||'',/application\/javascript/)
      assert.equal(Number(jsHead.headers.get('content-length')),15)

      const missing=await fetch(srv.url+'does-not-exist.bin')
      assert.equal(missing.status,404)

      const postRes=await fetch(srv.url,{method:'POST'})
      assert.equal(postRes.status,405)

      // Raw HTTP request to test unnormalized traversal and malformed URI handling.
      const rawReq=reqPath=>new Promise((ok,fail)=>{
        const r=http.request({host:'127.0.0.1',port:srv.port,path:reqPath,method:'GET'},res=>{
          res.resume()
          res.on('end',()=>ok(res.statusCode))
        })
        r.on('error',fail)
        r.end()
      })
      assert.equal(await rawReq('/../package.json'),403)
      assert.equal(await rawReq('/%E0%A4%A'),400)
    }finally{
      await srv.close()
    }
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('parseReferenceArgs parses self-hosted --dist, --out, --size, --baseline, --sheet, --stats and rejects unknown flags',()=>{
  assert.deepEqual(
    parseReferenceArgs([
      '--dist','dist','--out','qa/tmp/s1','--size','1280x720','--param','webgl',
      '--baseline','qa/tmp/wave2','--sheet','--cols','2','--sheet-width','760','--max-kb','380','--stats',
      'at850','mairie'
    ],{}),
    {
      mode:'capture',names:['at850','mairie'],frameStates:null,
      dist:'dist',out:'qa/tmp/s1',width:1280,height:720,params:'webgl',
      baseline:'qa/tmp/wave2',sheet:true,sheetCols:2,sheetWidth:760,sheetMaxKb:380,stats:true
    }
  )
  assert.deepEqual(
    parseReferenceArgs(['--dist=dist','--sheet','qa/tmp/s1/custom.webp','at335'],{}),
    {mode:'capture',names:['at335'],frameStates:null,dist:'dist',sheet:'qa/tmp/s1/custom.webp'}
  )
  assert.deepEqual(
    parseReferenceArgs(['--sheet=out/pair.webp','--size=640x360','--frames=at335','at335','at850'],{}),
    {mode:'capture',names:['at335','at850'],frameStates:['at335'],sheet:'out/pair.webp',width:640,height:360}
  )
  assert.throws(()=>parseReferenceArgs(['--unknown-flag','at850'],{}),/Unknown option/)
  assert.throws(()=>parseReferenceArgs(['--size','0x720','at850'],{}),/Invalid --size/)
  assert.throws(()=>parseReferenceArgs(['--cols','0','at850'],{}),/Invalid --cols/)
  for(const flag of ['--param','--dist','--out','--size','--baseline','--cols','--sheet-width','--max-kb']){
    assert.throws(()=>parseReferenceArgs([flag,'--frames','at850'],{}),new RegExp(`Missing value for ${flag}`))
    assert.throws(()=>parseReferenceArgs([flag],{}),new RegExp(`Missing value for ${flag}`))
  }
  assert.deepEqual(parseReferenceArgs(['--param=--literal','--frames','at850'],{}),{
    mode:'capture',names:['at850'],frameStates:['at850'],params:'--literal'
  })
  assert.deepEqual(parseReferenceArgs(['--param=','at850'],{}),{
    mode:'capture',names:['at850'],frameStates:null,params:''
  })
})

test('buildQaUrl preserves pathname, existing query params, and hash when appending qa params',()=>{
  assert.equal(buildQaUrl('http://127.0.0.1:4173/',''),'http://127.0.0.1:4173/?qa')
  assert.equal(buildQaUrl('http://127.0.0.1:4173',''),'http://127.0.0.1:4173/?qa')
  assert.equal(buildQaUrl('http://127.0.0.1:4173/index.html',''),'http://127.0.0.1:4173/index.html?qa')
  assert.equal(buildQaUrl('http://127.0.0.1:4173/index.html','webgl&wide'),'http://127.0.0.1:4173/index.html?qa&webgl&wide')
  assert.equal(
    buildQaUrl('http://127.0.0.1:4173/index.html?foo=1&bar=2','webgl'),
    'http://127.0.0.1:4173/index.html?qa&foo=1&bar=2&webgl'
  )
  assert.equal(
    buildQaUrl('http://127.0.0.1:4173/app/index.html?qa&foo=1','webgl'),
    'http://127.0.0.1:4173/app/index.html?qa&foo=1&webgl'
  )
  assert.equal(
    buildQaUrl('http://127.0.0.1:4173/index.html?foo=1#view','webgl'),
    'http://127.0.0.1:4173/index.html?qa&foo=1&webgl#view'
  )
})

test('serveDist destroys read streams cleanly when a download is aborted mid-stream',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-abort-test-'))
  try{
    writeFileSync(join(dir,'index.html'),'<!doctype html><title>ok</title>')
    const payload=Buffer.alloc(2*1024*1024,0x61)
    writeFileSync(join(dir,'large.bin'),payload)
    const opened=[]
    const srv=await serveDist(dir,{
      openReadStream:p=>{
        const s=createReadStream(p,{highWaterMark:16*1024})
        opened.push(s)
        return s
      }
    })
    try{
      // Confirm normal full transfer still works end-to-end.
      const fullRes=await fetch(srv.url+'large.bin')
      assert.equal(fullRes.status,200)
      assert.equal((await fullRes.arrayBuffer()).byteLength,payload.length)
      assert.equal(opened.length,1)
      if(!opened[0].closed)await new Promise(ok=>opened[0].once('close',ok))

      // Abort mid-stream after receiving the first chunk and verify stream closes without waiting for srv.close().
      await new Promise((ok,fail)=>{
        const req=http.get({host:'127.0.0.1',port:srv.port,path:'/large.bin'},res=>{
          res.once('data',()=>{
            req.destroy()
            ok()
          })
          res.on('error',()=>{})
        })
        req.on('error',()=>{})
        setTimeout(()=>fail(new Error('Timed out waiting for first chunk')),5000).unref()
      })
      assert.equal(opened.length,2)
      const abortedStream=opened[1]
      if(!abortedStream.closed){
        await new Promise((ok,fail)=>{
          const timer=setTimeout(()=>fail(new Error(`ReadStream remained open (destroyed=${abortedStream.destroyed}, closed=${abortedStream.closed})`)),3000)
          timer.unref()
          abortedStream.once('close',()=>{clearTimeout(timer);ok()})
        })
      }
      assert.equal(abortedStream.destroyed,true)
      assert.equal(abortedStream.closed,true)
    }finally{
      await srv.close()
    }
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('validateCapturePaths and prepareCaptureOutput reject baseline/out/sheet overlap before unlinking or writing',()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-overlap-test-'))
  try{
    const baseDir=join(root,'Baseline')
    const outDir=join(root,'Out')
    mkdirSync(baseDir,{recursive:true})
    mkdirSync(outDir,{recursive:true})
    const basePng=join(baseDir,'at850.png')
    const baseSheet=join(baseDir,'sheet.webp')
    const staleOutSheet=join(outDir,'sheet.webp')
    writeFileSync(basePng,'baseline-png-bytes')
    writeFileSync(baseSheet,'baseline-sheet-bytes')
    writeFileSync(staleOutSheet,'stale-sheet-bytes')

    // Same directory as baseline must fail before unlinking sheet.webp.
    assert.throws(
      ()=>prepareCaptureOutput({names:['at850'],out:baseDir,baseline:baseDir,sheet:true}),
      /overlaps baseline directory/
    )
    assert.equal(existsSync(baseSheet),true)
    assert.equal(readFileSync(basePng,'utf8'),'baseline-png-bytes')

    // Case-insensitive match on win32 must fail.
    assert.throws(
      ()=>validateCapturePaths({
        names:['at850'],out:join(root,'baseline'),baseline:join(root,'BASELINE'),sheet:true,platform:'win32'
      }),
      /overlaps baseline directory/
    )

    // Output nested inside baseline must fail.
    assert.throws(
      ()=>prepareCaptureOutput({names:['at850'],out:join(baseDir,'nested'),baseline:baseDir,sheet:true}),
      /overlaps baseline directory/
    )

    // Sheet placed inside baseline must fail without unlinking the existing baseline file.
    assert.throws(
      ()=>prepareCaptureOutput({names:['at850'],out:outDir,baseline:baseDir,sheet:baseSheet}),
      /Contact sheet path .* overlaps baseline directory/
    )
    assert.equal(existsSync(baseSheet),true)

    // Symlink/junction pointing to baseline must be caught via realpathSync.
    const aliasDir=join(root,'alias-base')
    symlinkSync(baseDir,aliasDir,process.platform==='win32'?'junction':'dir')
    assert.throws(
      ()=>prepareCaptureOutput({names:['at850'],out:aliasDir,baseline:baseDir,sheet:true}),
      /overlaps baseline directory/
    )
    assert.equal(existsSync(baseSheet),true)

    // Disjoint out & baseline succeeds and unlinks only the stale sheet in out.
    const prepared=prepareCaptureOutput({names:['at850'],out:outDir,baseline:baseDir,sheet:true})
    assert.equal(existsSync(staleOutSheet),false)
    assert.equal(existsSync(baseSheet),true)
    assert.equal(prepared.sheetPath,staleOutSheet)
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

test('validateCapturePaths and prepareCaptureOutput reject output-to-output collisions with and without baseline',()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-out-collision-test-'))
  try{
    const baseDir=join(root,'base')
    const outDir=join(root,'current')
    const framesDir=join(root,'frames')
    mkdirSync(baseDir,{recursive:true})
    mkdirSync(outDir,{recursive:true})
    mkdirSync(framesDir,{recursive:true})
    writeFileSync(join(baseDir,'at850.png'),'baseline-png')
    const outPng=join(outDir,'at850.png')
    const outReport=join(outDir,'report.json')
    const outFrames=join(outDir,'frames.json')
    writeFileSync(outPng,'existing-capture')
    writeFileSync(outReport,'{"existing":true}')
    writeFileSync(outFrames,'{"states":[]}')

    for(const baseline of [null,baseDir]){
      // --out dir --sheet dir/at850.png at850
      assert.throws(
        ()=>prepareCaptureOutput({names:['at850'],out:outDir,baseline,sheet:outPng}),
        /Contact sheet path .* collides with Output capture at850\.png/
      )
      assert.equal(readFileSync(outPng,'utf8'),'existing-capture')

      // Case-insensitive collision on win32
      assert.throws(
        ()=>validateCapturePaths({names:['at850'],out:outDir,baseline,sheet:join(outDir,'AT850.PNG'),platform:'win32'}),
        /Contact sheet path .* collides with Output capture at850\.png/
      )

      // --out dir --sheet dir/report.json at850
      assert.throws(
        ()=>prepareCaptureOutput({names:['at850'],out:outDir,baseline,sheet:outReport}),
        /Contact sheet path .* collides with Report path/
      )
      assert.equal(readFileSync(outReport,'utf8'),'{"existing":true}')

      // --out dir --frames --sheet dir/frames.json at850
      assert.throws(
        ()=>prepareCaptureOutput({names:['at850'],out:outDir,baseline,framesOut:outDir,sheet:outFrames}),
        /Contact sheet path .* collides with Frame timing report path/
      )
      assert.equal(readFileSync(outFrames,'utf8'),'{"states":[]}')

      // --sheet pointing to output directory or framesOut directory
      assert.throws(
        ()=>prepareCaptureOutput({names:['at850'],out:outDir,baseline,sheet:outDir}),
        /Contact sheet path .* cannot be the output directory/
      )
      assert.throws(
        ()=>prepareCaptureOutput({names:['at850'],out:outDir,baseline,framesOut:framesDir,sheet:framesDir}),
        /Contact sheet path .* cannot be the frame timing directory/
      )
    }

    // Distinct sheet path succeeds cleanly with --frames and no baseline.
    const cleanSheet=join(outDir,'sheet.webp')
    writeFileSync(cleanSheet,'stale')
    const ok=prepareCaptureOutput({names:['at850'],out:outDir,framesOut:outDir,sheet:cleanSheet})
    assert.equal(ok.sheetPath,cleanSheet)
    assert.equal(existsSync(cleanSheet),false)
    assert.equal(existsSync(outPng),true)
    assert.equal(existsSync(outReport),true)
    assert.equal(existsSync(outFrames),true)
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

function hasPythonPillowWebp(){
  const pythonBin=process.env.QA_PYTHON||'python'
  const probe=spawnSync(pythonBin,['-c','from PIL import Image, features; assert features.check("webp")'],{
    stdio:'ignore',
  })
  return !probe.error&&probe.status===0
}

test('computePhotometry and buildContactSheet compute metrics and validate runner args/budget without Python',()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-photo-test-'))
  try{
    const makePng=(w,h,fill)=>{
      const png=new PNG({width:w,height:h})
      for(let y=0;y<h;y++){
        for(let x=0;x<w;x++){
          const idx=(y*w+x)*4
          const [r,g,b]=fill(x,y)
          png.data[idx]=r;png.data[idx+1]=g;png.data[idx+2]=b;png.data[idx+3]=255
        }
      }
      return png
    }
    const basePng=makePng(10,10,()=>[100,100,100])
    // 20% near-black (0), 60% mid (100), 20% bright white (255)
    const curPng=makePng(10,10,(_,y)=>y<2?[0,0,0]:(y>=8?[255,255,255]:[100,100,100]))
    const stats=computePhotometry(curPng,basePng)
    assert.equal(stats.black8Pct,20)
    assert.equal(stats.white250Pct,20)
    assert.equal(stats.white245Pct,20)
    assert.equal(stats.maxCh250Pct,20)
    assert.equal(stats.p50,100)
    assert.equal(stats.max,255)
    assert.equal(stats.diff.changedPct,40)
    assert.equal(stats.diff.over3Pct,40)
    assert.equal(stats.diff.peak,155)
    const line=formatPhotometryLine('at850',stats)
    assert.match(line,/at850:.*w>=250=20%.*b<=8=20%.*peak=155/)

    // Dimension mismatch against baseline must fail strictly.
    assert.throws(()=>computePhotometry(curPng,makePng(4,4,()=>[0,0,0])),/Baseline dimensions/)

    // Pure-Node contact sheet runner checks (arg-building, output size budget, missing inputs, error propagation).
    const p1=join(dir,'base.png'),p2=join(dir,'new.png'),sheet=join(dir,'sheet.webp')
    writeFileSync(p1,PNG.sync.write(basePng))
    writeFileSync(p2,PNG.sync.write(curPng))
    const tiles=[{path:p1,label:'BASE at850'},{path:p2,label:'NEW at850'}]
    let seenCall=null
    const info=buildContactSheet(tiles,sheet,{
      cols:2,tileWidth:120,maxKb:100,pythonBin:'fake-python',
      runner:(bin,args,opts)=>{
        seenCall={bin,args,opts}
        writeFileSync(sheet,Buffer.alloc(1024,0x57))
        return `Wrote ${sheet} (240x120, 2 tiles, 2x1, 1.0 KB, WEBP q=84)\n`
      }
    })
    assert.equal(seenCall.bin,'fake-python')
    assert.equal(seenCall.args.length,6)
    assert.equal(seenCall.args[0],'-c')
    assert.equal(seenCall.args[2],sheet)
    assert.equal(seenCall.args[3],'2')
    assert.equal(seenCall.args[4],'120')
    assert.equal(seenCall.args[5],'100')
    assert.deepEqual(seenCall.opts.stdio,['pipe','pipe','pipe'])
    assert.ok(seenCall.opts.maxBuffer>=16*1024*1024)
    assert.deepEqual(JSON.parse(seenCall.opts.input),tiles)
    assert.equal(info.tiles,2)
    assert.equal(info.bytes,1024)
    assert.match(info.summary,/Wrote .*sheet\.webp.*2 tiles/)

    // Oversized sheet fails budget check.
    assert.throws(
      ()=>buildContactSheet(tiles,sheet,{
        maxKb:1,
        runner:()=>{
          writeFileSync(sheet,Buffer.alloc(2048,0x57))
          return 'Wrote oversized'
        }
      }),
      /Contact sheet exceeded 1 KB/
    )

    // Missing output after runner completes fails cleanly.
    const missingOut=join(dir,'not-created.webp')
    assert.throws(
      ()=>buildContactSheet(tiles,missingOut,{runner:()=>'ok'}),
      /Contact sheet output missing/
    )

    // Runner errors propagate cleanly.
    assert.throws(
      ()=>buildContactSheet(tiles,sheet,{runner:()=>{throw new Error('python ENOENT')}}),
      /python ENOENT/
    )

    // Missing input tile fails before invoking runner.
    let called=false
    assert.throws(
      ()=>buildContactSheet([{path:join(dir,'missing.png'),label:'x'}],sheet,{runner:()=>{called=true;return ''}}),
      /Contact sheet input missing/
    )
    assert.equal(called,false)
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('buildContactSheet emits a real under-budget WebP when Python + Pillow WebP is available',{skip:!hasPythonPillowWebp()},()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-photo-pil-test-'))
  try{
    const makePng=(r,g,b)=>{
      const png=new PNG({width:16,height:16})
      for(let i=0;i<png.data.length;i+=4){
        png.data[i]=r;png.data[i+1]=g;png.data[i+2]=b;png.data[i+3]=255
      }
      return png
    }
    const p1=join(dir,'base.png'),p2=join(dir,'new.png'),sheet=join(dir,'sheet.webp')
    writeFileSync(p1,PNG.sync.write(makePng(80,100,120)))
    writeFileSync(p2,PNG.sync.write(makePng(200,180,160)))
    const info=buildContactSheet([{path:p1,label:'BASE at850'},{path:p2,label:'NEW at850'}],sheet,{cols:2,tileWidth:120,maxKb:100})
    assert.equal(info.tiles,2)
    assert.ok(info.bytes>0&&info.bytes<=100*1024)
    assert.match(info.summary,/Wrote .*sheet\.webp.*2 tiles/)
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('parseReferenceArgs supports --camera, --cameras JSON, --hero, --crops, and validates edge cases',()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-cam-args-'))
  try{
    const camFile=join(dir,'cams.json')
    writeFileSync(camFile,JSON.stringify([
      {name:'boulanger',shot:'at1466',eye:[27.5,44.7,-24.4],target:[29.5,46.3,-28.0],fov:45,frames:16,crops:[[700,280,512,512]]},
      {name:'terrace',shot:'mairie',eye:[219,43.2,-24],target:[228,46,-31]}
    ]))
    const mapFile=join(dir,'map.json')
    writeFileSync(mapFile,JSON.stringify({
      porche:[[10,2,3],[13,2.5,4]],
      cafe:{shot:'at1466dusk',eye:[1,2,3],target:[4,5,6],frames:20,crops:[{label:'sign',box:[100,100,256,256]}]}
    }))

    // Inline --camera alone does not inject all 14 DEFAULT_VIEWS.
    const inlineOnly=parseReferenceArgs([
      '--camera','mairie_close=mairie:205.5,43,-11:196,46,-4',
      '--camera=detail=at1466:1,2,3:4,5,6::20'
    ],{})
    assert.deepEqual(inlineOnly.presetNames,[])
    assert.deepEqual(inlineOnly.names,['mairie_close','detail'])
    assert.equal(inlineOnly.cameras.length,2)
    assert.deepEqual(inlineOnly.cameras[0],{
      name:'mairie_close',shot:'mairie',eye:[205.5,43,-11],target:[196,46,-4],frames:14,range:12.176
    })
    assert.equal(inlineOnly.cameras[1].fov,undefined)
    assert.equal(inlineOnly.cameras[1].frames,20)

    // Mixed presets + JSON cameras + --frames defaults frameStates to presets only.
    const mixed=parseReferenceArgs([
      '--cameras',camFile,'--frames','--hero','--crops','--crop-size','384','--crop-lossless','mairie','at850'
    ],{})
    assert.deepEqual(mixed.presetNames,['mairie','at850'])
    assert.deepEqual(mixed.names,['mairie','at850','boulanger','terrace'])
    assert.deepEqual(mixed.frameStates,['mairie','at850'])
    assert.equal(mixed.hero,true)
    assert.equal(mixed.crops,true)
    assert.equal(mixed.cropSize,384)
    assert.equal(mixed.cropLossless,true)
    assert.equal(mixed.cameras[0].fov,45)
    assert.deepEqual(mixed.cameras[0].crops,[{label:'box1',box:[700,280,512,512]}])

    // Object map JSON format & directory arguments for --hero/--crops.
    const fromMap=parseReferenceArgs([
      `--cameras=${mapFile}`,'--hero','qa/tmp/heroes','--crops=custom_crops','--frames=at1466'
    ],{})
    assert.deepEqual(fromMap.names,['porche','cafe'])
    assert.equal(fromMap.cameras[0].shot,'at1466')
    assert.equal(fromMap.cameras[1].shot,'at1466dusk')
    assert.deepEqual(fromMap.cameras[1].crops,[{label:'sign',box:[100,100,256,256]}])
    assert.equal(fromMap.hero,'qa/tmp/heroes')
    assert.equal(fromMap.crops,'custom_crops')
    assert.deepEqual(fromMap.frameStates,['at1466'])

    // --hero and --crops without path separators never swallow positional view names.
    const noSwallow=parseReferenceArgs(['--hero','mairie','--crops','at850'],{})
    assert.equal(noSwallow.hero,true)
    assert.equal(noSwallow.crops,true)
    assert.deepEqual(noSwallow.names,['mairie','at850'])

    // Validation failures.
    assert.throws(()=>parseReferenceArgs(['--camera','mairie=mairie:0,0,0:1,0,0','mairie'],{}),/Duplicate view name/)
    assert.throws(()=>parseReferenceArgs(['--camera','x=at1466:1,2,3:1,2,3'],{}),/eye and target must be distinct/)
    assert.throws(()=>parseReferenceArgs(['--camera','../bad=at1466:0,0,0:1,0,0'],{}),/Invalid camera name/)
    assert.throws(()=>parseReferenceArgs(['--camera','ok=at1466:0,0,0:1,0,0:200'],{}),/invalid fov/)
    assert.throws(()=>parseReferenceArgs(['--camera','ok=at1466:0,0,0:1,0,0:45:0'],{}),/invalid frames/)
    assert.throws(()=>parseReferenceArgs(['--camera','ok=at1466:0,0,0:1,0,0','--frames'],{}),/--frames requires at least one preset/)
    assert.throws(()=>loadCamerasFile(join(dir,'missing.json')),/Cameras JSON file not found/)
    const emptyFile=join(dir,'empty.json')
    writeFileSync(emptyFile,'[]')
    assert.throws(()=>loadCamerasFile(emptyFile),/Cameras JSON file is empty/)
    assert.throws(()=>parseCameraFlag('bad-no-equals'),/Invalid --camera spec/)
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('validateCapturePaths enforces >=1080p for --hero/--crops, crop bounds, baseline safety, and stale cleanup',()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-hero-paths-'))
  try{
    const baseDir=join(root,'base')
    const outDir=join(root,'out')
    const cropsDir=join(root,'crops')
    mkdirSync(baseDir,{recursive:true})
    mkdirSync(outDir,{recursive:true})
    writeFileSync(join(baseDir,'mairie.png'),'b')
    writeFileSync(join(baseDir,'close.png'),'b')

    const cam=parseCameraFlag('close=mairie:205,43,-11:196,46,-4')
    // Rejects <1920x1080 for --hero and --crops.
    assert.throws(
      ()=>validateCapturePaths({names:['mairie'],out:outDir,hero:true,width:1280,height:720}),
      /--hero requires native >=1920x1080/
    )
    assert.throws(
      ()=>validateCapturePaths({names:['mairie'],out:outDir,crops:true,width:1280,height:720}),
      /--crops requires native >=1920x1080/
    )

    // Rejects out-of-bounds custom crop box before any GPU boot.
    assert.throws(
      ()=>resolveCropBoxes(1920,1080,{isCustomCamera:true,customCrops:[{label:'bad',box:[1600,0,512,512]}]}),
      /out of bounds/
    )

    // Default crops: 4 regions for wide presets, 1 center region for custom close-ups.
    assert.equal(resolveCropBoxes(1920,1080,{isCustomCamera:false}).length,4)
    const camCrops=resolveCropBoxes(1920,1080,{isCustomCamera:true})
    assert.deepEqual(camCrops,[{label:'center',box:[704,284,512,512]}])

    // Rejects hero/crops inside baseline directory.
    assert.throws(
      ()=>validateCapturePaths({names:['mairie'],out:outDir,baseline:baseDir,hero:join(baseDir,'h'),width:1920,height:1080}),
      /Hero output directory .* overlaps baseline/
    )
    assert.throws(
      ()=>validateCapturePaths({names:['mairie'],out:outDir,baseline:baseDir,crops:baseDir,width:1920,height:1080}),
      /Crops output directory .* overlaps baseline/
    )

    // Rejects --sheet colliding with hero output or heroDir.
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,hero:true,sheet:join(outDir,'hero-mairie.webp'),width:1920,height:1080
      }),
      /collides with/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,crops:cropsDir,sheet:cropsDir,width:1920,height:1080
      }),
      /cannot be the crops output directory/
    )

    // Valid prepareCaptureOutput cleans stale hero/crop WebPs.
    const staleHero=join(outDir,'hero-mairie.webp')
    const staleCrop=join(cropsDir,'close_crop1_center.webp')
    mkdirSync(cropsDir,{recursive:true})
    writeFileSync(staleHero,'stale-hero')
    writeFileSync(staleCrop,'stale-crop')
    const ok=prepareCaptureOutput({
      names:['mairie','close'],out:outDir,baseline:baseDir,hero:true,crops:cropsDir,
      cameras:[cam],width:1920,height:1080
    })
    assert.equal(ok.heroPaths.length,2)
    assert.equal(ok.cropPlans.length,2)
    assert.equal(ok.cropPlans[0].crops.length,4)
    assert.equal(ok.cropPlans[1].crops.length,1)
    assert.equal(existsSync(staleHero),false)
    assert.equal(existsSync(staleCrop),false)
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

test('buildVisualEvidence validates inputs, invokes runner cleanly, and catches missing outputs without Python',()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-ev-test-'))
  try{
    const src=join(dir,'mairie.png')
    const hero=join(dir,'hero-mairie.webp')
    const crop=join(dir,'mairie_crop1_center.webp')
    writeFileSync(src,'fake-png')
    const items=[{name:'mairie',path:src,heroPath:hero,crops:[{label:'center',box:[704,284,512,512],path:crop}]}]

    let seen=null
    const res=buildVisualEvidence(items,{
      cropLossless:true,pythonBin:'fake-python',
      runner:(bin,args,opts)=>{
        seen={bin,args,opts,payload:JSON.parse(opts.input)}
        writeFileSync(hero,Buffer.alloc(200,0x41))
        writeFileSync(crop,Buffer.alloc(120,0x42))
        return JSON.stringify({
          heroes:[{name:'mairie',path:hero,width:1920,height:1080,bytes:200}],
          crops:[{name:'mairie',label:'center',path:crop,box:[704,284,512,512],bytes:120}],
        })
      }
    })
    assert.equal(seen.bin,'fake-python')
    assert.equal(seen.args.length,2)
    assert.equal(seen.args[0],'-c')
    assert.deepEqual(seen.opts.stdio,['pipe','pipe','pipe'])
    assert.ok(seen.opts.maxBuffer>=16*1024*1024)
    assert.equal(seen.payload.cropLossless,true)
    assert.equal(res.heroes.length,1)
    assert.equal(res.crops.length,1)

    // Missing input fails before invoking runner.
    let called=false
    assert.throws(
      ()=>buildVisualEvidence([{name:'x',path:join(dir,'nope.png'),heroPath:hero,crops:[]}],{
        runner:()=>{called=true;return '{}'}
      }),
      /Visual evidence input missing/
    )
    assert.equal(called,false)

    // Missing emitted hero fails strictly.
    assert.throws(
      ()=>buildVisualEvidence([{name:'mairie',path:src,heroPath:join(dir,'not-made.webp'),crops:[]}],{
        runner:()=>JSON.stringify({heroes:[],crops:[]})
      }),
      /Hero output missing/
    )
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('buildVisualEvidence emits real 1080p hero and 1:1 lossless crop WebPs when Python + Pillow WebP is available',{skip:!hasPythonPillowWebp()},()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-ev-pil-'))
  try{
    const png=new PNG({width:1920,height:1080})
    for(let y=0;y<1080;y++){
      for(let x=0;x<1920;x++){
        const i=(y*1920+x)*4
        png.data[i]=x&255;png.data[i+1]=y&255;png.data[i+2]=128;png.data[i+3]=255
      }
    }
    const src=join(dir,'close.png')
    const hero=join(dir,'hero-close.webp')
    const crop=join(dir,'crops','close_crop1_center.webp')
    writeFileSync(src,PNG.sync.write(png))
    const res=buildVisualEvidence(
      [{name:'close',path:src,heroPath:hero,crops:[{label:'center',box:[704,284,512,512],path:crop}]}],
      {cropLossless:true}
    )
    assert.equal(res.heroes.length,1)
    assert.equal(res.heroes[0].width,1920)
    assert.equal(res.heroes[0].height,1080)
    assert.equal(res.crops.length,1)
    assert.deepEqual(res.crops[0].box,[704,284,512,512])
    assert.ok(res.heroes[0].bytes>0&&res.crops[0].bytes>0)
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

function canCreateFileSymlink(){
  const dir=mkdtempSync(join(tmpdir(),'cdlm-sym-probe-'))
  try{
    const src=join(dir,'src.txt')
    const link=join(dir,'link.txt')
    writeFileSync(src,'ok')
    symlinkSync(src,link,'file')
    return true
  }catch{
    return false
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
}

test('captureCustomCameraInPage updates camera pose and FOV before stage.update and restores camera state on success and error',async()=>{
  const makeFixture=(failIn='')=>{
    const camera=new PerspectiveCamera(60,16/9,0.1,1000)
    camera.position.set(10,20,30)
    camera.lookAt(11,20,30)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)

    const initialPos=camera.position.clone()
    const initialQuat=camera.quaternion.clone()
    const initialFov=camera.fov

    const events=[]
    const origUpdateProj=camera.updateProjectionMatrix.bind(camera)
    camera.updateProjectionMatrix=()=>{
      events.push({type:'updateProjectionMatrix',fov:camera.fov})
      return origUpdateProj()
    }
    const origUpdateWorld=camera.updateMatrixWorld.bind(camera)
    camera.updateMatrixWorld=force=>{
      events.push({
        type:'updateMatrixWorld',
        force,
        pos:camera.position.toArray(),
        quat:camera.quaternion.toArray(),
        fov:camera.fov,
      })
      return origUpdateWorld(force)
    }

    let observedAtUpdate=null
    let taaResets=0
    let drawCount=0
    const game={
      hold:false,
      weather:{rain:0},
      stage:{
        time:99,
        canvas:{width:1920,height:1080},
        camera,
        wind:{speed:{value:5}},
        optics:{atmosphere:{progress:1},taa:{reset(){taaResets++}}},
        coach:{last:42},
        update(dt,focus,weather,cut,framing){
          observedAtUpdate={
            dt,
            focus:focus.toArray(),
            weather,
            cut,
            framing,
            pos:camera.position.toArray(),
            quat:camera.quaternion.toArray(),
            fov:camera.fov,
            eventsBeforeUpdate:events.map(e=>e.type),
          }
          events.push({type:'stage.update'})
          if(failIn==='update')throw new Error('stage.update boom')
        },
        draw(){
          drawCount++
          if(failIn==='draw')throw new Error('stage.draw boom')
        },
      },
    }
    const fakeCanvas={
      width:0,height:0,
      getContext(){return {drawImage(){}}},
      toDataURL(){return 'data:image/png;base64,ZmFrZS1wbmc='},
    }
    return {camera,game,fakeCanvas,initialPos,initialQuat,initialFov,events,getObserved:()=>observedAtUpdate,getCounts:()=>({taaResets,drawCount})}
  }

  // Expected lookAt quaternion for the target close-up camera.
  const expectedCam=new PerspectiveCamera(38,16/9,0.1,1000)
  expectedCam.position.set(205.5,43,-11)
  expectedCam.lookAt(196,46,-4)
  expectedCam.updateProjectionMatrix()
  expectedCam.updateMatrixWorld(true)

  // 1. Success path: stage.update sees the NEW pose + FOV, and camera is fully restored afterward.
  const ok=makeFixture()
  const b64=await captureCustomCameraInPage({
    eye:[205.5,43,-11],target:[196,46,-4],fov:38,frames:2,
    game:ok.game,raf:cb=>queueMicrotask(cb),createCanvas:()=>ok.fakeCanvas
  })
  assert.equal(b64,'ZmFrZS1wbmc=')
  const seen=ok.getObserved()
  assert.deepEqual(seen.focus,[205.5,43,-11])
  assert.deepEqual(seen.pos,[205.5,43,-11])
  assert.equal(seen.fov,38)
  assert.equal(seen.dt,0)
  assert.equal(seen.cut,true)
  assert.equal(seen.framing,true)
  for(let i=0;i<4;i++){
    assert.ok(Math.abs(seen.quat[i]-expectedCam.quaternion.toArray()[i])<1e-6)
  }
  assert.ok(seen.eventsBeforeUpdate.includes('updateProjectionMatrix'))
  assert.ok(seen.eventsBeforeUpdate.includes('updateMatrixWorld'))
  assert.deepEqual(ok.getCounts(),{taaResets:1,drawCount:2})

  // Restored state + projection/world matrix updates in finally.
  assert.deepEqual(ok.camera.position.toArray(),ok.initialPos.toArray())
  for(let i=0;i<4;i++){
    assert.ok(Math.abs(ok.camera.quaternion.toArray()[i]-ok.initialQuat.toArray()[i])<1e-6)
  }
  assert.equal(ok.camera.fov,ok.initialFov)
  const afterUpdateEvents=ok.events.slice(ok.events.findIndex(e=>e.type==='stage.update')+1).map(e=>e.type)
  assert.deepEqual(afterUpdateEvents,['updateProjectionMatrix','updateMatrixWorld'])

  // 2. Error paths (stage.draw and stage.update throwing): camera pose + FOV still fully restored.
  for(const failIn of ['draw','update']){
    const errFix=makeFixture(failIn)
    await assert.rejects(
      ()=>captureCustomCameraInPage({
        eye:[205.5,43,-11],target:[196,46,-4],fov:38,frames:2,
        game:errFix.game,raf:cb=>queueMicrotask(cb),createCanvas:()=>errFix.fakeCanvas
      }),
      new RegExp(`stage\\.${failIn} boom`)
    )
    assert.deepEqual(errFix.camera.position.toArray(),errFix.initialPos.toArray())
    for(let i=0;i<4;i++){
      assert.ok(Math.abs(errFix.camera.quaternion.toArray()[i]-errFix.initialQuat.toArray()[i])<1e-6)
    }
    assert.equal(errFix.camera.fov,errFix.initialFov)
    const afterEvents=errFix.events.slice(errFix.events.findIndex(e=>e.type==='stage.update')+1).map(e=>e.type)
    assert.deepEqual(afterEvents,['updateProjectionMatrix','updateMatrixWorld'])
  }
})

test('validateCapturePaths and prepareCaptureOutput reject --cameras input overwrites and baseline PNG symlink collisions',()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-input-protect-'))
  try{
    const outDir=join(root,'out')
    const baseDir=join(root,'base')
    const aliasDir=join(root,'alias-out')
    mkdirSync(outDir,{recursive:true})
    mkdirSync(baseDir,{recursive:true})
    symlinkSync(outDir,aliasDir,process.platform==='win32'?'junction':'dir')

    const camPayload=JSON.stringify([{name:'close',shot:'mairie',eye:[1,2,3],target:[4,5,6]}])
    const reportAsCam=join(outDir,'report.json')
    const safeCam=join(outDir,'cameras.json')
    const staleSheet=join(outDir,'sheet.webp')
    const staleHero=join(outDir,'hero-close.webp')
    writeFileSync(reportAsCam,camPayload)
    writeFileSync(safeCam,camPayload)
    writeFileSync(staleSheet,'stale-sheet')
    writeFileSync(staleHero,'stale-hero')

    // 1. --out X --cameras X/report.json fails preflight before any unlink or write.
    const parsedCollide=parseReferenceArgs(['--out',outDir,'--cameras',reportAsCam,'--sheet','--hero','mairie'],{})
    assert.deepEqual(parsedCollide.cameraFiles,[reportAsCam])
    assert.throws(
      ()=>prepareCaptureOutput({
        names:parsedCollide.names,out:parsedCollide.out,sheet:parsedCollide.sheet,
        hero:parsedCollide.hero,cameras:parsedCollide.cameras,cameraFiles:parsedCollide.cameraFiles,
        width:1920,height:1080
      }),
      /Report path .* collides with cameras input file/
    )
    assert.equal(readFileSync(reportAsCam,'utf8'),camPayload)
    assert.equal(existsSync(staleSheet),true)
    assert.equal(existsSync(staleHero),true)

    // 2. Case-folded (win32) and directory-symlink aliases for --cameras JSON also fail preflight.
    assert.throws(
      ()=>validateCapturePaths({
        names:['close'],out:outDir,cameraFiles:[join(outDir,'REPORT.JSON')],platform:'win32'
      }),
      /Report path .* collides with cameras input file/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['close'],out:outDir,cameraFiles:[join(aliasDir,'report.json')]
      }),
      /Report path .* collides with cameras input file/
    )
    assert.throws(
      ()=>prepareCaptureOutput({
        names:['close'],out:outDir,sheet:true,cameraFiles:[staleSheet]
      }),
      /Contact sheet path .* collides with cameras input file/
    )
    assert.equal(existsSync(staleSheet),true)
    assert.throws(
      ()=>validateCapturePaths({
        names:['close'],out:outDir,framesOut:outDir,cameraFiles:[join(outDir,'frames.json')]
      }),
      /Frame timing report path .* collides with cameras input file/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['close'],out:outDir,hero:true,cameraFiles:[staleHero],width:1920,height:1080
      }),
      /Hero output hero-close\.webp .* collides with cameras input file/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['close'],out:outDir,hero:safeCam,cameraFiles:[safeCam],width:1920,height:1080
      }),
      /Hero output directory .* (collides with|must be a directory)/
    )

    // 3. Separate non-output cameras.json inside --out is allowed and untouched.
    const parsedSafe=parseReferenceArgs(['--out',outDir,'--cameras',safeCam,'--sheet','--hero'],{})
    const ok=prepareCaptureOutput({
      names:parsedSafe.names,out:parsedSafe.out,sheet:parsedSafe.sheet,
      hero:parsedSafe.hero,cameras:parsedSafe.cameras,cameraFiles:parsedSafe.cameraFiles,
      width:1920,height:1080
    })
    assert.equal(ok.outDir,outDir)
    assert.equal(readFileSync(safeCam,'utf8'),camPayload)
    assert.equal(existsSync(staleSheet),false)
    assert.equal(existsSync(staleHero),false)
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

test('validateCapturePaths and prepareCaptureOutput reject baseline PNG symlinks targeting current capture outputs',{skip:!canCreateFileSymlink()},()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-base-symlink-'))
  try{
    const outDir=join(root,'out')
    const baseDir=join(root,'base')
    mkdirSync(outDir,{recursive:true})
    mkdirSync(baseDir,{recursive:true})

    const outPng=join(outDir,'mairie.png')
    const outSheet=join(outDir,'sheet.webp')
    const outHero=join(outDir,'hero-mairie.webp')
    const basePng=join(baseDir,'mairie.png')
    writeFileSync(outPng,'existing-capture')
    writeFileSync(outSheet,'stale-sheet')
    writeFileSync(outHero,'stale-hero')

    // Baseline PNG symlink targeting current capture output path must fail before any unlink.
    symlinkSync(outPng,basePng,'file')
    assert.throws(
      ()=>prepareCaptureOutput({
        names:['mairie'],out:outDir,baseline:baseDir,sheet:true,hero:true,width:1920,height:1080
      }),
      /Output capture mairie\.png .* collides with baseline capture mairie\.png/
    )
    assert.equal(readFileSync(outPng,'utf8'),'existing-capture')
    assert.equal(existsSync(outSheet),true)
    assert.equal(existsSync(outHero),true)

    // Baseline PNG symlink targeting planned hero output must fail before unlinking hero.
    rmSync(basePng)
    symlinkSync(outHero,basePng,'file')
    assert.throws(
      ()=>prepareCaptureOutput({
        names:['mairie'],out:outDir,baseline:baseDir,sheet:true,hero:true,width:1920,height:1080
      }),
      /Hero output hero-mairie\.webp .* collides with baseline capture mairie\.png/
    )
    assert.equal(existsSync(outHero),true)
    assert.equal(existsSync(outSheet),true)

    // --cameras file symlink targeting out/report.json must also fail before any unlink.
    const reportPath=join(outDir,'report.json')
    const camLink=join(root,'cams-link.json')
    writeFileSync(reportPath,JSON.stringify([{name:'c1',shot:'mairie',eye:[0,1,2],target:[3,4,5]}]))
    symlinkSync(reportPath,camLink,'file')
    assert.throws(
      ()=>prepareCaptureOutput({
        names:['c1'],out:outDir,sheet:true,cameraFiles:[camLink]
      }),
      /Report path .* collides with cameras input file/
    )
    assert.equal(existsSync(outSheet),true)
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

test('validateCapturePaths and prepareCaptureOutput reject file/directory collisions including case and symlink aliases',()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-dir-file-collision-'))
  try{
    const outDir=join(root,'out')
    const aliasOut=join(root,'alias-out')
    mkdirSync(outDir,{recursive:true})
    symlinkSync(outDir,aliasOut,process.platform==='win32'?'junction':'dir')
    const staleSheet=join(outDir,'sheet.webp')
    writeFileSync(staleSheet,'stale-sheet')

    // 1. --out X --hero=X/report.json mairie (non-existent report.json)
    const parsedHeroReport=parseReferenceArgs(['--out',outDir,`--hero=${join(outDir,'report.json')}`,'--sheet','mairie'],{})
    assert.throws(
      ()=>prepareCaptureOutput({
        names:parsedHeroReport.names,out:parsedHeroReport.out,hero:parsedHeroReport.hero,
        sheet:parsedHeroReport.sheet,width:1920,height:1080
      }),
      /Hero output directory .* collides with Report path/
    )
    assert.equal(existsSync(staleSheet),true)

    // 2. --out X --crops=X/mairie.png mairie (non-existent mairie.png)
    const parsedCropsPng=parseReferenceArgs(['--out',outDir,`--crops=${join(outDir,'mairie.png')}`,'--sheet','mairie'],{})
    assert.throws(
      ()=>prepareCaptureOutput({
        names:parsedCropsPng.names,out:parsedCropsPng.out,crops:parsedCropsPng.crops,
        sheet:parsedCropsPng.sheet,width:1920,height:1080
      }),
      /Crops output directory .* collides with Output capture mairie\.png/
    )
    assert.equal(existsSync(staleSheet),true)

    // 3. Required output directories nested inside planned output files.
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,hero:join(outDir,'report.json','sub'),width:1920,height:1080
      }),
      /Hero output directory .* cannot be placed inside Report path/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,crops:join(outDir,'mairie.png','nested'),width:1920,height:1080
      }),
      /Crops output directory .* cannot be placed inside Output capture mairie\.png/
    )

    // 4. Other output dir vs file collisions (frames.json, sheet.webp, hero output file, ancestor sheet).
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,framesOut:outDir,hero:join(outDir,'frames.json'),width:1920,height:1080
      }),
      /Hero output directory .* collides with Frame timing report path/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,sheet:join(outDir,'sheet.webp'),crops:join(outDir,'sheet.webp'),width:1920,height:1080
      }),
      /Contact sheet path .* cannot be the crops output directory/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:join(outDir,'hero-mairie.webp'),hero:outDir,width:1920,height:1080
      }),
      /Output directory .* collides with Hero output hero-mairie\.webp/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:join(outDir,'sub'),sheet:outDir
      }),
      /Output directory .* cannot be placed inside Contact sheet path/
    )

    // 5. Case-folded (win32) file-vs-dir collisions.
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,hero:join(outDir,'REPORT.JSON'),width:1920,height:1080,platform:'win32'
      }),
      /Hero output directory .* collides with Report path/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,crops:join(outDir,'MAIRIE.PNG'),width:1920,height:1080,platform:'win32'
      }),
      /Crops output directory .* collides with Output capture mairie\.png/
    )

    // 6. Symlink/junction alias directory-vs-file collisions.
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,hero:join(aliasOut,'report.json'),width:1920,height:1080
      }),
      /Hero output directory .* collides with Report path/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,crops:join(aliasOut,'mairie.png'),width:1920,height:1080
      }),
      /Crops output directory .* collides with Output capture mairie\.png/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,crops:join(aliasOut,'mairie.png','sub'),width:1920,height:1080
      }),
      /Crops output directory .* cannot be placed inside Output capture mairie\.png/
    )
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

test('validateCapturePaths and prepareCaptureOutput protect QA_SHOTS=1 frame screenshots against dir, sheet, and --cameras collisions',()=>{
  const root=mkdtempSync(join(tmpdir(),'cdlm-frame-shots-'))
  try{
    const outDir=join(root,'out')
    const framesDir=join(root,'frames')
    const aliasOut=join(root,'alias-out')
    mkdirSync(outDir,{recursive:true})
    mkdirSync(framesDir,{recursive:true})
    symlinkSync(outDir,aliasOut,process.platform==='win32'?'junction':'dir')

    const staleSheet=join(outDir,'sheet.webp')
    writeFileSync(staleSheet,'stale-sheet')

    // 1. --out X --hero=X/mairie.jpg --frames mairie with QA_SHOTS=1 fails preflight before any unlink.
    const parsedHeroJpg=parseReferenceArgs(
      ['--out',outDir,`--hero=${join(outDir,'mairie.jpg')}`,'--sheet','--frames','mairie'],
      {QA_SHOTS:'1'}
    )
    assert.equal(parsedHeroJpg.frameShots,true)
    assert.throws(
      ()=>prepareCaptureOutput({
        names:parsedHeroJpg.names,out:parsedHeroJpg.out,hero:parsedHeroJpg.hero,sheet:parsedHeroJpg.sheet,
        framesOut:parsedHeroJpg.out,frameStates:parsedHeroJpg.frameStates,frameShots:parsedHeroJpg.frameShots,
        width:1920,height:1080
      }),
      /Hero output directory .* collides with Frame screenshot mairie\.jpg/
    )
    assert.equal(existsSync(staleSheet),true)

    // 2. Nested dir, case-folded (win32), symlink alias, and custom QA_FRAMES_OUT collisions with frame JPEGs.
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,framesOut:outDir,frameStates:['mairie'],frameShots:true,
        crops:join(outDir,'mairie.jpg','sub'),width:1920,height:1080
      }),
      /Crops output directory .* cannot be placed inside Frame screenshot mairie\.jpg/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,framesOut:outDir,frameStates:['mairie'],frameShots:true,
        hero:join(outDir,'MAIRIE.JPG'),width:1920,height:1080,platform:'win32'
      }),
      /Hero output directory .* collides with Frame screenshot mairie\.jpg/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,framesOut:outDir,frameStates:['mairie'],frameShots:true,
        hero:join(aliasOut,'mairie.jpg'),width:1920,height:1080
      }),
      /Hero output directory .* collides with Frame screenshot mairie\.jpg/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,framesOut:framesDir,frameStates:['at335'],frameShots:true,
        hero:join(framesDir,'at335.jpg'),width:1920,height:1080
      }),
      /Hero output directory .* collides with Frame screenshot at335\.jpg/
    )
    assert.throws(
      ()=>validateCapturePaths({
        names:['mairie'],out:outDir,framesOut:outDir,frameStates:['mairie'],frameShots:true,
        sheet:join(outDir,'mairie.jpg')
      }),
      /Contact sheet path .* collides with Frame screenshot mairie\.jpg/
    )

    // 3. --cameras input file (direct and symlink/junction alias) colliding with planned frame JPEG fails preflight.
    const camPayload=JSON.stringify([{name:'close',shot:'mairie',eye:[1,2,3],target:[4,5,6]}])
    const camAsJpg=join(outDir,'mairie.jpg')
    writeFileSync(camAsJpg,camPayload)
    const parsedCamJpg=parseReferenceArgs(
      ['--out',outDir,'--cameras',join(aliasOut,'mairie.jpg'),'--sheet','--frames=mairie'],
      {QA_SHOTS:'1'}
    )
    assert.equal(parsedCamJpg.frameShots,true)
    assert.throws(
      ()=>prepareCaptureOutput({
        names:parsedCamJpg.names,out:parsedCamJpg.out,sheet:parsedCamJpg.sheet,
        framesOut:parsedCamJpg.out,frameStates:parsedCamJpg.frameStates,frameShots:parsedCamJpg.frameShots,
        cameras:parsedCamJpg.cameras,cameraFiles:parsedCamJpg.cameraFiles,
        width:1920,height:1080
      }),
      /Frame screenshot mairie\.jpg .* collides with cameras input file/
    )
    assert.equal(readFileSync(camAsJpg,'utf8'),camPayload)
    assert.equal(existsSync(staleSheet),true)

    if(canCreateFileSymlink()){
      const camFileLink=join(root,'cam-link.json')
      symlinkSync(camAsJpg,camFileLink,'file')
      assert.throws(
        ()=>prepareCaptureOutput({
          names:['close'],out:outDir,sheet:true,
          framesOut:outDir,frameStates:['mairie'],frameShots:true,
          cameraFiles:[camFileLink]
        }),
        /Frame screenshot mairie\.jpg .* collides with cameras input file/
      )
      assert.equal(existsSync(staleSheet),true)
    }

    // 4. Duplicate frameStates with QA_SHOTS=1 do not false-positive self-collide when paths are disjoint.
    const parsedDup=parseReferenceArgs(['--out',outDir,'--frames=at335,at335','mairie'],{QA_SHOTS:'1'})
    const ok=validateCapturePaths({
      names:parsedDup.names,out:parsedDup.out,framesOut:framesDir,
      frameStates:parsedDup.frameStates,frameShots:parsedDup.frameShots,width:1920,height:1080
    })
    assert.equal(ok.outDir,outDir)

    // 5. Without QA_SHOTS, frameShots is not enabled and non-colliding paths succeed.
    const parsedNoShots=parseReferenceArgs(['--out',outDir,'--frames','mairie'],{})
    assert.equal(parsedNoShots.frameShots,undefined)
  }finally{
    rmSync(root,{recursive:true,force:true})
  }
})

test('parseReferenceArgs parses --check-bindings, --max-bindings, and --check-webgl and rejects invalid/conflicting flags',()=>{
  // Default all-materials bindings + default WebGL2 shots (first 2 presets).
  const all=parseReferenceArgs(['--check-bindings','--check-webgl','mairie','at850','at1466'],{})
  assert.equal(all.checkBindings,true)
  assert.equal(all.maxBindings,16)
  assert.deepEqual(all.checkWebgl,['mairie','at850'])

  // Explicit lists, deduplication, and custom --max-bindings.
  const explicit=parseReferenceArgs([
    '--check-bindings=road,kerb,road,ground',
    '--max-bindings','14',
    '--check-webgl=at1466dusk,mairie,at1466dusk',
    'at850'
  ],{})
  assert.deepEqual(explicit.checkBindings,['road','kerb','ground'])
  assert.equal(explicit.maxBindings,14)
  assert.deepEqual(explicit.checkWebgl,['at1466dusk','mairie'])

  // Cameras-only run derives default --check-webgl shots from unique camera base shots.
  const camOnly=parseReferenceArgs([
    '--check-webgl',
    '--camera','c1=mairie:1,2,3:4,5,6',
    '--camera','c2=mairie:2,2,3:4,5,6',
    '--camera','c3=at850:1,2,3:4,5,6',
    '--camera','c4=at1466:1,2,3:4,5,6',
  ],{})
  assert.deepEqual(camOnly.checkWebgl,['mairie','at850'])

  // Invalid / conflicting combinations fail fast.
  assert.throws(()=>parseReferenceArgs(['--check-bindings=','mairie'],{}),/Missing value for --check-bindings/)
  assert.throws(()=>parseReferenceArgs(['--check-bindings=road,','mairie'],{}),/Empty entry in --check-bindings/)
  assert.throws(()=>parseReferenceArgs(['--check-bindings=road/bad','mairie'],{}),/Invalid name/)
  assert.throws(()=>parseReferenceArgs(['--check-webgl=','mairie'],{}),/Missing value for --check-webgl/)
  assert.throws(()=>parseReferenceArgs(['--max-bindings','16','mairie'],{}),/--max-bindings requires --check-bindings/)
  assert.throws(()=>parseReferenceArgs(['--check-bindings','--max-bindings=0','mairie'],{}),/Invalid --max-bindings/)
  assert.throws(()=>parseReferenceArgs(['--check-bindings','--param','webgl','mairie'],{}),/--check-bindings requires WebGPU/)
  assert.throws(()=>parseReferenceArgs(['--check-bindings','mairie'],{QA_PARAM:'webgl'}),/--check-bindings requires WebGPU/)
  assert.throws(()=>parseReferenceArgs(['--check-bindings','mairie'],{QA_URL:'http://127.0.0.1:5188/?webgl'}),/--check-bindings requires WebGPU/)
  assert.throws(()=>parseReferenceArgs(['--check-webgl','--param','webgl','mairie'],{}),/--check-webgl is redundant/)
  assert.throws(()=>parseReferenceArgs(['--check-webgl','mairie'],{QA_PARAM:'quality=high&webgl'}),/--check-webgl is redundant/)

  // --diff must reject incompatible audit flags (in any position) before entering diff mode.
  for(const badArgs of [
    ['--diff','a','b','--check-bindings'],
    ['--diff','a','b','--check-bindings=road'],
    ['--diff','a','b','--max-bindings','16'],
    ['--diff','a','b','--max-bindings=16'],
    ['--diff','a','b','--check-webgl'],
    ['--diff','a','b','--check-webgl=mairie'],
    ['--check-bindings','--diff','a','b'],
    ['--max-bindings=16','--diff','a','b'],
    ['--check-webgl','--diff','a','b'],
    ['--diff','--check-bindings','a','b'],
  ]){
    assert.throws(()=>parseReferenceArgs(badArgs,{}),/cannot be combined with --diff/)
  }
  assert.throws(()=>parseReferenceArgs(['--diff','a','b','--frames'],{}),/Usage: node qa\/reference-views\.mjs --diff/)

  // Overriding QA_PARAM=webgl with --param= or overriding QA_URL with --dist succeeds.
  const overridden=parseReferenceArgs(['--dist','dist','--param=','--check-bindings','--check-webgl','mairie'],{
    QA_PARAM:'webgl',QA_URL:'http://127.0.0.1:5188/?webgl'
  })
  assert.equal(overridden.checkBindings,true)
  assert.deepEqual(overridden.checkWebgl,['mairie'])

  assert.equal(hasWebglParam('quality=high&webgl'),true)
  assert.equal(hasWebglParam('quality=high','http://127.0.0.1:5188/?foo=1&webgl'),true)
  assert.equal(hasWebglParam('quality=high','http://127.0.0.1:5188/?foo=1'),false)
  assert.equal(buildWebglCheckUrl('http://127.0.0.1:4123/','quality=high'),'http://127.0.0.1:4123/?qa&quality=high&webgl')
  assert.equal(buildWebglCheckUrl('http://127.0.0.1:4123/?foo=1',''),'http://127.0.0.1:4123/?qa&foo=1&webgl')
})

test('countWgslSampledTextures counts module-scope sampled textures and ignores helper params, storage textures, samplers, and comments',()=>{
  const wgsl=`
    // @binding( 99 ) @group( 0 ) var commented_line : texture_2d<f32>; /* not a block comment start
    @binding( 0 ) @group( 0 ) var nodeSampler : sampler;
    @binding( 1 ) @group( 0 ) var albedoTex : texture_2d<f32>;
    @group( 0 ) @binding( 2 ) var shadowTex : texture_depth_2d;
    @binding( 3 ) @group( 0 )
    var envCube : texture_cube<f32>;
    @binding( 4 ) @group( 0 ) var depthArr : texture_depth_2d_array;
    @binding( 5 ) @group( 0 ) var lut3d : texture_3d<f32>;
    @binding( 6 ) @group( 0 ) var rwStorage : texture_storage_2d<rgba8unorm, write>;
    @binding( 7 ) @group( 0 ) var cmpSampler : sampler_comparison;
    /*
      @binding( 8 ) @group( 0 ) var blockCommented : texture_2d<f32>;
    */
    fn tsl_biquadraticTexture( map : texture_2d<f32>, other : texture_2d_array<f32> ) -> vec4f {
      return vec4f( 0.0 );
    }
  `
  const extracted=extractWgslSampledTextures(wgsl)
  assert.deepEqual(extracted,[
    {name:'albedoTex',type:'texture_2d'},
    {name:'shadowTex',type:'texture_depth_2d'},
    {name:'envCube',type:'texture_cube'},
    {name:'depthArr',type:'texture_depth_2d_array'},
    {name:'lut3d',type:'texture_3d'},
  ])
  assert.equal(countWgslSampledTextures(wgsl),5)
  assert.equal(countWgslSampledTextures(''),0)
})

test('WGSL counters weight texture_external as 4 slots, strip nested block comments, and accept typed integer literals',async()=>{
  // 13 ordinary textures (using typed literals like 0u, 3u, 1i, 0xAu) + 1 texture_external = 17 (> 16).
  // Nested block comments hiding a fake binding must be completely ignored.
  const thirteenOrdinary=[
    '@group(0u) @binding(3u) var t0 : texture_2d<f32>;',
    '@binding(1i) @group(0i) var t1 : texture_2d<f32>;',
    '@group(0x0u) @binding(0xAu) var t2 : texture_depth_2d;',
    ...Array.from({length:10},(_,i)=>`@binding(${i+11}u) @group(0u) var t${i+3} : texture_2d<f32>;`),
  ].join('\n')
  const externalAndNested=`
    /* outer comment
       /* inner nested comment */
       @group(0u) @binding(99u) var hiddenAfterInnerClose : texture_2d<f32>;
       still inside outer comment!
    */
    ${thirteenOrdinary}
    @group(0u) /* split /* nested */ comment */ @binding(30u) var videoExt : texture_external;
    // @group(0u) @binding(31u) var lineCommentedExt : texture_external; /* not a block start
  `
  assert.equal(stripWgslComments('/* a /* b */ c */ ok /* d */').trim(),'ok')
  const extracted=extractWgslSampledTextures(externalAndNested)
  assert.equal(extracted.length,14)
  assert.equal(extracted[0].name,'t0')
  assert.equal(extracted[13].name,'videoExt')
  assert.equal(extracted[13].type,'texture_external')
  // 13 ordinary (1 each) + 1 texture_external (4 slots) = 17 sampled-texture slots!
  assert.equal(countWgslSampledTextures(externalAndNested),17)

  // Verify identical counting inside the in-page probe and overLimit detection against maxBindings=16.
  const videoMat={name:'video'}
  const origDraw=function(){}
  const game={
    stage:{
      mats:{video:videoMat},
      renderer:{backend:{draw:origDraw}},
    }
  }
  installBindingProbeInPage({requested:['video'],pattern:WGSL_SAMPLED_TEX_RE.source,game})
  game.stage.renderer.backend.draw({
    material:videoMat,
    getNodeBuilderState:()=>({fragmentShader:externalAndNested}),
  })
  const audit=await collectBindingAuditInPage({maxBindings:16,game})
  assert.equal(game.stage.renderer.backend.draw,origDraw)
  assert.deepEqual(audit,{
    limit:16,
    counts:{video:17},
    maxCount:17,
    observed:1,
    overLimit:[{material:'video',count:17,limit:16}],
    missing:[],
  })
})

test('installBindingProbeInPage and collectBindingAuditInPage track max shader counts, use getShaderAsync fallback, report over-limit/missing, and always restore hooks',async()=>{
  const makeShader=n=>Array.from({length:n},(_,i)=>`@binding( ${i} ) @group( 0 ) var t${i} : texture_2d<f32>;`).join('\n')
  const roadMat={name:'road'}
  const kerbMat={name:'kerb'}
  const groundMat={name:'ground'}
  const unusedMat={name:'unused'}
  const drawn=[]
  const origDraw=function(ro){drawn.push(ro.material.name)}
  const origFrame=function(){}
  const sceneGroup={
    children:[
      {material:groundMat,children:[]}
    ]
  }
  const game={
    stage:{
      mats:{road:roadMat,kerb:kerbMat,ground:groundMat,unused:unusedMat},
      camera:{},
      scene:{
        children:[sceneGroup],
        traverse(fn){
          const walk=o=>{fn(o);for(const c of o.children||[])walk(c)}
          walk(this)
        }
      },
      renderer:{
        backend:{draw:origDraw},
        _nodes:{getNodeFrameForRender:origFrame},
        debug:{
          async getShaderAsync(_scene,_camera,mesh){
            if(mesh.material===groundMat)return {fragmentShader:makeShader(15)}
            return {fragmentShader:''}
          }
        }
      }
    }
  }
  const pattern=WGSL_SAMPLED_TEX_RE.source

  // Unknown requested material fails immediately without leaving hooks installed.
  assert.throws(
    ()=>installBindingProbeInPage({requested:['road','doesNotExist'],pattern,game}),
    /Unknown material key\(s\) in --check-bindings: doesNotExist/
  )
  assert.equal(game.stage.renderer.backend.draw,origDraw)

  // Install probe for explicit list including one drawn twice (shadow 0 then main 17), one normal (14), one via nested getShaderAsync (15), and one missing mesh.
  const info=installBindingProbeInPage({requested:['road','kerb','ground','unused'],pattern,game})
  assert.equal(info.targetKeys,4)
  assert.equal(info.hooked,2)
  assert.notEqual(game.stage.renderer.backend.draw,origDraw)

  game.stage.renderer.backend.draw({material:roadMat,getNodeBuilderState:()=>({fragmentShader:makeShader(0)})})
  game.stage.renderer.backend.draw({material:roadMat,getNodeBuilderState:()=>({fragmentShader:makeShader(17)})})
  game.stage.renderer.backend.draw({material:kerbMat,getNodeBuilderState:()=>({fragmentShader:makeShader(14)})})
  // Shadow-only draw (0 textures) for groundMat still falls back to getShaderAsync (15 textures).
  game.stage.renderer.backend.draw({material:groundMat,getNodeBuilderState:()=>({fragmentShader:makeShader(0)})})

  const audit=await collectBindingAuditInPage({maxBindings:16,game})
  assert.equal(game.stage.renderer.backend.draw,origDraw)
  assert.equal(game.stage.renderer._nodes.getNodeFrameForRender,origFrame)
  assert.equal(game.__qaBindingProbe,undefined)
  assert.deepEqual(drawn,['road','road','kerb','ground'])
  assert.deepEqual(audit,{
    limit:16,
    counts:{ground:15,kerb:14,road:17},
    maxCount:17,
    observed:3,
    overLimit:[{material:'road',count:17,limit:16}],
    missing:['unused'],
  })

  // uninstallOnly cleans up hooks after an aborted capture without invoking getShaderAsync.
  installBindingProbeInPage({requested:true,pattern,game})
  assert.notEqual(game.stage.renderer.backend.draw,origDraw)
  const aborted=await collectBindingAuditInPage({uninstallOnly:true,game})
  assert.equal(aborted,null)
  assert.equal(game.stage.renderer.backend.draw,origDraw)
  assert.equal(game.__qaBindingProbe,undefined)

  // If installing a second hook throws (e.g. non-writable property), every already-installed hook is rolled back immediately.
  const lockedNodes={}
  Object.defineProperty(lockedNodes,'getNodeFrameForRender',{
    value:origFrame,writable:false,configurable:false
  })
  const partialGame={
    stage:{
      mats:{road:roadMat},
      renderer:{
        backend:{draw:origDraw},
        _nodes:lockedNodes,
      }
    }
  }
  assert.throws(
    ()=>installBindingProbeInPage({requested:['road'],pattern,game:partialGame}),
    TypeError
  )
  assert.equal(partialGame.stage.renderer.backend.draw,origDraw)
  assert.equal(partialGame.__qaBindingProbe,undefined)

  // Prototype-inherited backend.draw is also cleanly rolled back without leaving an own property.
  class FakeBackend{draw(){}}
  const protoBackend=new FakeBackend()
  const protoGame={
    stage:{
      mats:{road:roadMat},
      renderer:{backend:protoBackend,_nodes:lockedNodes},
    }
  }
  assert.throws(
    ()=>installBindingProbeInPage({requested:['road'],pattern,game:protoGame}),
    TypeError
  )
  assert.equal(protoBackend.draw,FakeBackend.prototype.draw)
  assert.equal(Object.prototype.hasOwnProperty.call(protoBackend,'draw'),false)
  assert.equal(protoGame.__qaBindingProbe,undefined)

  // Playwright page.evaluate serializes installBindingProbeInPage via .toString() and runs it in sloppy global eval.
  // Verify rollback still triggers on (a) a non-writable second hook and (b) a non-extensible game object.
  const serializedInstall=globalThis.eval(`(${installBindingProbeInPage.toString()})`)
  const sloppyPartialGame={
    stage:{
      mats:{road:roadMat},
      renderer:{backend:{draw:origDraw},_nodes:lockedNodes},
    }
  }
  assert.throws(
    ()=>serializedInstall({requested:['road'],pattern,game:sloppyPartialGame}),
    TypeError
  )
  assert.equal(sloppyPartialGame.stage.renderer.backend.draw,origDraw)
  assert.equal(sloppyPartialGame.__qaBindingProbe,undefined)

  const nonExtensibleGame=Object.preventExtensions({
    stage:{
      mats:{road:roadMat},
      renderer:{backend:{draw:origDraw},_nodes:{getNodeFrameForRender:origFrame}},
    }
  })
  assert.throws(
    ()=>serializedInstall({requested:['road'],pattern,game:nonExtensibleGame}),
    TypeError
  )
  assert.equal(nonExtensibleGame.stage.renderer.backend.draw,origDraw)
  assert.equal(nonExtensibleGame.stage.renderer._nodes.getNodeFrameForRender,origFrame)
  assert.equal(nonExtensibleGame.__qaBindingProbe,undefined)
})

test('runWebglFallbackCheck verifies WebGL2 backend, renders shots, records diagnostics, fails loudly on errors, and always closes tab',async()=>{
  function makeMockBrowser({backend='WebGL2',fx=true,loadError=null,emitConsoleError=null,emitResponseStatus=200}={}){
    let closed=false,visitedUrl=null,viewport=null
    const visitedShots=[]
    const emitter=new EventEmitter()
    const mockPage={
      on:(ev,fn)=>emitter.on(ev,fn),
      async goto(url){
        visitedUrl=url
        emitter.emit('response',{status:()=>emitResponseStatus,url:()=>url})
        if(emitConsoleError){
          emitter.emit('console',{type:()=>'error',text:()=>emitConsoleError})
        }
      },
      async waitForFunction(){},
      async evaluate(fn,arg){
        const src=String(fn)
        if(src.includes('window.loadError'))return loadError
        if(src.includes('diagnostics()'))return {backend,depth:'reversed',loadMs:432.4}
        if(src.includes('setShot')){
          visitedShots.push(arg)
          return
        }
        if(src.includes('optics.fx'))return fx
      },
      async close(){closed=true},
    }
    return {
      browser:{
        async newPage(opts){
          viewport=opts.viewport
          return mockPage
        }
      },
      state:()=>({closed,visitedUrl,viewport,visitedShots})
    }
  }

  // Happy path.
  const okMock=makeMockBrowser()
  const okLog={}
  const res=await runWebglFallbackCheck(okMock.browser,'http://127.0.0.1:4123/?qa&webgl',['mairie','at850'],{log:okLog})
  assert.equal(res.backend,'WebGL2')
  assert.equal(res.loadMs,432)
  assert.deepEqual(res.shots,['mairie','at850'])
  assert.deepEqual(res.errors,[])
  assert.deepEqual(okLog.webgl,res)
  assert.equal(okMock.state().closed,true)
  assert.deepEqual(okMock.state().viewport,{width:960,height:540})

  // Console error fails loudly, records diagnostics in log.webgl, and closes tab.
  const errMock=makeMockBrowser({emitConsoleError:'WebGL shader compile failed'})
  const errLog={}
  await assert.rejects(
    ()=>runWebglFallbackCheck(errMock.browser,'http://127.0.0.1:4123/?qa&webgl',['mairie'],{log:errLog}),
    /WebGL2 fallback reported errors/
  )
  assert.deepEqual(errLog.webgl.errors,['WebGL shader compile failed'])
  assert.equal(errMock.state().closed,true)

  // Wrong backend (e.g. WebGPU instead of WebGL2) fails loudly and closes tab.
  const wrongBackend=makeMockBrowser({backend:'WebGPU'})
  const wrongLog={}
  await assert.rejects(
    ()=>runWebglFallbackCheck(wrongBackend.browser,'http://127.0.0.1:4123/?qa&webgl',['mairie'],{log:wrongLog}),
    /Expected WebGL2 backend/
  )
  assert.equal(wrongLog.webgl.backend,'WebGPU')
  assert.equal(wrongBackend.state().closed,true)

  // window.loadError fails loudly, records error in log.webgl, and closes tab.
  const loadErr=makeMockBrowser({loadError:'WebGL2 context lost'})
  const loadLog={}
  await assert.rejects(
    ()=>runWebglFallbackCheck(loadErr.browser,'http://127.0.0.1:4123/?qa&webgl',['mairie'],{log:loadLog}),
    /WebGL2 load error: WebGL2 context lost/
  )
  assert.ok(loadLog.webgl.errors.some(e=>e.includes('WebGL2 context lost')))
  assert.equal(loadErr.state().closed,true)

  // Stalled shot evaluation enforces total deadline, rejects promptly, records timeout, and forcefully closes tab.
  let stalledClosed=false
  let rejectPendingShot=null
  const stalledEmitter=new EventEmitter()
  const stalledPage={
    on:(ev,fn)=>stalledEmitter.on(ev,fn),
    async goto(){},
    async waitForFunction(){},
    evaluate(fn){
      const src=String(fn)
      if(src.includes('window.loadError'))return Promise.resolve(null)
      if(src.includes('diagnostics()'))return Promise.resolve({backend:'WebGL2',depth:'reversed',loadMs:50})
      if(src.includes('setShot')){
        // Simulates a wedged shot evaluation that only rejects once Playwright closes the tab.
        return new Promise((_,reject)=>{rejectPendingShot=reject})
      }
      return Promise.resolve(true)
    },
    async close(){
      stalledClosed=true
      if(rejectPendingShot){
        const r=rejectPendingShot
        rejectPendingShot=null
        r(Error('Target page, context or browser has been closed'))
      }
    }
  }
  const stalledBrowser={async newPage(){return stalledPage}}
  const stalledLog={}
  const t0=Date.now()
  await assert.rejects(
    ()=>runWebglFallbackCheck(stalledBrowser,'http://127.0.0.1:4123/?qa&webgl',['mairie'],{timeoutMs:60,log:stalledLog}),
    /WebGL2 fallback check timed out after 60 ms/
  )
  const elapsed=Date.now()-t0
  assert.equal(stalledClosed,true)
  assert.ok(elapsed<1500,`Expected stalled shot timeout to finish promptly, took ${elapsed} ms`)
  assert.ok(stalledLog.webgl.errors.some(e=>e.includes('timed out after 60 ms')))

  // Stalled tab.close() after fast shots is also covered by the total deadline.
  let closeStarted=false
  const stuckCloseEmitter=new EventEmitter()
  const stuckClosePage={
    on:(ev,fn)=>stuckCloseEmitter.on(ev,fn),
    async goto(){},
    async waitForFunction(){},
    async evaluate(fn){
      const src=String(fn)
      if(src.includes('window.loadError'))return null
      if(src.includes('diagnostics()'))return {backend:'WebGL2',depth:'reversed',loadMs:10}
      if(src.includes('optics.fx'))return true
    },
    close(){
      closeStarted=true
      return new Promise(()=>{})
    }
  }
  const stuckCloseBrowser={async newPage(){return stuckClosePage}}
  const stuckCloseLog={}
  const t1=Date.now()
  await assert.rejects(
    ()=>runWebglFallbackCheck(stuckCloseBrowser,'http://127.0.0.1:4123/?qa&webgl',['mairie'],{timeoutMs:60,log:stuckCloseLog}),
    /WebGL2 fallback check timed out after 60 ms/
  )
  assert.equal(closeStarted,true)
  assert.ok(Date.now()-t1<1500)
  assert.ok(stuckCloseLog.webgl.errors.some(e=>e.includes('timed out after 60 ms')))
})

test('buildVisualEvidence validates WebP method option and forwards default method=4 without Python',()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-ev-method-'))
  try{
    const src=join(dir,'v1.png')
    const hero=join(dir,'hero-v1.webp')
    writeFileSync(src,'fake-png')
    const items=[{name:'v1',path:src,heroPath:hero,crops:[]}]
    let seenPayload=null
    let seenArgs=null
    buildVisualEvidence(items,{
      runner:(_bin,args,opts)=>{
        seenArgs=args
        seenPayload=JSON.parse(opts.input)
        writeFileSync(hero,Buffer.alloc(64,0x57))
        return JSON.stringify({heroes:[{name:'v1',path:hero,width:1920,height:1080,bytes:64}],crops:[]})
      }
    })
    assert.equal(seenArgs.length,2)
    assert.equal(seenPayload.method,4)

    for(const bad of [-1,7,4.5,'4',NaN]){
      assert.throws(
        ()=>buildVisualEvidence(items,{method:bad,runner:()=>{throw new Error('should not run')}}),
        /Invalid WebP method/
      )
    }
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('parallel buildVisualEvidence and buildContactSheet preserve exact order, 0-pixel lossless fidelity, and fail-fast atomicity',{skip:!hasPythonPillowWebp()},()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-par-ev-'))
  try{
    const makePatternPng=(seed)=>{
      const png=new PNG({width:1920,height:1080})
      for(let y=0;y<1080;y++){
        for(let x=0;x<1920;x++){
          const i=(y*1920+x)*4
          png.data[i]=(x*3+seed*37)&255
          png.data[i+1]=(y*5+seed*71)&255
          png.data[i+2]=((x^y)+seed*19)&255
          png.data[i+3]=255
        }
      }
      return png
    }
    const views=['v1','v2','v3']
    const pngPaths=views.map((name,idx)=>{
      const p=join(dir,`${name}.png`)
      writeFileSync(p,PNG.sync.write(makePatternPng(idx+1)))
      return p
    })
    const cropsDir=join(dir,'crops')
    const items=views.map((name,idx)=>{
      const boxes=resolveCropBoxes(1920,1080,{cropSize:256})
      return {
        name,
        path:pngPaths[idx],
        heroPath:join(dir,`hero-${name}.webp`),
        crops:boxes.map((b,bIdx)=>({
          label:b.label,
          box:b.box,
          path:join(cropsDir,`${name}_crop${bIdx+1}_${b.label}.webp`),
        })),
      }
    })

    // 1. Parallel multi-item run (3 heroes + 12 lossless crops = 15 concurrent jobs).
    const ev=buildVisualEvidence(items,{cropLossless:true})
    assert.deepEqual(ev.heroes.map(h=>h.name),['v1','v2','v3'])
    assert.equal(ev.crops.length,12)
    assert.deepEqual(
      ev.crops.map(c=>`${c.name}:${c.label}`),
      views.flatMap(v=>['upper_left','center','lower_center','mid_right'].map(l=>`${v}:${l}`))
    )

    // Verify 0-pixel lossless round-trip equality for every emitted crop + zero leftover .tmp files.
    const pythonBin=process.env.QA_PYTHON||'python'
    const verifyScript=`
import json, os, sys
from PIL import Image, ImageChops
items = json.loads(sys.argv[1])
for item in items:
    with Image.open(item["path"]) as raw:
        src = raw.convert("RGB")
    for crop in item["crops"]:
        x, y, w, h = crop["box"]
        expected = src.crop((x, y, x + w, y + h))
        with Image.open(crop["path"]) as raw_c:
            actual = raw_c.convert("RGB")
        assert actual.size == (w, h), f"size mismatch {actual.size} != {(w, h)}"
        diff = ImageChops.difference(expected, actual)
        assert diff.getbbox() is None, f"lossless pixel diff on {crop['path']}"
print("OK")
`
    const check=spawnSync(pythonBin,['-c',verifyScript,JSON.stringify(items)],{encoding:'utf8'})
    assert.equal(check.status,0,`Lossless crop verification failed: ${check.stderr||check.stdout}`)
    assert.equal(check.stdout.trim(),'OK')

    // Verify zero leftover .tmp files in output and crop directories.
    const tmpLeftovers=[
      ...spawnSync(pythonBin,['-c',`import os,sys; print(sum(1 for r,_,fs in os.walk(sys.argv[1]) for f in fs if f.endswith('.tmp')))`,dir],{encoding:'utf8'}).stdout.trim()
    ].join('')
    assert.equal(tmpLeftovers,'0')

    // 2. Fail-fast all-or-nothing validation: bad crop box on item 2 must prevent item 1 writes.
    const failDir=join(dir,'fail-atomic')
    const failHero1=join(failDir,'hero-v1.webp')
    const failCrop1=join(failDir,'v1_crop.webp')
    assert.throws(
      ()=>buildVisualEvidence([
        {name:'v1',path:pngPaths[0],heroPath:failHero1,crops:[{label:'c',box:[0,0,256,256],path:failCrop1}]},
        {name:'v2',path:pngPaths[1],heroPath:join(failDir,'hero-v2.webp'),crops:[{label:'bad',box:[1800,0,256,256],path:join(failDir,'v2_bad.webp')}]},
      ],{cropLossless:true}),
      /out of bounds/
    )
    assert.equal(existsSync(failHero1),false)
    assert.equal(existsSync(failCrop1),false)

    // 3. Duplicate output path rejected before any write.
    const dupHero=join(dir,'dup-out','same.webp')
    assert.throws(
      ()=>buildVisualEvidence([
        {name:'v1',path:pngPaths[0],heroPath:dupHero,crops:[]},
        {name:'v2',path:pngPaths[1],heroPath:dupHero,crops:[]},
      ]),
      /duplicate output path/
    )
    assert.equal(existsSync(dupHero),false)

    // 4. Parallel multi-tile contact sheet (6 tiles) respects maxKb budget and leaves zero .tmp files.
    const sheetPath=join(dir,'sheet-par.webp')
    const tiles=views.flatMap((name,idx)=>[
      {path:pngPaths[idx],label:`BASE ${name}`},
      {path:pngPaths[idx],label:`NEW ${name}`},
    ])
    const sInfo=buildContactSheet(tiles,sheetPath,{cols:2,tileWidth:480,maxKb:250})
    assert.equal(sInfo.tiles,6)
    assert.ok(sInfo.bytes>0&&sInfo.bytes<=250*1024)
    assert.match(sInfo.summary,/6 tiles, 2x3/)
    const tmpAfterSheet=spawnSync(pythonBin,['-c',`import os,sys; print(sum(1 for r,_,fs in os.walk(sys.argv[1]) for f in fs if f.endswith('.tmp')))`,dir],{encoding:'utf8'}).stdout.trim()
    assert.equal(tmpAfterSheet,'0')
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('large-batch buildVisualEvidence and buildContactSheet stream JSON via stdin without Windows ENAMETOOLONG',{skip:!hasPythonPillowWebp()},()=>{
  const dir=mkdtempSync(join(tmpdir(),'cdlm-big-batch-'))
  try{
    // Pad subdirectory so every output path is >=148 chars while staying safely under Windows MAX_PATH (260).
    const padLen=Math.max(0,120-dir.length)
    const nestedDir=padLen>0?join(dir,'s'.repeat(padLen)):dir
    const cropsDir=join(nestedDir,'crops')
    mkdirSync(nestedDir,{recursive:true})

    const png=new PNG({width:32,height:32})
    for(let y=0;y<32;y++){
      for(let x=0;x<32;x++){
        const i=(y*32+x)*4
        png.data[i]=(x*7)&255
        png.data[i+1]=(y*9)&255
        png.data[i+2]=((x+y)*5)&255
        png.data[i+3]=255
      }
    }
    const srcPng=join(nestedDir,'shared_source_capture_frame.png')
    writeFileSync(srcPng,PNG.sync.write(png))

    // 1. 28 views x (1 hero + 4 crops) = 140 jobs with >=148-char output paths (>33 KB raw JSON payload).
    const cropDefs=[
      {label:'upper_left',box:[0,0,16,16]},
      {label:'center',box:[8,8,16,16]},
      {label:'lower_center',box:[8,16,16,16]},
      {label:'mid_right',box:[16,8,16,16]},
    ]
    const items=Array.from({length:28},(_,idx)=>{
      const name=`view_${String(idx+1).padStart(2,'0')}`
      const heroPath=join(nestedDir,`hero_${name}_capture_output.webp`)
      const crops=cropDefs.map((c,cIdx)=>({
        label:cIdx===0&&idx===0?'château_é':c.label,
        box:c.box,
        path:join(cropsDir,`${name}_crop${cIdx+1}_${c.label}.webp`),
      }))
      return {name,path:srcPng,heroPath,crops}
    })
    assert.ok(items[0].heroPath.length>=148,`Expected >=148-char hero path, got ${items[0].heroPath.length}`)
    assert.ok(items[0].crops[0].path.length>=148,`Expected >=148-char crop path, got ${items[0].crops[0].path.length}`)
    assert.ok(JSON.stringify({items}).length>33000,'Expected payload to exceed Windows 32 KB CreateProcess limit')

    const ev=buildVisualEvidence(items,{minWidth:32,minHeight:32,cropLossless:true})
    assert.equal(ev.heroes.length,28)
    assert.equal(ev.crops.length,112)
    assert.equal(ev.heroes[0].name,'view_01')
    assert.equal(ev.heroes[27].name,'view_28')
    assert.equal(ev.crops[0].label,'château_é')

    // 2. Large contact sheet tile list (>35 KB JSON payload) also avoids Windows ENAMETOOLONG.
    const tiles=Array.from({length:200},(_,idx)=>({
      path:srcPng,
      label:`Château tile ${String(idx+1).padStart(3,'0')}`,
    }))
    assert.ok(JSON.stringify(tiles).length>35000,'Expected tiles payload to exceed Windows 32 KB CreateProcess limit')
    const sheetPath=join(nestedDir,'large_batch_sheet.webp')
    const sInfo=buildContactSheet(tiles,sheetPath,{cols:20,tileWidth:16,maxKb:390})
    assert.equal(sInfo.tiles,200)
    assert.ok(sInfo.bytes>0&&sInfo.bytes<=390*1024)
    assert.match(sInfo.summary,/200 tiles, 20x10/)
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})
