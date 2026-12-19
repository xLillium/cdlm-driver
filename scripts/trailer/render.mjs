// Run from the project root. An isolated headless instance is the WebGPU
// render device. Resolve every asset from the frozen build, entirely offline.
import {chromium} from 'playwright'
import {buildSync} from 'esbuild'
import {readdirSync,readFileSync,writeFileSync,existsSync,mkdirSync,renameSync} from 'node:fs'
import {resolve,sep,join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const odyssey=process.argv.includes('--odyssey')
const dir=odyssey?'artifacts/tmp/odyssey':'artifacts/tmp/rive-film', bundle=resolve(dir,'build')
const queue=join(dir,'queue')
mkdirSync(queue,{recursive:true})
const start=Date.now(), log=(...a)=>console.log(Math.round((Date.now()-start)/100)/10,...a)
const width=+(process.env.FILM_WIDTH||2560)
const args=['--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-gpu-watchdog']
const chrome=await chromium.launch({channel:'chromium',headless:true,args})
const page=await chrome.newPage({viewport:{width,height:width*9/16}})
const errors=[]
let folder,seen=0
try{
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url())
    const file=resolve(bundle,'.'+decodeURIComponent(url.pathname))
    if(url.hostname!=='localhost'||!file.startsWith(bundle+sep)||!existsSync(file)){
      log('unresolved',url.pathname);return r.abort()
    }
    await r.fulfill({path:file})
  })
  page.on('pageerror',e=>{errors.push(e.message);log('error',e.message)})
  page.on('console',m=>{if(m.type()!=='debug'&&seen++<30)log(m.type(),m.text().slice(0,250))})
  page.on('crash',()=>{log('device lost');process.exitCode=1})
  await page.exposeFunction('storeFrame',(n,b64)=>{
    writeFileSync(join(folder,n+'.jpg'),Buffer.from(b64,'base64'))
  })
  await page.goto('http://localhost/index.html?qa&quality=ultra',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:210000})
  const info=await page.evaluate(async()=>{
    if(window.loadError)throw Error(window.loadError)
    const g=window.langeais
    g.hold=true
    await g.stage.renderer.setAnimationLoop(null)
    g.launch()
    g.stage.quality='ultra'
    g.stage.resize()
    g.direct=g.cam.driving.bind(g.cam)
    g.nav.clear()
    const {stage,nav,tour,rail}=g
    const points=Array.from({length:Math.ceil(tour.length/5)},(_,i)=>{
      const {x,y,z,yaw,way}=tour.at(i*5)
      return [i*5,x,y,z,yaw,way.name]
    })
    const train=[]
    for(let i=12;i<=94;i++){rail.step(i);const {x,y,z}=rail.point;train.push([i,x,y,z])}
    return {points,train,places:nav.places.map(({id,x,y,z,yaw})=>({id,x,y,z,yaw})),
      stats:[stage.backend,stage.canvas.width,stage.canvas.height,stage.stats,stage.optics.fx]}
  })
  writeFileSync(dir+'/survey.json',JSON.stringify(info))
  log('ready',info.stats)
  if(info.stats[0]!=='WebGPU'||!info.stats.at(-1))throw Error('Missing capture passes')
  const road=buildSync({stdin:{contents:"export {pilot} from './src/pilot.js'; export {track} from './src/math.js';export {laneOffset} from './src/network.js'",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'roadPilot',write:false}).outputFiles[0].text
  await page.addScriptTag({content:road})
  const watch=process.argv.includes('--queue')
  let last=Date.now()
  do{
    const next=watch?readdirSync(queue).sort().find(f=>f.endsWith('.json')):'batch.json'
    if(!next){await delay(400);continue}
    const path=join(queue,next)
    const job=watch?JSON.parse(readFileSync(path,'utf8')):{mode:'master',shots:process.argv.slice(2).filter(s=>!s.startsWith('--'))}
    if(watch)renameSync(path,path+'.working')
    if(job.stop)break
    try{
      const mod=await import((odyssey?'./odyssey/timeline.mjs':'./timeline.mjs')+'?'+Date.now())
      const all=job.timeline||mod.timeline
      const shots=job.shots?.length?job.shots.map(id=>all.find(s=>s.id===id)):all
      const {capture}=await import('./camera.mjs?'+Date.now())
      if(job.width&&job.width!==page.viewportSize().width){
        await page.setViewportSize({width:job.width,height:job.width*9/16})
      }
      for(const take of shots){
        const {id,n}=take
        folder=join(dir,job.name||job.mode,id)
        mkdirSync(folder,{recursive:true})
        const started=Date.now()
        log('roll',job.name||job.mode,id,n)
        const rows=await page.evaluate(capture,{take,mode:job.mode,samples:job.samples})
        if(!rows.length)throw Error('No frames in '+id)
        writeFileSync(join(folder,'telemetry.json'),JSON.stringify({take,rows}))
        const a=rows[0],b=rows.at(-1)
        log('cut',id,rows.length,Math.round(a.s),Math.round(b.s),Math.round(b.speed*3.6)+'kph',
          'hits',b.hits,'maxOffset',Math.max(...rows.map(r=>r.off)).toFixed(2),((Date.now()-started)/1000).toFixed(1)+'s')
      }
      if(watch)renameSync(path+'.working',path+'.done')
      log('finished',next,'errors',errors.length)
    }catch(e){
      if(!watch)throw e
      log('failed',e.stack)
      renameSync(path+'.working',path+'.failed')
    }
    last=Date.now()
  }while(watch&&Date.now()-last<3600000&&!process.exitCode)
}finally{await chrome.close()}
