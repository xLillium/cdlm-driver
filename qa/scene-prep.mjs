import assert from 'node:assert/strict'
import {inspect} from './session.mjs'

// Instrument actual game draws. Chromium quantizes the clock to 0.1 ms,
// so report the sum across many frames, never a single per-draw reading.
// Count callbacks in a separate pass with no clock in the inner loop.
await inspect('scene-prep',async({page,log})=>{
  const args=process.argv.slice(2)
  log.views=await page.evaluate(async list=>{
    const game=window.langeais,{stage}=game,{renderer}=stage
    const nodes=renderer._nodes,frame=nodes.nodeFrame
    const init=nodes.needsRefresh,run=nodes.updateForRender,update=frame.updateNode
    const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const result=[]
    const input={steer:0,lookX:0,lookY:0,brake:0,gas:0}
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
    const frames=180
    for(const name of list){
      await game.setShot(name)
      const tick=async()=>{
        await raf()
        game.render(.008,input)
      }
      const cached=new WeakSet()
      const band=()=>({ms:0,draws:0,all:0,object:0,render:0,frame:0})
      const reused=band(),full=band()
      let current=null
      try{
        nodes.needsRefresh=function(o){
          const mode=init.call(this,o)
          if(mode===1)cached.add(o)
          else cached.delete(o)
          return mode
        }
        nodes.updateForRender=function(o){
          const row=cached.has(o)?reused:full
          const t=performance.now()
          run.call(this,o)
          row.ms+=performance.now()-t
          row.draws++
        }
        for(let i=0;i<32;i++)await tick()
        reused.ms=full.ms=reused.draws=full.draws=0
        for(let i=0;i<frames;i++)await tick()
        nodes.updateForRender=function(o){
          const prev=current
          current=cached.has(o)?reused:full
          try{run.call(this,o)}finally{current=prev}
        }
        frame.updateNode=function(node){
          if(current){
            current.all++
            current[node.updateType]++
          }
          return update.call(this,node)
        }
        for(let i=0;i<12;i++)await tick()
      }finally{
        nodes.updateForRender=run;nodes.needsRefresh=init;frame.updateNode=update
      }
      const rate=row=>({
        meanUs:1000*row.ms/frames,draws:row.draws/frames,
        callbacks:row.all/12,object:row.object/12,render:row.render/12,frame:row.frame/12
      })
      result.push({name,frames,reused:rate(reused),full:rate(full)})
    }
    return result
  },args.length?args:['at1180nightraincockpit','at1420nightraincockpit','at1466','at335','thiers'])
  for(const {name,reused:r,full:f} of log.views){
    console.log(name,r.draws.toFixed(1),'reused draws',r.callbacks.toFixed(1),'updates',r.meanUs.toFixed(1),
      'µs',f.draws.toFixed(1),'other draws',f.callbacks.toFixed(1),'updates',f.meanUs.toFixed(1),'µs')
    assert.ok(r.draws&&r.meanUs>0&&f.meanUs>0)
  }
})
