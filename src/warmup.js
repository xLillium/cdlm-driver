import * as T from 'three'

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
    try{renderer.render(scene,camera)}finally{renderer.setMRT(previous)}
    sun.shadow.autoUpdate=false
    // Both the Loire and cockpit captures hide the RIVE. Avoid building
    // non-MSAA variants of the body and interior that neither view uses.
    const {mirror,mirrorCam}=observation
    const saved=mirror.viewport.clone()
    const visible=stage.player.visible
    try{
      stage.player.visible=false
      renderer.setRenderTarget(auxiliary)
      progress?.(80,'Preparing river reflections')
      await renderer.compileAsync(scene,eye,null,progress?e=>{
        if(e.total>0)progress(80+Math.round(7*e.loaded/e.total),'Preparing river reflections')
      }:null)
      renderer.render(scene,eye)
      progress?.(89,'Adjusting the mirrors')
      mirror.viewport.set(0,0,4,4)
      renderer.setRenderTarget(mirror)
      renderer.render(scene,mirrorCam)
    }finally{
      stage.player.visible=visible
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
      await optics.image.compileAsync(renderer)
    }else{
      await renderer.compileAsync(scene,camera)
    }
    await submitFirstUse(stage,observation,progress)
  }finally{
    model.setMirrorTexture(null)
    renderer.setRenderTarget(target)
    renderer.setMRT(mrt)
    renderer.contextNode=context
    for(const o of hidden)o.visible=false
    for(const o of automatic)o.autoUpdate=true
    for(const o of culled)o.frustumCulled=true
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
