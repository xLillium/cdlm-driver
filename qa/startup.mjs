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
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding'
]})
const log={browser:browser.version(),arg,width,height,sampled:env.QA_PROFILE==='1',captured:env.QA_CAPTURE==='1',runs:[],errors:[],warnings:[]}
const context=await browser.newContext({viewport:{width,height}})
if(env.QA_NO_WORKER==='1')await context.addInitScript(()=>{window.Worker=undefined})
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
    const workers=[]
    page.on('worker',w=>workers.push(new URL(w.url()).pathname))
    page.on('pageerror',err=>log.errors.push(err.stack))
    page.on('console',m=>{
      if(m.type()==='error')log.errors.push(m.text())
      if(m.type()==='warning')log.warnings.push(m.text())
    })
    const session=log.sampled&&i===0?await beginProfile(page):null
    await page.goto(base+'?qa&'+arg,{waitUntil:'domcontentloaded',timeout:120000})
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
    if(env.QA_CONTACT==='1'){
      const check=await page.evaluate(()=>{
        const net=window.langeais.net,index=net.contact
        // Rebuild on the main thread after the timed portion and compare
        // every cell boundary and triangle, including stacked bridges.
        const other=new index.constructor(index.tiles,net.extent)
        for(const k of ['pool','cells']){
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
    const framesOver=intervals.filter(ms=>ms>1000/60).length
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
  await browser.close()
}
