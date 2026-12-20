// Drive the actual game with analogue inputs from the route follower.
// QA_FROM and QA_TO are metres on the bridge approach, not frame numbers.
// All timing rows refer to consecutive game callbacks, including first use
// of GPU resources. No screenshots or console traffic during the sample.
import {windowTrace} from './frame-trace.mjs'
import {gpuSamples} from './gpu-samples.mjs'
import {chromium} from 'playwright'
import {build} from 'esbuild'
import {beginProfile,endProfile} from './profile.mjs'
import {beginHeap} from './heap.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env
const out=env.QA_OUT||'qa/tmp/drive'
const width=+(env.QA_W||1920),height=+(env.QA_H||1080)
mkdirSync(out,{recursive:true})
const code=await build({entryPoints:['qa/pilot.mjs'],bundle:true,format:'iife',globalName:'roadTest',write:false})
const eager=env.QA_EAGER_GPU_INFO==='1'
if(eager)console.log('Diagnostic Chromium process with early Dawn information collection')
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  ...(eager?['--collect-dawn-info-eagerly']:[]),
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width,height}})
const evidence={width,height,eager,browser:browser.version(),params:env.QA_PARAM||'',budget:1000/120,errors:[],warnings:[]}
const closeCard=env.QA_TELEMETRY==='1'&&gpuSamples()
const {errors,warnings}=evidence
page.on('pageerror',err=>errors.push(err.stack))
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
page.on('console',m=>{
  if(m.type()==='error')errors.push(m.text().slice(0,600))
  if(m.type()==='warning')warnings.push(m.text().slice(0,400))
})
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&'+evidence.params,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  // Separate an already-running browser from a cold Chromium process.
  // Drive the real tour before reloading the same tab, so the measured
  // second drive starts with identical positions, traffic and game time.
  if(env.QA_PRIOR_TOUR==='1'){
    await page.keyboard.press('j')
    evidence.prior=await page.evaluate(async()=>{
      const g=window.langeais
      if(!g.promenade.active)throw Error('Warm-up tour did not start')
      const intervals=[]
      await new Promise(resolve=>{
        let previous
        function sample(now){
          if(previous!=null)intervals.push(now-previous)
          previous=now
          if(g.promenade.active&&g.playTime<230)requestAnimationFrame(sample)
          else resolve()
        }
        requestAnimationFrame(sample)
      })
      return {duration:g.playTime,s:g.promenade.s,collisions:g.car.collisions,finished:!g.promenade.active,
        frames:intervals.length,late:intervals.filter(ms=>ms>1000/120).length,worst:Math.max(...intervals)}
    })
    console.log('Prior drive',evidence.prior)
    assert.ok(evidence.prior.finished&&evidence.prior.s>1575&&evidence.prior.collisions===0)
    await page.reload({waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
    const error=await page.evaluate(()=>window.loadError)
    if(error)throw Error(error)
  }
  await page.addScriptTag({content:code.outputFiles[0].text})
  if(env.QA_METRICS==='1'){
    const trace=await build({entryPoints:['qa/drive-trace.mjs'],bundle:true,format:'iife',globalName:'driveTrace',write:false})
    await page.addScriptTag({content:trace.outputFiles[0].text})
  }
  const guided=env.QA_TOUR==='1'
  if(guided)await page.evaluate(()=>{window.langeais.hold=true})
  await page.keyboard.press(guided?'j':'Enter')
  const config=evidence.config={guided,
    traceWindow:env.QA_WINDOW||'',
    from:+(env.QA_FROM||0),to:+(env.QA_TO||0),seconds:+(env.QA_DURATION||210),
    pace:+(env.QA_PACE||.85),view:env.QA_VIEW||'',weather:env.QA_WEATHER||'',
    trace:!!env.QA_TRACE,measure:env.QA_METRICS==='1',isolate:env.QA_ISOLATE||'',destination:env.QA_DEST||'',traffic:env.QA_TRAFFIC!=='0',events:env.QA_EVENTS||''
  }
  const sampling=env.QA_PROFILE==='1'
  if(sampling)console.log('Sampling CPU stacks. Use a separate run for frame times.')
  const session=sampling?await beginProfile(page):null
  const closeHeap=env.QA_HEAP==='1'&&await beginHeap(page,out)
  const closeTrace=config.traceWindow&&await windowTrace(browser,out,config.traceWindow)
  const trial=await page.evaluate(async opts=>{
    const game=window.langeais
    const {car,stage,nav,controls}=game
    const {renderer}=stage
    const {from,to,seconds,pace,view,weather,destination,events}=opts
    game.settings.traffic=opts.traffic
    const ride=opts.guided?game.promenade:null
    if(ride){
      if(!ride.active)throw Error('J did not start the tour')
      game.weather.night=weather.includes('night')
      game.weather.dusk=weather.includes('dusk')
      game.weather.rain=stage.wetness=stage.rain=+weather.includes('rain')
      stage.resetTime(game.weather)
    }else await game.setShot('at'+from+view+weather)
    if(destination){
      const goal=nav.places.find(p=>p.id===destination)
      if(!goal)throw Error('Unknown destination '+destination)
      nav.go(goal)
      if(!nav.route)throw Error('No road to '+destination)
    }
    const route=destination?nav.route:game.tour
    const pilot=ride?null:roadTest.pilot(route,car,pace,destination?0:from)
    const endpoint=Math.min(to||Infinity,route.length-3)
    const actions=events.split(',').filter(Boolean).map(s=>s.split('/'))
    const modes=opts.isolate.split(',')
    if(modes.includes('visibility'))stage.visibility.enabled=false
    if(modes.includes('walls'))stage.visibility.occlusion=false
    if(modes.includes('coach'))stage.coach.enabled=false
    if(modes.includes('mist'))stage.mist.update=()=>{}
    if(modes.includes('droplets'))stage.mist.spray.update=()=>{}
    const metrics=opts.measure?driveTrace.instrumentDrive(game):null
    const records=[],transitions=[]
    let cmd,progress=0,previous,initial,off=0,peak=0,lastBegin,lastEnd
    const poll=controls.poll,loop=game.loop
    const start=game.diagnostics()
    const resources=[],backend=renderer.backend
    const pipeline=backend.createRenderPipeline,draw=backend.draw
    const nodes=renderer._nodes,builder=nodes.getForRender
    if(opts.trace){
      const seen=new WeakSet()
      const save=(ro,event,duration)=>{
        const mesh=ro.object
        let parent=mesh
        while(parent.parent&&parent.parent!==stage.scene&&parent.parent!==stage.survey)parent=parent.parent
        const l=stage.landmarks.find(l=>l.high===parent||l.low===parent)
        resources.push([round(cmd?.s||0),game.frame,event,round(duration),l?.name||parent.name,mesh.name,
          ro.material.name||ro.material.type,ro.camera===stage.sun.shadow.camera?'sun':ro.camera===stage.camera?'main':'other'])
      }
      // A new shader graph can reuse the final device pipeline and still
      // block presentation. Record these misses independently of compilation.
      nodes.getForRender=function(ro,...args){
        if(this.get(ro).nodeBuilderState!==undefined)return builder.call(this,ro,...args)
        const t=performance.now()
        try{return builder.call(this,ro,...args)}finally{
          const cost=performance.now()-t
          if(cost>.5)save(ro,'graph',cost)
        }
      }
      backend.createRenderPipeline=function(ro,...args){
        const t=performance.now()
        try{return pipeline.call(this,ro,...args)}finally{save(ro,'compile',performance.now()-t)}
      }
      backend.draw=function(ro,...args){
        if(!seen.has(ro.geometry)){
          seen.add(ro.geometry)
          save(ro,'geometry',0)
        }
        return draw.call(this,ro,...args)
      }
    }
    if(ride)cmd=ride
    else controls.poll=function(){
      const input=poll.call(controls)
      cmd=pilot(stage.wetness,game.traffic.near)
      return Object.assign(input,cmd)
    }
    const round=n=>+n.toFixed(2)
    try{
      await new Promise((resolve,reject)=>{
        game.loop=function(t){
          try{
            const begin=performance.now()
            initial??=t
            const elapsed=(t-initial)*.001
            while(actions.length&&elapsed>=+actions[0][0]){
              const [,action]=actions.shift()
              transitions.push({action,seconds:round(elapsed),row:previous==null?-1:records.length})
              game.action(action)
            }
            loop.call(game,t)
            const end=performance.now(),duration=end-begin
            const i=renderer.info.render
            if(previous!=null)records.push([round(t-previous),round(duration),round(cmd.s),round(car.speed*3.6),
              i.drawCalls,i.triangles,game.frame,round(stage.rain),round(stage.hour),round(stage.dusk),
              renderer.info.memory.geometries,renderer.info.memory.textures,renderer.info.memory.programs,
              Math.round(renderer.info.memory.total/1048576),round(begin-t),round(begin-lastBegin),round(begin-lastEnd),ride?.cut??-1,game.cam.mode,
              stage.optics.fx&&stage.quality!=='performance'?stage.optics.viewport?.scale??1:1,
              +(stage.mirrorFrame===stage.frame),+(stage.water.image.frame===stage.frame),+(stage.splits?.far.shadow.autoUpdate??false),+(stage.coach?.captureFrame===stage.frame)])
            if(opts.traceWindow&&previous!=null&&t-previous>1000/120)performance.mark('drive:'+game.frame)
            lastBegin=begin;lastEnd=end
            metrics?.record()
            previous=t
            progress=cmd.s
            off=Math.max(off,ride?ride.offset:cmd.off)
            peak=Math.max(peak,car.speed*3.6)
            const ended=ride?!ride.active:progress>=endpoint
            if(ended||elapsed>=seconds||off>12||game.state!=='play')resolve()
          }catch(e){reject(e)}
        }
        window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false)
      })
    }finally{
      if(opts.trace){backend.draw=draw;backend.createRenderPipeline=pipeline;nodes.getForRender=builder}
      metrics?.close()
      controls.poll=poll
      game.loop=loop
      window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
    }
    const canvas=renderer.domElement
    const timings=metrics&&{labels:metrics.labels,rows:metrics.rows.slice(1),top:metrics.top}
    return {start,end:game.diagnostics(),firstMs:performance.timeOrigin+initial,records,transitions,resources,timings,endpoint,progress,off,peak,
      finished:progress>=endpoint&&(!ride||ride.over&&!ride.active),output:[canvas.width,canvas.height]}
  },config)
  if(closeTrace)await closeTrace()
  const {records,...result}=trial
  const sorted=(a,b)=>a-b
  const quant=(a,p)=>a[Math.floor((a.length-1)*p)]
  const round=v=>+v.toFixed(2)
  function summary(rows){
    const ms=rows.map(r=>r[0]).sort(sorted),cpu=rows.map(r=>r[1]).sort(sorted)
    const elapsed=ms.reduce((a,b)=>a+b,0)
    return {frames:ms.length,seconds:round(elapsed/1000),avgFps:round(1000*ms.length/elapsed),
      late:ms.filter(v=>v>evidence.budget).length,overTwo:ms.filter(v=>v>2*evidence.budget).length,
      over33:ms.filter(v=>v>1000/30).length,over50:ms.filter(v=>v>50).length,
      median:quant(ms,.5),p95:quant(ms,.95),p99:quant(ms,.99),worst:ms.at(-1),
      cpu50:quant(cpu,.5),cpu95:quant(cpu,.95),cpuMax:cpu.at(-1)}
  }
  assert.ok(records.length,'No driving frames')
  const stats=summary(records)
  // The interval ending at the action predates the change. Track the
  // triggering callback and the following half second of presentations.
  for(const event of result.transitions){
    const i=event.row
    event.cpu=records[i]?.[1]
    event.next=records[i+1]?.[0]
    let ms=0,worst=0
    for(let n=i+1;n<records.length&&ms<500;n++){
      ms+=records[n][0]
      worst=Math.max(worst,records[n][0])
    }
    event.worst500=worst
  }
  if(closeHeap){
    evidence.sampling=true
    await closeHeap(stats.frames)
  }
  if(session){
    evidence.sampling=true
    await endProfile(session,out,{frames:stats.frames,time:stats.seconds*1000},trial.start,errors)
  }
  const groups={}
  for(const row of records)(groups[Math.floor(row[2]/100)*100]??=[]).push(row)
  const intervals=Object.fromEntries(Object.entries(groups).map(([k,rows])=>[k,summary(rows)]))
  const spikes=[...records].sort((a,b)=>b[0]-a[0]).slice(0,20)
  Object.assign(evidence,{...result,stats,intervals,spikes,fields:[
    'ms','cpu','metres','kmh','draws','triangles','frame','rain','night','dusk','geometries','textures','programs','gpuMB','callbackDelay','beginInterval','betweenLoops','cut','camera','sceneScale','mirror','river','sunFar','paint'],records})
  console.log(result.end.backend,result.output,result.end.quality,round(result.progress),'of',round(result.endpoint),
    'm, peak',round(result.peak),'km/h, off',round(result.off),'m,',result.end.collisions,'hits')
  console.log(stats)
  console.log('Longest frames',spikes.slice(0,5).map(r=>r.slice(0,6)))
  if(env.QA_SHOTS)await page.screenshot({path:out+'/end.jpg',quality:94})
  assert.ok(records.every((r,i)=>i===0||records[i-1][6]+1===r[6]),'Missing game frames')
  assert.equal(errors.length,0)
  if(!new URLSearchParams(evidence.params).has('silent') && !config.events.includes('/mute'))
    assert.equal(result.end.audio,'running','Drive should include the live sound graph')
  if(config.guided){
    assert.ok(result.finished,'Tour failed to hand back at the château')
    assert.ok(result.end.speed<.5)
    assert.equal(result.end.collisions,result.start.collisions)
  }
  if(env.QA_STRICT==='1'){
    assert.ok(!eager&&!closeCard&&!sampling&&!closeHeap&&!config.measure&&!config.isolate&&!config.traceWindow&&!config.trace,'Use an unmodified driving run for a strict timing result')
    assert.equal(result.finished,true)
    assert.equal(result.end.collisions,result.start.collisions)
    assert.equal(stats.late,0)
  }
}finally{
  if(closeCard)evidence.card=await closeCard()
  writeFileSync(out+'/drive.json',JSON.stringify(evidence)+'\n')
  await browser.close()
  console.log(errors.length,'errors',warnings.length,'warnings')
  if(errors.length)console.log(errors.slice(0,4))
  if(warnings.length)console.log(warnings.slice(0,3))
}
