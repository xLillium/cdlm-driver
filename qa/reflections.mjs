// Compare the finished view with and without water rejection. Render the
// very same frozen pose twice so changes in vegetation and traffic do not
// mask a missing reflection. Save any changed pairs for inspection.
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env,output=env.QA_OUT||'qa/tmp/river'
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',err=>errors.push(err.stack))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const results=[]
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:160000})
  const fail=await page.evaluate(()=>window.loadError)
  if(fail)throw Error(fail)
  const shots=process.argv.slice(2)
  const standard=shots.length===0
  if(standard){
    shots.push('at0','at195','at335','at481','at615','at710','at920','at1010','gare','bus','mairie')
    for(let i=1040;i<=1330;i+=8)shots.push('at'+i)
    for(let i=1434;i<=1492;i+=2)shots.push('at'+i)
  }
  for(const name of shots){
    const row=await page.evaluate(async name=>{
      const g=window.langeais,{stage}=g,{water}=stage
      await g.setShot(name)
      water.image.frame=-500
      stage.draw()
      const used=water.image.strength.value>0
      return {name,used,h:water.level.value.x}
    },name)
    results.push(row)
    if(row.used)continue
    const enabled=await page.screenshot()
    const was=await page.evaluate(()=>{
      const {stage}=window.langeais,{water}=stage
      const visible=water.view.visible
      try{
        water.view.visible=()=>true
        water.image.frame=-500
        stage.draw()
        return water.image.strength.value>0
      }finally{water.view.visible=visible}
    })
    if(!was)continue
    const original=await page.screenshot()
    const a=PNG.sync.read(original).data,b=PNG.sync.read(enabled).data
    let changed=0,peak=0
    for(let i=0;i<a.length;i+=4){
      const diff=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
      if(diff>3)changed++
      if(diff>peak)peak=diff
    }
    Object.assign(row,{rejected:true,changed,peak})
    if(changed>12){
      console.log('Inspect',name,changed,peak)
      writeFileSync(output+'/'+name+'-before.png',original)
      writeFileSync(output+'/'+name+'-after.png',enabled)
    }
  }
  const rejected=results.filter(s=>s.rejected)
  console.log(results.length,'views,',results.filter(r=>r.used).length,'with planar reflections,',
    rejected.length,'hidden views saved,',rejected.reduce((v,r)=>v+r.changed,0),'pixels over 3 levels')
  writeFileSync(output+'/results.json',JSON.stringify({results,errors},null,2))
  if(standard){
    assert.ok(rejected.length>=20,'The rivers should be hidden by the levee or out of view in town')
    for(const name of ['at195','at335','at481','at1448']){
      assert.ok(results.find(s=>s.name===name)?.used,name+' should see a reflection')
    }
  }
  assert.ok(rejected.every(s=>s.changed<=12),'A visible reflection was culled')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
