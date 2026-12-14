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
  await shot('at330')
  log.launch=await page.evaluate(()=>{
    const g=window.langeais,{car,cam}=g
    cam.mode=0;cam.reset();g.acc=0
    g.settings.motion=true
    const hits=car.collisions,trace=[]
    // Exercise the fixed-step simulation. Camera updates are at 30 Hz.
    for(let i=0;i<600;i++){
      const input={gas:+(i<300),brake:+(i>=300),steer:i>=154&&i<159?1:i>=161&&i<166?-1:0,analog:false,hand:0}
      car.step(input,0,[])
      if(i%4!==3)continue
      g.arrange(1/30,input,false)
      trace.push({speed:car.speed,yaw:car.omega,fov:g.stage.camera.fov})
      if(i>=304&&Math.abs(car.speed)<.44)break
    }
    return {hits:car.collisions-hits,peakMS:Math.max(...trace.map(t=>t.speed)),endMS:trace.at(-1).speed,
      yawRate:Math.max(...trace.map(t=>Math.abs(t.yaw))),startFov:trace[0].fov,peakFov:Math.max(...trace.map(t=>t.fov))}
  })
  const {hits,peakMS,endMS,yawRate,startFov,peakFov}=log.launch
  console.log(log.launch)
  assert.equal(hits,0)
  assert.ok(peakMS>10&&Math.abs(endMS)<.44&&yawRate>.005&&peakFov>startFov+1)
  assert.equal(log.warnings.length,0)
})
