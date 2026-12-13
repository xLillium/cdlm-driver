import {chromium} from 'playwright'
import fs from 'node:fs'
const root=process.env.QA_URL||'http://127.0.0.1:5188/'
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:+process.env.QA_W||1440,height:+process.env.QA_H||810},hasTouch:!!process.env.QA_TOUCH})
const dir=process.env.QA_OUT||'qa/tmp/play'
fs.mkdirSync(dir,{recursive:true})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.stack?.slice(0,1300))})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()!=='debug'&&errors.length<6)console.log(m.type(),m.text().slice(0,980))})
page.on('response',r=>{if(r.status()>=400)console.log('http',r.status(),r.url())})
const info=async()=>await page.evaluate(()=>window.langeais?.diagnostics())
const shot=async(name)=>{
  await page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
  const d=await info()
  console.log(name,d?.screen,d?.backend,d?.camera,d?.street,'speed',d?.speed.toFixed(1),d?.frame,'fps',Math.round(d?.fps),'draws',d?.calls,'tris',d?.tris,'MB',d?.vramMB)
}
try{
  const args=process.argv.slice(2)
  await page.goto(root+'?qa&'+(process.env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:85000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  const wait=async t=>page.waitForTimeout(t)
  const key=async k=>{await page.keyboard.press(k);await wait(330)}
  const press=async (k,t)=>{await page.keyboard.down(k);await wait(t);await page.keyboard.up(k)}
  if(args.length)for(const name of args){
    await page.evaluate(async s=>window.__THREE_GAME_TEST_HOOKS__.setState(s),name)
    await shot(name)
  }else{
    await wait(1000)
    await shot('welcome')
    await key('Enter')
    await shot('drive')
    await press('w',2600)
    await shot('accelerate')
    await key('c');await key('c');await wait(700)
    await shot('mirror')
    await key('g');await wait(1300)
    await shot('rain')
    await key('g')
    await key('m');await shot('atlas')
    await page.locator('#query').fill('champ')
    await wait(350);await shot('champ')
    await page.locator('[data-do=travel]').click()
    await wait(500);await shot('height')
    await key('c');await key('f')
    await press('w',1300);await shot('walking')
    await key('r');await key('Escape')
    await shot('pause')
    await key('k');await shot('controls')
    await key('Escape');await key('Escape')
    await key('j');await shot('photo')
    console.log(JSON.stringify(await info()))
  }
}finally{await browser.close()}
if(errors.length)process.exitCode=1
