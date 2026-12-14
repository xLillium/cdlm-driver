import {shots} from '../src/promenade.js'
import {inspect} from './session.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'

// Sample the actual steering, wheel and chassis poses throughout the drive.
// Skip GPU work between selected points. This test is for framing, not timing.
await inspect('lenses',async({page,out,log})=>{
  const selected=new Set(process.argv.slice(2).map(Number))
  const n=Number(process.env.QA_STILLS||3)
  const weather=process.env.QA_WEATHER||''
  const rows=log.rows=[]
  await page.screenshot({path:out+'/title.jpg',quality:92})
  await page.evaluate(weather=>{
    const g=window.langeais,{stage}=g
    g.hold=true
    g.weather.night=weather.includes('night')
    g.weather.dusk=weather.includes('dusk')
    stage.wetness=g.weather.rain=stage.rain=+weather.includes('rain')
    stage.resetTime(g.weather)
    g.sound.enable(false)
  },weather)
  await page.keyboard.press('j')
  for(let i=0;i<shots.length;i++){
    if(selected.size&&!selected.has(i))continue
    for(let j=0;j<n;j++){
      const s=shots[i][0]+((shots[i+1]?.[0]??1579)-shots[i][0])*(n>1?.041+.92*j/(n-1):.5)
      const {photo,info}=await page.evaluate(async s=>{
        const g=window.langeais,r=g.promenade
        if(!r.active)throw Error('Tour ended early at '+r.s)
        let skipped=0
        while(r.s<s&&r.active&&skipped++<30000){
          const {stage,car,traffic,rail}=g
          if(g.evening.active){
            g.evening.step(g.weather,1/120)
            stage.advanceWeather(1/120,g.weather)
          }
          rail.step(g.playTime)
          traffic.step(car,stage.wetness,g.settings.traffic)
          car.step(r.drive(stage.wetness,traffic.near),stage.wetness,traffic.near)
          rail.check(car)
          g.playTime+=1/120
          if((skipped%6)===0){
            r.select(car,traffic.near,g.cam)
            r.frame(stage.camera,car,.05)
          }
        }
        for(let k=0;k<4;k++){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          g.render(.0167,{lookX:0,lookY:0})
        }
        const {stage,car}=g
        const camera=stage.camera,dir=camera.position.clone().sub(g.model.root.position)
        const screen=g.model.root.position.clone()
        screen.y+=.74
        screen.project(camera)
        const pose=[camera.position,screen].map(p=>p.toArray().map(x=>+x.toFixed(3)))
        const photo=stage.canvas.toDataURL('image/jpeg',.91).split(',')[1]
        return {photo,info:{s:r.s,utc:stage.daylight.utc,rain:stage.rain,shot:r.cut,mode:r.onboard,pose,speed:car.speed,hits:car.collisions,distance:dir.length()}}
      },s)
      const key=i+'-'+j
      rows.push({...info,key})
      writeFileSync(out+'/'+key+'.jpg',Buffer.from(photo,'base64'))
      assert.equal(info.shot,i)
      assert.equal(info.hits,0)
    }
  }
  if(!selected.size||selected.has(shots.length-1)){
    for(let i=0;i<3;i++){
      const data=await page.evaluate(async()=>{
        const g=window.langeais,r=g.promenade
        for(let i=0;i<216;i++){
          const {stage,car,traffic,rail}=g
          if(g.evening.active){
            g.evening.step(g.weather,1/120)
            stage.advanceWeather(1/120,g.weather)
          }
          rail.step(g.playTime)
          traffic.step(car,stage.wetness,g.settings.traffic)
          car.step(r.drive(stage.wetness,traffic.near),stage.wetness,traffic.near)
          g.playTime+=1/120
          r.select(car,traffic.near,g.cam)
          if(i%6===0)r.frame(stage.camera,car,.05)
        }
        await new Promise(resolve=>requestAnimationFrame(resolve))
        g.render(.0167,{lookX:0,lookY:0})
        return g.stage.canvas.toDataURL('image/jpeg',.91).split(',')[1]
      })
      writeFileSync(out+'/end-'+i+'.jpg',Buffer.from(data,'base64'))
    }
  }
  console.log(rows.length,'tour poses,',rows.filter(r=>!r.mode&&r.pose[1].slice(0,2).some(x=>Math.abs(x)>.85)).map(r=>r.key),'near edge, onboard',rows.filter(r=>r.mode).map(r=>r.key))
})
