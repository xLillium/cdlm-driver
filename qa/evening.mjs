import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Sample the actual car, engine clock and weather uniforms. Advance time in
// larger increments between shots. Real-time results use qa/drivetime.mjs.
await inspect('evening',async({shot,page,log,out})=>{
  const key=k=>page.keyboard.press(k)
  const rows=log.stages=[]
  const advance=async (seconds,label)=>{
    const row=await page.evaluate(async seconds=>{
      const g=window.langeais,{stage:s}=g
      const input={steer:0,lookX:0,lookY:0,gas:0,brake:0}
      for(let i=0;i<seconds*2;i++){
        g.render(.5,input)
        if(i%4===0)await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      for(let i=0;i<3;i++){
        g.render(0,input)
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      return {elapsed:g.evening.elapsed,lights:g.car.lights,beam:s.sun.intensity,practicals:s.lamps.strength.value,
        sweep:g.model.glass.swept,drops:s.shower.mesh.visible?s.shower.mesh.geometry.instanceCount:0,
        rain:s.rain,cover:s.overcast,wet:s.wetness,utc:s.daylight.utc,mode:g.diagnostics().evening}
    },seconds)
    if(label){
      rows.push({label,...row})
      await page.screenshot({path:out+'/'+label+'.jpg',quality:94})
    }
    return row
  }
  await shot('at335clean')
  await key('e')
  const golden=await advance(5,'golden')
  assert.equal(golden.mode,'running')
  assert.ok(!golden.lights&&golden.utc>17.65&&golden.utc<17.8)
  const sunset=await advance(46,'sunset')
  await key('o')
  assert.equal((await advance(7)).utc,sunset.utc)
  await key('o')
  await key('e')
  const held=await advance(10)
  assert.equal(held.mode,'held')
  assert.equal(held.utc,sunset.utc)
  await key('Escape')
  const expected=Math.round(held.utc*60)+120
  const menuTime=await page.locator('#lightSetting').innerText()
  assert.equal(menuTime,Math.floor(expected/60)+':'+String(expected%60).padStart(2,'0'))
  assert.equal(await page.locator('#eveningSetting').innerText(),'Held')
  await page.locator('#menu [data-do=evening]').click()
  assert.equal(await page.locator('#eveningSetting').innerText(),'On')
  assert.equal((await advance(4,'menu')).utc,held.utc)
  await key('Escape')
  const front=await advance(26,'front')
  assert.ok(front.cover>.2&&front.rain===0&&front.wet===0)
  assert.equal(front.drops,0)
  const shower=await advance(18,'showers')
  assert.ok(shower.rain>.18&&shower.drops>0&&shower.wet>0&&shower.wet<shower.rain)
  assert.ok(shower.lights&&shower.practicals>golden.practicals)
  const wet=await advance(18,'rain')
  assert.ok(wet.rain>.94&&wet.wet>.94)
  assert.ok((await advance(12)).rain<.75)
  const night=await advance(38,'night')
  assert.ok(night.lights&&night.wet>.99&&night.cover>.999)
  assert.equal(night.mode,'off')
  assert.equal(night.utc,21.5)
  await key('e')
  await advance(5)
  await key('g')
  const manual=await advance(8,'manual')
  assert.ok(manual.rain>.99&&manual.mode==='running')
  await key('t')
  const preset=await advance(5)
  assert.equal(preset.utc,21.5)
  assert.equal(preset.mode,'off')
  await key('t')
  await key('g')
  const day=await advance(5)
  assert.ok(day.rain<.01&&day.utc<10&&day.wet>.3)
  console.log(rows.map(r=>[r.label,...[r.utc,r.cover,r.rain,r.wet].map(x=>+x.toFixed(2)),r.lights]))
})
