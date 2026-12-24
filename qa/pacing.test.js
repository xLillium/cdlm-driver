import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import http from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PNG} from 'pngjs'
import {FrameTimes,presentationLoop} from '../src/pacing.js'
import {samplePresentedFrames,collectFrameTimes} from './frame-times.mjs'
import {parseReferenceArgs,collectCombinedFrames,computePhotometry,formatPhotometryLine,buildContactSheet,DEFAULT_VIEWS} from './reference-views.mjs'
import {attachPageMonitors,serveDist} from './session.mjs'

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
  assert.throws(()=>parseReferenceArgs(['--dist','--out','qa/tmp/x','at850'],{}),/Missing value for --dist/)
  assert.throws(()=>parseReferenceArgs(['--cols','0','at850'],{}),/Invalid --cols/)
})

test('computePhotometry and buildContactSheet compute accurate metrics and emit under-budget WebP sheets',()=>{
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
    // 25% near-black (0), 50% mid (100), 25% bright white (255)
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

    // Contact sheet generation (real Pillow WebP under budget + missing input failure).
    const p1=join(dir,'base.png'),p2=join(dir,'new.png'),sheet=join(dir,'sheet.webp')
    writeFileSync(p1,PNG.sync.write(basePng))
    writeFileSync(p2,PNG.sync.write(curPng))
    const info=buildContactSheet([{path:p1,label:'BASE at850'},{path:p2,label:'NEW at850'}],sheet,{cols:2,tileWidth:120,maxKb:100})
    assert.equal(info.tiles,2)
    assert.ok(info.bytes>0&&info.bytes<=100*1024)
    assert.match(info.summary,/Wrote .*sheet\.webp.*2 tiles/)
    assert.throws(()=>buildContactSheet([{path:join(dir,'missing.png'),label:'x'}],sheet),/Contact sheet input missing/)
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})
