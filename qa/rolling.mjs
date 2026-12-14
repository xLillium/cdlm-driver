import {inspect} from './session.mjs'
import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Fixed-step chase footage. These frames illustrate the feel of the
// camera. Measure the live game separately without exporting frames.
const code=await build({entryPoints:['qa/pilot.mjs'],bundle:true,format:'iife',globalName:'roadTest',write:false})
await inspect('rolling',async({page,out,log})=>{
  await page.addScriptTag({content:code.outputFiles[0].text})
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true
    Object.assign(g.settings,{traffic:false,hud:false,quality:'native'})
    g.stage.wind.speed.value=0
  })
  let i=0
  log.frames=[]
  for(const [from,pre,frames] of [[292,0,162],[1423,43,162]]){
    await page.evaluate(async({from,pre})=>{
      const g=window.langeais,{stage,car}=g
      await g.setShot('at'+from+'clean')
      const pilot=roadTest.pilot(g.tour,car,.85,from)
      g.acc=0
      window.captureDrive=take=>{
        let input
        for(let j=0;j<4;j++){
          input=Object.assign(g.controls.poll(),pilot(stage.wetness,[]))
          car.step(input,stage.wetness,[])
          g.playTime+=1/120
        }
        g.render(1/30,input,false)
        if(take)return {distance:input.s,speed:car.speed,eye:stage.camera.position.toArray(),fov:stage.camera.fov,
          hits:car.collisions,frame:stage.canvas.toDataURL('image/jpeg',.952).split(',')[1]}
      }
      for(let j=0;j<pre;j++)window.captureDrive(false)
    },{from,pre})
    for(let n=0;n<frames;n++){
      const {frame,...p}=await page.evaluate(()=>window.captureDrive(true))
      assert.ok(Number.isFinite(p.speed)&&Number.isFinite(p.fov)&&!p.hits)
      log.frames.push(p)
      writeFileSync(out+'/'+String(i++).padStart(4,'0')+'.jpg',Buffer.from(frame,'base64'))
    }
    console.log(from,'to',Math.round(log.frames.at(-1).distance))
  }
  assert.equal(log.warnings.length,0)
})
