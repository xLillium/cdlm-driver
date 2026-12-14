import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Move the actual camera and dial assembly together, without changing their
// relative pose. Every repeated image should land on the same display pixels.
// Render the unlit dials alone so sky colour, clouds and road motion cancel.
await inspect('dials',async({page,out,log,shot})=>{
  await shot('at335cockpit')
  const rows=await page.evaluate(async()=>{
    const {stage,model}=window.langeais,{scene,camera,renderer,canvas}=stage
    const {root,screen}=model
    const {width:w,height:h}=canvas
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    const ctx=c.getContext('2d',{willReadFrequently:true})
    for(const o of scene.children)if(o!==root)o.visible=false
    root.traverse(o=>{if(o.isMesh||o.isSprite)o.visible=o===screen})
    scene.backgroundNode=null;scene.background=null;scene.environment=null;scene.environmentNode=null;scene.fogNode=null
    const a=camera.position.clone().sub(root.position)
    const capture=async (x,y,z)=>{
      root.position.set(x,y,z)
      camera.position.copy(a).add(root.position)
      await new Promise(resolve=>requestAnimationFrame(resolve))
      renderer.render(scene,camera)
      ctx.drawImage(canvas,0,0)
      return ctx.getImageData(0,0,w,h).data
    }
    await capture(0,0,0)
    const reference=await capture(0,0,0)
    let lit=0
    for(let i=0;i<reference.length;i+=4)if(reference[i]>55)lit++
    if(lit<1000)throw Error('Missing dial faces')
    const rows=[]
    for(const [x,y,z] of [[0,0,0],[.218,.133,.899],[177.456,46.21,397.365],[18.711,46.41,-42.195],
      [-3340.457,49.12,-1831.851],[2245.553,82.04,-913.881],[1772.246,55.82,32.215],[-948.125,97.96,-2442.873]]){
      const image=await capture(x,y,z)
      let changed=0,large=0,total=0,max=0
      for(let i=0;i<image.length;i+=4){
        const d=Math.max(Math.abs(image[i]-reference[i]),Math.abs(image[i+1]-reference[i+1]),Math.abs(image[i+2]-reference[i+2]))
        if(d>3)changed++
        if(d>30)large++
        total+=d
        if(d>max)max=d
      }
      const row={x,y,z,changed,large,max,total,lit}
      if(rows.length===4)row.jpg=c.toDataURL('image/jpeg',.98)
      rows.push(row)
    }
    return rows
  })
  for(const row of rows){
    if(row.jpg){
      writeFileSync(out+'/dials.jpg',Buffer.from(row.jpg.split(',')[1],'base64'))
      delete row.jpg
    }
    console.log(row.x,row.changed,'changed,',row.large,'over 30 levels, peak',row.max,'sum',row.total)
  }
  log.rows=rows
  assert.ok(rows.every(r=>r.total<1&&r.lit>1000))
})
