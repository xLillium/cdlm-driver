import {beginProfile,endProfile} from './profile.mjs'
// Chromium sampling profiler for a repeatable, actively rendered game view.
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env, state=process.argv[2]||'at1466'
const dir=env.QA_OUT||'qa/tmp/profile'
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',err=>errors.push(err.stack))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
mkdirSync(dir,{recursive:true})
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:145000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  const detail=await page.evaluate(async state=>{
    const g=window.langeais
    await g.setShot(state)
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false)
    for(let i=0;i<120;i++)await new Promise(r=>requestAnimationFrame(r))
    const {stage}=g
    let visible=0,total=0
    stage.scene.traverseVisible(()=>++visible)
    stage.scene.traverse(()=>++total)
    return {visible,total,textures:stage.stats.textures,heap:performance.memory?.usedJSHeapSize,...g.diagnostics()}
  },state)
  const session=await beginProfile(page)
  const result=await page.evaluate(async n=>{
    const g=window.langeais
    const frames=g.frame,start=performance.now()
    for(let i=0;i<n;i++)await new Promise(r=>requestAnimationFrame(r))
    const done=performance.now()
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
    return {frames:g.frame-frames,time:done-start}
  },+(env.QA_FRAMES||240))
  const compact=await endProfile(session,dir,result,detail,errors)
  console.log(detail.backend,result.frames,Math.round(result.time),'ms',detail.total,'objects',detail.visible,'visible',Math.round(detail.heap/1048576),'MB heap')
  for(const k of ['self','total'])console.log(k,compact.sort((a,b)=>b[k]-a[k]).slice(0,19).map(r=>r.key+' '+r[k]).join('\n'))
}finally{await browser.close()}
assert.deepEqual(errors,[])
