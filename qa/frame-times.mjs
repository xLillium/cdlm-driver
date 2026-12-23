// Observe actual animation-loop intervals. The game runs normally between camera placements.
// These are desktop browser frame times, including the display cadence, not bare GPU timings.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

// Sample actual presented frames via g.loop rather than raw rAF ticks.
// presentationLoop intentionally sheds excess high-refresh slots when the GPU
// queue is full and passes the next accepted tick its original rAF timestamp,
// so intervals between accepted g.loop calls match the game's FrameTimes.
export async function samplePresentedFrames({state,count,warm,variant='',timeoutMs,game,setPaused}={}){
  const g=game??window.langeais
  const {stage}=g
  const pause=setPaused??(p=>window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(p))
  if(!(count>0))throw Error('Expected positive frame count')
  const warmCount=Math.max(0,warm||0)
  const isolateFx=variant.includes('fx')
  const limitMs=timeoutMs??Math.max(isolateFx?120000:15000,(warmCount+count)*250)
  if(typeof g.setShot==='function'&&state!==undefined)await g.setShot(state)
  // Isolate costs in a fresh benchmark process with QA_ISOLATE.
  const savedFx=stage.optics.fx
  try{
    if(variant.includes('sky'))stage.optics.atmosphere.update=()=>{}
    if(variant.includes('sun'))stage.sun.shadow.autoUpdate=false
    if(isolateFx)stage.optics.fx=false
    if(variant.includes('water')&&stage.water)stage.water.update=()=>{}
    if(variant.includes('plants'))stage.woodland.update=()=>{}
    if(variant.includes('player'))g.model.root.visible=false
    // Inspect the actual game callback as well as presentation intervals.
    // A fast JS loop alone says nothing about GPU or compositor lateness.
    const frames=[],triangles=[],draws=[],ms=[],cpu=[]
    const loop=g.loop
    const baseline=g.frame
    let prev=null,seen=0
    await new Promise((resolvePromise,rejectPromise)=>{
      let settled=false
      const finish=err=>{
        if(settled)return
        settled=true
        clearTimeout(timer)
        g.loop=loop
        pause(true)
        if(err)rejectPromise(err)
        else resolvePromise()
      }
      const timer=setTimeout(()=>{
        finish(Error(`Frame loop stalled on ${state??'scene'}: captured ${ms.length}/${count} frames (seen ${seen}, warm ${warmCount})`))
      },limitMs)
      g.loop=function(t){
        const before=g.frame
        const start=performance.now()
        let out
        try{
          out=loop.call(g,t)
        }catch(err){
          finish(err)
          throw err
        }
        const submitted=performance.now()-start
        if(g.frame===before)return out
        seen++
        if(seen>warmCount&&prev!==null){
          const stats=stage.stats
          frames.push(g.frame)
          ms.push(t-prev)
          cpu.push(submitted)
          triangles.push(stats.tris)
          draws.push(stats.calls)
        }
        prev=t
        if(ms.length>=count)finish()
        return out
      }
      pause(false)
    })
    const quant=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)]
    const d=g.diagnostics()
    const round=v=>+v.toFixed(2)
    const totalMs=ms.reduce((a,b)=>a+b,0)
    const canvas=stage.renderer.domElement
    return {state,width:canvas.width,height:canvas.height,renderer:d.backend,quality:d.quality,fx:stage.optics.fx,street:d.street,
      frames:g.frame-baseline,warm:warmCount,count,advancing:new Set(frames).size,
      avgFps:totalMs>0?round(count*1000/totalMs):0,medianMs:round(quant(ms,.5)),
      p95Ms:round(quant(ms,.95)),p99Ms:round(quant(ms,.99)),worstMs:round(Math.max(...ms)),
      overBudget:ms.filter(v=>v>1000/60).length,overTwoFrames:ms.filter(v=>v>1000/30).length,
      cpuMs:round(quant(cpu,.5)),cpu95Ms:round(quant(cpu,.95)),cpuWorstMs:round(Math.max(...cpu)),
      loadingMs:round(d.loadMs),textures:d.textures,geometries:d.geometries,
      drawCalls:quant(draws,.5),triangles:quant(triangles,.5),vramMB:d.vramMB,
      includesMSAA:stage.renderer.samples,ms:ms.map(round)}
  }finally{
    if(isolateFx)stage.optics.fx=savedFx
  }
}

export async function collectFrameTimes(page,states,{
  width=1920,height=1080,params='',out='qa/tmp/frames',browserVersion='',
  isolate='',count=96,warm=32,shots=false,strict=false,errors=[],warnings=[],onWrite
}={}){
  fs.mkdirSync(out,{recursive:true})
  const evidence={width,height,params,budget:1000/60,adapter:{},states:[],errors,warnings,browser:browserVersion}
  try{
    evidence.adapter=await page.evaluate(async()=>{
      try{
        const gpu=await navigator.gpu?.requestAdapter()
        const gl=document.createElement('canvas').getContext('webgl2')
        const renderer=gl.getExtension('WEBGL_debug_renderer_info')
        return {webgpu:gpu?.info.description,webgl2:renderer&&gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL)}
      }catch{return {}}
    })
    console.log('GPU',evidence.adapter)
    for(const state of states){
      const row=await page.evaluate(samplePresentedFrames,{state,variant:isolate,count,warm})
      evidence.states.push(row)
      console.log(row.renderer,row.quality,state,row.avgFps,'fps',row.medianMs,row.p95Ms,row.worstMs,'ms',row.overBudget+'/'+row.count,'late',row.cpu95Ms,'ms CPU p95',row.drawCalls,'draws',row.triangles,'tris',row.vramMB,'MB')
      assert.equal(row.advancing,row.count)
      if(shots)await page.screenshot({path:out+'/'+state+'.jpg',quality:94})
    }
  }catch(err){
    evidence.error=err?.message||String(err)
    throw err
  }finally{
    fs.writeFileSync(out+'/frames.json',JSON.stringify(evidence,null,2)+'\n')
    onWrite?.()
  }
  if(strict)for(const row of evidence.states){
    assert.equal(row.overBudget,0,`${row.state} had ${row.overBudget} frame intervals beyond 16.67 ms`)
  }
  return evidence
}

async function main(){
  const {chromium}=await import('playwright')
  const env=process.env
  const width=+(env.QA_W||1920),height=+(env.QA_H||1080)
  const root=env.QA_URL||'http://127.0.0.1:5188/'
  const params=env.QA_PARAM||''
  const strict=env.QA_STRICT==='1'
  const out=env.QA_OUT||'qa/tmp/frames'
  fs.mkdirSync(out,{recursive:true})
  const states=process.argv.slice(2)
  if(!states.length) states.push('at0','at335gps','at618','at1466','at1498','motte','at400raincockpit','at1464nightrain')
  const browser=await chromium.launch({channel:'chromium',headless:true,args:[
   '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[],warnings=[]
  page.on('pageerror',e=>errors.push(e.stack?.slice(0,1000)))
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  page.on('console',m=>{
   if(m.type()==='error')errors.push(m.text().slice(0,1200))
   if(m.type()==='warning')warnings.push(m.text().slice(0,600))
  })
  let evidence,wrote=false,failure=null
  try {
   await page.goto(root+'?qa&'+params,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
   const err=await page.evaluate(()=>window.loadError)
   if(err)throw Error(err)
   evidence=await collectFrameTimes(page,states,{
     width,height,params,out,browserVersion:browser.version(),
     isolate:env.QA_ISOLATE||'',count:+(env.QA_FRAMES||96),warm:+(env.QA_WARM||32),
     shots:!!env.QA_SHOTS,strict:false,errors,warnings,
     onWrite:()=>{wrote=true}
   })
  } catch(err) {
   failure=err
   throw err
  } finally {
   if(!wrote){
     evidence={width,height,params,budget:1000/60,adapter:{},states:[],errors,warnings,browser:browser.version(),...(failure?{error:failure?.message||String(failure)}:{})}
     fs.writeFileSync(out+'/frames.json',JSON.stringify(evidence,null,2)+'\n')
   }
   console.log(errors.length,'errors',warnings.length,'warnings')
   if(errors.length)console.log(errors.slice(0,4))
   if(warnings.length)console.log(warnings.slice(0,3))
   await browser.close()
  }
  assert.equal(errors.length,0)
  if(strict)for(const row of evidence.states){
    assert.equal(row.overBudget,0,`${row.state} had ${row.overBudget} frame intervals beyond 16.67 ms`)
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await main()
}
