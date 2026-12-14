import {chromium} from 'playwright'
import {readFileSync as file,writeFileSync as write,mkdirSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {summerTime} from '../src/weather.js'
import assert from 'node:assert/strict'

// Both inputs are untouched, lossless framebuffers captured by valley.mjs.
// Encode matching WebPs in the same browser and link the two stills as a
// single comparison. The gallery works in the release ZIP without a server.
const [a,b]=process.argv.slice(2)
const out=resolve(process.env.QA_OUT||'public/releases/v0.5.0')
const tmp='qa/tmp/valley-gallery'
const input=dir=>JSON.parse(file(join(dir,'report.json'),'utf8'))
const meta=input(a),next=input(b)
for(const set of [meta,next]){
  assert.deepEqual([set.width,set.height,set.backend,set.rows.length],[1920,1080,'WebGPU',30])
  assert.deepEqual([...set.errors,...set.warnings],[])
}
const records={}
for(const [i,row] of meta.rows.entries()){
  const {sky,ridge,...camera}=next.rows[i]
  assert.deepEqual(camera,row)
  assert.ok([sky,ridge].every(v=>v>=0&&v<=1))
  assert.match(row.id,/^[a-z]+-[a-z]+$/)
  assert.ok(!records[row.id])
  records[row.id]={time:summerTime(row.utc),altitude:row.altitude.toFixed(1),elevation:row.location[1].toFixed(1)}
}
const template=file(new URL('./valley-report.html',import.meta.url),'utf8')
const html=template.replace('/*frames*/null',()=>JSON.stringify(records))
const target=join(out,'light.html')
mkdirSync(out,{recursive:true})
mkdirSync(tmp,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--disable-gpu']})
try{
  const processImage=await browser.newPage()
  let bytes=0
  for(const id of Object.keys(records)){
    for(const [suffix,source] of [['043',a],['050',b]]){
      const encoded=join(out,id+'-'+suffix+'.webp')
      const thumb=suffix==='050'&&id.endsWith('-gold')
      const portrait=id==='rive-gold'&&suffix==='050'
      if(!process.env.QA_SKIP_ENCODE){
        const src=file(join(source,id+'.png')).toString('base64')
        const image=await processImage.evaluate(async({src,thumb,portrait})=>{
          const img=new Image()
          img.src='data:image/png;base64,'+src
          await img.decode()
          const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
          const encode=(format,q)=>canvas.toDataURL('image/'+format,q).split(',')[1]
          canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
          if(canvas.width!==1920||canvas.height!==1080)throw Error('Incorrect capture size')
          ctx.drawImage(img,0,0)
          const webp=encode('webp',.865)
          const cover=portrait&&encode('jpeg',.954)
          if(thumb){
            canvas.width=240;canvas.height=135
            ctx.imageSmoothingQuality='high'
            ctx.drawImage(img,0,0,240,135)
          }
          return {webp,cover,small:thumb&&encode('webp',.86)}
        },{src,thumb,portrait})
        write(encoded,Buffer.from(image.webp,'base64'))
        if(image.small)write(join(out,id.split('-')[0]+'-small.webp'),Buffer.from(image.small,'base64'))
        if(image.cover)write(join(out,'rive.jpg'),Buffer.from(image.cover,'base64'))
      }
      bytes+=statSync(encoded).size
    }
  }
  await processImage.close()
  write(target,html)
  console.log(Object.keys(records).length,'matched pairs,',bytes,'bytes of WebP')
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>errors.push(r.url()))
  const ready=id=>page.waitForFunction(key=>document.querySelector('#viewer').dataset.ready===key&&
    document.querySelector('#viewer').getAttribute('aria-busy')==='false',id,{timeout:8000})
  const sizes=[[1440,1000],[1280,720],[818,920],[390,844],[320,720]]
  await page.goto(pathToFileURL(target).href)
  await ready('rive-gold')
  const line=page.locator('#line')
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
    assert.ok(!overflow,'Horizontal overflow at '+width)
    await page.screenshot({path:join(tmp,width+'.jpg'),fullPage:true,quality:93})
    for(const position of ['100','0','50']){
      await page.locator('[data-pos="'+position+'"]').click()
      assert.equal(await line.inputValue(),position)
    }
    await line.press('Home');assert.equal(await line.inputValue(),'0')
    await line.press('End');assert.equal(await line.inputValue(),'100')
    await line.fill('38')
    await page.locator('[data-place=west]').click()
    await ready('west-gold')
    await page.locator('[data-time=sundown]').click()
    await ready('west-sundown')
    assert.ok(page.url().endsWith('#west/sundown'))
    await page.reload()
    await ready('west-sundown')
    await page.locator('[data-time=gold]').click()
    await page.locator('[data-place=rive]').click()
    await ready('rive-gold')
  }
  await page.setViewportSize({width:1366,height:900})
  for(const id of Object.keys(records)){
    const [where,time]=id.split('-')
    await page.locator('[data-place='+where+']').click()
    await page.locator('[data-time='+time+']').click()
    await ready(id)
    assert.ok(page.url().endsWith('#'+where+'/'+time))
    const result=await page.evaluate(()=>['left','right'].map(id=>{
      const img=document.getElementById(id)
      return [img.getAttribute('src'),img.naturalWidth,img.naturalHeight]
    }))
    assert.deepEqual(result,[[id+'-043.webp',1920,1080],[id+'-050.webp',1920,1080]])
    assert.equal(await page.locator('#inspect').getAttribute('href'),result[1][0])
    const url=new URL(await page.locator('.drive').getAttribute('href'))
    assert.equal(url.searchParams.has('rain'),time==='rain')
    assert.equal(url.searchParams.has('cockpit'),where==='wheel')
    assert.equal(url.searchParams.has('evening'),time!=='day'&&time!=='rain')
    assert.ok(!await page.locator('#problem').isVisible())
  }
  assert.deepEqual(errors,[])
  console.log('Verified all comparisons, deep links, sizes, keyboard controls and direct drives')
}finally{await browser.close()}
