import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Frame accounting on frozen game views. Keep time and weather, include
// visibility, mirrors and post work, wait for the coachwork probes to settle.
const views=process.argv.slice(2)
assert.ok(views.length)
await inspect('street-load',async({shot,page,log})=>{
  log.views=[]
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true
    g.stage.wind.speed.value=0
    g.settings.traffic=false
    g.settings.hud=false
  })
  for(const name of views){
    await shot(name+'clean')
    const view=await page.evaluate(async name=>{
      const g=window.langeais,{stage}=g,{camera}=stage
      const samples=[]
      stage.time=0
      stage.coach.last=-Infinity
      for(let i=0;i<16;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.draw()
        if(i>=12)samples.push(stage.stats)
      }
      return {name,samples,xyz:camera.position.toArray(),quaternion:camera.quaternion.toArray(),
        fov:camera.fov,utc:stage.daylight.utc,scale:g.diagnostics().scale}
    },name)
    assert.equal(view.scale,1)
    assert.ok(view.samples.every(t=>t.backend==='WebGPU'&&t.calls>0&&t.tris>0))
    log.views.push(view)
    console.log(name,view.samples.map(t=>t.calls).join('/'),view.samples[0].tris,view.samples[0].vramMB)
  }
})
