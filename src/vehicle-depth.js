import {Group,Mesh,MeshBasicNodeMaterial} from 'three/webgpu'
import {STREET_LAYER} from './survey.js'

// The enamel, fittings and wheels are independently pivoted, double-sided
// and often cover one another. Prime only rigid opaque shells in the main
// view. Use the actual model matrix, including suspension and steering.
export function vehicleDepth(stage,player){
  const group=new Group(),materials=new Map()
  group.name='RIVE · profondeur'
  group.renderOrder=-2
  stage.player.traverse(source=>{
    if(!source.isMesh||source.isSkinnedMesh||source.isInstancedMesh||!source.layers.isEnabled(0))return
    const m=source.material
    // The Clio's textured panels already occlude the street in their colour
    // draw. A separate vertex program can round depth one ULP closer, cutting
    // sky-coloured holes through the paint, lenses and registration plate.
    if(player==='clio'){
      if(!m.transparent&&source.renderOrder===0)source.renderOrder=-1
      return
    }
    if(!m.clearcoatNode&&!m.clearcoat)return
    if(m.transparent||m.alphaTest||m.alphaHash||m.alphaMap||m.alphaToCoverage||m.alphaTestNode||
      m.maskNode||m.positionNode||m.depthNode||m.vertexNode||m.displacementMap||m.polygonOffset||
      !m.depthWrite||!m.depthTest||source.morphTargetInfluences)return
    // steadyCockpit composes model-view in double precision. Using the
    // default world-space transform here would reject the shell itself.
    let material=materials.get(m.side)
    if(!material){
      material=new MeshBasicNodeMaterial({side:m.side,colorWrite:false,fog:false})
      material.contextNode=m.contextNode
      const key=material.customProgramCacheKey
      material.customProgramCacheKey=function(){return key.call(this)+'|RIVE depth'}
      materials.set(m.side,material)
    }
    const depth=new Mesh(source.geometry,material)
    depth.layers.set(STREET_LAYER)
    depth.matrixAutoUpdate=depth.matrixWorldAutoUpdate=false
    depth.matrixWorld=source.matrixWorld
    depth.intersectsFrustum=frustum=>{
      if(source.material!==m||!m.visible||!source.layers.isEnabled(0))return false
      for(let node=source;node;node=node.parent)if(!node.visible)return false
      return !source.frustumCulled||frustum.intersectsObject(source)
    }
    group.add(depth)
  })
  if(group.children.length)stage.survey.add(group)
}
