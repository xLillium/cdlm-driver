import {chromium} from 'playwright'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

// Assemble a self-contained, file:// friendly release reader from verified
// scene samples and the uninstrumented drive chart. Put the ten unchanged
// gameplay shots and comparison.jpg in the output directory first.
const src=process.argv[2]||'docs/releases/v0.4.2/checks.json'
const stats=JSON.parse(readFileSync(src))
const out=resolve(process.env.QA_OUT||'public/releases/'+stats.version)
const places=[
  ['bridge','at335','Bridge','Pont suspendu','Daylight · Chase camera','Crossing the Loire on the suspension bridge'],
  ['falloux','at1180nightraincockpit','Falloux','Rue Falloux','Night rain · Cockpit','Looking through the windscreen in the rain near Rue Falloux'],
  ['centre','at1420nightraincockpit','Gambetta','Rue Gambetta','Night rain · Cockpit','Driving through the old town at night'],
  ['castle','at1466','Château','Château de Langeais','Rue Gambetta · Daylight','Looking towards the château from the RIVE'],
  ['thiers','thiers','Thiers','Rue Thiers','Daylight · Chase camera','The RIVE in the historic centre of Langeais']
].map(([id,key,short,name,weather,alt],i)=>({id,key,short,name,weather,alt,number:'0'+(i+1)}))
const renderers={}
for(const row of stats.comparison){
  const {api,before,after}=row
  assert.equal(after.version,stats.version)
  assert.equal(before.version,stats.baseline.version)
  const views={}
  for(const {key} of places){
    assert.ok(existsSync(join(out,api+'-'+key+'.jpg')))
    const s=stats.diagnostics.find(t=>t.name===key&&t.api===api)
    assert.ok(s&&s.draws&&s.calls[1]<s.calls[0]&&s.writes[1]<s.writes[0])
    for(const k of ['prepUs','lampUs'])assert.ok(s[k].length===2&&s[k].every(v=>v>0))
    views[key]=s
  }
  const road=[before,after].map(({version,cpu95,late,frames,avgFps,worst})=>({version,cpu95,late,frames,avgFps,worst}))
  const trials=stats.driving.filter(d=>d.renderer===api&&d.version===after.version)
  assert.equal(trials.length,after.repeats)
  const spans=trials.map(d=>d.longestLateSpanMs)
  const span=Math.max(...spans),fps=trials.map(d=>d.avgFps)
  renderers[api]={runs:before.repeats,road,views,span,min:Math.min(...fps),max:Math.max(...fps)}
}
assert.equal(Object.keys(renderers).length,2)
assert.ok(existsSync(join(out,'comparison.jpg')))
const data={before:stats.baseline.version,after:stats.version,places,renderers,
  hardware:'RTX 2080 Ti  ·  1920 × 1080  ·  High  ·  Chromium '+stats.driving[0].browser.split('.')[0]}
const html=readFileSync(new URL('./frame-costs.html',import.meta.url),'utf8')
  .replace('__LANGEAIS_DATA__',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
const file=join(out,'costs.html')
writeFileSync(file,html)
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
try{
  const errors=[]
  for(const [width,height] of [[1440,930],[1024,940],[768,1024],[390,844],[320,640]]){
    const page=await browser.newPage({viewport:{width,height}})
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(pathToFileURL(file).href)
    for(const api of ['WebGL2','WebGPU']){
      await page.locator('[data-api="'+api+'"]').click()
      for(const {key,id,name} of places){
        await page.locator('[data-id="'+id+'"]').click()
        await page.waitForFunction(([api,name])=>document.querySelector('#api').textContent===api&&
          document.querySelector('#where').textContent===name,[api,name],{timeout:3000})
        const image=page.locator('#scene')
        assert.equal(await image.getAttribute('src'),api+'-'+key+'.jpg')
        await image.evaluate(img=>img.decode())
        const over=await page.evaluate(()=>[document.body,...document.querySelectorAll('main, .bar, td, nav, nav button, .detail, .route, .scale, .photo figcaption')].filter(o=>o.scrollWidth>o.clientWidth+1).map(o=>[o.tagName,o.className,o.clientWidth,o.scrollWidth]))
        assert.deepEqual(over,[],width+'px '+id+' '+JSON.stringify(over))
        const data=renderers[api]
        assert.ok((await page.locator('#drives').innerText()).includes(data.road[1].avgFps.toFixed(1)))
        if(id==='castle'&&api==='WebGL2'&&width===1440){
          await page.mouse.move(0,0)
          await page.screenshot({path:join(out,'costs.jpg'),quality:95,fullPage:true})
        }
      }
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
  console.log('Checked 50 location, renderer and layout combinations on the offline report')
}finally{await browser.close()}
