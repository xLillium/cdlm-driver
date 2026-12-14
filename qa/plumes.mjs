import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Use the normal 120 Hz car step to pull away on the deck. Keep the
// driver input repeatable without forcing wheel state or emitting particles.
await inspect('plumes',async({page,shot,out,log})=>{
  log.rows=[]
  log.quality=await page.evaluate(()=>window.langeais.stage.quality)
  const advance=async (name,frames,input={})=>{
    const row=await page.evaluate(async({frames,input})=>{
      const g=window.langeais,{stage,controls,car}=g
      const {mist}=stage
      const poll=controls.poll
      controls.poll=()=>({steer:0,lookX:0,lookY:0,gas:0,brake:0,hand:0,...input})
      try{
        for(let i=0;i<frames;i++){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          g.hold=false
          g.loop(g.last+1000/60)
          g.hold=true
        }
      }finally{controls.poll=poll;g.hold=true}
      const mask=mist.alpha.value,drops=mist.spray.mesh.visible
      const canvas=stage.canvas,w=canvas.width,h=canvas.height
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
      ctx.canvas.width=w;ctx.canvas.height=h
      const read=async render=>{
        await new Promise(resolve=>requestAnimationFrame(resolve))
        mist.alpha.value=render?mask:0
        mist.spray.mesh.visible=drops&&render
        if(stage.quality==='performance')mist.preview.visible=render&&mist.pool.count>0
        stage.draw()
        ctx.drawImage(canvas,0,0)
        return ctx.getImageData(0,0,w,h).data
      }
      // Resolve auxiliary views for this pose before comparing. Hold the
      // same pose for one more identical draw to catch temporal artefacts.
      await read(false)
      const a=await read(false),b=await read(true),c=await read(true)
      let repeat=0
      let changed=0,peak=0,top=0,xmin=w,ymin=h,xmax=0,ymax=0
      for(let i=0;i<a.length;i+=4){
        const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
        if(Math.max(Math.abs(c[i]-b[i]),Math.abs(c[i+1]-b[i+1]),Math.abs(c[i+2]-b[i+2]))>=5)repeat++
        if(d>peak)peak=d
        if(d<5)continue
        const x=i/4%w,y=Math.floor(i/(4*w))
        if(x<xmin)xmin=x
        if(x>xmax)xmax=x
        if(y<ymin)ymin=y
        if(y>ymax)ymax=y
        if(y<h*.42)top++
        changed++
      }
      const counts=[0,0,0]
      for(const puff of mist.pool.particles)if(puff.age<puff.life)counts[puff.kind]++
      return {counts,repeat,fans:drops?mist.spray.mesh.geometry.instanceCount:0,speed:+(car.speed*3.6).toFixed(2),skid:+car.skid.toFixed(2),total:mist.pool.count,
        gap:Math.max(...g.model.wheels.map(w=>Math.abs(w.gap))),changed,top,peak,
        bounds:[xmin,ymin,xmax,ymax],hits:car.collisions}
    },{frames,input})
    await page.screenshot({path:out+'/'+name+'.jpg',quality:96})
    log.rows.push({name,...row})
    console.log(name,row.counts,row.speed,row.changed,row.top,row.peak,row.bounds)
    return row
  }
  await page.evaluate(()=>window.langeais.settings.traffic=false)
  const gas={gas:1},brake={brake:1}
  await shot('at385rainclean')
  await advance('rest',0)
  await advance('trickle',58,gas)
  await advance('spray',123,gas)
  await advance('brake',24,brake)
  await advance('stop',260,{hand:1})
  await shot('at385nightrainclean')
  await advance('night',186,gas)
  await advance('nightBrake',22,brake)
  await shot('at385clean')
  await advance('cruise',137,gas)
  await advance('smoke',46,{hand:1})
  await advance('clear',124,{})
  await shot('at395raincockpitclean')
  await advance('cockpit',154,gas)
  for(const row of log.rows){
    assert.equal(row.hits,0)
    assert.ok(row.repeat<20,row.name+' changed without advancing the simulation')
    assert.ok(row.gap<.012)
    const show=['spray','brake','night','nightBrake','smoke'].includes(row.name)
    if(row.name==='smoke'||log.quality==='performance')assert.equal(row.fans,0)
    else if(show)assert.ok(row.fans>8&&row.fans<=row.counts[0])
    if(row.name==='stop')assert.equal(row.speed,0)
    if(show){
      assert.ok(row.counts[row.name==='smoke'?1:0]>10)
      assert.ok(row.changed>900,row.name+' is missing')
      assert.ok(row.top<20,row.name+' plume above the bridge horizon')
    }
    if(['rest','cruise','clear','stop'].includes(row.name)){
      assert.equal(row.total,0)
      assert.equal(row.changed,0)
    }
    if(row.name==='cockpit')assert.ok(row.changed<200,'Mist obscures driver view')
  }
})
