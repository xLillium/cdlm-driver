import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {PNG} from 'pngjs'

const file=process.argv[2]||'public/releases/v0.6.3/patine.html'
const url=file.startsWith('http')?file:pathToFileURL(resolve(file)).href
const out=process.env.QA_OUT||'qa/tmp/patine-review'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true})
const errors=[]
const expectReady=p=>p.waitForFunction(()=>document.querySelector('#stage').classList.contains('ready'))
function diff(a,b){
  const A=PNG.sync.read(a).data,B=PNG.sync.read(b).data
  let change=0
  assert.equal(A.length,B.length)
  for(let i=0;i<A.length;i+=4){
    let d=0
    for(let k=i;k<i+3;k++)d+=Math.abs(A[k]-B[k])
    if(d>45)change++
  }
  return (400*change/A.length).toFixed(1)+'%'
}
try{
  for(const [width,height] of [[1440,900],[1280,720],[912,1100],[390,844],[320,760]]){
    const touch=width<600
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch})
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    page.on('response',m=>{if(m.status()>=400)errors.push(m.url())})
    await page.goto(url+'#cave')
    await expectReady(page)
    const stage=page.locator('#stage'),pair=page.locator('.pair')
    await page.screenshot({path:out+'/'+width+'.png',fullPage:true})
    const after=await stage.screenshot()
    const firstDetail=await pair.screenshot()
    await page.locator('#before').click()
    await page.waitForFunction(()=>document.querySelector('#photo').src.endsWith('cave-a.webp'))
    const change=diff(after,await stage.screenshot())
    assert.ok(parseFloat(change)>2)
    assert.equal(diff(firstDetail,await pair.screenshot()),'0.0%')
    await page.keyboard.press('b')
    assert.ok((await page.locator('#photo').getAttribute('src')).endsWith('cave-b.webp'))
    const r=await stage.boundingBox()
    if(touch)await page.touchscreen.tap(r.x+r.width*.76,r.y+r.height*.22)
    else{
      await page.mouse.move(r.x+r.width*.53,r.y+r.height*.611)
      await page.mouse.down()
      await page.mouse.move(r.x+r.width*.76,r.y+r.height*.22)
      await page.mouse.up()
    }
    const changeDetail=diff(firstDetail,await pair.screenshot())
    assert.ok(parseFloat(changeDetail)>14)
    const box=page.locator('#target')
    const a=await box.boundingBox()
    await stage.focus()
    await page.keyboard.press('ArrowLeft')
    assert.ok((await box.boundingBox()).x<a.x)
    const zoom=page.locator('#zoom')
    await zoom.focus()
    await page.keyboard.press('End')
    assert.equal(await zoom.inputValue(),'40')
    assert.ok((await box.boundingBox()).width<a.width*.56)
    await page.locator('#prev').click()
    await expectReady(page)
    assert.ok(page.url().endsWith('#pave'))
    await page.locator('#next').click()
    await expectReady(page)
    assert.ok(page.url().endsWith('#cave'))
    const stops=page.locator('#strip button')
    assert.equal(await stops.count(),10)
    for(let i=0;i<10;i++){
      await stops.nth(i).click()
      await expectReady(page)
      const state=await page.evaluate(()=>{
        const img=document.getElementById('photo')
        return [document.documentElement.scrollWidth,img.naturalWidth,img.naturalHeight,
          document.querySelectorAll('nav button[aria-current="true"]').length,
          img.src.endsWith(location.hash.slice(1)+'-b.webp')]
      })
      assert.ok(state[0]<=width+1,width+' overflows '+state[0])
      assert.deepEqual(state.slice(1),[1536,864,1,true])
    }
    await page.locator('#strip button').nth(6).click()
    await expectReady(page)
    assert.ok(page.url().endsWith('#boucher'))
    await page.goBack()
    await expectReady(page)
    assert.ok(page.url().endsWith('#pave'))
    await page.goForward()
    await expectReady(page)
    assert.ok(page.url().endsWith('#boucher'))
    await page.reload()
    await expectReady(page)
    assert.equal(await page.locator('h2').textContent(),'La porte cochère')
    console.log(width,height,'10 stops, build change',change,'lens movement',changeDetail)
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.log(errors.slice(0,4))
  await browser.close()
}
