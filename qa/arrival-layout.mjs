import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Hold the game module while the real HTML and CSS are already visible.
// A separate failed-download case below runs the actual boot error path.
const env=process.env,out=env.QA_OUT||'qa/tmp/arrival-layout'
const url=env.QA_URL||'http://127.0.0.1:5188/'
const sizes=[[1920,1080],[2560,1080],[3840,1080],[1664,900],[1440,1080],[1024,701],
  [1210,885],[945,920],[768,1024],[820,1180],[570,640],[576,556],[412,892],[390,844],
  [320,568],[320,720],[932,430],[844,390],[740,360],[667,375],[640,360],[568,320],[480,320]]
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu']})
const log={sizes:[],errors:[]}
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
  await page.route(/\/(?:assets\/index-[^/]+|src\/main)\.js(?:\?.*)?$/,route=>
    route.fulfill({contentType:'text/javascript',body:'/* Slow start */'}))
  page.on('pageerror',err=>log.errors.push(err.stack))
  await page.goto(url,{waitUntil:'domcontentloaded'})
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    const row=await page.evaluate(async()=>{
      const el=q=>document.querySelector(q)
      const photo=el('.arrival img')
      el('#loadingText').textContent='Setting the château and bridge in place'
      el('#loadingFill').style.width='32%'
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      await photo.decode()
      const box=q=>{
        const {left,top,right,bottom}=el(q).getBoundingClientRect()
        return {left,top,right,bottom}
      }
      const brand=box('#loader .brand'),title=box('.arrival-title')
      const status=box('#loadingText'),bridge=box('.arrival-bridge')
      const faults=[]
      for(const [name,b] of Object.entries({brand,title,status,bridge})){
        if(b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight||b.bottom<=b.top)faults.push(name)
      }
      if(brand.bottom>title.top)faults.push('Brand over title')
      if(title.bottom>status.top)faults.push('Title over progress')
      if(bridge.left<=status.right&&status.bottom>bridge.top)faults.push('Bridge over text')
      // Compare text with the measured screen-space car silhouette in
      // each uncropped original after applying CSS cover and its anchor.
      const photoName=photo.currentSrc.split('/').pop()
      const [x0,y0,x1,y1]=({
        'quai.webp':[.436,.413,.964,.794],
        'carre.webp':[.28,.463,.815,.751],
        'portrait.webp':[.134,.55,.845,.69]
      })[photoName]
      const scale=Math.max(innerWidth/photo.naturalWidth,innerHeight/photo.naturalHeight)
      const w=photo.naturalWidth*scale,h=photo.naturalHeight*scale
      const [ox,oy]=getComputedStyle(photo).objectPosition.split(' ').map(v=>parseFloat(v)/100)
      const x=(innerWidth-w)*ox,y=(innerHeight-h)*oy
      const car={left:x+w*x0,right:x+w*x1,top:y+h*y0,bottom:y+h*y1}
      if(title.right>car.left&&title.bottom>car.top&&title.top<car.bottom)faults.push('Type over car')
      if(car.left<0||car.right>innerWidth||car.top<0||car.bottom>innerHeight)faults.push('Car clipped')
      if(bridge.top<car.bottom&&bridge.left<car.right)faults.push('Bridge over car')
      return {photoName,faults,brand,title,status,bridge,car}
    })
    log.sizes.push({width,height,...row})
    const name=width+'x'+height
    if(row.faults.length)console.log(name,row.faults)
    await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:94})
  }
  await page.close()
  const fail=await browser.newPage({viewport:{width:320,height:568}})
  let requests=0
  await fail.route('**/map/world.json.gz',route=>{
    requests++
    return route.fulfill({status:503,body:'Offline'})
  })
  await fail.goto(url,{waitUntil:'domcontentloaded'})
  const retry=fail.locator('#retry')
  await retry.waitFor({state:'visible'})
  await fail.locator('#loadingText').filter({hasText:'503'}).waitFor({state:'visible'})
  await fail.screenshot({path:out+'/error.jpg',type:'jpeg',quality:91})
  const bounds=await retry.boundingBox()
  assert.ok(bounds.y+bounds.height<568&&bounds.x+bounds.width<320)
  await Promise.all([fail.waitForEvent('domcontentloaded'),retry.click()])
  await retry.waitFor({state:'visible'})
  assert.equal(requests,2)
  log.reload=true
  await fail.close()
  console.log('Checked',log.sizes.length,'layouts and real retry')
  assert.deepEqual(log.errors,[])
  assert.deepEqual(log.sizes.filter(r=>r.faults.length).map(r=>[r.width,r.height,r.faults]),[])
}finally{
  writeFileSync(out+'/layout.json',JSON.stringify(log,null,2))
  await browser.close()
}
