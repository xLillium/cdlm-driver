// Observe actual animation-loop intervals. The game runs normally between camera placements.
// These are desktop browser frame times, including the display cadence, not bare GPU timings.
import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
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
const evidence={width,height,params,budget:1000/60,states:[],errors:[],warnings:[],browser:browser.version()}
page.on('pageerror',e=>evidence.errors.push(e.stack?.slice(0,1000)))
page.on('response',r=>{if(r.status()>=400)evidence.errors.push([r.status(),r.url()])})
page.on('console',m=>{
 if(m.type()==='error')evidence.errors.push(m.text().slice(0,1200))
 if(m.type()==='warning')evidence.warnings.push(m.text().slice(0,600))
})
try {
 await page.goto(root+'?qa&'+params,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
 const err=await page.evaluate(()=>window.loadError)
 if(err)throw Error(err)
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
   const row=await page.evaluate(async({state,count,warm,variant})=>{
     const g=window.langeais
     const {stage}=g
     const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
     await g.setShot(state)
     // Isolate costs in a fresh benchmark process with QA_ISOLATE.
     if(variant.includes('sky'))stage.optics.atmosphere.update=()=>{}
     if(variant.includes('sun'))stage.sun.shadow.autoUpdate=false
     if(variant.includes('fx'))stage.optics.fx=false
     if(variant.includes('water')&&stage.water)stage.water.update=()=>{}
     if(variant.includes('plants'))stage.woodland.update=()=>{}
     if(variant.includes('player'))g.model.root.visible=false
     // Inspect the actual game callback as well as presentation intervals.
     // A fast JS loop alone says nothing about GPU or compositor lateness.
     const frames=[],triangles=[],draws=[],ms=[],cpu=[]
     const loop=g.loop
     let submitted=0
     g.loop=function(t){
       const start=performance.now()
       try{return loop.call(g,t)}finally{submitted=performance.now()-start}
     }
     let t
     const baseline=g.frame
     window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false)
     for(let i=0;i<warm+count;i++){
       const now=await tick()
       if(i>=warm){
         const stats=stage.stats
         frames.push(g.frame)
         ms.push(now-t);cpu.push(submitted)
         triangles.push(stats.tris)
         draws.push(stats.calls)
       }
       t=now
     }
     window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
     g.loop=loop
     const quant=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)]
     const d=g.diagnostics()
     const round=v=>+v.toFixed(2)
     const canvas=stage.renderer.domElement
     return {state,width:canvas.width,height:canvas.height,renderer:d.backend,quality:d.quality,fx:stage.optics.fx,street:d.street,
       frames:g.frame-baseline,warm,count,advancing:new Set(frames).size,
       avgFps:round(count*1000/ms.reduce((a,b)=>a+b)),medianMs:round(quant(ms,.5)),
       p95Ms:round(quant(ms,.95)),p99Ms:round(quant(ms,.99)),worstMs:round(Math.max(...ms)),
       overBudget:ms.filter(v=>v>1000/60).length,overTwoFrames:ms.filter(v=>v>1000/30).length,
       cpuMs:round(quant(cpu,.5)),cpu95Ms:round(quant(cpu,.95)),cpuWorstMs:round(Math.max(...cpu)),
       loadingMs:round(d.loadMs),textures:d.textures,geometries:d.geometries,
       drawCalls:quant(draws,.5),triangles:quant(triangles,.5),vramMB:d.vramMB,
       includesMSAA:stage.renderer.samples,ms:ms.map(round)}
   },{state,variant:env.QA_ISOLATE||"",count:+(env.QA_FRAMES||96),warm:+(env.QA_WARM||32)})
   evidence.states.push(row)
   console.log(row.renderer,row.quality,state,row.avgFps,'fps',row.medianMs,row.p95Ms,row.worstMs,'ms',row.overBudget+'/'+row.count,'late',row.cpu95Ms,'ms CPU p95',row.drawCalls,'draws',row.triangles,'tris',row.vramMB,'MB')
   assert.equal(row.advancing,row.count)
   if(env.QA_SHOTS)await page.screenshot({path:out+'/'+state+'.jpg',quality:94})
 }
} finally {
 fs.writeFileSync(out+'/frames.json',JSON.stringify(evidence,null,2)+'\n')
 console.log(evidence.errors.length,'errors',evidence.warnings.length,'warnings')
 if(evidence.errors.length)console.log(evidence.errors.slice(0,4))
 if(evidence.warnings.length)console.log(evidence.warnings.slice(0,3))
 await browser.close()
}
assert.equal(evidence.errors.length,0)
if(strict)for(const row of evidence.states){
  assert.equal(row.overBudget,0,`${row.state} had ${row.overBudget} frame intervals beyond 16.67 ms`)
}
