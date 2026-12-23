import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

export function attachPageMonitors(page,errors,warnings){
  page.on('pageerror',err=>errors.push(err.stack))
  page.on('response',response=>{
    if(response.status()>=400)errors.push([response.status(),response.url()])
  })
  page.on('console',message=>{
    if(message.type()==='error')errors.push(message.text())
    else if(message.type()==='warning')warnings.push(message.text())
  })
}

// Use the same hardware backend and viewport for matched in-game captures.
// Timing tests separately measure presentation intervals without screenshots.
export async function inspect(name,check) {
  const env=process.env,out=env.QA_OUT||'qa/tmp/'+name
  mkdirSync(out,{recursive:true})
  const browser=await chromium.launch({channel:'chromium',headless:true,args:[
    '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  const width=+(env.QA_W||1920),height=+(env.QA_H||1080)
  const page=await browser.newPage({viewport:{width,height},hasTouch:env.QA_TOUCH==='1'})
  const errors=[],warnings=[],params=env.QA_PARAM||''
  attachPageMonitors(page,errors,warnings)
  const log={width,height,params,errors,warnings}
  try{
    await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&'+params,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
    const error=await page.evaluate(()=>window.loadError)
    if(error)throw Error(error)
    const start=await page.evaluate(()=>window.langeais.diagnostics())
    log.backend=start.backend
    log.depth=start.depth
    console.log(start.backend,start.depth,width+'x'+height,Math.round(start.loadMs)+' ms to start')
    if(new URLSearchParams(params).has('webgl'))assert.equal(start.backend,'WebGL2')
    const shot=async n=>page.evaluate(n=>window.langeais.setShot(n),n)
    await check({page,start,shot,log,out,width,height,browser})
    const fx=await page.evaluate(()=>window.langeais.stage.optics.fx)
    assert.ok(fx,'Post-processing fell back to the basic renderer')
    assert.deepEqual(errors,[])
  }finally{
    await browser.close()
    if(errors.length||warnings.length)console.log(errors.slice(0,3),warnings.slice(0,3))
    writeFileSync(out+'/report.json',JSON.stringify(log,null,2))
  }
}
