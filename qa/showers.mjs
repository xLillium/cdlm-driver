import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Clock the weather through the renderer at a fixed camera location. Only
// accelerate the drying tail. Driving throughput is measured separately.
await inspect('showers',async({shot,page,log,out})=>{
  log.states=[]
  const capture=async (label,frames=0,dt=1/30,change=false)=>{
    const row=await page.evaluate(async({frames,dt,change})=>{
      const g=window.langeais,{stage,weather}=g
      if(change)weather.rain=weather.rain?0:1
      const input={steer:0,lookX:0,lookY:0,gas:0,brake:0}
      for(let i=0;i<frames;i++){
        g.render(dt,input)
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      const {rain,wetness}=stage
      return {rain,wetness,rough:stage.mats.road.roughness,wetGrass:stage.mats.ground.userData.wet.value,
        sweep:g.model.glass.swept,drops:stage.shower?.mesh.visible?stage.shower.mesh.geometry.instanceCount:0,
        ...stage.stats}
    },{frames,dt,change})
    await page.screenshot({path:out+'/'+label+'.jpg',quality:96})
    log.states.push({label,...row})
    assert.equal(row.wetGrass,row.wetness)
    assert.ok(Math.abs(row.rough-(.97-.62*row.wetness))<.0001)
    return row
  }
  await shot('at1466nightclean')
  const before=await capture('before')
  const onset=await capture('onset',15,1/30,true)
  const shower=await capture('shower',125)
  const after=await capture('after',72,.1,true)
  const dry=await capture('dry',68,1)
  assert.equal(before.wetness,0)
  assert.equal(before.drops,0)
  assert.ok(onset.drops>0&&shower.drops>0)
  assert.equal(after.drops,0)
  assert.equal(dry.drops,0)
  assert.ok(onset.rain>onset.wetness&&onset.wetness>0)
  assert.ok(shower.wetness>.95&&shower.sweep>.001)
  assert.ok(after.rain<.0001&&after.wetness>.8&&after.sweep===0)
  assert.ok(dry.rain<.0001&&dry.wetness<.0005)
  console.log(log.states.map(({label,rain,wetness,drops})=>[label,+rain.toFixed(3),+wetness.toFixed(3),drops]))
})
