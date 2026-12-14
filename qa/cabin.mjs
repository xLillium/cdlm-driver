import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Toggle only the RIVE's articulated interior. Compare the same physical
// pose on two fresh device frames, including both steering locks. The CPU
// position reference in vehicle/rig.test.js covers every transformed vertex.
await inspect('cabin',async({page,out,log,width,height,shot})=>{
  const names=process.argv.slice(2)
  if(!names.length)names.push('title','at335','at335photo','at335cockpit','at1334','thiers','at1466','at1466photo',
    'at1466cockpit','at1466walk','at1466nightcockpit','at1488nightrainhood','motte','at1125raincockpit')
  log.rows=[]
  for(const name of names){
    await shot(name)
    for(const steer of name.includes('cockpit')?[-.635,0,.635]:[.39]){
      const row=await page.evaluate(async steer=>{
        const {stage,car,model,walk}=window.langeais,{canvas}=stage
        car.steer=steer;car.brake=.64
        model.update(car,0)
        model.ground(window.langeais.net)
        const {width:w,height:h}=canvas
        const read=async on=>{
          model.cabin.enable(on)
          await new Promise(resolve=>requestAnimationFrame(resolve))
          stage.draw()
          const frame=document.createElement('canvas')
          frame.width=w;frame.height=h
          const ctx=frame.getContext('2d',{willReadFrequently:true})
          ctx.drawImage(canvas,0,0)
          return {image:ctx.getImageData(0,0,w,h).data,frame,stats:stage.stats}
        }
        const a=await read(false),b=await read(true)
        let changed=0,large=0,total=0,peak=0
        for(let i=0;i<a.image.length;i+=4){
          const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
          total+=d
          if(d>peak)peak=d
          if(d>3)changed++
          if(d>15)large++
        }
        const r={changed,large,mean:total/(w*h),peak,draws:a.stats.calls-b.stats.calls,tris:b.stats.tris-a.stats.tris}
        if(large>20||steer>.5||walk.active)r.captures=[a.frame.toDataURL(),b.frame.toDataURL()]
        return r
      },steer)
      if(row.captures){
        for(const [i,data] of row.captures.entries())
          writeFileSync(out+'/'+name+'-'+steer+'-'+i+'.png',Buffer.from(data.split(',')[1],'base64'))
        delete row.captures
      }
      console.log(name,steer,row.draws,'fewer draws,',row.tris,'triangle change,',row.changed,row.large,row.peak,row.mean.toFixed(5))
      log.rows.push({name,steer,...row})
    }
  }
  assert.ok(log.rows.every(r=>r.mean<.004&&r.large<width*height*.00005))
  assert.ok(log.rows.every(r=>r.draws>=0))
  if(!process.argv.slice(2).length)assert.ok(log.rows.some(r=>r.draws>=20))
})
