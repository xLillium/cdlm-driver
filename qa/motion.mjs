import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Fixed exposures separate the camera, shutter and wheel pose. Actual
// driving and timing remain in drivetime.mjs.
await inspect('motion',async({page,out,log,shot})=>{
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true
    g.settings.traffic=false
    g.stage.wind.speed.value=0
  })
  await shot('at1466')
  await page.evaluate(()=>window.langeais.change('pause'))
  const control=page.locator('[data-do=motion]')
  await control.click()
  assert.equal(await page.evaluate(()=>window.langeais.settings.motion),false)
  await control.click()
  assert.equal(await page.evaluate(()=>window.langeais.settings.motion),true)
  log.poses=[]
  for(const [name,state,v] of [['town','at1466',16],['bridge','at335',24],
    ['cabin','at1458cockpit',16],['wet','at1466nightrainhood',14]]){
    await shot(state+'clean')
    for(const mode of ['steady','lens','dynamic']){
      const {jpeg,...row}=await page.evaluate(async({v,mode})=>{
        const g=window.langeais,{stage,car,cam}=g
        g.settings.motion=mode!=='steady'
        car.speed=v
        cam.reset()
        for(let i=0;i<6;i++){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          g.arrange(1/60,{steer:0,gas:0,brake:0},false)
          if(mode==='lens')stage.optics.shutter.travel.value.set(0,0,0,0)
          stage.draw()
        }
        const {camera,canvas,optics}=stage
        return {position:camera.position.toArray(),fov:camera.fov,travel:optics.shutter.travel.value.toArray(),
          jpeg:canvas.toDataURL('image/jpeg',.955).split(',')[1]}
      },{mode,v})
      assert.equal(row.travel.some(x=>x!==0),mode==='dynamic')
      writeFileSync(out+'/'+name+'-'+mode+'.jpg',Buffer.from(jpeg,'base64'))
      log.poses.push({name,v,mode,...row})
    }
  }
  assert.equal(log.warnings.length,0)
})
