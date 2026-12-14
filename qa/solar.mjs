import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Reattach the original, per-building depth meshes to compare against
// the joined map. The street, lights and every moving object stay still.
process.env.QA_PARAM=(process.env.QA_PARAM||'')+'&solar=inspect'
await inspect('solar',async({shot,page,log,out})=>{
  const names=process.argv.slice(2)
  if(!names.length){
    names.push('at0','at195','at335','at415','at520','at675','at745','at866','at920','at1010',
      'mairie','cinema','cinemanightrain','gare','motte','mottewalk','thiers','mairiewalk',
      'at1305nightrain','at1488nightrainhood','at1510dusk','at1466photo','at1432cockpit')
    for(let i=1060;i<=1565;i+=10)names.push('at'+i)
  }
  log.rows=[]
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async()=>{
      const {stage}=window.langeais,{canvas,solar,renderer}=stage
      const {width:w,height:h}=canvas
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const read=async(active)=>{
        solar.enable(active)
        const frame=document.createElement('canvas')
        frame.width=w;frame.height=h
        const ctx=frame.getContext('2d',{willReadFrequently:true})
        await next()
        stage.draw()
        await next()
        const backend=renderer.backend
        const original=backend.draw
        let casters=0,triangles=0
        try{
          backend.draw=function(ro,info,...args){
            const n=info.render.triangles
            const r=original.call(this,ro,info,...args)
            if(ro.camera===stage.sun.shadow.camera){casters++;triangles+=info.render.triangles-n}
            return r
          }
          stage.draw()
        }finally{backend.draw=original}
        ctx.drawImage(canvas,0,0)
        return {image:ctx.getImageData(0,0,w,h).data,frame,stats:stage.stats,casters,triangles}
      }
      const a=await read(false),b=await read(true)
      let changed=0,peak=0,total=0,error=0
      for(let i=0;i<a.image.length;i+=4){
        const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
        total+=a.image[i+1]
        if(d>peak)peak=d
        error+=d
        if(d>3)changed++
      }
      if(total<w*h)throw Error('Empty frame')
      const row={before:a.casters,after:b.casters,from:a.triangles,to:b.triangles,
        calls:b.stats.calls-a.stats.calls,changed,peak,error:error/(w*h)}
      if(changed>100||peak>60)row.captures=[a.frame.toDataURL(),b.frame.toDataURL()]
      return row
    })
    if(result.captures){
      console.log(name,result.changed,result.peak,result.error)
      for(const [i,data] of result.captures.entries())writeFileSync(out+'/'+name+'-'+i+'.png',Buffer.from(data.split(',')[1],'base64'))
      delete result.captures
    }
    log.rows.push({name,...result})
  }
  const total=k=>log.rows.reduce((sum,r)=>sum+r[k],0)
  console.log(log.rows.length,'matched views,',total('changed'),'pixels over 3 levels,',total('before')-total('after'),
    'bindings avoided,',total('calls'),'change in draw count, max error',Math.max(...log.rows.map(r=>r.error)))
  for(const row of log.rows){
    assert.equal(row.from,row.to,row.name+' changed the casting triangles')
    assert.equal(row.changed,0,row.name+' changed a visible shadow')
  }
})
