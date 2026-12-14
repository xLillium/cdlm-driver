import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import data from '../src/ephemeris.json' with {type:'json'}

// Fixed rays in Lambert coordinates. A rendered result at the wrong
// longitude, with mirrored sky UVs or with a stale camera will fail even
// if the ephemeris itself is correct.
await inspect('sky',async({page,out,log,shot})=>{
  await shot('at520nightclean')
  const captures=await page.evaluate(async controls=>{
    const g=window.langeais,{stage}=g,{camera,canvas,daylight}=stage
    const {atmosphere}=stage.optics,{celestial}=atmosphere
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const result=[]
    const paper=document.createElement('canvas')
    paper.width=paper.height=96
    const ctx=paper.getContext('2d',{willReadFrequently:true})
    const read=async()=>{
      await tick()
      stage.draw()
      ctx.drawImage(canvas,canvas.width/2-48,canvas.height/2-48,96,96,0,0,96,96)
      return ctx.getImageData(0,0,96,96).data
    }
    const compare=async(name,d,fov)=>{
      camera.fov=fov
      camera.updateProjectionMatrix()
      camera.lookAt(camera.position.clone().add(d))
      camera.updateMatrixWorld()
      const a=await read()
      const radius=celestial.size.value.clone()
      celestial.size.value.set(0,0,0,0)
      const b=await read()
      celestial.size.value.copy(radius)
      let energy=0,peak=0,cx=0,cy=0,count=0
      for(let y=0,i=0;y<96;y++)for(let x=0;x<96;x++,i+=4){
        const e=(a[i]+a[i+1]+a[i+2]-b[i]-b[i+1]-b[i+2])/3
        const u=x+.5-48,v=y+.5-48
        if(u*u+v*v>14*14||e<5)continue
        energy+=e;count++;cx+=e*u;cy+=e*v
        peak=Math.max(peak,e)
      }
      result.push({name,peak,count,energy,error:energy?Math.hypot(cx,cy)/energy:null})
    }
    camera.position.y+=120
    // Isolate the location of each point from the moving cloud pattern.
    atmosphere.cover.value=0
    const at=utc=>stage.update(0,stage.focus,{utc,rain:0})
    at(20.5)
    for(const [hip,...p] of controls)await compare('star-'+hip,camera.position.clone().fromArray(p),44)
    for(const utc of [20.5,21.5,22]){
      at(utc)
      await compare('moon-'+utc,daylight.moon,39)
    }
    at(21.5)
    stage.rain=1
    stage.optics.rain.value=stage.overcast=stage.optics.overcast.value=1
    await compare('overcast',daylight.moon,39)
    atmosphere.cover.value=1
    return result
  },data.controls)
  log.rays=captures
  console.log('Projected points',captures.map(r=>[r.name,r.count,r.error==null?null:+r.error.toFixed(2)]))
  const times=[9+20/60,14.2,16.9,17+40/60,18.16,18.5,18.75,18.86,18.94,19.1,19.34,19.5,19.8,20.05,20.5,21.5]
  const rows=log.rows=[]
  for(const name of (process.argv.length>2?process.argv.slice(2):['at335','at520-west','at1466'])){
    await shot(name.split('-')[0]+'clean')
    const frames=await page.evaluate(async({times,name})=>{
      const g=window.langeais,{stage}=g,{camera,canvas}=stage
      const result=[]
      const side=name.includes('-west')
      for(const utc of times){
        g.weather.utc=utc
        stage.resetTime(g.weather)
        for(let i=0;i<3;i++){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          g.render(.0167,{lookX:0,lookY:0})
        }
        if(side){
          camera.rotation.set(.119,1.376,0,'YXZ')
          stage.water.image.frame=-500
          await new Promise(resolve=>requestAnimationFrame(resolve))
          stage.draw()
        }
        const {daylight}=stage
        result.push({utc,angle:daylight.altitude,intensity:stage.sun.intensity,light:stage.sunVector.toArray(),
          lamps:stage.lamps.strength.value,moon:daylight.lunar,lights:g.car.lights,
          shot:canvas.toDataURL('image/jpeg',.962).split(',')[1]})
      }
      g.weather.utc=undefined
      return result
    },{times,name})
    for(const [i,{shot,...row}] of frames.entries()){
      rows.push({name,...row})
      writeFileSync(out+'/'+name+'-'+i+'.jpg',Buffer.from(shot,'base64'))
    }
    assert.ok(!frames[0].lights&&frames.at(-1).lights)
    assert.ok(frames.every(row=>row.intensity>=0&&row.intensity<5&&row.light.every(Number.isFinite)))
  }
  assert.equal(captures.at(-1).count,0,'Stars or Moon visible through a rain deck')
  for(const ray of captures.slice(0,-1)){
    assert.ok(ray.count>0&&ray.error<1.6,'Misaligned sky '+JSON.stringify(ray))
  }
  console.log('Checked',rows.length,'views across sunset')
})
