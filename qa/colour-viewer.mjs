import {chromium} from 'playwright'
import {readFileSync as file,writeFileSync as write,mkdirSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

// Build an offline viewer from the two production captures and the
// photometry file. Resizing is confined to the seven small time selectors.
const [a,b]=process.argv.slice(2)
const out=resolve(process.env.QA_OUT||'public/releases/v0.6.0')
const tmp='qa/tmp/colour-viewer'
const report=JSON.parse(file('docs/releases/v0.6.0/readings.json'))
const target=join(out,'colour.html')
const screens=Object.keys(report.views)
const sites=Object.keys(report.marks)
const links=process.env.QA_URL
const readOnly=!!links||process.argv.includes('--verify')
const noEncode=readOnly||process.argv.includes('--html')
const frames={marks:report.marks,views:{}}
mkdirSync(tmp,{recursive:true})
const root=links?new URL('releases/v0.6.0/colour.html',links).href:pathToFileURL(target).href
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
try{
  if(!readOnly){
    mkdirSync(out,{recursive:true})
    if(!noEncode){
      for(const src of [a,b]){
        const j=JSON.parse(file(join(src,'report.json')))
        assert.equal(j.backend,'WebGPU')
        assert.deepEqual(j.rows.map(r=>r.id),screens)
      }
    }
    const page=await browser.newPage()
    let bytes=0
    for(const key of screens){
      const {WebGPU:[before,after],local}=report.views[key]
      frames.views[key]={before,after,local}
      for(const [index,dir] of [a,b].entries()){
        const suffix=index?'b':'a',dest=join(out,key+'-'+suffix+'.webp')
        if(!noEncode){
          const src=file(join(dir,key+'.png')).toString('base64')
          const cover=index===1&&['gambetta-day','ailes-gold','pont-gold'].includes(key)
          const encoded=await page.evaluate(async({src,index,cover})=>{
            const img=new Image()
            img.src='data:image/png;base64,'+src
            await img.decode()
            if(img.naturalWidth!==1920||img.naturalHeight!==1080)throw Error('Missing native resolution')
            const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
            const image=(kind,quality)=>canvas.toDataURL('image/'+kind,quality).split(',')[1]
            canvas.width=1920;canvas.height=1080
            ctx.drawImage(img,0,0)
            const full=image('webp',.847)
            const banner=cover&&image('jpeg',.952)
            if(index){
              canvas.width=240;canvas.height=135
              ctx.imageSmoothingQuality='high'
              ctx.drawImage(img,0,0,240,135)
            }
            return {full,banner,small:index&&image('webp',.825)}
          },{src,index,cover})
          write(dest,Buffer.from(encoded.full,'base64'))
          if(index)write(join(out,key+'-s.webp'),Buffer.from(encoded.small,'base64'))
          if(cover)write(join(out,key+'.jpg'),Buffer.from(encoded.banner,'base64'))
        }
        bytes+=statSync(dest).size
      }
    }
    await page.close()
    const html=file('qa/colour-viewer.html','utf8').replace('/*READINGS*/',JSON.stringify(frames))
    write(target,html)
    console.log(screens.length,'pairs,',bytes,'bytes of WebP')
  }
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('requestfailed',res=>{
    if(!res.failure().errorText.includes('ABORTED'))errors.push([res.url(),res.failure()])
  })
  page.on('response',res=>{if(res.status()>=400)errors.push([res.status(),res.url()])})
  const wait=async id=>{
    await page.waitForFunction(id=>{
      const f=document.querySelector('#frame')
      return f.dataset.ready===id&&f.getAttribute('aria-busy')==='false'
    },id,{timeout:13000})
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
  }
  const open=async key=>{
    const [scene,time]=key.split('-')
    await page.locator('[data-place='+scene+']').click()
    await page.waitForFunction(scene=>{
      const f=document.querySelector('#frame')
      return f.dataset.ready.startsWith(scene+'-')&&f.getAttribute('aria-busy')==='false'
    },scene)
    await page.locator('[data-time='+time+']').click()
    await wait(key)
    assert.ok(page.url().endsWith('#'+scene+'/'+time))
    const result=await page.evaluate(()=>['old','new'].map(id=>{
      const img=document.getElementById(id)
      return [img.src.split('/').pop(),img.naturalWidth,img.naturalHeight]
    }))
    assert.deepEqual(result,[[key+'-a.webp',1920,1080],[key+'-b.webp',1920,1080]])
    const href=new URL(await page.locator('#drive').getAttribute('href'))
    assert.equal(href.searchParams.has('night'),['night','lamp'].includes(time))
    assert.equal(href.searchParams.has('rain'),['rain','lamp'].includes(time))
    assert.equal(href.searchParams.has('cockpit'),scene==='volant')
    assert.equal(href.searchParams.has('evening'),['gold','apricot','blue'].includes(time))
    assert.ok((await page.locator('#inspect').getAttribute('href')).endsWith(result[1][0]))
    assert.equal(await page.locator('.sample').count(),4)
  }
  await page.goto(root)
  await wait('gambetta-day')
  const sizes=links?[[1440,940],[360,780]]:[[1440,940],[1280,720],[1024,768],[822,928],[620,820],[390,844],[320,720]]
  const line=page.locator('#line')
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await page.screenshot({path:join(tmp,(links?'live-':'')+width+'.jpg'),quality:95,fullPage:true})
    const leaks=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.sample,.time,.place')].filter(e=>e.scrollWidth-e.clientWidth>1).map(e=>[e.className,e.scrollWidth,e.clientWidth]))
    assert.deepEqual(leaks,[],'Horizontal overflow at '+width+' '+JSON.stringify(leaks))
    for(const n of ['0','100','48']){
      await page.locator('[data-pos="'+n+'"]').click()
      assert.equal(await line.inputValue(),n)
    }
    await line.press('Home');assert.equal(await line.inputValue(),'0')
    await line.press('End');assert.equal(await line.inputValue(),'100')
    await line.fill('33')
    await page.locator('.sample').nth(1).click()
    assert.ok(await page.locator('#pin').isVisible())
    await page.locator('[data-time=gold]').click();await wait('gambetta-gold')
    assert.equal(await page.locator('#pin').innerText(),'02')
    await page.locator('#toggle').click()
    assert.ok(!await page.locator('#pin').isVisible())
    await open('quai-apricot')
    await page.reload()
    await wait('quai-apricot')
    await open('gambetta-day')
  }
  await page.setViewportSize({width:1280,height:800})
  for(const id of links?['pont-lamp','volant-rain','clocher-day']:screens)await open(id)
  await page.goto(root+'#constructor/__proto__')
  await wait('gambetta-day')
  assert.deepEqual(errors,[])
  console.log(links?'Live':'Offline',sites.length,'sites,',sizes.length,'viewports, pins, image pairs, keyboard controls and play links verified')
}finally{await browser.close()}
