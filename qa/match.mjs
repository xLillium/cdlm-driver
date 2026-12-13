// Diagnostic camera at the local coordinates of a photographic view. No
// photographic image is served to the game, including during comparisons.
import {chromium} from 'playwright'
import fs from 'node:fs'
const root=process.env.QA_URL||'http://127.0.0.1:5188/'
const folder='qa/tmp/references/'
const frames=JSON.parse(fs.readFileSync(folder+'views.json'))
const dir='qa/tmp/'+(process.env.MATCH_OUT||'match')
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1152,height:648}})
const errors=[]
page.on('pageerror',err=>errors.push(err.stack))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const chosen=process.argv.slice(2)
try{
 await page.goto(root+'?qa&'+(process.env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:85000})
 const fail=await page.evaluate(()=>window.loadError)
 if(fail)throw Error(fail)
 await page.evaluate(async()=>{
   await window.langeais.setShot('at335clean')
   const game=window.langeais
   game.model.root.visible=false
   game.civilians.update(0,game.car,{near:[]})
   game.residents.update(game.car,0,0,false)
 })
 for(const [key,f] of Object.entries(frames)){
   if(chosen.length&&!chosen.includes(key))continue
   const info=await page.evaluate(async f=>{
     const game=window.langeais
     const {stage,net}=game,{camera}=stage
     const p=net.nearest(f.x,f.z)
     const h=net.height(f.x,f.z,f.y??p?.y)
     const eye=f.y??(h+(f.elev??2.3))
     camera.position.set(f.x,eye,f.z)
     camera.rotation.set(f.pitch*Math.PI/180,-f.az*Math.PI/180,0,'YXZ')
     camera.fov=Math.atan(Math.tan(f.fov*Math.PI/360)/camera.aspect)*360/Math.PI
     camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
     for(let i=0;i<4;i++){
       stage.update(.016,camera.position,game.weather)
       game.rail.step(f.time??14)
       game.rail.draw(camera.position,stage,.45)
       stage.draw()
       await new Promise(resolve=>requestAnimationFrame(resolve))
     }
     return [p?.way.id,p?.way.name,+h.toFixed(2),stage.stats.calls,stage.stats.tris]
   },f)
   await page.screenshot({path:dir+'/'+key+'.jpg',quality:94})
   console.log(key,...info)
 }
}finally{await browser.close()}
if(errors.length){console.error(errors.slice(0,4));process.exitCode=1}
