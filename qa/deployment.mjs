import {chromium} from 'playwright'
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const env=process.env,url=env.QA_URL||'http://127.0.0.1:4188/',out=env.QA_OUT||'qa/tmp/deployment'
const root=env.QA_ROOT||'dist'
const edition=env.QA_TAG||'v'+JSON.parse(readFileSync('package.json','utf8')).version
const keys=env.QA_STILLS?.split(' ').filter(Boolean)??[]
const hash=b=>createHash('sha256').update(b).digest('hex')
const files=readdirSync(join(root,'assets')).filter(n=>/^(index-|processor-).*\.(js|css)$/.test(n)).map(n=>'assets/'+n)
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
// Simulate a browser without the API. This exercises Three's automatic
// fallback on the ordinary URL rather than forcing a backend in the game.
const compatibility=env.QA_FALLBACK==='1'
if(compatibility){
 assert.ok(!new URLSearchParams(env.QA_PARAM).has('webgl'))
 await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
}
const errors=[],warnings=[],bad=[],seen=[],events=[],workers=[]
page.on('worker',worker=>{
  worker.evaluate(()=>self.name).then(name=>workers.push(name||worker.url()),()=>{})
})
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text()); if(m.type()==='warning')warnings.push(m.text())})
page.on('response',p=>{
 if(p.status()>=400)bad.push([new URL(p.url()).pathname,p.status()])
 if(p.url().startsWith(url))seen.push(new URL(p.url()).pathname.slice(1))
})
mkdirSync(out,{recursive:true})
try{
 const main=await page.goto(url+'?tour&evening'+(env.QA_PARAM?'&'+env.QA_PARAM:''),{waitUntil:'domcontentloaded',timeout:120000})
 assert.equal(main.status(),200)
 const doc=await main.text()
 for(const f of files.filter(f=>f.startsWith('assets/index-')))assert.ok(doc.includes(f),'Missing '+f)
 const elapsed=Date.now()
 const snapshot=async(label)=>{
  const d=await page.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.getDiagnostics())
  console.log(label,d.backend,d.screen,d.car,d.camera,d.evening,d.audio,Math.round(d.speed),d.collisions)
  events.push({label,...d})
  return d
 }
 const wait=(fn,t=13000)=>page.waitForFunction(fn,null,{timeout:t})
 await wait(()=>window.__THREE_GAME_TEST_HOOKS__?.getDiagnostics()?.speed>14||window.loadError,270000)
 const start=await snapshot('intro')
 assert.equal(start.backend,compatibility||new URLSearchParams(env.QA_PARAM).has('webgl')?'WebGL2':'WebGPU')
 if(compatibility)assert.equal(await page.evaluate(()=>typeof navigator.gpu),'undefined')
 assert.equal(start.camera,'Tour')
 assert.equal(start.evening,'running')
 assert.equal(start.car,'rive')
 assert.ok(!start.collisions)
 console.log('Playing',Date.now()-elapsed,'ms from DOM')
 await page.keyboard.press('o')
 await wait(()=>window.__THREE_GAME_TEST_HOOKS__.getState().screen==='photo')
 await snapshot('still')
 await page.screenshot({path:out+'/tour.jpg',quality:94})
 await page.keyboard.press('o')
 await wait(()=>window.__THREE_GAME_TEST_HOOKS__.getState().screen==='play')
 await page.keyboard.press('j')
 await wait(()=>window.__THREE_GAME_TEST_HOOKS__.getState().camera!=='Tour')
 await page.keyboard.down('ArrowUp')
 await wait(()=>window.__THREE_GAME_TEST_HOOKS__.getState().speed>30)
 await page.keyboard.up('ArrowUp')
 const drive=await snapshot('drive')
 assert.equal(drive.screen,'play')
 assert.equal(drive.audio,'running')
 assert.equal(drive.collisions,0)
 await page.screenshot({path:out+'/drive.jpg',quality:92})
 // One street view also exercises the interior shader when the test
 // starts at the other end of the tour with WebGPU unavailable.
 await page.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.setState('at1466nightclean'))
 await page.screenshot({path:out+'/gambetta.jpg',quality:92})
 await page.keyboard.press('Escape')
 const grids=['lamplight','skyfield','ground'].map(name=>'map/'+name+'.bin.grid.gz')
 for(const name of ['land','houses','roadwork'])grids.push('map/'+name+'.bin.tiles.gz')
 if(start.backend==='WebGPU')grids.push('map/fittings.bin.gz')
 const manifest=start.backend==='WebGPU'?'map/world.trees.gz':'map/world.json.gz'
 for(const f of ['textures/logis.webp','textures/reflets.webp','assets/Rive37.glb.gz',manifest,...grids,'textures/vernis.bin.gz','arrival/quai.webp']){
  assert.ok(seen.includes(f),f+' not served')
 }
 for(const name of ['contact-worker','survey-worker','raster-worker'])assert.ok(workers.includes(name),name+' not started')
 for(const f of files){
  if(f.startsWith('assets/index-'))assert.ok(seen.includes(f),f+' not served')
  const response=await page.request.get(url+f)
  assert.equal(response.status(),200)
  assert.equal(hash(await response.body()),hash(readFileSync(join(root,f))),f)
  assert.match(response.headers()['content-type'],f.endsWith('.js')?/javascript/:/css/)
 }
 for(const name of keys){
  const key='releases/'+edition+'/'+(name.includes('.')?name:name+'.jpg')
  const response=await page.request.get(url+key)
  assert.equal(response.status(),200)
  assert.equal(hash(await response.body()),hash(readFileSync(join(root,key))))
 }
 assert.deepEqual(bad,[])
 assert.deepEqual(errors,[])
 const notices=warnings.filter(m=>compatibility&&m.includes('WebGPU is not available, running under WebGL2 backend.'))
 assert.deepEqual(warnings,notices)
 if(compatibility)console.log('Automatic fallback. Expected Three.js notices',notices.length)
 console.log('Runtime files',seen.length,'release images',keys.length,'errors',errors.length,'warnings',warnings.length)
}finally{
 writeFileSync(out+'/deployment.json',JSON.stringify({url,files,events,bad,errors,warnings,seen,workers,compatibility},null,2))
 if(errors.length||warnings.length||bad.length)console.log(errors.slice(0,4),warnings.slice(0,3),bad.slice(0,7))
 await browser.close()
}
