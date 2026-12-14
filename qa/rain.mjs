import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Sample the same canvas immediately after submission. Only the falling
// water changes. Windshield beads, wet asphalt, ripples and lights stay put.
await inspect('rain',async({shot,page,log})=>{
  log.rows=[]
  for(const name of ['at335rain','at520nightrain','at400raincockpit','at1466rain','at1466nightrain','at1488nightrainhood','thiersnightrain']){
    await shot(name)
    const result=await page.evaluate(async()=>{
      const {stage}=window.langeais,{canvas,shower}=stage
      const {width:w,height:h}=canvas
      const frame=document.createElement('canvas')
      frame.width=w;frame.height=h
      const ctx=frame.getContext('2d',{willReadFrequently:true})
      const read=async visible=>{
        shower.mesh.visible=visible
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.draw()
        ctx.drawImage(canvas,0,0)
        return {image:ctx.getImageData(0,0,w,h).data,calls:stage.stats.calls}
      }
      const compare=(a,b)=>{
        let changed=0,under=0,top=0,max=0
        for(let i=0;i<a.image.length;i+=4){
          const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
          if(d>max)max=d
          if(d<=6)continue
          if(i/(4*w*h)>.84)under++
          if(i/(4*w*h)<.36)top++
          changed++
        }
        return {changed,under,top,max}
      }
      const a=await read(false),b=await read(true)
      const c=await read(true)
      const t=stage.time
      stage.time+=.044
      shower.update(.044)
      stage.time=t // Keep the river and reflections at the same instant.
      const d=await read(true)
      // Emulate a level immediately above the whole frustum to isolate
      // the same exclusion used under the real bridge and railway.
      shower.level.value=stage.camera.position.y+100
      for(const edge of shower.edges)edge.value.set(0,-80,0)
      const e=await read(true)
      shower.update(.044)
      return {delta:b.calls-a.calls,...compare(a,b),static:compare(b,c).changed,
        motion:compare(c,d).changed,covered:compare(a,e).changed}
    })
    log.rows.push({name,...result})
    console.log(name,result)
    assert.equal(result.delta,1)
    assert.ok(result.changed>400&&result.changed<95000)
    assert.ok(result.motion>500,'Streaks should move')
    assert.ok(result.static<25,'Streaks moved without a new pose')
    assert.ok(result.covered<25,'Rain visible under the deck')
    if(name.includes('cockpit'))assert.ok(result.under<24,'Rain in front of the dash')
  }
})
