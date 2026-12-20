import {REVISION} from 'three'
import {archiveBytes} from './archive.js'

// TSL numbers temporary variables and uniforms independently per shader.
// The line dictionary stores those suffixes separately so identical blocks
// of lighting code need only one copy. Restore the original numbering.
export function expandWGSL({code,ids},lines){
  let next=0
  const source=code.map(i=>lines[i]).join('\n').replaceAll('$',()=>ids[next++])
  if(next!==ids.length)throw Error('Incomplete shader identifiers')
  return source
}

// Hints for the device's own pipeline cache. Three still creates each
// pipeline from the live scene. A cache miss, a stale archive or a backend
// without pipeline sharing cannot substitute a shader or change a binding.
async function compile(device,descriptor,lines){
  const module=({code,ids,...options})=>device.createShaderModule({
    ...options,code:expandWGSL({code,ids},lines)
  })
  const {vertex,fragment,layout}=descriptor
  let pipeline,validation
  device.pushErrorScope('validation')
  try{
    const bindGroupLayouts=layout.bindGroupLayouts.map(group=>device.createBindGroupLayout(group))
    pipeline=device.createRenderPipelineAsync({
      ...descriptor,layout:device.createPipelineLayout({bindGroupLayouts}),
      vertex:{...vertex,module:module(vertex.module)},
      fragment:{...fragment,module:module(fragment.module)}
    })
  }catch(error){
    pipeline=Promise.reject(error)
  }finally{
    // Error scopes are a device-wide stack. Close before yielding so
    // concurrent scene uploads cannot end up under this optional scope.
    validation=device.popErrorScope()
  }
  const [result,error]=await Promise.all([pipeline,validation])
  if(error)throw error
  return result
}

export function queuePipelines(device,read,parallel=12){
  const controller=new AbortController()
  const held=[]
  let active,stopped=false
  async function load(){
    const {revision,lines,pipelines}=await read(controller.signal)
    if(stopped||revision!==REVISION||!Array.isArray(lines)||!Array.isArray(pipelines))return
    let next=0
    async function lane(){
      while(!stopped&&next<pipelines.length){
        try{
          held.push(await compile(device,pipelines[next++],lines))
        }catch{
          // A different adapter or an obsolete pipeline. Stop issuing
          // speculative work and let the normal compiler handle the scene.
          stopped=true
        }
      }
    }
    active=Promise.all(Array.from({length:parallel},lane))
    await active
  }
  load().catch(()=>{}) // Offline, missing or malformed archives are optional.
  return async()=>{
    stopped=true
    controller.abort()
    // Let queued device work settle under the loader. Retain the handles
    // until the real renderer has acquired its own references.
    await active
    held.length=0
  }
}

export function prefetchPipelines(stage){
  const {renderer,quality}=stage
  const {backend}=renderer
  if(!import.meta.env?.PROD||REVISION!=='187'||!backend.isWebGPUBackend||backend.compatibilityMode||
    quality!=='high'||renderer.samples!==4||!renderer.reversedDepthBuffer||
    backend.device.adapterInfo?.isFallbackAdapter||(navigator.hardwareConcurrency??0)<12||navigator.connection?.saveData||
    new URLSearchParams(location.search).has('transport'))return
  return queuePipelines(backend.device,async signal=>{
    const url=new URL('./webgpu-warmup.gz',import.meta.url)
    const response=await fetch(url,{signal,cache:'force-cache'})
    if(!response.ok)return {}
    const bytes=await archiveBytes(response)
    // On a slow connection the real compiler may already be running.
    // Do not start a second queue at that point.
    if(stage.optics?.renderPipeline)return {}
    return JSON.parse(new TextDecoder().decode(bytes))
  })
}
