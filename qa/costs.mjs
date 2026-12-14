// Profile isolated effects in a single Chromium session. Game code is unchanged.
// Keep the camera, traffic, weather, output size and warm period fixed.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env
const dir=env.QA_OUT||'qa/tmp/costs'
const root=env.QA_URL||'http://127.0.0.1:5188/'
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',err=>errors.push(err.stack))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
mkdirSync(dir,{recursive:true})
const results=[]
try{
  await page.goto(root+'?qa&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:145000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  const variants=(env.QA_VARIANTS||'base,sun,fx,car,ao,people,plants,buildings,scale,low,base').split(',')
  for(const name of (process.argv.length>2?process.argv.slice(2):['at1466'])){
    for(const mode of variants){
      const row=await page.evaluate(async({name,mode,n})=>{
        const g=window.langeais,s=g.stage,r=s.renderer,hook=window.__THREE_GAME_TEST_HOOKS__
        const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        const old=[]
        function set(obj,key,value){old.push([obj,key,obj[key]]);obj[key]=value}
        await g.setShot(name)
        const cpu=[],frames=[],triangles=[],draws=[],calls=[]
        const variants=mode.split('+')
        const samples=r.samples,ratio=r.getPixelRatio()
        const hide=o=>{if(o)set(o,'visible',false)}
        try{
          if(variants.includes('visibility'))set(s.visibility,'enabled',false)
          if(variants.includes('walls'))set(s.visibility,'occlusion',false)
          if(variants.includes('sun'))set(s.sun.shadow,'autoUpdate',false)
          if(variants.includes('fx'))set(s.optics,'fx',false)
          if(variants.includes('car'))hide(g.model.root)
          if(variants.includes('plants'))for(const obj of s.woodland.parts)hide(obj)
          if(variants.includes('scale'))r.setPixelRatio(.75)
          if(variants.includes('people')){
            set(g.residents,'update',()=>{})
            for(const o of s.scene.children)if(o.name.includes('Resident'))hide(o)
          }
          if(variants.includes('lights'))for(const o of s.scene.children)if(o.isPointLight)hide(o)
          if(variants.includes('water'))set(s.water,'update',()=>{})
          if(variants.includes('sky'))set(s.optics.atmosphere,'update',()=>{})
          s.lastTileQuality=null
          if(variants.includes('batches'))for(const o of s.batches)set(o,'d',0)
          if(variants.includes('buildings'))for(const l of s.landmarks)set(l,'distance',0)
          if(variants.includes('ao')&&s.optics.gtao)set(s.optics.gtao,'updateBefore',()=>{})
          if(variants.includes('low'))set(s,'quality','performance')
          const loop=g.loop
          let cost=0,render=0
          set(g,'loop',function(now){
            const start=performance.now()
            loop.call(g,now)
            cost=performance.now()-start
          })
          const draw=s.draw
          set(s,'draw',function(){
            const start=performance.now()
            draw.call(s)
            render=performance.now()-start
          })
          let last
          hook.setPausedForScreenshot(false)
          for(let i=0;i<40+n;i++){
            const t=await tick()
            if(i>=40){
              frames.push(t-last);cpu.push(cost);calls.push(render)
              const stats=s.stats
              triangles.push(stats.tris);draws.push(stats.calls)
            }
            last=t
          }
          const q=(arr,p=.5)=>+[...arr].sort((a,b)=>a-b)[Math.floor((arr.length-1)*p)].toFixed(2)
          return {name,mode,samples,renderer:s.backend,avgFps:+(n*1000/frames.reduce((a,b)=>a+b)).toFixed(1),
            late:frames.filter(t=>t>1000/60).length,median:q(frames),p95:q(frames,.95),cpu:q(cpu),submitted:q(calls),cpu95:q(cpu,.95),
            triangles:q(triangles),draws:q(draws),ms:frames.map(v=>+v.toFixed(2))}
        }finally{
          hook.setPausedForScreenshot(true)
          for(const [obj,key,value] of old.reverse())obj[key]=value
          if(r.getPixelRatio()!==ratio)r.setPixelRatio(ratio)
        }
      },{name,mode,n:+(env.QA_FRAMES||120)})
      results.push(row)
      console.log(name,mode,row.avgFps,'fps',row.late,'late',row.p95,'ms p95',row.cpu,row.submitted,'ms CPU',row.triangles,row.draws)
    }
  }
}finally{
  writeFileSync(dir+'/costs.json',JSON.stringify({results,errors},null,2))
  await browser.close()
}
assert.deepEqual(errors,[])
