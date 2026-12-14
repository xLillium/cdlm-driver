import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Use the same public link as the release, without a test scene or tools.
// The first oncoming car passes a stationary RIVE after about six seconds.
const env=process.env,out=env.QA_OUT||'qa/tmp/night-drive'
mkdirSync(out,{recursive:true})
const place=env.QA_PLACE||'bridge'
assert.ok(['bridge','falloux'].includes(place))
const bridge=place==='bridge'
const link=bridge?'?place=bridge&night&rain&hood':'?place=falloux&night&rain&cockpit'
const url=(env.QA_URL||'http://127.0.0.1:4188/')+link+(env.QA_PARAM?'&'+env.QA_PARAM:'')
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[],warnings=[],events=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('response',p=>{if(p.status()>=400)errors.push([new URL(p.url()).pathname,p.status()])})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())})
const info=()=>page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__())
const read=async name=>{
  const d=await info()
  events.push({name,...d})
  console.log(name,d.backend,d.camera,d.street,Math.round(d.speed),d.utc,d.traffic,d.collisions,d.time.toFixed(2))
  assert.equal(d.collisions,0)
  const requested=new URL(url).searchParams.get('quality')
  if(requested==='native'||requested==='high'){
    assert.equal(d.graphics,requested)
    assert.equal(d.quality,'high')
    assert.deepEqual([d.sceneWidth,d.sceneHeight],[1920*d.scale,1080*d.scale])
    if(requested==='native'){
      assert.equal(d.scale,1)
      assert.equal(d.scaleChanges,0)
    }else assert.ok([1,.875,.75].includes(d.scale))
  }
  return d
}
try{
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.loadError||window.__THREE_GAME_DIAGNOSTICS__?.().time>.15,null,{timeout:240000})
  const start=await read('start')
  assert.equal(start.backend,new URL(url).searchParams.has('webgl')?'WebGL2':'WebGPU')
  assert.equal(start.car,'rive')
  assert.equal(start.camera,bridge?'Hood':'Cockpit')
  assert.equal(start.utc,21.5)
  assert.ok(start.rain===1&&start.wetness===1&&start.traffic>0)
  assert.match(start.street,bridge?/Pont suspendu/:/^Rue Falloux$/)
  await page.keyboard.press('h')
  for(const time of [2.4,4.35,5.25,5.72,6.6]){
    await page.waitForFunction(t=>window.__THREE_GAME_DIAGNOSTICS__().time>=t,time,{timeout:18000})
    const d=await read(place+'-'+time)
    assert.ok(d.speed<1&&d.time<time+.42)
    await page.screenshot({path:out+'/'+place+'-'+time+'.jpg',quality:96})
  }
  await page.keyboard.press('o')
  await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__().screen==='photo')
  const still=await read('photograph')
  await page.waitForTimeout(330)
  const frozen=await info()
  assert.equal(frozen.time,still.time)
  if(frozen.scale!==undefined)assert.equal(frozen.scale,1)
  await page.keyboard.press('o')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__().speed>30,null,{timeout:17000})
  await page.keyboard.up('ArrowUp')
  const drive=await read('drive')
  assert.equal(drive.screen,'play')
  assert.equal(drive.camera,start.camera)
  if(!bridge)assert.equal(drive.street,'Rue Falloux')
  assert.equal(drive.audio,'running')
  assert.deepEqual(errors,[])
  assert.deepEqual(warnings,[])
}finally{
  await browser.close()
  writeFileSync(out+'/report.json',JSON.stringify({url,errors,warnings,events},null,2))
}
