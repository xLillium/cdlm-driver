import {chromium} from 'playwright'
import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Diagnostic only. Advance the same drive on identical simulation ticks,
// alternating which version goes first in each half-second of the route.
// Keeping two levels resident affects memory and scheduling. Report only
// the game callback duration here, never a presentation rate.
const env=process.env,params=env.QA_PARAM||''
const out=env.QA_OUT||'qa/tmp/paired-drive'
const urls=[env.QA_BEFORE||'http://127.0.0.1:4288/',env.QA_URL||'http://127.0.0.1:4188/']
const code=await build({entryPoints:['qa/pilot.mjs'],bundle:true,format:'iife',globalName:'roadTest',write:false})
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const from=1066,to=1249,ticks=60
const log={browser:browser.version(),from,to,params,ticks,builds:[],blocks:[],errors:[],warnings:[]}
const median=(list,p=.5)=>list.slice().sort((a,b)=>a-b)[Math.floor((list.length-1)*p)]
mkdirSync(out,{recursive:true})
try{
  const pages=[]
  for(const [side,url] of urls.entries()){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    page.on('pageerror',e=>log.errors.push(e.message))
    page.on('response',r=>{if(r.status()>=400)log.errors.push(r.status()+' '+new URL(r.url()).pathname)})
    page.on('console',m=>{
      if(m.type()==='error')log.errors.push(m.text())
      if(m.type()==='warning')log.warnings.push(m.text())
    })
    await page.goto(url+'?qa&'+params,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
    await page.evaluate(()=>{
      if(window.loadError)throw Error(window.loadError)
      window.langeais.hold=true
    })
    await page.keyboard.press('Enter')
    await page.addScriptTag({content:code.outputFiles[0].text})
    const meta=await page.evaluate(async({from,to})=>{
      const g=window.langeais,{stage,controls,car}=g
      const loop=g.loop,poll=controls.poll
      g.loop=()=>{}
      g.settings.traffic=true
      stage.time=0;stage.frame=0
      stage.optics.atmosphere.progress=-1;stage.coach.last=-Infinity
      await g.setShot('at'+from+'cockpitnightrain')
      const pilot=roadTest.pilot(g.tour,car,.85,from)
      let cmd,step=0
      controls.poll=function(){
        cmd=pilot(stage.wetness,g.traffic.near)
        return Object.assign(poll.call(controls),cmd)
      }
      g.last=0;g.hold=false
      const round=n=>+n.toFixed(5)
      window.advanceBlock=async count=>{
        const rows=[]
        while(count-->0){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          const t=++step*1000/120
          // Ignore tab visibility events and keep exactly one 120 Hz
          // physics step even at the rounding boundary of a tick.
          g.acc=0;g.last=t-(1000/120+1e-8)
          const start=performance.now()
          loop.call(g,t)
          const cpu=performance.now()-start
          const r=stage.renderer.info.render
          rows.push([step,round(cpu),round(cmd.s),round(car.speed),r.drawCalls,r.triangles])
          if(cmd.s>=to)break
        }
        return {rows,collisions:g.diagnostics().collisions}
      }
      const d=g.diagnostics()
      return {backend:d.backend,quality:d.quality,car:d.car,street:d.street,audio:d.audio,
        resolution:[stage.canvas.width,stage.canvas.height],camera:d.camera}
    },{from,to})
    console.log(side===0?'Before':'After',meta)
    assert.equal(meta.backend,params.includes('webgl')?'WebGL2':'WebGPU')
    assert.equal(meta.audio,'running')
    assert.equal(meta.car,'rive')
    assert.equal(meta.quality,'high')
    assert.equal(meta.camera,'Cockpit')
    assert.deepEqual(meta.resolution,[1920,1080])
    if(side)assert.deepEqual(meta,log.builds[0].meta)
    log.builds.push({meta,rows:[]})
  }
  log.fields=['step','cpuMs','metres','speedMps','draws','triangles']
  for(let i=0;i<60;i++){
    const order=(i+(env.QA_REVERSE==='1'?1:0))%2?[1,0]:[0,1]
    const pair=[]
    for(const side of order){
      const {rows,collisions}=await pages[side].evaluate(n=>window.advanceBlock(n),ticks)
      assert.equal(collisions,0)
      log.builds[side].rows.push(...rows)
      pair[side]=rows
    }
    const [a,b]=pair
    assert.deepEqual(a.map(r=>[r[0],r[2],r[3]]),b.map(r=>[r[0],r[2],r[3]]))
    const times=pair.map(rows=>rows.map(r=>r[1]))
    const block={first:order[0],count:a.length,from:a[0][2],to:a.at(-1)[2],
      median:times.map(t=>median(t)),p95:times.map(t=>median(t,.95)),
      differentDraws:a.filter((r,i)=>r[4]!==b[i][4]||r[5]!==b[i][5]).length}
    log.blocks.push(block)
    if(block.to>=to)break
  }
  assert.ok(log.blocks.at(-1).to>=to)
  for(const build of log.builds){
    const t=build.rows.map(r=>r[1])
    build.cpu50=median(t)
    build.cpu95=median(t,.95)
    build.mean=t.reduce((s,n)=>s+n,0)/t.length
    console.log(t.length,'steps, CPU median / P95 / mean',build.cpu50,build.cpu95,build.mean.toFixed(3),'ms')
  }
  log.differentDraws=log.blocks.reduce((s,b)=>s+b.differentDraws,0)
  log.medianWins=log.blocks.filter(b=>b.median[0]>b.median[1]).length
  console.log('Draw differences',log.differentDraws,'lower median',log.medianWins,'of',log.blocks.length)
  assert.deepEqual(log.errors,[])
  assert.deepEqual(log.warnings,[])
}finally{
  writeFileSync(out+'/report.json',JSON.stringify(log)+'\n')
  await browser.close()
}
