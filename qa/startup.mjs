// A fresh Chromium process, then a second visit in the same context.
// Time from navigation until the title accepts input. Keep GPU work,
// control latency, main-thread stalls and network transfer separate.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {beginProfile,endProfile} from './profile.mjs'
import assert from 'node:assert/strict'

const env=process.env,out=env.QA_OUT||'qa/tmp/startup',arg=env.QA_PARAM||''
const base=env.QA_URL||'http://127.0.0.1:5188/'
const visits=Number(env.QA_VISITS||2),frames=Number(env.QA_FRAMES||120)
const width=Number(env.QA_W||1920),height=Number(env.QA_H||1080)
mkdirSync(out,{recursive:true})
const launch={channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding'
]}
// A disposable on-disk profile can retain the complete town between
// visits. The default private context may evict large transfers early.
const disk=env.QA_DISK==='1'
const browser=disk?null:await chromium.launch(launch)
const context=disk?await chromium.launchPersistentContext('',{...launch,viewport:{width,height}}):
  await browser.newContext({viewport:{width,height}})
const log={browser:context.browser().version(),disk,arg,width,height,budgetMs:1000/120,sampled:env.QA_PROFILE==='1',captured:env.QA_CAPTURE==='1',runs:[],errors:[],warnings:[]}
if(env.QA_MBIT){
  log.mbit=Number(env.QA_MBIT)
  assert.ok(Number.isFinite(log.mbit)&&log.mbit>0)
}
if(env.QA_NO_WORKER==='1')await context.addInitScript(()=>{window.Worker=undefined})
if(env.QA_FITTINGS)await context.addInitScript(()=>{
  // Observe writes in the test context only. A second cold calculation
  // could produce identical scenery while hiding a broken cache.
  const put=IDBObjectStore.prototype.put
  window.fittingWrites=[]
  IDBObjectStore.prototype.put=function(value,key){
    if(this.transaction.db.name==='langeais-survey')window.fittingWrites.push(key)
    return put.apply(this,arguments)
  }
})
await context.addInitScript(()=>{
  performance.setResourceTimingBufferSize(2000)
  const data=window.startupSample={tasks:[],states:[],draws:[],marks:[]}
  const round=x=>Math.round(x*10)/10
  new PerformanceObserver(list=>{
    for(const t of list.getEntries())data.tasks.push([round(t.startTime),round(t.duration)])
  }).observe({type:'longtask',buffered:true})
  const note=()=>{
    const label=document.getElementById('loadingText')
    const bar=document.getElementById('loadingFill')
    const point=[round(performance.now()),bar?.style.width,label?.textContent]
    const last=data.states.at(-1)
    if(label&&(last?.[1]!==point[1]||last?.[2]!==point[2]))data.states.push(point)
  }
  const obs=new MutationObserver(note)
  obs.observe(document,{subtree:true,childList:true})
  function refresh(t){
    if(window.langeais||window.loadError){obs.disconnect();return}
    const e=document.getElementById('loader')
    if(e&&e.getClientRects().length)data.draws.push(round(t))
    requestAnimationFrame(refresh)
  }
  requestAnimationFrame(refresh)
})
try{
  for(let i=0;i<visits;i++){
    const page=await context.newPage()
    if(log.mbit){
      const network=await context.newCDPSession(page)
      await network.send('Network.enable')
      await network.send('Network.emulateNetworkConditions',{
        offline:false,latency:0,downloadThroughput:log.mbit*1e6/8,uploadThroughput:-1
      })
    }
    const workers=[]
    page.on('worker',w=>{
      w.evaluate(()=>self.name).then(name=>workers.push(name||new URL(w.url()).pathname),()=>{})
    })
    page.on('pageerror',err=>log.errors.push(err.stack))
    page.on('console',m=>{
      if(m.type()==='error')log.errors.push(m.text())
      if(m.type()==='warning')log.warnings.push(m.text())
    })
    const session=log.sampled&&i===0?await beginProfile(page):null
    // Generate the reference town on visit one. On visit two, either
    // require the distributed bake or isolate the IndexedDB fallback.
    const survey=env.QA_FITTINGS?(i&&env.QA_FITTINGS!=='cache'?'&surveyOnly':'&surveyBake'):''
    await page.goto(base+'?qa&'+arg+survey,{waitUntil:'domcontentloaded',timeout:120000})
    if(log.captured){
      await page.waitForFunction(()=>parseInt(document.getElementById('loadingFill').style.width)>=45)
      await page.screenshot({path:out+'/arrival.jpg',type:'jpeg',quality:94})
      assert.equal(await page.locator('#loader').isVisible(),true)
    }
    await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:210000})
    const error=await page.evaluate(()=>window.loadError)
    if(error)throw Error(error)
    const start=await page.evaluate(n=>{
      const g=window.langeais,values=[],data=window.startupSample
      const loop=g.loop.bind(g)
      let input=Infinity
      data.ready=performance.now()
      data.engine=g.loadMs
      data.stats=g.diagnostics()
      window.entered=new Promise(resolve=>{
        addEventListener('keydown',e=>{input=e.timeStamp},{capture:true,once:true})
        g.loop=t=>{
          const begin=performance.now()
          loop(t)
          if(begin<input)return
          values.push([t-input,begin-input,performance.now()-begin])
          if(values.length===n){g.loop=loop;resolve(values)}
        }
      })
      data.resources=performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,
        Math.round(e.startTime),Math.round(e.responseEnd),e.transferSize,e.decodedBodySize])
      data.marks=performance.getEntriesByType('mark').map(e=>[e.name,+e.startTime.toFixed(2)])
      data.paint=performance.getEntriesByName('first-contentful-paint')[0]?.startTime
      return data
    },frames)
    if(session)await endProfile(session,out,{frames:1})
    await page.keyboard.press('Enter')
    const values=await page.evaluate(()=>window.entered)
    const state=await page.evaluate(()=>window.langeais.diagnostics())
    if(env.QA_FITTINGS){
      const {writes,signature}=await page.evaluate(async()=>{
        const {stage}=window.langeais,rows=[]
        window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
        const houses=[],plazas=[]
        stage.scene.traverse(o=>{
          if(o.isInstancedMesh&&o.name.startsWith('Touraine / '))houses.push(o)
          if(o.isMesh&&o.name.startsWith('Langeais / '))plazas.push(o)
        })
        for(const [x,z] of [[100,-40],[354,62],[-528,-365],[165,-719],[546,-124]]){
          stage.residential.update({x,z})
          for(const mesh of houses)rows.push(Array.from(mesh.instanceMatrix.array.subarray(0,mesh.count*16)))
        }
        for(const mesh of plazas)rows.push(Array.from(mesh.geometry.attributes.position.array))
        for(const cells of stage.plants.cells.values())for(const item of cells)
          rows.push([item.group,...item.matrix.elements,...(item.color?.toArray()??[])])
        const panels=new Set()
        for(const mesh of stage.architecture){
          const {sitePanel,siteFinish}=mesh.geometry.attributes
          if(!sitePanel||panels.has(sitePanel))continue
          panels.add(sitePanel)
          for(const attribute of [sitePanel,siteFinish]){
            const hash=await crypto.subtle.digest('SHA-256',attribute.array)
            rows.push(Array.from(new Uint8Array(hash)))
          }
        }
        const bytes=new TextEncoder().encode(JSON.stringify(rows))
        const digest=await crypto.subtle.digest('SHA-256',bytes)
        return {writes:window.fittingWrites,signature:{houses:houses.length,plazas:plazas.length,
          stats:stage.residential.stats,panels:panels.size,apertures:stage.apertures,hash:Array.from(new Uint8Array(digest))}}
      })
      assert.deepEqual(writes.sort(),i?[]:['houses','panels','plazas'])
      assert.ok(signature.houses&&signature.plazas&&signature.panels)
      if(i)assert.deepEqual(signature,log.runs[0].fittings)
      start.fittings=signature
    }
    if(env.QA_CONTACT==='1'){
      const check=await page.evaluate(()=>{
        const net=window.langeais.net,index=net.contact
        // Rebuild on the main thread after the timed portion and compare
        // every cell boundary and triangle, including stacked bridges.
        const other=new index.constructor(index.tiles,net.extent)
        for(const k of ['pool','cells','masks']){
          const a=index[k],b=other[k]
          if(a.length!==b.length)throw Error('Different '+k+' lengths')
          for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error(k+' mismatch at '+i)
        }
        return {cells:index.cells.length-1,entries:index.pool.length}
      })
      console.log('Checked contact lookup',check,workers)
      start.contact=check
      assert.equal(workers.some(w=>w.includes('contact-worker')),env.QA_NO_WORKER!=='1')
    }
    const first=values[0][1]+values[0][2]
    const intervals=values.slice(1).map((a,i)=>a[0]-values[i][0])
    const framesOver=intervals.filter(ms=>ms>log.budgetMs).length
    const elapsed=start.draws.slice(1).map((ms,i)=>ms-start.draws[i])
    const row={...start,workers,input:values,first,framesOver,worst:Math.max(...intervals),state}
    log.runs.push(row)
    const mb=start.resources.reduce((s,r)=>s+r[3],0)/1e6
    console.log(i,state.backend,'ready',Math.round(start.ready),'ms, fetched',mb.toFixed(1),'MB, longest loading gap',
      Math.round(Math.max(0,...elapsed)),'ms, first submit',first.toFixed(1),'ms, late',framesOver,'of',intervals.length)
    console.log(start.states.filter(q=>q[2]!==start.states[start.states.indexOf(q)-1]?.[2]).map(q=>Math.round(q[0])+' '+q[2]).join(' / '))
    assert.equal(state.screen,'play')
    assert.equal(state.car,'rive')
    assert.equal(state.audio,'running')
    assert.equal(start.stats.screen,'title')
    assert.equal(state.backend,new URLSearchParams(arg).has('webgl')?'WebGL2':'WebGPU')
    assert.deepEqual(log.errors,[])
    await page.close()
  }
}finally{
  writeFileSync(out+'/startup.json',JSON.stringify(log))
  if(log.errors.length||log.warnings.length)console.log(log.errors.slice(0,4),log.warnings.slice(0,4))
  if(disk)await context.close()
  else await browser.close()
}
