import {writeFileSync} from 'node:fs'
import {join} from 'node:path'

// Sample short-lived allocations as well as survivors. Heap snapshots
// generally miss the arrays created for one draw and discarded immediately.
// Keep the allocation sampler out of all timing and strict comparisons.
export async function beginHeap(page,out,samplingInterval=32768){
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('HeapProfiler.enable')
  await cdp.send('HeapProfiler.startSampling',{
    samplingInterval,stackDepth:32,
    includeObjectsCollectedByMajorGC:true,
    includeObjectsCollectedByMinorGC:true
  })
  return async frames=>{
    const {profile}=await cdp.send('HeapProfiler.stopSampling')
    await cdp.detach()
    const rows=[]
    function walk(node,callers){
      const f=node.callFrame
      const name=(f.functionName||'(anonymous)')+' '+(f.url?.split('?')[0]?.split('/').at(-1)||'')+
        ':'+(f.lineNumber+1)+':'+(f.columnNumber+1)
      if(node.selfSize>0)rows.push({name,bytes:node.selfSize,callers})
      for(const child of node.children)walk(child,[name,...callers])
    }
    walk(profile.head,[])
    const total=rows.reduce((s,r)=>s+r.bytes,0)
    const result={frames,samplingInterval,samples:profile.samples.length,
      bytes:total,bytesPerFrame:Math.round(total/frames),rows:rows.sort((a,b)=>b.bytes-a.bytes)}
    writeFileSync(join(out,'allocations.json'),JSON.stringify(result))
    console.log('Sampled allocation per callback',result.bytesPerFrame,'bytes',result.samples,'samples')
  }
}
