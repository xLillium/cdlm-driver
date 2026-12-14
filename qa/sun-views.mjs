import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

export const captureSunViews=(task,poses)=>inspect(task,async({page,out,log,shot,width,height})=>{
  const rows=log.rows=[]
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.settings.hud=false;g.settings.traffic=false
    g.stage.wind.speed.value=0
    g.cam.original=g.cam.driving
  })
  for(const [id,name,utc,eye,aim,fov,world] of poses){
    await page.evaluate(()=>{
      const g=window.langeais
      g.cam.driving=g.cam.original
      g.weather.utc=undefined
    })
    await shot(name+'clean')
    const result=await page.evaluate(async({utc,eye,aim,fov,world})=>{
      const g=window.langeais,{stage,weather,cam,car}=g
      const {camera,canvas,air}=stage
      weather.utc=utc;stage.resetTime(weather)
      stage.time=0;stage.optics.atmosphere.progress=-1;stage.coach.last=-Infinity
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw),p=g.model.root.position
      const point=([x,y,z])=>world?[x,y,z]:[p.x+x*c+z*s,p.y+y,p.z-x*s+z*c]
      if(eye)cam.driving=()=>{
        camera.position.set(...point(eye))
        camera.lookAt(...point(aim))
        camera.fov=fov
        camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      }
      for(let j=0;j<7;j++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        g.render(1/60,{steer:0,lookX:0,lookY:0,brake:0,gas:0},false)
      }
      stage.water.image.frame=-500
      await new Promise(resolve=>requestAnimationFrame(resolve))
      stage.draw()
      const photo=canvas.toDataURL('image/png').split(',')[1]
      return {location:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,
        utc:stage.daylight.utc,altitude:stage.daylight.altitude,sky:air?.opening,ridge:air?.ridge,
        reflected:!!stage.water.image.strength.value,photo}
    },{utc,eye,aim,fov,world})
    const {photo,...row}=result
    rows.push({id,name,...row})
    assert.equal(row.utc,utc)
    assert.ok([...row.quaternion,...row.location].every(Number.isFinite))
    writeFileSync(out+'/'+id+'.png',Buffer.from(photo,'base64'))
  }
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  assert.equal(log.warnings.length,0)
  console.log(rows.length,'observations at',width,height)
})
