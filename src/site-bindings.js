import {REVISION,RenderObjectRefreshType} from 'three'
import {STREET_LAYER} from './survey.js'

// The survey meshes have fixed transforms, vertex streams and material
// maps. The camera, sun, lamps, cloud light and wind live in renderGroup.
// Keep that group live even for a building that has not changed in hours.
// A switch to a new render target, material, GPU allocation or planting
// district must prepare the complete draw again.
export class SiteState {
  reusable(mesh,target,shadow,disposed){
    const m=mesh.material
    const index=mesh.geometry.index?.version
    const matrices=mesh.instanceMatrix?.version
    const dyes=mesh.instanceColor?.version
    const {color,roughness,emissiveIntensity}=m
    const wet=m.userData.wet?.value
    if(this.ready&&this.target===target&&this.shadow===shadow&&this.disposed===disposed&&
      this.index===index&&this.matrices===matrices&&this.dyes===dyes&&
      this.material===m&&this.version===m.version&&this.roughness===roughness&&
      this.emission===emissiveIntensity&&this.wet===wet&&
      this.r===color?.r&&this.g===color?.g&&this.b===color?.b)return true
    this.target=target;this.shadow=shadow;this.disposed=disposed
    this.index=index;this.matrices=matrices;this.dyes=dyes
    this.material=m;this.version=m.version;this.roughness=roughness
    this.emission=emissiveIntensity;this.wet=wet
    this.r=color?.r;this.g=color?.g;this.b=color?.b
    this.ready=true
    return false
  }
}

// Three r187 selects FULL for all node materials, including those whose
// only animation comes from the shared sky. Narrow that decision to the
// known scene streams. Retain the stock path for other versions, arbitrary
// meshes, mirrors, water, imposter billboards and moving actors.
export function siteBindings(stage){
  const {renderer,camera,sun}=stage,nodes=renderer._nodes
  if(REVISION!=='187'||!stage.resident||typeof nodes?.needsRefresh!=='function'||
    typeof renderer._bindings?.updateSharedForRender!=='function')return false
  const fixed=new WeakSet()
  for(const mesh of [...stage.surfaces,...stage.architecture,...stage.details.parts]){
    if(mesh.layers.isEnabled(STREET_LAYER)&&mesh.runs&&mesh.material!==stage.mats.river)fixed.add(mesh)
  }
  for(const part of stage.woodland.parts)fixed.add(part)
  for(const part of stage.plants?.meshes??[])fixed.add(part)
  stage.parking?.root.traverse(o=>{if(o.isInstancedMesh)fixed.add(o)})
  const states=new WeakMap()
  const check=nodes.needsRefresh
  nodes.needsRefresh=function(ro){
    const mesh=ro.object
    if(fixed.has(mesh)&&(ro.camera===camera||ro.camera===sun.shadow.camera)){
      let state=states.get(ro)
      if(!state)states.set(ro,state=new SiteState())
      const shadow=sun.shadow.map?.depthTexture
      if(state.reusable(mesh,renderer.getRenderTarget(),shadow,ro._geometries.attributes.disposeVersion)){
        this.getNodeFrameForRender(ro)
        return RenderObjectRefreshType.SHARED
      }
    }
    return check.call(this,ro)
  }
  return true
}
