import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Draw identical, paused views with the acceleration off and on. Read
// immediately after submission so preserved drawing buffers are unnecessary.
// Wait a new device frame between submissions to force the scene pass.
await inspect('visibility',async({shot,page,log,out})=>{
  const names=process.argv.slice(2)
  if(!names.length){
    names.push('at0','at195','at335','at520','at675','at745','at866','at920','at1010',
      'at335cockpit','at1125cockpit','mottecockpit','gareraincockpit','cinemacockpit','at1506nightcockpit',
      'mairie','cinema','cinemanightrain','gare','motte','mottewalk','thiers','mairiewalk',
      'at1305nightrain','at1488nightrainhood','at1510dusk','at1466photo','at1432cockpit')
    for(let i=1060;i<=1565;i+=10)names.push('at'+i)
  }
  log.rows=[]
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async()=>{
      const {stage,observation}=window.langeais,{canvas,visibility}=stage
      const instancesOnly=new URLSearchParams(location.search).has('instances')
      const {width:w,height:h}=canvas
      // Restore resident indices after drawing the baseline through the
      // independent packed path. This catches missing or reordered draws,
      // including a partial final section of a façade that leaves the view.
      const lists=[]
      if(!instancesOnly)for(const m of [...stage.surfaces,...stage.architecture]){
        if(!m.runs)continue
        lists.push([m,m.runs])
        m.runs=null
        m.active.length=0
      }
      const read=async enabled=>{
        stage.cullInstances(enabled)
        visibility.enabled=instancesOnly||enabled
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.renderer.info.reset()
        stage.inFrame=true
        observation.mirrors(1)
        stage.water.image.frame=-500
        stage.draw()
        const frame=document.createElement('canvas')
        frame.width=w;frame.height=h
        const ctx=frame.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(canvas,0,0)
        return {image:ctx.getImageData(0,0,w,h).data,frame,stats:stage.stats}
      }
      const a=await read(false)
      for(const [m,runs] of lists){
        m.runs=runs
        const index=m.geometry.index,n=m.geometry.drawRange.count
        if(!n)continue
        for(const t of m.tiles){
          if(t.firstIndex>=n)break
          index.array.set(t.indices,t.firstIndex)
        }
        index.clearUpdateRanges()
        index.addUpdateRange(0,n)
        index.needsUpdate=true
      }
      const b=await read(true)
      let changed=0,peak=0,total=0
      const bounds=[w,h,0,0]
      for(let i=0;i<a.image.length;i+=4){
        const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]))
        total+=a.image[i+1]
        if(d>peak)peak=d
        if(d<4)continue
        const x=i/4%w,y=Math.floor(i/(4*w))
        if(x<bounds[0])bounds[0]=x
        if(y<bounds[1])bounds[1]=y
        if(x>bounds[2])bounds[2]=x
        if(y>bounds[3])bounds[3]=y
        changed++
      }
      if(total<w*h)throw Error('Empty frame')
      const row={staticBatches:lists.length,before:a.stats.tris,after:b.stats.tris,calls:a.stats.calls-b.stats.calls,
        changed,peak,hidden:a.stats.tris-b.stats.tris,active:visibility.count}
      if(changed>0){
        row.bounds=bounds
        row.captures=[a.frame.toDataURL(),b.frame.toDataURL()]
      }
      return row
    })
    if(result.captures){
      console.log(name,result.changed,result.peak,result.bounds)
      for(const [i,data] of result.captures.entries())writeFileSync(out+'/'+name+'-'+i+'.png',Buffer.from(data.split(',')[1],'base64'))
      delete result.captures
    }
    log.rows.push({name,...result})
  }
  const total=k=>log.rows.reduce((sum,r)=>sum+r[k],0)
  console.log(log.rows.length,'matched views',total('changed'),'pixels over 3 levels,',total('hidden'),'triangles avoided,',-total('calls'),'change in draw count')
  if(new URLSearchParams(log.params).has('instances')){
    assert.ok(log.rows.every(r=>r.calls>=0&&r.hidden>=0),'Extra instance submissions')
    if(!process.argv.slice(2).length)assert.ok(total('calls')>0)
  }
  assert.equal(total('changed'),0,'Hidden geometry affected the image')
})
