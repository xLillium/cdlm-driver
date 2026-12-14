import {context,highpModelViewMatrix,highpModelNormalViewMatrix} from 'three/tsl'

// The dials can be 40 cm from the eye while the car is several km from
// the local origin. Compose those transforms in double precision before
// passing the camera-relative result to the device. Only the player's rigid
// parts use this path. Keep native world coordinates for the light probes.
export function steadyCockpit(model,mirror){
  const node=context({modelViewMatrix:highpModelViewMatrix,modelNormalViewMatrix:highpModelNormalViewMatrix})
  const done=new Set()
  const apply=m=>{
    if(!m||m.isShadowMaterial||done.has(m))return
    done.add(m)
    const key=m.customProgramCacheKey
    m.contextNode=node
    m.customProgramCacheKey=function(){return key.call(this)+'|RIVE close'}
  }
  model.root.traverse(m=>{
    if(m.isMesh&&(m.layers.mask===0||m.layers.isEnabled(0))&&!m.isSkinnedMesh&&!m.isInstancedMesh)apply(m.material)
  })
  model.setMirrorTexture(mirror)
  for(const screen of model.mirrors)apply(screen.material)
  model.setMirrorTexture(null)
}
