import {REVISION,RenderObjectRefreshType} from 'three'
import {Node,UniformNode,ModelNode,MaterialReferenceNode,ReferenceNode} from 'three/webgpu'
import {objectGroup,renderGroup} from 'three/tsl'
import {STREET_LAYER,CAPTURE_LAYER} from './survey.js'

// The survey meshes have fixed transforms, vertex streams and material
// maps. The camera, sun, lamps, cloud light and wind live in renderGroup.
// Keep that group live even for a building that has not changed in hours.
// A switch to a new render target, material, GPU allocation or planting
// district must prepare the complete draw again.
export class SiteState {
  reusable(mesh,target,shadow,disposed,distant,portal){
    const m=mesh.material
    const stream=mesh.geometry.index
    const index=stream?.version
    const matrices=mesh.instanceMatrix?.version
    const dyes=mesh.instanceColor?.version
    const {color,roughness,emissiveIntensity}=m
    const wet=m.userData.wet?.value
    if(this.ready&&this.target===target&&this.shadow===shadow&&this.distant===distant&&this.disposed===disposed&&
      this.stream===stream&&this.index===index&&this.matrices===matrices&&this.dyes===dyes&&this.portal===portal&&
      this.material===m&&this.version===m.version&&this.roughness===roughness&&
      this.emission===emissiveIntensity&&this.wet===wet&&
      this.r===color?.r&&this.g===color?.g&&this.b===color?.b)return true
    this.target=target;this.shadow=shadow;this.distant=distant;this.disposed=disposed
    this.stream=stream;this.index=index;this.matrices=matrices;this.dyes=dyes;this.portal=portal
    this.material=m;this.version=m.version;this.roughness=roughness
    this.emission=emissiveIntensity;this.wet=wet
    this.r=color?.r;this.g=color?.g;this.b=color?.b
    this.ready=true
    return false
  }
}

// A SHARED draw does not read object uniforms. Three still runs every
// animation callback for them. On the fixed survey, these are just the
// standard material and model lookups. Keep event nodes, custom references
// and references resolved from the draw on the normal path.
export function localField(node){
  if(node.updateType!=='object'||node.getUpdateType!==Node.prototype.getUpdateType)return false
  if(node===objectGroup)return true
  if(node.constructor===UniformNode)return node.groupNode===objectGroup
  if(node.constructor===ModelNode)return node.uniformNode.groupNode===objectGroup
  if(node.constructor===MaterialReferenceNode||node.constructor===ReferenceNode){
    return node.node?.groupNode===objectGroup
  }
  return false
}

// Three treats references as per-object by default. These two explicit
// sources belong to the scene and never change midway through a view.
// Keep a stamp for each field (not each source, which has many fields).
// Material references and objects resolved from the draw remain live.
export class ViewFields {
  constructor(fog,shadow){
    this.fog=fog
    this.shadow=shadow
  }
  stamp(node,map){
    if(node.constructor!==ReferenceNode||node.node?.groupNode!==renderGroup||!node.object||
      (node.object!==this.fog&&node.object!==this.shadow))return
    if(this.map!==map){
      this.map=map
      this.stamps=new WeakMap()
    }
    let row=this.stamps.get(node)
    if(!row)this.stamps.set(node,row={renderId:-1})
    return row
  }
}

// A compiled shader has a fixed update list. For nodes whose update key
// is the node itself, consult Three's actual update stamp. Nested views
// may have overwritten it. Never assume that the last camera stayed live.
export class SiteUpdates {
  constructor(list,frame,view,shared=true){
    this.map=frame.updateMap
    this.steps=[]
    for(const node of list){
      if(shared&&localField(node))continue
      const direct=node.getUpdateType===Node.prototype.getUpdateType&&
        node.updateReference===Node.prototype.updateReference
      const type=direct?node.updateType:null
      const field=view?.stamp(node,this.map)
      const tracked=type==='render'||type==='frame'
      const stamp=field||(tracked&&this.map.get(node))
      this.steps.push({node,stamp,field,tracked,render:!!field||type==='render'})
    }
  }
  apply(frame){
    const steps=this.steps
    for(let i=0;i<steps.length;i++){
      const {stamp,render,node,field}=steps[i]
      if(stamp&&(render?stamp.renderId===frame.renderId:stamp.frameId===frame.frameId))continue
      frame.updateNode(node)
      if(field)field.renderId=frame.renderId
      // The first full update may create this stamp. Keep Three's own row
      // so nested renders and updates returning false are still observed.
      else if(!stamp&&steps[i].tracked)steps[i].stamp=this.map.get(node)
    }
  }
}

function updateFixed(nodes,states,view,webgpu){
  const fixed=new WeakMap(),full=new WeakMap(),all=nodes.updateForRender
  nodes.updateForRender=function(ro){
    const state=states.get(ro)
    const shared=state?.shared===true
    if(shared)state.shared=false
    else if(!webgpu)return all.call(this,ro)
    const frame=this.getNodeFrameForRender(ro),list=ro.getNodeBuilderState().updateNodes
    if(!list.length)return
    // Cars, crowds and changing street draws must still update every
    // object field. Only elide already-completed frame and render nodes.
    const plans=shared?fixed:full
    let plan=plans.get(list)
    if(!plan||plan.map!==frame.updateMap)plans.set(list,plan=new SiteUpdates(list,frame,shared?view:null,shared))
    plan.apply(frame)
  }
}

// In r187 the same BindGroup array lives for the lifetime of a compiled
// render object. On a SHARED refresh only the shared uniforms are read.
// Cache that subset by the actual array, so recompiling replaces the plan.
// Keep Three's group stamps, upload ranges and nested-camera checks live.
export function sharedUniforms(groups){
  const list=[]
  for(const group of groups)for(const b of group.bindings){
    if((b.isNodeUniformsGroup||b.isNodeUniformBuffer)&&b.groupNode.shared)list.push(b)
  }
  return list
}

function updateShared(bindings){
  const plans=new WeakMap()
  bindings.updateSharedForRender=function(ro){
    const groups=this.getForRender(ro)
    let list=plans.get(groups)
    if(!list)plans.set(groups,list=sharedUniforms(groups))
    for(let i=0;i<list.length;i++){
      const b=list[i]
      if(this.nodes.updateGroup(b)===false)continue
      if(b.update())this.backend.updateBinding(b)
      if(b.updateRanges.length)b.clearUpdateRanges()
    }
  }
}

// Three r187 selects FULL for all node materials, including those whose
// only animation comes from the shared sky. Narrow that decision to the
// known scene streams. Retain the stock path for other versions, arbitrary
// meshes, water, imposter billboards and moving actors.
export function siteBindings(stage){
  const {renderer,camera,sun}=stage,nodes=renderer._nodes
  if(REVISION!=='187'||!stage.resident||typeof nodes?.needsRefresh!=='function'||
    typeof renderer._bindings?.updateSharedForRender!=='function')return false
  const capture=stage.reflections.cache
  if(renderer.backend?.isWebGPUBackend)updateShared(renderer._bindings)
  const fixed=new WeakSet()
  for(const mesh of [...stage.surfaces,...stage.architecture,...stage.details.parts]){
    if((mesh.layers.isEnabled(STREET_LAYER)||capture&&mesh.layers.isEnabled(CAPTURE_LAYER))&&
        mesh.runs&&mesh.material!==stage.mats.river)fixed.add(mesh)
  }
  if(capture)for(const mesh of stage.solar?.combined??[])fixed.add(mesh)
  // Depth siblings are fixed, untextured copies of the street draws.
  // Their camera uniforms remain live. SiteState checks the shared
  // index version before reusing a packed street selection.
  for(const mesh of stage.practicals?.clustered?.depthGroup?.children??[])fixed.add(mesh)
  // The coverage and colour draws share instance streams. The banks
  // refresh the root and clearance in lockstep with the matrices.
  for(const part of stage.woodland.parts){
    fixed.add(part)
    if(part.canopyDepth)fixed.add(part.canopyDepth)
  }
  for(const part of stage.landscape?.meshes??[])fixed.add(part)
  for(const part of stage.plants?.meshes??[])fixed.add(part)
  if(renderer.backend?.isWebGPUBackend){
    // House trim changes only at cell boundaries, and reports dirty
    // instance matrices when it moves. The weather lives in renderGroup.
    for(const part of stage.residential?.meshes??[])fixed.add(part)
    for(const part of stage.streetscape?.meshes??[])fixed.add(part)
  }
  stage.parking?.root.traverse(o=>{if(o.isInstancedMesh)fixed.add(o)})
  const states=new WeakMap()
  // Windows can be part of a static survey, yet reflect two rotating
  // cloud textures and the live paint probes. Their local bindings change
  // without a material or mesh version change. Check the actual pass once
  // so an untextured shadow of the same façade is still eligible for reuse.
  const clouds=new Set(stage.optics.atmosphere.maps.map(t=>t.texture))
  const reflectsSky=group=>group.bindings.some(binding=>clouds.has(binding.textureNode?.value))
  if(nodes.nodeFrame?.updateMap instanceof WeakMap&&typeof nodes.updateForRender==='function'){
    updateFixed(nodes,states,new ViewFields(stage.scene.fog,sun.shadow),renderer.backend?.isWebGPUBackend)
  }
  const check=nodes.needsRefresh
  nodes.needsRefresh=function(ro){
    const mesh=ro.object
    // Each RenderObject is camera-specific. The river can swap its clip
    // plane and the rear view can turn without touching static vertex data.
    if(fixed.has(mesh)&&(ro.camera===camera||ro.camera===sun.shadow.camera||
        capture&&(ro.camera===stage.rearEye||ro.camera===stage.water.image.eye||
          ro.camera===stage.splits?.far.shadow.camera))){
      let state=states.get(ro)
      if(state===undefined){
        state=ro.getBindings().some(reflectsSky)?null:new SiteState()
        states.set(ro,state)
      }
      if(!state)return check.call(this,ro)
      const shadow=sun.shadow.map?.depthTexture
      // Only the wet street shaders read the nearest shelter's clip volume.
      const portal=mesh.material.rainFilm?stage.shower.portalVersion:0
      state.shared=state.reusable(mesh,renderer.getRenderTarget(),shadow,ro._geometries.attributes.disposeVersion,stage.splits?.far.shadow.map?.depthTexture,portal)
      if(state.shared){
        this.getNodeFrameForRender(ro)
        return RenderObjectRefreshType.SHARED
      }
    }
    return check.call(this,ro)
  }
  return true
}
