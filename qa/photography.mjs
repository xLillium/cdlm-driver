import {inspect} from './session.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'

// Compare isolated focus, exposure and aperture on a fixed in-game pose.
await inspect('photography',async({page,out,shot,log})=>{
  const rows=log.rows=[]
  const names=process.argv.slice(2)
  if(!names.length)names.push('at335photo','at1466photonightrain','thiersphotodusk','at520photorain')
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async name=>{
      const g=window.langeais,{stage}=g,{renderer,canvas}=stage
      const {lens}=stage.optics
      if(lens.fault)throw Error(lens.fault)
      const frame=document.createElement('canvas')
      const w=frame.width=canvas.width,h=frame.height=canvas.height
      const ctx=frame.getContext('2d',{willReadFrequently:true})
      const read=async(active,stop=0,focus=6.9,ev=0,kelvin=5500)=>{
        await new Promise(resolve=>requestAnimationFrame(resolve))
        lens.active=active
        lens.set(stage,{focus,mm:58,stop,kelvin,ev},7)
        stage.draw()
        ctx.drawImage(canvas,0,0)
        return ctx.getImageData(0,0,w,h).data
      }
      const record=()=>frame.toDataURL('image/png').split(',')[1]
      // Let the two sky maps settle after repositioning.
      for(let i=0;i<32;i++)stage.draw()
      const a=await read(false),b=await read(true)
      const images={neutral:record()},depths=[]
      for(const [x,y] of [[.5,.1],[.5,.5],[.5,.64],[.5,.96]]){
        depths.push(await lens.measure(renderer,x,y))
      }
      const near=await read(true,9)
      images.close=record()
      const far=await read(true,9,180)
      images.far=record()
      const repeat=await read(true,9,180)
      const darker=await read(true,0,7,-1),brighter=await read(true,0,7,1)
      const cool=await read(true,0,7,0,3200),warm=await read(true,0,7,0,8200)
      let delta=0,peak=0,change=0,lift=0,tilt=0,unstable=0
      function gap(p,q,i){
        return Math.max(Math.abs(p[i]-q[i]),Math.abs(p[i+1]-q[i+1]),Math.abs(p[i+2]-q[i+2]))
      }
      for(let i=0;i<a.length;i+=4){
        const d=gap(a,b,i)
        peak=Math.max(peak,d)
        if(d>3)delta++
        if(gap(far,near,i)>6)change++
        if(gap(far,repeat,i)>3)unstable++
        lift+=brighter[i+1]-darker[i+1]
        tilt+=(cool[i+2]-cool[i])-(warm[i+2]-warm[i])
      }
      return {images,depths,peak,delta,change,unstable,lift:lift/(w*h),tilt:tilt/(w*h),quality:stage.quality,name}
    },name)
    for(const [variant,b64] of Object.entries(result.images)){
      writeFileSync(out+'/'+name+'-'+variant+'.png',Buffer.from(b64,'base64'))
    }
    delete result.images
    rows.push(result)
    console.log(name,result.depths,result.peak,result.delta,result.change,result.unstable)
  }
  for(const {name,quality,depths,delta,change,lift,tilt,unstable} of rows){
    if(quality!=='performance')assert.ok(delta<40,name+' neutral grade drift')
    assert.ok(unstable<20,name+' frozen lens changed')
    assert.ok(lift>6&&tilt>4,name+' exposure or white balance inactive')
    assert.ok(change>15000,name+' depth of field inactive')
    assert.ok(depths.every(v=>Number.isFinite(v)&&v>0),name+' missing range')
    if(name==='at335photo'){
      assert.ok(depths[0]>75&&depths[1]>5&&depths[1]<9)
      assert.ok(depths[0]>depths[1]&&depths[1]>depths[2]&&depths[2]>depths[3])
    }
  }
})
