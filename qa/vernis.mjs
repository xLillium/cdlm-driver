import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Both frames use identical rain, sky, local reflection capture, controls
// and lens. Only the water on the RIVE is switched off for the first frame.
// Coordinates relative to the RIVE, right / up / forward, in metres.
const views={
  bonnet:[780,17.29,[-.54,1.24,2.52],[.08,.72,1.44],27],
  grille:[780,17.29,[-1.42,.97,2.93],[-.18,.64,1.58],34],
  wing:[780,null,[-1.15,1.07,2.12],[-.57,.685,1.55],32],
  door:[780,17.29,[-1.87,.74,.72],[-.86,.52,.11],31],
  handle:[780,null,[-1.64,.79,-.56],[-.86,.49,.1],30],
  deck:[780,17.29,[.52,1.18,-2.97],[-.05,.81,-1.47],30],
  roof:[780,17.29,[-.92,1.59,1.28],[0,1.22,-.16],28],
  sky:[780,17.29,[-2.94,1.08,4.78],[0,.82,.38],29],
  orbit:[780,17.29,[-21.4,24.3,32.7],[0,.85,.39],12],
  lamps:[1466,20.07,[-1.76,1.16,2.95],[-.06,.77,1.45],29],
  hood:[780,null],
  cockpit:[1180,null],
  street:[1466,null],
  dry:[780,17.29,[-2.94,1.08,4.78],[0,.82,.38],29]
}
const requested=process.argv.slice(2)
await inspect('vernis',async({page,out,shot,log})=>{
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.stage.time=0;g.stage.wind.speed.value=0
    g.settings.traffic=false;g.settings.hud=false
  })
  log.views=[]
  for(const name of requested.length?requested:Object.keys(views)){
    const view=views[name]
    assert.ok(view,'Unknown camera '+name)
    await shot('at'+view[0]+(['hood','cockpit'].includes(name)?name:'')+(name==='dry'?'':'rain'))
    const report=await page.evaluate(async({name,view})=>{
      const [m,utc,eye,aim,fov]=view
      const g=window.langeais,{stage,model,weather}=g,{camera,canvas,paintRain}=stage
      const clear=utc!==null&&utc<19
      g.lightSwitch=!clear
      if(utc!==null)weather.utc=utc
      // Clear views are taken just after the shower, with the rain off
      // but the body still beaded. The dry control has no retained water.
      if(clear)weather.rain=stage.rain=0
      stage.wetness=name==='dry'?0:clear?.78:1
      stage.time=0;stage.resetTime(weather)
      stage.optics.atmosphere.progress=-1
      if(stage.coach)stage.coach.last=-Infinity
      const pose=g.tour.at(m),c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
      const fb=document.createElement('canvas')
      fb.width=canvas.width;fb.height=canvas.height
      const ctx=fb.getContext('2d',{willReadFrequently:true})
      // Copy, never accumulate the canvas alpha over earlier captures.
      // WebGL2 can retain coverage in its direct-to-screen colour buffer.
      ctx.globalCompositeOperation='copy'
      const {width:w,height:h}=fb
      const input={lookX:0,lookY:0,steer:0,brake:0,gas:0}
      const p=model.root.position
      const site=([x,y,z])=>[p.x+x*c-z*s,p.y+y,p.z-x*s-z*c]
      for(let j=0;j<4;j++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        g.arrange(0,input)
        if(eye){
          camera.position.set(...site(eye))
          camera.lookAt(...site(aim))
          camera.near=.04;camera.fov=fov
          camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
        }
        stage.draw()
      }
      const capture=async enabled=>{
        paintRain.enabled=enabled
        paintRain.update(0,stage,0)
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.draw()
        const {calls,tris,programs}=stage.stats
        ctx.drawImage(canvas,0,0)
        const jpg=fb.toDataURL('image/jpeg',.98).split(',')[1]
        return {jpg,bytes:ctx.getImageData(0,0,w,h).data,calls,tris,programs}
      }
      const a=await capture(false),b=await capture(true),still=await capture(true)
      let changed=0,visible=0,delta=0,unstable=0,maxDelta=0,ceiling=0,cluster=0
      for(let i=0;i<b.bytes.length;i+=4){
        let diff=0
        for(let j=i;j<i+3;j++){
          diff=Math.max(diff,Math.abs(a.bytes[j]-b.bytes[j]))
          unstable+=Math.abs(b.bytes[j]-still.bytes[j])>1
        }
        if(name==='cockpit'&&diff>4){
          const x=(i/4%w)/w,y=Math.floor(i/(4*w))/h
          ceiling+=x>.41&&y<.086
          cluster+=x>.36&&x<.86&&y>.82
        }
        changed+=diff>0;visible+=diff>4;delta+=diff
        maxDelta=Math.max(maxDelta,diff)
      }
      return {name,view,width:w,height:h,quality:stage.quality,ceiling,cluster,changed,visible,maxDelta,
        meanDelta:delta/(w*h),unstable,draws:[a.calls,b.calls],triangles:[a.tris,b.tris],
        programs:[a.programs,b.programs],retained:paintRain.amount,before:a.jpg,after:b.jpg}
    },{name,view})
    for(const frame of ['before','after']){
      writeFileSync(out+'/'+name+'-'+frame+'.jpg',Buffer.from(report[frame],'base64'))
      delete report[frame]
    }
    log.views.push(report)
    console.log(name,report.visible,'pixels over four values,',report.unstable,'unstable channels,',report.draws,'draws')
    assert.equal(report.draws[0],report.draws[1])
    assert.equal(report.triangles[0],report.triangles[1])
    assert.equal(report.programs[0],report.programs[1])
    assert.equal(report.unstable,0)
    if(name==='cockpit')assert.equal(report.ceiling+report.cluster,0)
    // Repeat submissions of the same view can differ by one 8-bit step.
    if(name==='dry')assert.ok(report.retained===0&&report.maxDelta<=1)
    else assert.ok(report.visible>24)
  }
})
