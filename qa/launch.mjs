import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Input-to-first-submission and the initial run of presentation intervals.
// Send input at the earliest opportunity after the title becomes interactive.
await inspect('launch', async ({page,log})=>{
  const count=+(process.env.QA_FRAMES || 180)
  await page.evaluate(count=>{
    const g=window.langeais, frames=[]
    const loop=g.loop.bind(g)
    let key=Infinity
    window.take=new Promise(resolve=>{
      addEventListener('keydown',e=>{ key=e.timeStamp },{capture:true,once:true})
      g.loop=t=>{
        const begin=performance.now()
        loop(t)
        if(begin<key)return
        frames.push([t-key,begin-key,performance.now()-begin])
        if(frames.length===count){
          g.loop=loop
          resolve({frames,state:g.diagnostics()})
        }
      }
    })
  }, count)
  if (process.env.QA_WAIT) await page.waitForTimeout(+process.env.QA_WAIT)
  await page.keyboard.press('Enter')
  const {frames,state}=await page.evaluate(()=>window.take)
  const firstMs=frames[0][1]+frames[0][2]
  const intervals=frames.slice(1).map((a,i)=>a[0]-frames[i][0])
  const late=intervals.filter(ms=>ms>1000/60)
  const format=x=>Math.round(x*100)/100
  const metrics={firstSubmit:format(firstMs),cpu:format(frames[0][2]),late:late.length,
    count:intervals.length,worst:format(Math.max(...intervals)),audio:state.audio}
  Object.assign(log,{metrics,frames})
  console.log(metrics)
  assert.equal(state.screen,'play')
  if(!new URLSearchParams(log.params).has('silent'))assert.equal(state.audio,'running')
  if(process.env.QA_STRICT==='1'){
    assert.equal(late.length,0)
    assert.ok(firstMs<=1000/60)
  }
})
