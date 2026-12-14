// Inspect the HDR light reaching the RIVE independently of its BRDF.
// These readbacks are deliberately kept out of the pacing and GPU samples.
import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

await inspect('reflectors',async({page,out,log})=>{
  assert.equal(log.backend,'WebGPU')
  log.views=[]
  const names=process.argv.slice(2)
  for(const name of names.length?names:['at1466','at335dusk','at1532nightraincockpit']){
    const row=await page.evaluate(async name=>{
      const g=window.langeais,{stage,observation:o}=g,{renderer:r,coach:c}=stage
      g.hold=true;g.settings.traffic=false;stage.wind.speed.value=0;stage.time=14
      c.last=-Infinity
      await g.setShot(name)
      const capture=async (target,face=0)=>{
        const {width:w,height:h}=target
        const data=await r.readRenderTargetPixelsAsync(target,0,0,w,h,0,face)
        if(data.byteLength!==w*h*8)throw Error('Expected rgba16f')
        const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
        let raw=''
        for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768))
        return btoa(raw)
      }
      // After a teleport, allow the main shadow cameras to settle at
      // the new position. Force the identical capture on every variant.
      stage.draw();c.last=-Infinity
      r.info.reset();c.update()
      const paintDraws=r.info.render.drawCalls,paintTriangles=r.info.render.triangles
      stage.draw()
      const faces=[],reference=[]
      for(let j=0;j<6;j++)faces.push(await capture(c.target,j))
      let mirror=null,draws=0,triangles=0
      const groups={}
      if(g.cam.mode===2){
        const fn=r.renderObject
        r.renderObject=function(...args){
          const [obj,,camera,geometry,mat]=args
          if(camera===o.mirrorCam){
            const name=mat.name||obj.name||mat.type
            groups[name]=(groups[name]||0)+1
          }
          return fn.apply(this,args)
        }
        try{
          r.info.reset();o.mirrors(.1)
          draws=r.info.render.drawCalls;triangles=r.info.render.triangles
          mirror=await capture(o.mirror)
        }finally{r.renderObject=fn}
      }
      const params=new URLSearchParams(location.search)
      const offsets=[]
      if(params.has('fullReference')){
        // Independent, slow reference only. Re-render the real street from
        // the reflection origin. Do not feed this image into normal play.
        const {visible}=stage.player,{autoUpdate}=stage.sun.shadow
        const camera=c.camera,mask=camera.layers.mask
        try{
          stage.player.visible=false;stage.sun.shadow.autoUpdate=false
          camera.layers.enable(3)
          camera.update(r,stage.scene)
          for(let j=0;j<6;j++)reference.push(await capture(c.target,j))
          if(params.has('offsetReference')){
            // Measure independent incident light at the bonnet, rear deck
            // and side window instead of assuming all are at the roof.
            for(const [x,y,z] of [[0,.78,-1.61],[0,.86,1.58],[.81,1.1,.14]]){
              const centre=c.origin.value
              camera.position.set(x,y,z).applyMatrix4(stage.player.matrixWorld)
              const delta=camera.position.clone().sub(centre).toArray()
              camera.update(r,stage.scene)
              const images=[]
              for(let j=0;j<6;j++)images.push(await capture(c.target,j))
              const proxy=[]
              if(params.has('maskReference')){
                // Only proxy geometry carries the sky/solid range channel.
                camera.update(r,c.scene)
                for(let j=0;j<6;j++)proxy.push(await capture(c.target,j))
              }
              offsets.push({delta,images,proxy})
            }
          }
        }finally{
          camera.position.copy(c.origin.value)
          camera.layers.mask=mask
          stage.player.visible=visible;stage.sun.shadow.autoUpdate=autoUpdate
        }
      }
      return {faces,reference,offsets,mirror,draws,paintDraws,paintTriangles,shadowed:c.shadowed??false,near:!!stage.sun.shadow.map?.depthTexture,far:!!stage.splits?.far.shadow.map?.depthTexture,options:stage.reflections,triangles,groups,origin:c.origin.value.toArray(),faceWidth:c.target.width,
        mirrorSize:[o.mirror.width,o.mirror.height],materials:[...c.materials.values()].map(m=>[m.name,m.roughness,m.metalness,m.clearcoat,m.envMapIntensity]),
        visibleTiles:c.town.nearby.length,phase:c.phase.value,active:c.gain.value}
    },name)
    assert.ok(row.active&&row.visibleTiles)
    if(row.mirror)writeFileSync(out+'/'+name+'-mirror.f16',Buffer.from(row.mirror,'base64'))
    writeFileSync(out+'/'+name+'-cube.f16',Buffer.concat(row.faces.map(v=>Buffer.from(v,'base64'))))
    if(row.reference.length)writeFileSync(out+'/'+name+'-real.f16',Buffer.concat(row.reference.map(v=>Buffer.from(v,'base64'))))
    row.offsets.forEach(({images,proxy},i)=>{
      writeFileSync(out+'/'+name+'-offset'+i+'.f16',Buffer.concat(images.map(v=>Buffer.from(v,'base64'))))
      if(proxy.length)writeFileSync(out+'/'+name+'-proxy'+i+'.f16',Buffer.concat(proxy.map(v=>Buffer.from(v,'base64'))))
      delete row.offsets[i].images
      delete row.offsets[i].proxy
    })
    delete row.faces;delete row.reference;delete row.mirror
    log.views.push({name,...row})
    console.log(name,row.faceWidth,row.visibleTiles,row.draws,row.triangles)
  }
  assert.deepEqual(log.warnings,[])
})
