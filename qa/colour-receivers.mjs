import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Toggle only the light on the two receivers. No change of camera,
// visibility, clock, wind, material, draw pass or reflection probe.
await inspect('colour-receivers',async({page,shot,log,width,height})=>{
  assert.deepEqual([width,height],[1920,1080])
  log.rows=[]
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.settings.traffic=false;g.stage.wind.speed.value=0
  })
  for(const name of ['at1466','at1466dusk','at335','at335dusk','at1466nightrain','at335rain']){
    await shot(name+'clean')
    const row=await page.evaluate(async()=>{
      const {stage}=window.langeais
      const {colour,canvas}=stage
      const ctx=document.createElement('canvas').getContext('2d',{alpha:false,willReadFrequently:true})
      const w=ctx.canvas.width=canvas.width,h=ctx.canvas.height=canvas.height
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const read=async fields=>{
        await tick()
        const stored=fields.map(f=>colour[f].clone())
        for(const f of fields)colour[f].setScalar(0)
        try{
          stage.draw()
          ctx.drawImage(canvas,0,0)
          return ctx.getImageData(0,0,w,h).data
        }finally{fields.forEach((f,i)=>colour[f].copy(stored[i]))}
      }
      const compare=(a,b)=>{
        let count=0,above=0,below=0,deep=0,peak=0,total=0
        const rect=[w,h,0,0]
        for(let i=0;i<a.length;i+=4){
          const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
          if(d<3)continue
          const x=i/4%w,y=Math.floor(i/(4*w))
          peak=Math.max(peak,d);count++;total+=d
          rect[0]=Math.min(rect[0],x);rect[1]=Math.min(rect[1],y)
          rect[2]=Math.max(rect[2],x);rect[3]=Math.max(rect[3],y)
          if(y<360)above++
          if(y>968)below++
          if(x<647||x>1273)deep++
        }
        return {count,peak,above,below,wide:deep,mean:count?total/count:0,rect:count?rect:null}
      }
      await read([])
      const frame=await read([])
      const paint=compare(frame,await read(['enamel','shoulder']))
      const asphalt=compare(frame,await read(['asphalt']))
      const repeat=compare(frame,await read([]))
      // In rain the screen-space reflection also sees the enamel. Check
      // the direct contribution separately with the road mask disabled.
      const wetness=stage.optics.wetness.value
      let direct=paint
      if(wetness>0){
        const mask=stage.wetStreet.enabled
        const saved=mask.value
        try{
          mask.value=0
          direct=compare(await read([]),await read(['enamel','shoulder']))
        }finally{mask.value=saved}
      }
      return {wetness,paint,direct,asphalt,repeat}
    })
    log.rows.push({name,...row})
    console.log(name,row.paint.count,row.asphalt.count,'repeat',row.repeat.count)
    assert.equal(row.repeat.count,0)
    assert.ok(row.paint.count>8000)
    assert.equal(row.paint.above,0)
    assert.equal(row.direct.wide,0)
    assert.equal(row.direct.below,0)
    assert.ok(row.direct.count>8000)
    assert.equal(row.direct.above,0)
    assert.equal(row.asphalt.above,0)
    if(name.includes('rain')){
      assert.equal(row.wetness,1)
      if(name==='at1466nightrain')assert.ok(row.paint.below>0,'Expected a return from wet asphalt')
      assert.equal(row.asphalt.count,0,'Dry sheen leaked into the wet film')
    }else{
      assert.equal(row.wetness,0)
      assert.ok(row.asphalt.count>1000,'Dry road lost its grazing response')
    }
  }
})
