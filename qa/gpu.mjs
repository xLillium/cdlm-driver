// GPU timestamp queries run separately from the pacing gate. Resolving a
// query can itself delay the next frame. Durations exclude browser/compositor.
import {chromium} from 'playwright'
import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const env=process.env,out=env.QA_OUT||'qa/tmp/gpu'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chromium',headless:true,args:[
  '--enable-gpu','--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[],frozen=env.QA_FROZEN==='1'
page.on('pageerror',e=>errors.push(e.stack))
page.on('console',m=>{if(m.type()==='error'||frozen&&m.type()==='warning')errors.push(m.text())})
try{
  await page.goto((env.QA_URL||'http://127.0.0.1:5188/')+'?qa&timings&'+(env.QA_PARAM||''),{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.langeais||window.loadError,null,{timeout:165000})
  const err=await page.evaluate(()=>window.loadError)
  if(err)throw Error(err)
  const shots=process.argv.slice(2)
  if(frozen)await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.settings.traffic=false;g.settings.hud=false
    g.stage.wind.speed.value=0
  })
  for(const name of (shots.length?shots:['at335gps','at1466','thiers','at1464nightrain'])){
    const result=await page.evaluate(async({name,n,frozen,reflections})=>{
      const g=window.langeais,{stage}=g,{renderer:r}=stage,{backend:b}=r
      const hold=window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      if(frozen)stage.time=14
      if(reflections&&stage.coach)stage.coach.last=-Infinity
      await g.setShot(name)
      if(frozen&&(name.endsWith('Tyres')||name.endsWith('Quarter'))){
        const cam=stage.camera,car=g.model.root
        const close=name.endsWith('Quarter')
        cam.position.set(...(close?[1.96,1.61,4.18]:[-3.56,.54,3.27])).applyMatrix4(car.matrixWorld)
        cam.lookAt(cam.position.clone().set(.07,close?.79:.53,.44).applyMatrix4(car.matrixWorld))
        cam.fov=48;cam.updateProjectionMatrix();cam.updateMatrixWorld()
        stage.wetStreet.update(g.model,g.car)
      }
      const loop=g.loop
      if(frozen){
        if(!stage.optics.fx||stage.backend!=='WebGPU')throw Error('WebGPU pipeline unavailable')
        // Replay the complete pass graph from one simulation tick. No car,
        // weather, sunlight or dynamic resolution step between samples.
        g.loop=()=>{
          if(g.hold)return
          // Measure worst-case shared work rather than a warmed stationary
          // probe. Keep the camera and lighting identical across variants.
          if(reflections){
            if(stage.coach)stage.coach.last=-Infinity
            if(g.cam.mode===2)g.observation.mirrors(.1)
          }
          stage.draw()
        }
      }
      const stop=+(name.match(/photo.*-stop(\d+)/)?.[1]||0)
      if(stop){
        const shot=g.observation.still
        shot.stop=stop
        shot.mm=56
        shot.automatic=false
        shot.focus=7
        shot.distance=14
      }
      const queries=b.timestampQueryPool.render
      if(!b.trackTimestamp||!queries?.trackTimestamp)throw Error('GPU timestamp queries are unavailable on '+stage.backend)
      const inspector=r.inspector,start=inspector.beginRender
      const results=[],tags=new Map()
      const beginCompute=inspector.beginCompute
      inspector.beginCompute=function(uid,nodes){
        tags.set(uid,nodes.name||'compute')
        return beginCompute.call(this,uid,nodes)
      }
      const resolve=async()=>{
        await r.resolveTimestampsAsync('render')
        if(b.timestampQueryPool.compute?.trackTimestamp)await r.resolveTimestampsAsync('compute')
      }
      inspector.beginRender=function(uid,scene,camera,rt){
        const label=scene===stage.coach?.scene?'paint':camera===stage.camera?'street':camera===stage.sun.shadow.camera?'sun':camera===stage.splits?.far.shadow.camera?'sunFar':
          camera===stage.water.image.eye?'reflection':camera===g.observation.mirrorCam?'rear':
          rt?.texture?.name||scene?.name||(!rt?'composite':'target '+rt.width+'x'+rt.height)
        tags.set(uid,label)
        return start.call(this,uid,scene,camera,rt)
      }
      try{
        await resolve()
        hold(false)
        for(let i=0;i<30;i++)await tick()
        for(let i=0;i<n;i+=12){
          hold(true)
          await resolve()
          tags.clear()
          hold(false)
          for(let j=0;j<12;j++)await tick()
          hold(true)
          await resolve()
          const frames={}
          const pools=[queries,b.timestampQueryPool.compute].filter(Boolean)
          for(const pool of pools)for(const [key,duration] of pool.timestamps){
            const label=tags.get(key)
            if(!label||duration<0||!Number.isFinite(duration))continue
            const frame=key.slice(key.lastIndexOf(':')+1)
            const item=frames[frame]??={total:0}
            item[label]=(item[label]||0)+duration
            item.total+=duration
          }
          results.push(...Object.values(frames))
        }
      }finally{inspector.beginRender=start;inspector.beginCompute=beginCompute;hold(true);g.loop=loop}
      const record={device:stage.backend,results}
      if(frozen){
        stage.draw()
        record.png=stage.canvas.toDataURL('image/png').split(',')[1]
        record.pose=[...stage.camera.matrixWorld.elements,stage.camera.fov,stage.daylight.utc,stage.rain,stage.wetness]
        record.size=[stage.canvas.width,stage.canvas.height,stage.optics.viewport.scale]
        record.samples=r.samples;record.worldTime=stage.time
        record.experiment=stage.transport
        if(reflections){
          record.reflections=location.search
          record.mirror=g.cam.mode===2
          record.faceWidth=stage.coach?.target.width
        }
      }
      return record
    },{name,n:+(env.QA_FRAMES||60),frozen,reflections:env.QA_REFLECTIONS==='1'})
    if(frozen){
      result.protocol={frames:+(env.QA_FRAMES||60),reflections:env.QA_REFLECTIONS==='1',
        cabin:env.QA_CABIN==='1',subframes:env.QA_SUBFRAMES==='1',motion:env.QA_ROLL==='1'}
      writeFileSync(out+'/'+name+'.png',Buffer.from(result.png,'base64'))
      delete result.png
    }
    writeFileSync(out+'/'+name+'.json',JSON.stringify(result,null,2))
    const groups={}
    for(const frame of result.results)for(const [k,v] of Object.entries(frame))(groups[k]??=[]).push(v)
    const times=Object.entries(groups).map(([k,a])=>{
      a.sort((x,y)=>x-y)
      return [k,+a[Math.floor(a.length*.5)].toFixed(3),+a[Math.floor(a.length*.95)].toFixed(3),a.length]
    }).sort((a,b)=>b[1]-a[1])
    if(!frozen)console.log(result.device,name,'median/p95 ms',times.filter(([,a,b])=>a+b>.015).slice(0,14))
    assert.ok(groups.total?.length)
    if(frozen)console.log(name,times[0],result.size)
  }
  if(frozen&&env.QA_ROLL==='1'){
    const driver=await build({entryPoints:['qa/pilot.mjs'],bundle:true,format:'iife',globalName:'roadTest',write:false})
    await page.addScriptTag({content:driver.outputFiles[0].text})
    const frames=[]
    const lens=env.QA_CABIN==='1'?'cockpit':''
    for(const state of ['at1423'+lens,'at1423nightrain'+lens]){
      await page.evaluate(async({state,subframes})=>{
        const g=window.langeais,{stage,car}=g
        stage.time=14
        await g.setShot(state)
        const pilot=roadTest.pilot(g.tour,car,.85,1423)
        window.transportFrame=take=>{
          let input,farUpdates=0,mirrorUpdates=0,paintUpdates=0
          for(let j=0;j<4;j++){
            input=Object.assign(g.controls.poll(),pilot(stage.wetness,[]))
            car.step(input,stage.wetness,[]);g.playTime+=1/120
            if(subframes||j===3){
              g.render(subframes?1/120:1/30,input)
              farUpdates+=+(stage.splits?.far.shadow.autoUpdate??false)
              mirrorUpdates+=+(stage.mirrorFrame===stage.frame)
              paintUpdates+=+(stage.coach?.captureFrame===stage.frame)
            }
          }
          if(take)return {farUpdates,mirrorUpdates,paintUpdates,distance:input.s,speed:car.speed,eye:stage.camera.matrixWorld.elements,fov:stage.camera.fov,
            hits:car.collisions,frame:stage.canvas.toDataURL('image/jpeg',.98).split(',')[1]}
        }
        for(let i=0;i<88;i++)window.transportFrame(false)
        // Let the GPU drain the warmup burst before the first readback.
        await stage.renderer.backend.device?.queue.onSubmittedWorkDone()
      },{state,subframes:env.QA_SUBFRAMES==='1'})
      for(let f=0;f<42;f++){
        const {frame,...pose}=await page.evaluate(()=>window.transportFrame(true))
        assert.ok(!pose.hits&&Number.isFinite(pose.speed))
        writeFileSync(out+'/drive'+String(frames.length).padStart(3,'0')+'.jpg',Buffer.from(frame,'base64'))
        frames.push(pose)
      }
    }
    writeFileSync(out+'/motion.json',JSON.stringify(frames))
  }
}finally{
  await browser.close()
  if(errors.length)console.log(errors.slice(0,4))
}
assert.equal(errors.length,0)
