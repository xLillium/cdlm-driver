// Run after the driving sessions. This viewer must work in the offline ZIP too.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'

const out=process.env.QA_OUT||'qa/tmp/drive-lens'
const url=process.env.QA_LINK||pathToFileURL(resolve(out,'drive.html')).href
const chrome=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
const issues=[]
try{
  mkdirSync(out,{recursive:true})
  const page=await chrome.newPage({viewport:{width:1440,height:1040},deviceScaleFactor:1.5})
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',e=>{if(e.type()==='error')issues.push(e.text())})
  page.on('response',p=>{if(p.status()>=400)issues.push(p.url())})
  await page.goto(url)
  const check=async()=>{
    assert.deepEqual(issues,[])
    const status=await page.evaluate(()=>{
      const labels=[...document.querySelectorAll('.stops div')].filter(s=>s.clientWidth).map(s=>s.getBoundingClientRect())
      const jam=labels.some((r,i)=>i>0&&r.left<labels[i-1].right+1)
      if(jam)return [window.innerWidth,labels.map(l=>[Math.round(l.left),Math.round(l.right)])]
      return [document.body.scrollWidth<=window.innerWidth,!jam,panels.length===2,!!selected||selected===0]
    })
    assert.deepEqual(status,[true,true,true,true])
  }
  await check()
  const framing=await page.locator('.graphs').boundingBox()
  await page.screenshot({path:join(out,'tour.jpg'),quality:95,clip:{x:0,y:0,width:1440,height:Math.round(framing.y+framing.height+18)}})
  for(const id of ['#gl','#gpu']){
    await page.locator(id).click()
    await check()
    assert.equal(await page.getAttribute(id,'aria-pressed'),'true')
    for(const panel of await page.locator('.panel').all()){
      await panel.locator('button').click()
      const canvas=panel.locator('canvas')
      const d=await panel.evaluate(p=>({length:p.run.frames,late:p.run.lates,peak:p.run.worstIndex,version:p.run.version}))
      const index=async()=>Number(await canvas.getAttribute('aria-valuenow'))-1
      assert.equal(await index(),d.peak)
      if(!d.late.length)assert.equal(await page.locator('#next').isDisabled(),true)
      for(let i=0;i<d.late.length;i++){
        const j=d.late.indexOf(await index())
        assert.ok(j>=0)
        await page.locator('#next').click()
        assert.equal(await index(),d.late[(j+1)%d.late.length])
      }
      if(d.late.length){
        await page.locator('#back').click()
        await page.locator('#next').click()
        assert.equal(await index(),d.peak)
      }
      await canvas.click()
      const n=await index()
      assert.ok(n>0&&n<d.length-1)
      await canvas.press('ArrowRight')
      assert.equal(await index(),n+1)
      await canvas.press('Home')
      assert.equal(await index(),0)
      assert.equal(await page.textContent('#work'),'—')
      await canvas.press('End')
      assert.equal(await index(),d.length-1)
      console.log(id,d.version,d.length,'intervals',d.late.length,'late')
    }
  }
  const jump=await page.locator('#serial').getAttribute('href')
  await page.goto(url+jump)
  await page.reload()
  await check()
  assert.equal(await page.locator('#serial').getAttribute('href'),jump)
  await page.locator('.panel button').first().click()
  for(const width of [1290,1061,1024,1001,925,820,768,761,600,390,360,320]){
    await page.setViewportSize({width,height:900})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    await check()
    await page.evaluate(()=>window.scrollTo(0,0))
    if(width===390)await page.screenshot({path:'qa/tmp/lens-phone.png',fullPage:true})
  }
  assert.deepEqual(issues,[])
}finally{await chrome.close()}
