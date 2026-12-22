import {archiveBytes} from './archive.js'
import {url} from './asset-url.js'
import {unpackFittings} from './fitting-archive.js'

// Download the pre-fitted town during world assembly. Never gate assembly
// on an optional file. An old build, a slow connection or a failed fetch
// can always rebuild the surveys from the live world instead.
async function bakedTown(){
  const file='map/fittings.bin.gz',path=url(file)
  if(typeof __FITTING_REVISION__==='undefined'||!path.includes('?v='))return
  const query=new URLSearchParams(location.search)
  if(query.has('qa')&&query.has('surveyBake'))return
  const response=await fetch(path,{cache:'force-cache'})
  if(response.ok)return unpackFittings(await archiveBytes(response),__FITTING_REVISION__)
}

// Only cache the output of the deterministic decoration surveys. Never
// persist a road graph, collision index, camera state or Three GPU object.
// The production module URL includes the hashes of both the generators
// and their dependencies. The entry bundle carries the input digests.
// Replace the previous record instead of accumulating an archive per build.
export function surveyCache(revision){
  if(!import.meta.env?.PROD)return
  const store='fittings'
  const query=new URLSearchParams(location.search)
  const verify=query.has('qa')&&query.has('surveyOnly')
  let db,closed=false
  const open=new Promise(resolve=>{
    const request=indexedDB.open('langeais-survey',1)
    request.onupgradeneeded=()=>request.result.createObjectStore(store)
    request.onerror=request.onblocked=()=>resolve()
    request.onsuccess=()=>{
      db=request.result
      db.onversionchange=()=>db.close()
      if(closed)db.close()
      resolve(db)
    }
  })
  // A slow, blocked or disabled database must never hold up a launch.
  const read=async name=>{
    const database=await open
    if(!database)return
    return new Promise(resolve=>{
      const request=database.transaction(store).objectStore(store).get(name)
      request.onerror=()=>resolve()
      request.onsuccess=()=>{
        const row=request.result
        if(row?.revision===revision)resolve(row.data)
        else resolve()
      }
    })
  }
  const saved=new Map()
  const names=['plazas','houses','panels']
  if(!verify)for(const name of names)read(name).then(value=>{
    if(!closed&&value&&!saved.has(name))saved.set(name,value)
  },()=>{})
  // A stale bake costs seconds of launch and nothing else looks wrong.
  bakedTown().then(data=>{
    if(!closed&&data)for(const name of names)saved.set(name,data[name])
  },error=>console.info('Town bake unused, surveying live:',error.message))
  return {
    get:name=>saved.get(name),
    put(name,data){
      if(!db||closed)return
      try{
        const tx=db.transaction(store,'readwrite')
        tx.objectStore(store).put({revision,source:__FITTING_REVISION__,data},name)
        tx.onerror=e=>e.preventDefault()
      }catch{ /* Storage is optional, including in private windows. */ }
    },
    close(){closed=true;saved.clear();db?.close()}
  }
}
