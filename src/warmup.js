import * as T from 'three'

// r187 yields up to nine times *inside* the same small material. Build
// one graph at a time, keeping the renderer's yield between objects, the
// bounded queue and all asynchronous device compilation intact.
async function compileMaterials(renderer,compile){
  const backend=renderer.backend
  if(!backend.isWebGPUBackend||T.REVISION!=='187')return compile()
  const create=backend.createNodeBuilder
  backend.createNodeBuilder=function(...args){
    const builder=create.apply(this,args)
    builder.buildAsync=async()=>builder.build()
    return builder
  }
  try{await compile()}finally{backend.createNodeBuilder=create}
}

// r187's shadow and RTT callbacks issue nested *synchronous* renders even
// inside compileAsync. Collect their actual descriptors on a disposable
// loading pass, without submitting commands that reference pending PSOs.
// Restore the backend before awaiting the driver. Replay the full pass
// once the new pipelines are ready, including all uploads and bindings.
export async function primeDraw(renderer,draw){
  const backend=renderer.backend
  if(!backend.isWebGPUBackend||T.REVISION!=='187')return
  const create=backend.createRenderPipeline,submit=backend.draw
  const work=[],missing=new Set()
  backend.createRenderPipeline=function(object,promises){
    if(promises!=null)return create.call(this,object,promises)
    missing.add(object.pipeline)
    return create.call(this,object,work)
  }
  backend.draw=function(object,info){
    if(!missing.has(object.pipeline))return submit.call(this,object,info)
  }
  try{draw()}finally{
    backend.draw=submit
    backend.createRenderPipeline=create
  }
  await Promise.all(work)
}

// A shared half-float, single-sample pass covers the Loire and rear view.
// Never cull by the initial camera. Near masonry is still reachable in a
// mirror, and the inland river can show brush hidden by the main river.
export function captureExclusions(stage,observation){
  const river=new Set(stage.water.omit)
  if(!stage.water.inland)for(const obj of stage.water.brush??[])river.add(obj)
  for(const site of stage.landmarks)if(site.low)river.add(site.high)
  const mirror=new Set([...observation.omit,...stage.woodland.parts,stage.player])
  const excluded=new Set()
  for(const item of mirror)if(river.has(item))excluded.add(item)
  // Batched geometry is on a different node from its visibility owners.
  // Keep the entire batch if either camera can display even one tile.
  for(const view of stage.views)if(view.tiles.every(t=>excluded.has(t.obj)))excluded.add(view)
  return excluded
}

// Compiling a program can still leave buffer bindings and device-specific
// work until the first draw. Submit one triangle per batch, using the real
// render targets for both sunlight and the driver's view before launch.
async function submitFirstUse(stage,observation,progress){
  const {scene,renderer,camera,water,optics,sun}=stage
  const ranges=new Map(),instances=[]
  const auxiliary=new T.RenderTarget(4,4,{type:T.HalfFloatType})
  const own=optics.fx&&stage.quality!=='performance'?optics.image?.renderTarget:null
  const target=own??new T.RenderTarget(4,4,{type:T.HalfFloatType,samples:renderer.samples})
  const viewport=target.viewport.clone()
  const original=renderer.getRenderTarget(),shadows=sun.shadow.autoUpdate
  const eye=water.image.eye
  try{
    scene.traverse(o=>{
      if(!o.isMesh)return
      const g=o.geometry
      if(!ranges.has(g)){
        ranges.set(g,g.drawRange.count)
        g.drawRange.count=3
      }
      if(o.isInstancedMesh){instances.push([o,'count',o.count]);o.count=1}
      if(g.isInstancedBufferGeometry){instances.push([g,'instanceCount',g.instanceCount]);g.instanceCount=1}
    })
    progress?.(76,'Preparing the driving view')
    target.viewport.set(0,0,4,4)
    renderer.setRenderTarget(target)
    const previous=renderer.getMRT()
    if(own)renderer.setMRT(optics.image.getMRT())
    try{
      await primeDraw(renderer,()=>renderer.render(scene,camera))
      renderer.render(scene,camera)
    }finally{renderer.setMRT(previous)}
    sun.shadow.autoUpdate=false
    const {mirror,mirrorCam}=observation
    const saved=mirror.viewport.clone()
    const hidden=[]
    try{
      for(const obj of captureExclusions(stage,observation)){
        if(obj.visible){hidden.push(obj);obj.visible=false}
      }
      renderer.setRenderTarget(auxiliary)
      progress?.(80,'Preparing river reflections')
      await compileMaterials(renderer,()=>renderer.compileAsync(scene,eye,null,progress?e=>{
        if(e.total>0)progress(80+Math.round(7*e.loaded/e.total),'Preparing river reflections')
      }:null))
      renderer.render(scene,eye)
      progress?.(89,'Adjusting the mirrors')
      mirror.viewport.set(0,0,4,4)
      renderer.setRenderTarget(mirror)
      renderer.render(scene,mirrorCam)
    }finally{
      for(const obj of hidden)obj.visible=true
      mirror.viewport.copy(saved)
    }
  }finally{
    renderer.setRenderTarget(original)
    target.viewport.copy(viewport)
    sun.shadow.autoUpdate=shadows
    for(const [g,n] of ranges)g.drawRange.count=n
    for(const [o,k,n] of instances)o[k]=n
    if(!own)target.dispose()
    auxiliary.dispose()
  }
}

// Compile the entire transport group (including both GTAO dispatches) on
// the same nodes and bindings as the first frame, even on a dry launch.
export async function primeKernels({renderer,optics,practicals}){
  const kernels=[...optics.kernels,...(optics.lens.kernels??[])]
  if(practicals?.clustered)kernels.push(practicals.clustered.pass)
  if(kernels.length)await renderer.compileComputeAsync(kernels)
}

// A street corner is too late to allocate a skinned character or compile its
// material for the first time. Prepare the real scene with the same camera,
// light set and MSAA targets used by the game. No test frame is displayed.
export async function prepareDrive(stage,model,observation,progress){
  const {scene,renderer,camera,optics}=stage
  const hidden=[],culled=[],automatic=[]
  const target=renderer.getRenderTarget()
  const context=renderer.contextNode
  const mrt=renderer.getMRT()
  try{
    // Compile the silver and live finishes in one pass on separate mirrors.
    renderer.initRenderTarget(observation.mirror)
    const silver=model.mirrors[0].material
    model.setMirrorTexture(observation.mirror.texture)
    model.mirrors[0].material=silver
    scene.traverse(o=>{
      if(o.isLight)return
      if(!o.visible){hidden.push(o);o.visible=true}
      if(o.frustumCulled&&(o.isMesh||o.isSprite)){
        culled.push(o)
        o.frustumCulled=false
      }
      if(o.isLOD&&o.autoUpdate){automatic.push(o);o.autoUpdate=false}
    })
    progress?.(65,'Preparing sunlight and materials')
    if(optics.fx&&stage.quality!=='performance'){
      if(!optics.renderPipeline)optics.setup()
      optics.image.setup({renderer})
      if(stage.backend==='WebGPU'){
        // Queue the real camera kernels asynchronously. A synchronous
        // burst of first dispatches can block the compositor even while
        // the JS thread is idle. No history or exposure advances here.
        await primeKernels(stage)
      }
      const {image}=optics
      if(stage.backend!=='WebGPU'||image.contextNode!=null){
        await image.compileAsync(renderer)
      }else{
        // PassNode.compileAsync does not forward the progress callback.
        // Match its native drawing size and attachment set, then report
        // real completed work items throughout the longest loader stage.
        const size=renderer.getDrawingBufferSize(new T.Vector2())
        image.setSize(size.width,size.height)
        renderer.setRenderTarget(image.renderTarget)
        renderer.setMRT(image.getMRT())
        try{
          await compileMaterials(renderer,()=>renderer.compileAsync(scene,camera,null,e=>{
            if(e.total>0)progress?.(65+Math.round(10*e.loaded/e.total),'Preparing sunlight and materials')
          }))
        }finally{
          renderer.setRenderTarget(target)
          renderer.setMRT(mrt)
        }
      }
    }else{
      await compileMaterials(renderer,()=>renderer.compileAsync(scene,camera))
    }
    await submitFirstUse(stage,observation,progress)
    // Both transparent layers share the resolved street depth. Prime
    // them on their real target even when launching in dry daylight.
    const {mist}=stage
    if(mist.hearths?.mesh){
      const layers=[mist.cloud,mist.hearths.mesh]
      const draw=()=>{
        mist.first=true
        mist.render()
      }
      for(const mesh of layers){
        if(!mesh.visible){hidden.push(mesh);mesh.visible=true}
        mesh.geometry.instanceCount=Math.max(1,mesh.geometry.instanceCount)
      }
      await primeDraw(renderer,draw)
      draw()
    }
  }finally{
    model.setMirrorTexture(null)
    renderer.setRenderTarget(target)
    renderer.setMRT(mrt)
    renderer.contextNode=context
    for(const o of hidden)o.visible=false
    for(const o of automatic)o.autoUpdate=true
    for(const o of culled)o.frustumCulled=true
    if(stage.finishPrefetch){
      await stage.finishPrefetch()
      stage.finishPrefetch=null
    }
  }
}

// Compiling pipelines and submitting the first transfers can leave more than
// a second of work queued on a cold GPU. Fence only at startup. Never block
// the render loop on a readback or a gl.finish().
export async function finishUploads(renderer){
  const backend=renderer.backend
  if(backend.isWebGPUBackend){
    await backend.device.queue.onSubmittedWorkDone()
    return
  }
  const gl=backend.gl
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!fence)return
  gl.flush()
  try{
    while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
      await new Promise(resolve=>requestAnimationFrame(resolve))
  }finally{gl.deleteSync(fence)}
}
