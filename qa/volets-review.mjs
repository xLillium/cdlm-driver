import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'

const file=process.argv[2]||'public/releases/v0.6.2/rooms.html'
const url=file.startsWith('http')?file:pathToFileURL(resolve(file)).href
const out=process.env.QA_OUT||'qa/tmp/volets-review'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true})
const errors=[]
const expectReady=p=>p.waitForFunction(()=>document.querySelector('#plate').classList.contains('ready')&&!document.querySelector('#film').seeking)
const compare=(a,b)=>{
  const left=PNG.sync.read(a),right=PNG.sync.read(b)
  assert.equal(left.width,right.width);assert.equal(left.height,right.height)
  let changed=0
  for(let i=0;i<left.data.length;i+=4){
    let delta=0
    for(let k=i;k<i+3;k++)delta+=Math.abs(left.data[k]-right.data[k])
    if(delta>39)changed++
  }
  return changed/(left.width*left.height)
}
try{
  for(const [w,h] of [[1440,900],[1280,720],[912,1100],[390,844],[320,760]]){
    const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:w<600,reducedMotion:'reduce'})
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto(url+'#chambre')
    await expectReady(page)
    const plate=page.locator('#plate')
    const pic=()=>plate.screenshot()
    const position=()=>page.locator('#film').evaluate(v=>v.currentTime)
    const first=await pic(),t=await position()
    assert.ok(t>=2&&t<2.04)
    await page.screenshot({path:out+'/'+w+'.png',fullPage:true})
    await page.getByRole('button',{name:'v0.6.1'}).click()
    const change=compare(first,await pic())
    assert.ok(change>.04,'window comparison too similar '+change)
    assert.equal(await position(),t)
    await page.keyboard.press('b')
    assert.ok(compare(first,await pic())<.005)
    await page.keyboard.press('Shift+ArrowLeft')
    await expectReady(page)
    assert.ok(Math.abs(await position()-1.5)<.05)
    assert.ok(compare(first,await pic())>.1)
    const {x,y,width,height}=await plate.boundingBox()
    await page.mouse.move(x+width*.52,y+height*.48)
    await page.mouse.down()
    await page.mouse.move(x+width*.81,y+height*.48,{steps:5})
    await page.mouse.up()
    await expectReady(page)
    assert.ok(await position()>2.9)
    const selected=page.locator('nav button')
    assert.equal(await selected.count(),5)
    for(let i=0;i<5;i++){
      await selected.nth(i).click()
      await expectReady(page)
      const state=await page.evaluate(()=>{
        const video=document.querySelector('video')
        return [document.documentElement.scrollWidth,video.duration,video.videoWidth,video.videoHeight,
          document.querySelectorAll('nav button[aria-current="true"]').length]
      })
      assert.ok(state[0]<=w+1,w+' overflows '+state[0])
      assert.ok(Math.abs(state[1]-97/24)<.02)
      assert.deepEqual(state.slice(2),[1280,1440,1])
    }
    await page.locator('#play').click()
    await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&v.currentTime>.14})
    await page.locator('#play').click()
    await page.waitForFunction(()=>document.querySelector('video').paused)
    assert.ok(page.url().endsWith('#livres'))
    await page.goBack()
    await expectReady(page)
    assert.ok(page.url().endsWith('#cafe'))
    console.log(w,h,'complete,',Math.round(change*1000)/10,'% changed at the piano')
    await page.close()
  }
  const motion=await browser.newPage()
  await motion.goto(url+'#salon')
  await motion.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&v.currentTime>.1})
  await motion.waitForFunction(()=>{const v=document.querySelector('video');return v.paused&&Math.abs(v.currentTime-2)<.05&&!v.seeking})
  console.log('Auto-play returned to centre')
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.log(errors.slice(0,4))
  await browser.close()
}
