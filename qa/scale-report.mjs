import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,basename,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

// Pass matched drive directories in the order they were run. The two
// lists are separated by "--". Scores use all intervals, including the
// very first and recovery frames. Never concatenate streaks across runs.
const [previous,version,...dirs]=process.argv.slice(2)
const split=dirs.indexOf('--')
assert.ok(split>0&&dirs.length===2*split+1,'Pass two lists of the same length')
const out=resolve(process.env.QA_OUT||'public/releases/'+version)
mkdirSync(out,{recursive:true})
const cap=1000/60,groups=new Map()
const round=n=>+n.toFixed(3)
const json=p=>JSON.parse(readFileSync(p,'utf8'))
let common,browserVersion
function read(dir,after){
  const drive=json(join(dir,'drive.json'))
  const {config,records,start,end,output,stats}=drive
  common??=config
  browserVersion??=drive.browser
  assert.deepEqual(config,common)
  assert.equal(browserVersion,drive.browser)
  assert.ok(drive.finished&&end.collisions===0&&end.audio==='running')
  assert.ok(!drive.eager&&!drive.sampling&&!drive.card&&!config.trace&&!config.measure&&!config.traceWindow&&!config.isolate)
  assert.ok(!drive.errors.length&&!drive.warnings.length)
  assert.ok(start.quality==='high'&&start.camera==='Cockpit'&&start.car==='rive')
  assert.ok(config.traffic&&config.weather==='nightrain'&&config.view==='cockpit')
  assert.deepEqual(output,[drive.width,drive.height])
  assert.equal(records.length,stats.frames)
  const scale=drive.fields.indexOf('sceneScale')
  if(after)assert.ok(scale>=0&&start.graphics==='high')
  let last=1,streak=0,run=0
  const samples=records.map((r,i)=>{
    const ratio=scale<0?1:r[scale]
    assert.ok([1,.875,.75,.625].includes(ratio))
    if(!after)assert.equal(ratio,1)
    if(i>0)assert.equal(r[6],records[i-1][6]+1)
    return [r[0],r[2],ratio]
  })
  const bins={},switches=[]
  let ms=0
  for(const [t,x,s] of samples){
    if(last!==s)switches.push({atMs:round(ms+t),metres:x,from:last,to:s})
    last=s
    ms+=t
    if(t>cap)streak++
    else streak=0
    run=Math.max(run,streak)
    bins[s]=(bins[s]||0)+1
  }
  assert.equal(stats.late,samples.filter(r=>r[0]>cap).length)
  assert.equal(stats.overTwo,samples.filter(r=>r[0]>2*cap).length)
  return {renderer:start.backend,output,started:drive.firstMs,timingFile:'timings/'+start.backend+'-'+basename(dir)+'.csv',...stats,
    longestStreak:run,scaleFrames:bins,switches,samples}
}
function totals(runs){
  const durations=runs.flatMap(r=>r.samples.map(x=>x[0])).sort((a,b)=>a-b)
  const sum=k=>runs.reduce((total,row)=>total+row[k],0)
  const total=durations.length,seconds=durations.reduce((s,n)=>s+n,0)/1000
  const s=runs.reduce((a,r)=>a+(r.scaleFrames[1]||0),0)
  return {runs:runs.length,frames:total,seconds:round(seconds),avgFps:round(total/seconds),worst:durations.at(-1),
    p95:durations[Math.floor(.95*(total-1))],late:sum('late'),latePct:round(100*sum('late')/total),
    overTwo:sum('overTwo'),longestStreak:Math.max(...runs.map(r=>r.longestStreak)),
    nativeFrames:s,nativePct:round(s*100/total),changes:runs.reduce((n,r)=>n+r.switches.length,0)}
}
for(let i=0;i<split;i++){
  const before=read(dirs[i],false),after=read(dirs[split+1+i],true)
  assert.deepEqual(before.output,after.output)
  assert.equal(before.renderer,after.renderer)
  const key=before.renderer.toLowerCase()+'/'+before.output[1]
  if(!groups.has(key))groups.set(key,{renderer:before.renderer,output:before.output,key,runs:[]})
  const [earlier,later]=before.started<after.started?[before,after]:[after,before]
  assert.ok(later.started-earlier.started>1000*earlier.seconds,'Overlapping drives')
  delete before.started
  delete after.started
  groups.get(key).runs.push({before,after,first:earlier===before?'Native':'Auto 60'})
}
const rows=Array.from(groups.values()).sort((a,b)=>a.renderer.localeCompare(b.renderer)||a.output[1]-b.output[1])
const data={previous,version,budget:cap,browser:browserVersion,route:common,groups:rows}
for(const g of rows){
  g.before=totals(g.runs.map(r=>r.before))
  g.after=totals(g.runs.map(r=>r.after))
  console.log(g.key,...[g.before,g.after].map(r=>[r.avgFps,r.late+'/'+r.frames,r.latePct+'%',r.worst+' ms',r.nativePct+'% native'].join('  ')))
}
const summary=JSON.stringify(data,(k,v)=>k==='samples'?undefined:v,2)
if(process.env.QA_SUMMARY)writeFileSync(process.env.QA_SUMMARY,summary+'\n')
if(process.env.QA_NUMBERS==='1')process.exit(0)
// Crop exactly the same rectangle out of both captured frames. The PNGs
// remain lossless, with no interpolation or colour changes before display.
const source=resolve(process.env.QA_PHOTOS||'qa/tmp/scale-views')
const views=[
  ['chateau','at1466','Château','Slate, chimneys and stonework on Rue Gambetta',584,4],
  ['rive','at335','RIVE 37 GT','The RIVE against the railings of the suspension bridge',580,597],
  ['rain','at1180nightraincockpit','Rue Falloux','Headlights and brake lights reflected on the road',578,332],
  ['loire','at412rainhood','Pont suspendu','The bridge towers through a passing shower',538,62]
]
const hero=PNG.sync.read(readFileSync(join(source,'at1466-native.png')))
const cover=new PNG({width:1060,height:920})
PNG.bitblt(hero,cover,438,5,1060,920,0,0)
writeFileSync(join(out,'gambetta.png'),PNG.sync.write(cover))
data.photos={renderer:'WebGL2',views:views.map(([id,n,label,caption])=>({id,label,caption})),sizes:{}}
for(const height of [1080,2160,2880]){
  const dir=height===1080?source:source+'-'+height
  const shot=json(join(dir,'report.json'))
  const width=height*16/9
  assert.deepEqual([shot.width,shot.height,shot.backend],[width,height,data.photos.renderer])
  assert.equal(shot.sceneReallocations,0)
  assert.ok(!shot.errors.length&&!shot.warnings.length)
  const scale=height===1080?.75:.625
  data.photos.sizes[height]={width,height,scale}
  for(const [id,n,label,caption,x,y] of views){
    const proof=shot.images.find(p=>p.name===n)
    assert.ok(proof.scale===scale&&proof.peakAfterRestoring<=1)
    // Keep a 1:1 pixel crop around the same point of interest. The
    // narrower field at 4K and 5K exposes real detail in the original.
    const left=Math.round((x+384)*height/1080-384)
    const top=Math.round((y+180)*height/1080-180)
    for(const kind of ['native','loaded']){
      const bitmap=PNG.sync.read(readFileSync(join(dir,n+'-'+kind+'.png')))
      assert.deepEqual([bitmap.width,bitmap.height],[width,height])
      const cut=new PNG({width:768,height:360})
      PNG.bitblt(bitmap,cut,left,top,768,360,0,0)
      writeFileSync(join(out,height+'-'+id+'-'+kind+'.png'),PNG.sync.write(cut))
    }
  }
}
const input=readFileSync(new URL('./scale-report.html',import.meta.url),'utf8')
const file=join(out,'display.html')
writeFileSync(file,input.replace('/*measurement*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
try{
  const page=await browser.newPage()
  const imagesReady=()=>page.evaluate(async()=>{await Promise.all([...document.images].map(img=>img.decode()))})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>errors.push(r.url()))
  await page.setViewportSize({width:1440,height:1000})
  await page.goto(pathToFileURL(file).href+'#webgl2/2880/1')
  await page.waitForSelector('#after strong')
  await imagesReady()
  await page.locator('#front').screenshot({path:join(out,'display.jpg'),quality:95})
  const picture=page.locator('#divider')
  for(const [w,h] of [[1440,1000],[1024,728],[768,1024],[390,844],[320,640]]){
    await page.setViewportSize({width:w,height:h})
    for(const g of rows){
      const api=page.locator('[data-api="'+g.renderer+'"]')
      const mode=page.locator('[data-height="'+g.output[1]+'"]')
      await api.click()
      await mode.click()
      await imagesReady()
      assert.equal(await api.getAttribute('aria-pressed'),'true')
      assert.equal(await mode.getAttribute('aria-pressed'),'true')
      const extent=await page.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(extent<=w,'Horizontal overflow '+extent+' at '+w)
      const actual=await page.locator('#after').innerText()
      assert.ok(actual.includes(g.after.late.toLocaleString('en-US')))
      assert.ok(actual.includes(g.after.frames.toLocaleString('en-US')))
      const controls=page.locator('#runs button')
      assert.equal(await controls.count(),g.runs.length)
      for(let i=0;i<g.runs.length;i++){
        await controls.nth(i).click()
        const caption=await page.locator('#first').innerText()
        assert.ok(caption.includes(g.runs[i].first+' ran first'))
        assert.ok(page.url().includes('#'+g.key+'/'+(i+1)))
      }
      const current=page.locator('#scrub')
      await current.focus()
      await current.press('End')
      assert.match(await page.locator('#readout').innerText(),/ms/)
      assert.equal(await page.locator('#runs button').last().getAttribute('aria-pressed'),'true')
      await current.press('Home')
    }
    for(const [id] of views){
      await page.locator('[data-image="'+id+'"]').click()
      const height=rows.at(-1).output[1]
      await page.waitForFunction(key=>document.querySelector('#right').getAttribute('src')===key+'-loaded.png',height+'-'+id)
      await imagesReady()
      await picture.focus()
      await picture.press('Home')
      assert.equal(await picture.inputValue(),'0')
      await picture.press('End')
      assert.equal(await picture.inputValue(),'100')
      await picture.fill('50')
      assert.ok(page.url().endsWith('/'+id))
      assert.ok((await page.locator('#full').getAttribute('href')).endsWith(height+'-'+id+'-native.png'))
    }
  }
  for(const h of [1080,2160,2880]){
    await page.locator('[data-look="'+h+'"]').click()
    await imagesReady()
    assert.equal(await page.locator('#left').getAttribute('src'),h+'-loire-native.png')
    for(const [id] of views){
      await page.locator('[data-image="'+id+'"]').click()
      await imagesReady()
      for(const [selector,suffix] of [['#left','native'],['#right','loaded']]){
        const img=page.locator(selector)
        assert.equal(await img.getAttribute('src'),h+'-'+id+'-'+suffix+'.png')
        assert.deepEqual(await img.evaluate(n=>[n.naturalWidth,n.naturalHeight]),[768,360])
      }
      const size=data.photos.sizes[h]
      assert.equal(await page.locator('#smallSize').innerText(),[size.width,size.height].map(n=>n*size.scale).join(' × '))
    }
  }
  await page.reload()
  await page.waitForSelector('[data-image=loire][aria-pressed=true]')
  assert.deepEqual(errors,[])
  console.log('Verified all comparisons at five sizes, keyboard scrubbing and 24 lossless crops')
}finally{await browser.close()}
