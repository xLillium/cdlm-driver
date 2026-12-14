import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Both rendering paths use the same actors, pose and skeleton. Include a
// controlled view of each car from the front and back and also real traffic.
await inspect('traffic-draw',async({shot,page,log,out})=>{
  const rows=log.rows=[]
  const ids=['traffic','estate','city','van']
  for(const name of ['at335','at335nightrain','at1180','at1466night','at1334cockpit']){
    await shot(name)
    for(const id of name.startsWith('at335')?ids:[null]){
      for(const front of id?[false,true]:[false]){
        const row=await page.evaluate(async({id,front})=>{
          const g=window.langeais,{stage,civilians,car}=g
          if(id){
            const p=g.tour.at(343)
            const a={...p,id,yaw:p.yaw+(front?Math.PI-.17:.28),brake:.76,paint:0x922539,speed:14,steer:.215,active:true}
            const b={...g.tour.at(352),id,brake:0,paint:0x355649,speed:6,steer:-.36,active:true}
            b.x+=Math.cos(b.yaw)*-2.95;b.z+=Math.sin(b.yaw)*2.95
            civilians.update(.023,car,{near:[a,b]})
          }
          const count=civilians.active.size
          if([...civilians.active.values()].some(m=>!m.finish))throw Error('Missing traffic finish')
          const {canvas}=stage,{width:w,height:h}=canvas
          const read=async on=>{
            civilians.useBatches(on)
            await new Promise(resolve=>requestAnimationFrame(resolve))
            stage.draw()
            const frame=document.createElement('canvas')
            frame.width=w;frame.height=h
            const ctx=frame.getContext('2d',{willReadFrequently:true})
            ctx.drawImage(canvas,0,0)
            return {rgba:ctx.getImageData(0,0,w,h).data,frame,stats:stage.stats}
          }
          const a=await read(false),b=await read(true)
          let peak=0,large=0,changed=0,total=0
          for(let i=0;i<a.rgba.length;i+=4){
            const d=Math.max(Math.abs(a.rgba[i]-b.rgba[i]),Math.abs(a.rgba[i+1]-b.rgba[i+1]),Math.abs(a.rgba[i+2]-b.rgba[i+2]))
            if(d>peak)peak=d
            if(d>3)changed++
            if(d>15)large++
            total+=d
          }
          const result={count,changed,large,mean:total/(w*h),peak,draws:a.stats.calls-b.stats.calls,tris:b.stats.tris-a.stats.tris}
          if(large||changed>5||id==='city')result.img=[a.frame.toDataURL(),b.frame.toDataURL()]
          return result
        },{id,front})
        const label=name+(id?'-'+id+(front?'-front':'-back'):'')
        if(row.img){
          for(const [i,data] of row.img.entries())writeFileSync(out+'/'+label+'-'+i+'.png',Buffer.from(data.split(',')[1],'base64'))
          delete row.img
        }
        console.log(label,row.count,'cars,',row.draws,'fewer draws,',row.tris,'extra tris,',row.changed,row.large,row.peak,row.mean.toFixed(5))
        rows.push({label,...row})
      }
    }
  }
  assert.ok(rows.every(r=>r.mean<.0001&&r.large===0&&r.changed<=5&&r.tris===0))
  assert.ok(rows.some(r=>r.draws>=6))
})
