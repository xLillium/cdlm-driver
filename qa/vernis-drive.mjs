import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Use the same non-QA link and keyboard controls a player gets from Releases.
const {QA_URL:root='http://127.0.0.1:4188/',QA_PARAM:mode='',QA_OUT:out='qa/tmp/vernis-drive'}=process.env
const url=root+'?drive&rain&hood'+(mode?'&'+mode:'')
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[],warnings=[],events=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{
  if(m.type()==='error')errors.push(m.text())
  if(m.type()==='warning')warnings.push(m.text())
})
const record=async key=>{
  const d=await page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__())
  events.push({key,...d})
  console.log(key,d.backend,d.camera,d.screen,...[d.rain,d.paintWater,d.wetness].map(x=>x.toFixed(3)))
  return d
}
const wait=async fn=>page.waitForFunction(fn,null,{timeout:15000})
mkdirSync(out,{recursive:true})
try{
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__||window.loadError,null,{timeout:165000})
  const failure=await page.evaluate(()=>window.loadError)
  if(failure)throw Error(failure)
  const wet=await record('settled')
  if(mode.includes('webgl'))assert.equal(wet.backend,'WebGL2')
  assert.equal(wet.screen,'play')
  assert.equal(wet.camera,'Hood')
  assert.equal(wet.rain,1)
  assert.equal(wet.paintWater,1)
  assert.equal(wet.wetness,1)
  await page.screenshot({path:out+'/hood.jpg',quality:95})
  await page.keyboard.press('g')
  await wait(()=>window.__THREE_GAME_DIAGNOSTICS__().rain<.01)
  const clear=await record('after shower')
  assert.ok(clear.paintWater>.6&&clear.paintWater<1)
  await page.keyboard.press('o')
  await wait(()=>window.__THREE_GAME_DIAGNOSTICS__().screen==='photo')
  const still=await record('photo')
  await page.waitForFunction(n=>window.__THREE_GAME_DIAGNOSTICS__().frame>n+30,still.frame)
  const repeat=await record('photo held')
  assert.equal(still.paintWater,repeat.paintWater)
  assert.equal(still.rain,repeat.rain)
  await page.keyboard.press('o')
  await wait(()=>window.__THREE_GAME_DIAGNOSTICS__().screen==='play')
  await page.keyboard.press('g')
  await wait(()=>window.__THREE_GAME_DIAGNOSTICS__().rain>.95)
  const returning=await record('new shower')
  assert.ok(returning.paintWater>repeat.paintWater)
  await page.keyboard.down('ArrowUp')
  await wait(()=>window.__THREE_GAME_DIAGNOSTICS__().speed>32)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('c')
  await wait(()=>window.__THREE_GAME_DIAGNOSTICS__().camera==='Cockpit')
  const drive=await record('drive')
  assert.equal(drive.collisions,0)
  assert.equal(drive.audio,'running')
  assert.deepEqual(errors,[])
  assert.deepEqual(warnings,[])
}finally{
  writeFileSync(out+'/report.json',JSON.stringify({url,events,errors,warnings},null,2))
  await browser.close()
}
