import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {shot as pane} from './etages-rig.mjs'

// A 3.70 m lateral move, photographed in the running street scene. Shoot
// one production version at a time. Both editions use identical cameras.
const windows=['chambre','comptoir','salon','cafe','livres']
const count=97
await inspect('volets-motion',async({page,out,log,shot,width,height})=>{
  assert.equal(log.backend,'WebGPU')
  assert.deepEqual([width,height],[1920,1080])
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.settings.hud=false;g.settings.traffic=false
    g.stage.wind.speed.value=0
    g.cam.original=g.cam.driving
  })
  log.moves={}
  const saved=[]
  await page.exposeFunction('savePlate',(id,n,jpg)=>{
    writeFileSync(join(out,id+'-'+String(n).padStart(3,'0')+'.jpg'),Buffer.from(jpg,'base64'))
    saved.push(id+'-'+n)
  })
  for(const id of windows){
    const poses=Array.from({length:count},(_,i)=>pane(id,(2*i/(count-1)-1)*1.85,id))
    await page.evaluate(()=>{
      const g=window.langeais
      g.cam.driving=g.cam.original
      g.weather.utc=undefined
    })
    await shot('at1491clean')
    const result=await page.evaluate(async({poses,id})=>{
      const g=window.langeais,{stage,weather,cam}=g
      const {camera,canvas}=stage
      weather.utc=poses[0][2]
      stage.resetTime(weather);stage.time=0
      stage.optics.atmosphere.progress=-1;stage.coach.last=-Infinity
      let i=0
      cam.driving=()=>{
        const [,,,eye,aim,fov]=poses[i]
        camera.position.set(...eye);camera.lookAt(...aim)
        camera.fov=fov
        camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      }
      const draw=()=>g.render(1/60,{steer:0,lookX:0,lookY:0,brake:0,gas:0},false)
      for(let j=0;j<7;j++)draw()
      const rows=[]
      for(i=0;i<poses.length;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.time=0;draw()
        rows.push({position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),
          fov:camera.fov,utc:stage.daylight.utc})
        await window.savePlate(id,i,canvas.toDataURL('image/jpeg',.965).split(',')[1])
      }
      return rows
    },{poses,id})
    for(const [i,r] of result.entries()){
      assert.deepEqual(r.position,poses[i][3])
      assert.equal(r.utc,poses[i][2]);assert.equal(r.fov,poses[i][5])
    }
    log.moves[id]=result
    console.log(id,result.length,'frames')
  }
  assert.equal(saved.length,windows.length*count)
  assert.equal(new Set(saved).size,saved.length)
  assert.deepEqual(log.warnings,[])
})
