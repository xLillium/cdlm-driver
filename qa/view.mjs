import {chromium} from 'playwright'
import fs from 'node:fs'
const root=process.env.QA_URL||'http://127.0.0.1:5188/'
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:+process.env.QA_W||1440,height:+process.env.QA_H||810}})
const dir=process.env.QA_OUT||'qa/tmp'
fs.mkdirSync(dir,{recursive:true})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.stack?.slice(0,900))})
page.on('console',m=>{if(m.type()!=='debug')console.log(m.type(),m.text().slice(0,800))})
page.on('response',r=>{if(r.status()>=400)console.log('http',r.status(),r.url())})
try{
  const args=process.argv.slice(2)
  await page.goto(root+'qa/scene.html?'+(process.env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.sceneQA||window.fail,null,{timeout:60000})
  const fail=await page.evaluate(()=>window.fail)
  if(fail)throw Error(fail)
  for(const name of args.length?args:['0','250','312:beauty','409:high','600']){
    const [s,mode]=name.split(':')
    const m=await page.evaluate(([s,mode])=>window.sceneQA.position(s,mode),[s,mode])
    await page.waitForFunction(frame=>window.metrics.frame>=frame+5,m.frame,{timeout:30000})
    const dest=dir+'/'+name.replace(':','-')+'.jpg'
    await page.screenshot({path:dest,quality:94})
    console.log(dest,JSON.stringify(await page.evaluate(()=>window.metrics)))
  }
  if(process.env.DRIVE){
    await page.evaluate(()=>window.sceneQA.drive())
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(3000)
    console.log('motion',await page.evaluate(()=>window.metrics))
  }
}finally{await browser.close()}
if(errors.length)process.exitCode=1
