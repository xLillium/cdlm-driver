import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Sample real environment changes in the car. For the control, use the
// default prefiltered lighting in exactly the same material shaders.
await inspect('coachwork',async({page,shot,log,out})=>{
  const names=process.argv.slice(2)
  if(!names.length)names.push('at335','at520photo','at1270dusk','at1334','at1466','at1466photo',
    'at1466nightrain','at1488hood','motte','thiers','at395raincockpit')
  log.rows=[]
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async()=>{
      const {stage}=window.langeais,{coach,canvas}=stage
      const {width:w,height:h}=canvas
      const {origin,town}=coach
      const count=coach.captures
      const read=async(active,force=false)=>{
        await new Promise(resolve=>requestAnimationFrame(resolve))
        coach.enabled=active
        if(force)coach.last=-Infinity
        stage.draw()
        const frame=document.createElement('canvas')
        frame.width=w;frame.height=h
        const ctx=frame.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(canvas,0,0)
        return {image:ctx.getImageData(0,0,w,h).data,frame,stats:stage.stats}
      }
      await read(false)
      const a=await read(false),b=await read(true,true),c=await read(true)
      let changed=0,repeat=0,peak=0,light=0,loss=0
      const bounds=[w,h,0,0]
      for(let i=0;i<a.image.length;i+=4){
        const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
        if(d>peak)peak=d
        if(Math.max(Math.abs(c.image[i]-b.image[i]),Math.abs(c.image[i+1]-b.image[i+1]),Math.abs(c.image[i+2]-b.image[i+2]))>5)repeat++
        if(d<=5)continue
        const x=i/4%w,y=Math.floor(i/(4*w))
        if(x<bounds[0])bounds[0]=x
        if(y<bounds[1])bounds[1]=y
        if(x>bounds[2])bounds[2]=x
        if(y>bounds[3])bounds[3]=y
        if(a.image[i+1]<b.image[i+1])light++
        else loss++
        changed++
      }
      const position=origin.value.clone().sub(stage.player.position)
      return {images:[a.frame.toDataURL(),b.frame.toDataURL()],changed,repeat,bounds,peak,light,loss,
        pulses:coach.captures-count,position:position.toArray(),tris:b.stats.tris-a.stats.tris,calls:b.stats.calls-a.stats.calls,
        local:town.nearby.length,quality:stage.quality,materials:[...coach.materials.values()].map(m=>m.name)}
    })
    for(const [i,data] of result.images.entries())writeFileSync(out+'/'+name+'-'+(i?'local':'base')+'.png',Buffer.from(data.split(',')[1],'base64'))
    delete result.images
    log.rows.push({name,...result})
    console.log(name,result.changed,result.repeat,result.bounds,result.tris,result.calls)
  }
  for(const row of log.rows){
    assert.ok(row.repeat<20,row.name+' is unstable without simulation or camera motion')
    if(row.quality==='performance'){
      assert.equal(row.changed,0)
      assert.equal(row.pulses,0)
      continue
    }
    assert.equal(row.pulses,1,row.name+' update cadence')
    assert.ok(row.tris>500)
    assert.ok(row.materials.some(m=>m.startsWith('01 ')))
    assert.ok(row.materials.some(m=>m.startsWith('13 ')))
    assert.ok(Math.hypot(row.position[0],row.position[1]-1.04,row.position[2])<.001)
    if(!row.name.includes('cockpit'))assert.ok(row.changed>900,row.name+' has no local illumination')
  }
})
