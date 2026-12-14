import {writeFileSync} from 'node:fs'

// Trace one short window of a long drive. A trace of every command across
// the whole town can consume more memory than the game. Keep only the slow
// tasks, GC phases, thread names and application markers. Diagnostic only.
export async function windowTrace(browser,dir,spec){
  const [offset=0,length=20]=spec.split(',').map(Number)
  const cdp=await browser.newBrowserCDPSession()
  const records=[]
  cdp.on('Tracing.dataCollected',event=>{
    for(const e of event.value){
      if(e.ph==='M'||e.dur>800||e.name.startsWith('drive:'))records.push(e)
    }
  })
  let started=false,finish,issue
  const stop=async()=>{
    if(!started)return
    if(!finish){
      finish=(async()=>{
        const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve))
        await cdp.send('Tracing.end')
        await done
        writeFileSync(dir+'/timeline.json',JSON.stringify({offset,length,records}))
      })()
    }
    await finish
  }
  let close,starting
  const timer=setTimeout(()=>{
    starting=cdp.send('Tracing.start',{
      categories:'blink.user_timing,v8,disabled-by-default-v8.gc,devtools.timeline,renderer.scheduler,toplevel,cc,viz',
      options:'record-as-much-as-possible'
    }).then(()=>{
      started=true
      close=setTimeout(()=>stop().catch(e=>{issue=e}),length*1000)
    }).catch(e=>{issue=e})
  },offset*1000)
  return async()=>{
    clearTimeout(timer)
    await starting
    clearTimeout(close)
    await stop()
    await cdp.detach()
    if(issue)throw issue
  }
}
