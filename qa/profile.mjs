import {writeFileSync} from 'node:fs'

// CDP samples distort frame times. Use a separate run for attribution.
export async function beginProfile(page){
  const session=await page.context().newCDPSession(page)
  await session.send('Profiler.enable')
  await session.send('Profiler.setSamplingInterval',{interval:250})
  await session.send('Profiler.start')
  return session
}

export async function endProfile(session,dir,result,detail,errors){
  const {profile}=await session.send('Profiler.stop')
  await session.send('Profiler.disable')
  writeFileSync(dir+'/profile.cpuprofile',JSON.stringify(profile))
  const parents=new Map()
  for(const node of profile.nodes)for(const child of node.children??[])parents.set(child,node.id)
  const details=new Map(profile.nodes.map(n=>[n.id,n.callFrame]))
  const tally=new Map()
  for(const [i,id] of profile.samples.entries()){
    const dt=profile.timeDeltas[i]/1000
    let stack=id,top=true
    const seen=new Set()
    while(stack){
      const f=details.get(stack)
      const key=(f.functionName||'<module>')+' '+(f.url.split('?')[0].split('/').pop()||'')+':'+(f.lineNumber+1)
      if(!seen.has(key)){
        if(!tally.has(key))tally.set(key,{key,self:0,total:0})
        const r=tally.get(key)
        if(top)r.self+=dt
        r.total+=dt
        seen.add(key)
      }
      stack=parents.get(stack)
      top=false
    }
  }
  const compact=[...tally.values()].map(({key,self,total})=>({key,self:+(self/result.frames).toFixed(3),total:+(total/result.frames).toFixed(3)}))
  writeFileSync(dir+'/calls.json',JSON.stringify({result,detail,compact,errors},null,2))
  return compact
}
