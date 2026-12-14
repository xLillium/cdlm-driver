// Run "prime" on the current deployment and "check" after publishing the
// next build. Use a throwaway Chromium profile so the old cached responses
// survive the two sessions without touching the player's browser.
import {chromium} from 'playwright'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const [mode,release]=process.argv.slice(2)
assert.ok(['prime','check'].includes(mode))
assert.ok(/^v\d+\.\d+\.\d+$/.test(release))
const url=process.env.QA_URL||'https://cdlm-driver.vercel.app/'
const folder=resolve('qa/tmp/upgrade-'+release)
const profile=join(folder,'browser')
mkdirSync(folder,{recursive:true})
const ctx=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,
  viewport:{width:1920,height:1080},args:['--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling']})
const page=ctx.pages()[0]
const files=['assets/landmark_gambetta.glb','map/lamplight.bin.gz']
const installed=[...files,'textures/logis.webp','textures/reflets.webp']
const errors=[]
const hash=d=>createHash('sha256').update(d).digest('hex')
const all=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())})
page.on('response',p=>{
  const key=new URL(p.url())
  if(installed.includes(key.pathname.slice(1)))all.push(p)
})
const read=async(paths)=>page.evaluate(async paths=>{
  const result={}
  for(const name of paths){
    const req=await fetch('/'+name)
    if(!req.ok)throw Error(req.status+' '+name)
    const bytes=await req.arrayBuffer()
    const dig=await crypto.subtle.digest('SHA-256',bytes)
    const transfer=performance.getEntriesByName(req.url).at(-1)?.transferSize
    result[name]={hash:Array.from(new Uint8Array(dig),v=>v.toString(16).padStart(2,'0')).join(''),
      bytes:bytes.byteLength,cache:req.headers.get('Cache-Control'),transfer}
  }
  return result
},paths)
try{
  await page.goto(url+'mark.svg')
  if(mode==='prime'){
    const a=await read(files),b=await read(files)
    for(const f of files){
      assert.equal(a[f].hash,b[f].hash)
      assert.equal(b[f].transfer,0)
      console.log(f,b[f].hash.slice(0,12),b[f].cache,'cache hit')
    }
    writeFileSync(join(folder,'prior.json'),JSON.stringify(b,null,2))
  }else{
    const previous=JSON.parse(readFileSync(join(folder,'prior.json')))
    const old=await read(files)
    for(const f of files){
      assert.equal(old[f].transfer,0,'browser cache expired '+f)
      assert.equal(old[f].hash,previous[f].hash)
    }
    all.length=0
    await page.goto(url+'?place=gambetta&night',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__THREE_GAME_TEST_HOOKS__||window.loadError,null,{timeout:145000})
    assert.equal(await page.evaluate(()=>window.loadError),undefined)
    const state=await page.evaluate(()=>window.__THREE_GAME_TEST_HOOKS__.getDiagnostics())
    assert.equal(state.backend,'WebGPU')
    assert.equal(state.screen,'play')
    const result={}
    for(const f of installed){
      const response=all.find(p=>new URL(p.url()).pathname==='/'+f)
      assert.ok(response,f)
      const revision=new URL(response.url()).searchParams.get('v')
      const expected=hash(readFileSync(join('public',f))).slice(0,16)
      assert.equal(revision,expected,f)
      // Loading a whole town can evict early responses from the remote
      // inspector. Re-read the exact URL inside the tab and verify that
      // the browser can still serve those bytes without a transfer.
      const resource=f+'?v='+revision
      assert.equal(response.status(),200)
      const cached=(await read([resource]))[resource]
      assert.equal(cached.transfer,0,resource)
      const digest=cached.hash
      assert.equal(digest,hash(readFileSync(join('dist',f))),f)
      console.log(f,revision,digest.slice(0,12),digest!==previous[f]?.hash?'changed':'same')
      result[f]={revision,digest,transfer:cached.transfer}
    }
    assert.notEqual(result[files[0]].digest,previous[files[0]].hash)
    await page.screenshot({path:join(folder,'drive.jpg'),quality:90})
    assert.deepEqual(errors,[])
    writeFileSync(join(folder,'check.json'),JSON.stringify({old,result,errors},null,2))
  }
}finally{await ctx.close()}
