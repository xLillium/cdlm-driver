const odyssey=process.env.CUT==='odyssey'
const {timeline}=await import(odyssey?'./odyssey/timeline.mjs':'./timeline.mjs')
import {statSync,readFileSync,writeFileSync,mkdirSync,linkSync,existsSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
const root=odyssey?'artifacts/tmp/odyssey':'artifacts/tmp/rive-film'
const pad=n=>String(n).padStart(4,'0')+'.jpg'
const folder=join(root,'sequence')
mkdirSync(folder,{recursive:true})
let frame=0
for(const shot of timeline){
  const dir=join(root,'master',shot.id)
  const {take,rows}=JSON.parse(readFileSync(join(dir,'telemetry.json')))
  if(JSON.stringify(shot)!==JSON.stringify(take)||rows.length!==shot.n||rows.some((r,i)=>r.i!==i||r.hits))
    throw Error('Take mismatch or collision in '+shot.id)
  for(let i=0;i<shot.n;i++){
    const source=join(dir,pad(i)),target=join(folder,pad(frame++))
    const entry=statSync(source,{bigint:true})
    if(entry.size<10000n)throw Error('Empty frame '+source)
    if(existsSync(target)){
      if(entry.ino===statSync(target,{bigint:true}).ino)continue
      unlinkSync(target)
    }
    linkSync(source,target)
  }
}
writeFileSync(root+'/cuts.json',JSON.stringify(timeline))
console.log(frame,'frames on the timeline in',timeline.length,'shots')
