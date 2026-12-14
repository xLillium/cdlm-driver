// GPU timestamp queries run separately from the pacing gate. Resolving a
// query can itself delay the next frame. Durations exclude browser/compositor.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env,out=env.QA_OUT||'qa/tmp/gpu'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',e=>errors.push(e.stack))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&timings&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:165000})
  const err=await page.evaluate(()=>window.loadError)
  if(err)throw Error(err)
  const shots=process.argv.slice(2)
  for(const name of (shots.length?shots:['at335gps','at1466','thiers','at1464nightrain'])){
    const result=await page.evaluate(async({name,n})=>{
      const g=window.langeais,{stage}=g,{renderer:r}=stage,{backend:b}=r
      const hold=window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      await g.setShot(name)
      const stop=+(name.match(/photo.*-stop(\d+)/)?.[1]||0)
      if(stop){
        const shot=g.observation.still
        shot.stop=stop
        shot.mm=56
        shot.automatic=false
        shot.focus=7
        shot.distance=14
      }
      const queries=b.timestampQueryPool.render
      if(!b.trackTimestamp||!queries?.trackTimestamp)throw Error('GPU timestamp queries are unavailable on '+stage.backend)
      const inspector=r.inspector,start=inspector.beginRender
      const results=[],tags=new Map()
      inspector.beginRender=function(uid,scene,camera,rt){
        const label=camera===stage.camera?'street':camera===stage.sun.shadow.camera?'sun':
          camera===stage.water.image.eye?'reflection':camera===g.observation.mirrorCam?'rear':
          rt?.texture?.name||scene?.name||(!rt?'composite':'target '+rt.width+'x'+rt.height)
        tags.set(uid,label)
        return start.call(this,uid,scene,camera,rt)
      }
      try{
        await r.resolveTimestampsAsync('render')
        hold(false)
        for(let i=0;i<30;i++)await tick()
        for(let i=0;i<n;i+=12){
          hold(true)
          await r.resolveTimestampsAsync('render')
          tags.clear()
          hold(false)
          for(let j=0;j<12;j++)await tick()
          hold(true)
          await r.resolveTimestampsAsync('render')
          const frames={}
          for(const [key,duration] of queries.timestamps){
            const label=tags.get(key)
            if(!label||duration<0||!Number.isFinite(duration))continue
            const frame=key.slice(key.lastIndexOf(':')+1)
            const item=frames[frame]??={total:0}
            item[label]=(item[label]||0)+duration
            item.total+=duration
          }
          results.push(...Object.values(frames))
        }
      }finally{inspector.beginRender=start;hold(true)}
      return {device:stage.backend,results}
    },{name,n:+(env.QA_FRAMES||60)})
    writeFileSync(out+'/'+name+'.json',JSON.stringify(result,null,2))
    const groups={}
    for(const frame of result.results)for(const [k,v] of Object.entries(frame))(groups[k]??=[]).push(v)
    const times=Object.entries(groups).map(([k,a])=>{
      a.sort((x,y)=>x-y)
      return [k,+a[Math.floor(a.length*.5)].toFixed(3),+a[Math.floor(a.length*.95)].toFixed(3),a.length]
    }).sort((a,b)=>b[1]-a[1])
    console.log(result.device,name,'median/p95 ms',times.filter(([,a,b])=>a+b>.015).slice(0,14))
    assert.ok(groups.total?.length)
  }
}finally{
  await browser.close()
  if(errors.length)console.log(errors.slice(0,4))
}
assert.equal(errors.length,0)
