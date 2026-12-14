import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Toggle between the original Blender nodes and shared surfaces without
// moving the camera. Include the sky, shadows and the two auxiliary views.
const group=process.env.QA_PAIR||'details'
process.env.QA_PARAM=(process.env.QA_PARAM||'')+'&details='+group
await inspect('details',async({shot,page,log,out})=>{
  const names=process.argv.slice(2)
  if(!names.length){
    names.push('at0','at195','at335','at415','at520','at675','at745','at866','at920','at1010',
      'mairie','cinema','cinemanightrain','gare','motte','mottewalk','thiers','mairiewalk',
      'at1305nightrain','at1488nightrainhood','at1510dusk','at1466photo','at1432cockpit',
      'at335cockpit','at1215cockpit','at1334cockpit','thiersnightrain','at1466nightrain')
    for(let i=1060;i<=1565;i+=10)names.push('at'+i)
  }
  log.group=group==='details'?'details':'architecture'
  log.rows=[]
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async group=>{
      const {stage,observation}=window.langeais,{canvas,renderer}=stage
      const {width:w,height:h}=canvas
      const read=async(active)=>{
        stage[group].enable(active)
        const frame=document.createElement('canvas')
        frame.width=w;frame.height=h
        const ctx=frame.getContext('2d',{willReadFrequently:true})
        await new Promise(resolve=>requestAnimationFrame(resolve))
        const backend=renderer.backend
        const original=backend.draw
        let draws=0
        try{
          backend.draw=function(ro,info,...args){
            draws++
            return original.call(this,ro,info,...args)
          }
          renderer.info.reset()
          stage.inFrame=true
          observation.mirrors(1)
          stage.water.image.frame=-500
          stage.draw()
        }finally{backend.draw=original}
        ctx.drawImage(canvas,0,0)
        return {image:ctx.getImageData(0,0,w,h).data,frame,stats:stage.stats,draws}
      }
      const a=await read(false),b=await read(true)
      let changed=0,large=0,peak=0,total=0,error=0
      for(let i=0;i<a.image.length;i+=4){
        const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
        total+=a.image[i+1]
        if(d>peak)peak=d
        error+=d
        if(d>3)changed++
        if(d>16)large++
      }
      if(total<w*h)throw Error('Empty frame')
      const row={before:a.draws,after:b.draws,from:a.stats.tris,to:b.stats.tris,
        calls:b.stats.calls-a.stats.calls,changed,large,peak,error:error/(w*h)}
      if(large>10||changed>100)row.captures=[a.frame.toDataURL(),b.frame.toDataURL()]
      return row
    },log.group)
    if(result.captures){
      console.log(name,result.changed,result.large,result.peak,result.error)
      for(const [i,data] of result.captures.entries())writeFileSync(out+'/'+name+(i?'-after.png':'-before.png'),Buffer.from(data.split(',')[1],'base64'))
      delete result.captures
    }
    log.rows.push({name,...result})
  }
  const total=k=>log.rows.reduce((sum,r)=>sum+r[k],0)
  console.log(log.rows.length,'matched views,',total('changed'),'pixels over 3 levels,',total('before')-total('after'),
    'bindings avoided,',total('calls'),'change in draw count, max error',Math.max(...log.rows.map(r=>r.error)))
  for(const row of log.rows){
    assert.equal(row.from,row.to,row.name+' changed the triangles')
    assert.ok(row.large<=10&&row.error<.0005,row.name+' changed appearance')
  }
})
