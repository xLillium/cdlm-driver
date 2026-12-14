// Registered observation points in Lambert-local metres. Each row is
// [easting, altitude, southing, azimuth, elevation, horizontal field, weather].
// These captures exercise the game renderer including the low viewing angles
// missed by the normal chase camera.
import {chromium} from 'playwright'
import fs from 'node:fs'
const env=process.env
const frames={
  summer:[-60,48,705,335,12,100],
  sun:[-60,48,705,120,21,105],
  west:[-60,48,705,256,12,105],
  golden:[-60,48,705,256,5,85,'dusk'],
  front:[-60,48,705,16,19,104,'rain'],
  evening:[-60,48,705,266,3,106,'dusk rain'],
  dark:[-60,48,705,334,6,104,'night'],
  near:[-83,47,660,331,-4,80],
  south:[-115,49,560,152,0,81],
  strand:[-185,37.4,549,144,0,91],
  bank:[-88,37.9,450,178,-3,90],
  dawn:[-88,37.9,450,203,0,89,'dusk'],
  pylons:[-326,38,625,88,0,79],
  towpath:[-168,39,437,212,-7,84],
  loire:[-50,51,672,284,-15,89],
  downstream:[-50,51,672,225,-12,84,'dusk'],
  upstream:[-34,50,697,61,-12,94],
  centre:[40,105,-20,332,-51,88],
  station:[344,46,54,143,0,97],
  motte:[164,151,-854,313,-68,97],
  castle:[85,43.9,-44,254,10,77],
  overhead:[-207,161,377,0,-89.999,91],
  ...JSON.parse(fs.readFileSync(new URL('./plateau.json',import.meta.url))),
  ...JSON.parse(fs.readFileSync(new URL('./centre.json',import.meta.url))),
  ...JSON.parse(env.QA_POINTS||'{}')
}
const out=env.QA_OUT||'qa/tmp/transects'
fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:+env.QA_W||1536,height:+env.QA_H||864}})
const errors=[]
page.on('pageerror',e=>errors.push(e.stack?.slice(0,1200)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')console.log(m.text().slice(0,560))})
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:85000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  await page.evaluate(async()=>{
    const g=window.langeais
    await g.setShot('at335clean')
    g.model.root.visible=false
    g.civilians.update(0,g.car,{near:[]})
    g.residents.update(g.car,0,0,false)
  })
  const list=process.argv.slice(2)
  for(const name of (list.length?list:Object.keys(frames))){
    const stats=await page.evaluate(async({pose,frames})=>{
      const [x,y,z,az,pitch,fov,weather='',time]=pose
      const g=window.langeais,{stage}=g,{camera}=stage
      camera.position.set(x,y,z)
      camera.rotation.set(pitch*Math.PI/180,-az*Math.PI/180,0,'YXZ')
      camera.fov=Math.atan(Math.tan(fov*Math.PI/360)/camera.aspect)*360/Math.PI
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      stage.hour=+weather.includes('night');stage.rain=+weather.includes('rain');stage.dusk=+weather.includes('dusk')
      if(time!==undefined)stage.time=time
      for(let i=0;i<frames;i++){
        stage.update(1/60,camera.position,{night:stage.hour,dusk:stage.dusk,rain:stage.rain})
        g.rail.draw(camera.position,stage,.01)
        stage.draw()
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      return [stage.backend,stage.stats.calls,stage.stats.tris,stage.optics.fx]
    },{pose:frames[name],frames:+env.QA_FRAMES||4})
    await page.screenshot({path:out+'/'+name+'.jpg',quality:96})
    console.log(name,...stats)
  }
}finally{await browser.close()}
if(errors.length){console.log(errors.length,'errors',errors.slice(0,4));process.exitCode=1}
