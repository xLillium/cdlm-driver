import assert from 'node:assert/strict'
import {inspect} from './session.mjs'

// A diagnostic run, separate from the uninstrumented driving test. Collect
// actual writes to the lamp table, including mist and reflection cameras.
// Then replay just those uploads on the same buffers. CPU submission time
// excludes scene traversal, GPU execution and presentation.
await inspect('light-transfers',async({page,log})=>{
  const args=process.argv.slice(2)
  log.views=await page.evaluate(async list=>{
    const game=window.langeais,{stage}=game,{renderer,passing}=stage
    const backend=renderer.backend
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
    const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const result=[]
    const input={steer:0,lookX:0,lookY:0,brake:0,gas:0}
    const clock=async writes=>{
      // Give both runs approximately the same total number of writes
      // before dividing the time by the number of frame-sized batches.
      if(!writes.length)return null
      const repeats=Math.ceil(1600/writes.length),us=[]
      for(let i=0;i<34;i++){
        await raf()
        const start=performance.now()
        for(let j=0;j<repeats;j++){
          for(let k=0;k<writes.length;k++)backend.updateBinding(writes[k])
        }
        const dt=performance.now()-start
        if(backend.isWebGPUBackend)await backend.device.queue.onSubmittedWorkDone()
        else backend.gl.finish()
        if(i>=9)us.push(1000*dt/repeats)
      }
      const ordered=us.slice().sort((a,b)=>a-b)
      return {repeats,medianUs:ordered[12],p90Us:ordered[22],us}
    }
    for(const name of list){
      await game.setShot(name)
      for(let i=0;i<4;i++){await raf();game.render(.016,input)}
      const render=renderer.render,draw=backend.draw,update=backend.updateBinding
      const data={name,passes:{},writes:0,bytes:0,draws:0,receivers:0}
      const writes=[]
      let current=null
      function pass(label){
        return data.passes[label]??={viewLayouts:0,tableWrites:0,vertexWrites:0,totalBuffers:0}
      }
      const lamp=w=>w.isNodeUniformBuffer&&(w.nodeUniform===passing.table||w.nodeUniform===passing.airTable)
      try{
        renderer.render=function(scene,camera,...args){
          const saved=current
          current=pass(camera===stage.camera?'main':camera===game.observation.mirrorCam?'rear':
            camera===stage.sun.shadow.camera?'sun':camera===stage.water?.image.eye?'water':'other')
          try{return render.call(this,scene,camera,...args)}finally{current=saved}
        }
        const layouts=new Map()
        backend.draw=function(ro,...args){
          const row=current||pass('outside')
          if(!layouts.has(row))layouts.set(row,new Set())
          const seen=layouts.get(row)
          let uses=false
          for(const set of ro.getBindings())for(const w of set.bindings){
            if(lamp(w))uses=true
            if(w.isNodeUniformsGroup&&w.groupNode.name==='render')seen.add(w)
          }
          row.viewLayouts=seen.size
          if(uses)data.receivers++
          data.draws++
          return draw.call(this,ro,...args)
        }
        backend.updateBinding=function(binding,...args){
          const row=current||pass('outside')
          row.totalBuffers++
          if(lamp(binding)){
            if(binding.updateRanges.length)throw Error('Replay requires full lamp uploads')
            writes.push(binding)
            data.writes++
            data.bytes+=binding.buffer.byteLength
            row.tableWrites++
            if(binding.nodeUniform===passing.airTable)row.vertexWrites++
          }
          return update.call(this,binding,...args)
        }
        await raf()
        game.car.x+=.10;game.car.yaw+=.15
        game.render(.016,input)
      }finally{
        renderer.render=render
        backend.draw=draw
        backend.updateBinding=update
      }
      data.cars=passing.count.value
      data.time=await clock(writes)
      result.push(data)
    }
    return result
  },args.length?args:['at1180nightraincockpit','at1420nightraincockpit','at1466','at335','thiers'])
  for(const view of log.views){
    const {name,draws,receivers,writes,bytes,time,passes}=view
    console.log(name,draws,'draws',receivers,'receivers',passes.main.viewLayouts,'layouts',writes,'writes',bytes,'bytes',time?.medianUs.toFixed(2),'µs')
    assert.ok(draws>=receivers&&receivers>0&&writes>0)
    assert.ok(time.medianUs>0)
    if(process.env.QA_CHECK_SHARED==='1')for(const p of Object.values(passes)){
      assert.ok(p.tableWrites-p.vertexWrites<=1,`${name} has duplicated surface uploads`)
    }
  }
})
