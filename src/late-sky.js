import {CustomBlending,REVISION} from 'three/webgpu'
import {vec4} from 'three/tsl'

// Three r187 draws the sky first, below the whole street, and most of that
// shading is then overwritten. Draw it after the opaque street instead, at
// the far plane, where the depth test leaves exactly the samples that no
// surface has covered. The river blends over what is already there, so it
// still follows the sky.
export function lateSky(renderer){
  const background=renderer._background
  if(REVISION!=='187'||!renderer.reversedDepthBuffer||typeof background?.update!=='function')return
  const update=background.update
  background.update=function(scene,list,context){
    update.call(this,scene,list,context)
    const {opaque}=list,sky=opaque[0]
    if(sky?.object.name!=='Background.mesh')return
    const m=sky.material
    if(!m.depthTest){
      m.depthTest=true
      m.vertexNode=vec4(m.vertexNode.xy,0,m.vertexNode.w)
      m.needsUpdate=true
    }
    let i=1
    while(i<opaque.length&&opaque[i].material.depthWrite&&opaque[i].material.blending!==CustomBlending)i++
    opaque.shift()
    opaque.splice(i-1,0,sky)
  }
}
