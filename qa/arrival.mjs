import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'

// Rebuild the three cover photographs directly from the live game.
// One lens position on the north bank, shift the sensor for each crop.
// Review the output before copying the WebPs into public/arrival.
const views=[
  ['quai',2560,1440,29.3,.24,-.042],
  ['carre',1440,1380,47,.092,.032],
  ['portrait',1080,2340,74,.042,.071]
]
process.env.QA_PARAM='quality=ultra'
await inspect('arrival',async({page,out,shot,log})=>{
  log.views=views
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true
    g.stage.wind.speed.value=0
    g.settings.traffic=false
    g.settings.hud=false
  })
  for(const [name,width,height,fov,right,down] of views){
    await page.setViewportSize({width,height})
    await shot('at780')
    const result=await page.evaluate(async({width,height,fov,right,down})=>{
      const g=window.langeais,{stage,model,weather}=g,{camera,canvas}=stage
      g.lightSwitch=false
      weather.utc=17.29;stage.resetTime(weather);stage.wetness=.24
      stage.time=0;stage.optics.atmosphere.progress=-1;stage.coach.last=-Infinity
      const pose=g.tour.at(780),c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
      const input={lookX:0,lookY:0,steer:0,brake:0,gas:0}
      const fb=document.createElement('canvas')
      fb.width=width;fb.height=height
      const ctx=fb.getContext('2d')
      for(let j=0;j<5;j++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        g.arrange(0,input)
        const p=model.root.position
        camera.position.set(p.x-4.13*c-6.55*s,p.y+.91,p.z+4.13*s-6.55*c)
        camera.lookAt(p.x,p.y+1.08,p.z)
        camera.near=.086;camera.fov=fov
        camera.setViewOffset(width,height,-width*right,-height*down,width,height)
        camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
        stage.draw()
      }
      ctx.drawImage(canvas,0,0,width,height)
      camera.clearViewOffset()
      return fb.toDataURL('image/webp',.88).split(',')[1]
    },{width,height,fov,right,down})
    const data=Buffer.from(result,'base64')
    writeFileSync(out+'/'+name+'.webp',data)
    console.log(name,width,height,data.length)
  }
})
