import {inspect} from './session.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {PNG} from 'pngjs'

// Deliberate slow and fast callback sequences on a held camera. The real
// renderer allocates, draws and resolves all targets. Use drivetime.mjs,
// not this functional check, for measurements of actual frame intervals.
await inspect('resolution',async({page,shot,width,height,log,out})=>{
  assert.ok(width>=960&&height>=960)
  const list=process.argv.slice(2)
  if(!list.length)list.push('at1466','at335','at1180nightraincockpit')
  const lowest=Math.min(width,height)>=1440?.625:Math.min(width,height)>=1080?2/3:.75
  await page.evaluate(()=>{
    const g=window.langeais,{stage}=g
    for(let i=0;i<8;i++)g.resolution.refresh(i*1000/144)
    g.hold=true;stage.time=0;stage.wind.speed.value=0
    stage.optics.atmosphere.progress=-1
    stage.coach.last=-Infinity
    const main=stage.optics.image.renderTarget
    window.allocations=0
    main.addEventListener('dispose',()=>window.allocations++)
    window.resolveDrive=async (action,read)=>{
      const r=g.resolution,c=stage.canvas
      const now=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const show=(count,dt)=>{
        let t=r.previous??0
        for(let i=0;i<count;i++)r.record(t+=dt,c.width,c.height)
      }
      if(action==='loaded')show(90,23)
      if(action==='settled')show(1800,7)
      if(action==='photo'||action==='drive')g.action('photo')
      if(read){
        stage.optics.sceneScale=r.scale
        if(action==='native'){
          // Let the first draw after the teleport populate reflection
          // and shadow targets before taking the reference exposure.
          await now()
          stage.draw()
          stage.optics.taa?.reset()
        }
        // A still converges in 16 phases. A partial exposure can compare
        // different jitter samples when the first shot has a history.
        for(let i=0;i<19;i++){
          await now()
          stage.draw()
          if(stage.optics.taa?.locked)break
        }
        if(stage.optics.taa&&!stage.optics.taa.locked)throw Error('Still exposure did not converge')
      }else{
        await now()
        g.render(0,{steer:0,lookX:0,lookY:0,brake:0,gas:0})
      }
      const d=g.diagnostics()
      const result={action,mode:d.graphics,screen:d.screen,scale:d.scale,width:d.sceneWidth,height:d.sceneHeight,
        changes:d.scaleChanges,canvas:[c.width,c.height],textures:d.textures,programs:d.programs}
      if(read){
        const fb=document.createElement('canvas')
        fb.width=c.width;fb.height=c.height
        fb.getContext('2d').drawImage(c,0,0)
        result.data=fb.toDataURL('image/png').split(',')[1]
      }
      return result
    }
  })
  const frame=async(action,scale,name='')=>{
    const {data,...result}=await page.evaluate(([action,read])=>window.resolveDrive(action,read),[action,!!name])
    assert.equal(result.scale,scale)
    assert.deepEqual(result.canvas,[width,height])
    assert.deepEqual([result.width,result.height],[Math.floor(width*scale),Math.floor(height*scale)])
    if(name){
      const bytes=Buffer.from(data,'base64')
      writeFileSync(join(out,name+'-'+action+'.png'),bytes)
      return PNG.sync.read(bytes).data
    }
    log.steps.push(result)
    return result
  }
  log.steps=[]
  log.images=[]
  for(const name of list){
    assert.match(name,/^[a-zA-Z0-9_-]+$/)
    await shot(name)
    const native=await frame('native',1,name)
    const scaled=await frame('loaded',lowest,name)
    const restored=await frame('settled',1,name)
    let diff=0,large=0,square=0,peak=0,range=0,restoredError=0,aboveOne=0
    for(let i=0;i<native.length;i++){
      if(i%4===3)continue
      const d=Math.abs(native[i]-scaled[i])
      diff+=d;large+=+(d>16);square+=d*d
      const error=Math.abs(native[i]-restored[i])
      restoredError+=error
      aboveOne+=+(error>1)
      peak=Math.max(peak,error)
      range=Math.max(range,native[i])
    }
    const size=width*height*3
    const sample={name,scale:lowest,meanAbsoluteError:diff/size,channelsOver16:large,
      psnrDb:10*Math.log10(255*255*size/square),peakAfterRestoring:peak,
      restoredMeanError:restoredError/size,restoredChannelsOverOne:aboveOne}
    log.images.push(sample)
    console.log(name,lowest,sample.meanAbsoluteError.toFixed(3),'MAE',sample.psnrDb.toFixed(2),'dB',peak,'restore')
    assert.ok(range>100&&square>0&&diff/size<15)
    // Consecutive native daylight exposures differ by a few display
    // codes in isolated channels, even without changing the viewport.
    // Bound outliers and the image-wide error independently.
    assert.ok(peak<=6&&aboveOne<=size*.000005&&restoredError/size<.001,
      'Scene must return to the original image')
  }
  await shot('at1180nightraincockpit')
  await frame('loaded',lowest)
  assert.equal((await frame('photo',1)).screen,'photo')
  assert.equal((await frame('drive',lowest)).screen,'play')
  await page.keyboard.press('Escape')
  const button=page.locator('#menu [data-do=quality]')
  assert.match(await button.innerText(),/High · Auto 120/)
  log.device=await page.locator('#device').innerText()
  assert.ok(log.device.includes(Math.floor(width*lowest)+' × '+Math.floor(height*lowest)))
  await page.screenshot({path:join(out,'choice.jpg'),quality:94})
  await button.click()
  assert.match(await button.innerText(),/High · Native/)
  await page.keyboard.press('Escape')
  assert.equal((await frame('loaded',1)).mode,'native')
  await page.keyboard.press('Escape')
  for(const label of ['Ultra','Performance','High · Auto 120']){
    await button.click()
    assert.ok((await button.innerText()).includes(label))
  }
  await page.keyboard.press('Escape')
  await frame('loaded',lowest)
  await frame('settled',1)
  log.sceneReallocations=await page.evaluate(()=>window.allocations)
  assert.equal(log.sceneReallocations,0,'Changing scale should reuse scene attachments')
  await page.setViewportSize({width:1280,height:720})
  await page.waitForFunction(()=>window.langeais.stage.canvas.width===1280)
  const resized=log.resized=await page.evaluate(()=>window.resolveDrive('loaded',false))
  assert.equal(resized.scale,1)
  assert.equal(resized.changes,0)
  assert.deepEqual(resized.canvas,[1280,720])
  console.log('Photo, return, pause, presets, recovery and 720p resize passed')
})
