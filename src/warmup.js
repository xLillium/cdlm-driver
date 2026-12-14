// A street corner is too late to allocate a skinned character or compile its
// material for the first time. Prepare the real scene with the same camera,
// light set and MSAA targets used by the game. No test frame is displayed.
export async function prepareDrive(stage){
  const {scene,renderer,camera,optics}=stage
  const hidden=[],culled=[],automatic=[]
  const target=renderer.getRenderTarget()
  const context=renderer.contextNode
  const mrt=renderer.getMRT()
  try{
    scene.traverse(o=>{
      if(o.isLight)return
      if(!o.visible){hidden.push(o);o.visible=true}
      if(o.frustumCulled&&(o.isMesh||o.isSprite)){
        culled.push(o)
        o.frustumCulled=false
      }
      if(o.isLOD&&o.autoUpdate){automatic.push(o);o.autoUpdate=false}
    })
    if(optics.fx&&optics.image&&stage.quality!=='performance'){
      await optics.image.compileAsync(renderer)
    }else{
      await renderer.compileAsync(scene,camera)
    }
  }finally{
    renderer.setRenderTarget(target)
    renderer.setMRT(mrt)
    renderer.contextNode=context
    for(const o of hidden)o.visible=false
    for(const o of automatic)o.autoUpdate=true
    for(const o of culled)o.frustumCulled=true
  }
}
