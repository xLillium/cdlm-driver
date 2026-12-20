import {reflectionSources,unpackReflections,localReflections} from './reflection-geometry.js'

// The main survey still needs its inputs, often views into a much larger
// archive. Send only the requested slices, one bounded group at a time.
// The worker can filter triangles while the main thread builds façades.
function background(rows){
  return new Promise(resolve=>{
    const worker=new Worker(new URL('./reflection-worker.js',import.meta.url),{type:'module',name:'reflection-worker'})
    let i=0
    const fail=()=>{worker.terminate();resolve(null)}
    const send=()=>{
      try{
        if(i===rows.length){worker.postMessage(null);return}
        let size=0
        const batch=[],buffers=[]
        const copy=a=>{
          const b=a.slice()
          size+=b.byteLength
          buffers.push(b.buffer)
          return b
        }
        while(i<rows.length&&size<8*1024*1024){
          const [name,p,indices,c,base,transform,min,near]=rows[i++]
          if(p.isInterleavedBufferAttribute||c?.isInterleavedBufferAttribute||c?.isFloat16BufferAttribute)return fail()
          const color=c&&{array:copy(c.array),itemSize:c.itemSize,normalized:c.normalized}
          batch.push([name,copy(p.array),copy(indices),color,base,transform,min,near])
        }
        worker.postMessage(batch,buffers)
      }catch{fail()}
    }
    worker.onerror=e=>{e.preventDefault();fail()}
    worker.onmessageerror=fail
    worker.onmessage=({data})=>{
      if(!data)return send()
      worker.terminate()
      resolve(data)
    }
    send()
  })
}

export function prepareReflections(stage){
  const rows=reflectionSources(stage)
  const ready=stage.backend==='WebGPU'?background(rows).catch(()=>null):null
  return async yieldFrame=>{
    const data=await ready
    return data?unpackReflections(data):localReflections(rows,yieldFrame)
  }
}
