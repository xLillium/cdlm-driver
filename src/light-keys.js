import {REVISION} from 'three'
import {LightsNode} from 'three/webgpu'

// Before every draw Three r187 hashes the list of lights again, to notice a
// change that would need a new shader. A full-screen quad or a windscreen
// scene has no light in its list, so it hashes the same three constant nodes
// each time, which is about a third of the cost of such a pass. Only the
// renderer's switches can move that answer: remember it for each of them.
export function lightKeys(renderer){
  const nodes=renderer._nodes
  if(REVISION!=='187'||typeof nodes?.getCacheKey!=='function')return null
  const bare=new LightsNode(),compute=nodes.getCacheKey,rows=new WeakMap()
  const state={enabled:true,reused:0}
  nodes.getCacheKey=function(scene,list){
    if(!state.enabled||list.getCacheKey!==bare.getCacheKey||list.customCacheKey!==bare.customCacheKey||
      list.getLights().length!==0||list.totalDiffuseNode!==bare.totalDiffuseNode||
      list.totalSpecularNode!==bare.totalSpecularNode||list.outgoingLightNode!==bare.outgoingLightNode||
      scene.environment||scene.environmentNode||scene.fog||scene.fogNode)return compute.call(this,scene,list)
    const output=renderer.getOutputRenderTarget(),{lighting,shadowMap}=renderer
    const switches=(output!==null&&output.multiview===true?1:0)+(lighting.enabled?2:0)+(shadowMap.enabled?4:0)+8*shadowMap.type
    let row=rows.get(list)
    if(row===undefined)rows.set(list,row=[])
    if(row[switches]===undefined)row[switches]=compute.call(this,scene,list)
    else state.reused++
    return row[switches]
  }
  return state
}
