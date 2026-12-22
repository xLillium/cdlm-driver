import {DynamicDrawUsage,REVISION} from 'three'
import {renderGroup,screenSize} from 'three/tsl'
import {uniformPages} from './uniform-pages.js'

// A uniform group has a fixed set of fields. Three r187 empties a Set
// and a resizable array on each update. Retain the indices and range
// references, including the end sentinel read by the upload coalescer.
export class UniformRanges {
  length=0
  constructor(size){this.marked=new Uint8Array(size)}
  has(i){return this.marked[i]===1}
  add(i){
    if(i>=this.marked.length){
      const next=new Uint8Array(i+1)
      next.set(this.marked)
      this.marked=next
    }
    this.marked[i]=1
    return this
  }
  clear(){
    this.marked.fill(0)
    this.length=0
    this[0]=undefined
  }
  push(range){
    this[this.length++]=range
    this[this.length]=undefined
    return this.length
  }
  *[Symbol.iterator](){
    for(let i=0;i<this.length;i++)yield this[i]
  }
}

// WebGL needs the target height to flip gl_FragCoord for shadow sampling.
// ScreenNode.setup creates a new wrapper around the same live size vector
// in each shader. Three keys shared uniform blocks by wrapper ID. Reuse
// just that wrapper during compilation, before offsets are assigned. The
// screen node still writes the active target size on every render.
export function shareScreenSize(backend,screen=screenSize){
  if(!backend.isWebGLBackend||!backend.createNodeBuilder||!screen.isViewportNode)return
  const size=screen.setup()
  if(!size?.isUniformNode||!size.value?.isVector2||size.groupNode!==renderGroup)return
  const create=backend.createNodeBuilder
  backend.createNodeBuilder=function(...args){
    const builder=create.apply(this,args)
    const get=builder.getUniformFromNode
    if(typeof get==='function')builder.getUniformFromNode=function(node,type,stage,name){
      if(type==='vec2'&&node.groupNode===renderGroup&&node.value===size.value&&node.updateType==='none')node=size
      return get.call(this,node,type,stage,name)
    }
    return builder
  }
}

// r187 captures an attribute in a disposal closure even on frequent
// unchanged visits. Texture visits create a default options object before
// checking the version. Read Three's own records without retaining assets.
// Always let Three handle creation, generation changes and dynamic uploads.
function reuseUploads(renderer){
  const attributes=renderer?._attributes,textures=renderer?._textures
  if(attributes?.data instanceof WeakMap&&typeof attributes.update==='function'){
    const update=attributes.update
    attributes.update=function(attribute,type){
      const version=this.data.get(attribute)?.version
      if(version!==undefined&&version===attribute.version&&attribute.usage!==DynamicDrawUsage)return
      return update.call(this,attribute,type)
    }
  }
  if(textures?.data instanceof WeakMap&&typeof textures.updateTexture==='function'){
    const update=textures.updateTexture
    textures.updateTexture=function(texture,options){
      const t=this.data.get(texture)
      if(t?.initialized===true&&t.version===texture.version)return t.generation
      return update.call(this,texture,options)
    }
  }
}

// A binding's group is fixed at shader construction. Three tracks the
// last published version by (group, binding). Store it on a renderer-local
// row for that binding so each sampler visit needs only one weak lookup.
// Object groups are deliberately per-draw and must never be skipped.
export function versionedGroups(nodes){
  if(typeof nodes?.updateGroup!=='function')return
  const seen=new WeakMap()
  nodes.updateGroup=function(binding){
    const group=binding.groupNode
    if(group.updateType==='object')return true
    const row=seen.get(binding)
    if(row?.group===group){
      if(row.version===group.version)return false
      row.version=group.version
    }else seen.set(binding,{group,version:group.version})
    return true
  }
}

// Three keys the environment by (scene, lights, renderer call). Consecutive
// objects in a pass almost always share that key. Avoid two nested WeakMap
// reads per object. A nested shadow or reflection increments info.calls.
export function cacheViewKey(nodes){
  if(!nodes?.renderer?.info||typeof nodes.getCacheKey!=='function')return
  const compute=nodes.getCacheKey
  let scene,lights,call=-1,key
  nodes.getCacheKey=function(nextScene,nextLights){
    const id=this.renderer.info.calls
    if(call===id&&scene===nextScene&&lights===nextLights)return key
    const result=compute.call(this,nextScene,nextLights)
    scene=nextScene;lights=nextLights;call=id;key=result
    return result
  }
}

// Three r187 uploads complete volumes a slice at a time. Our sky and
// street light fields are contiguous and already oriented for WebGPU.
// Send the original view in one operation, including its byte offset.
// Keep texture allocation, mip generation and partial updates with Three.
export function volumeUploads(backend){
  const upload=backend.updateTexture
  if(!upload||!backend.device?.queue?.writeTexture)return
  backend.updateTexture=function(texture,options){
    if(texture.isData3DTexture&&!texture.flipY&&!texture.isRenderTargetTexture&&
       !texture.layerUpdates?.size&&!texture.mipmaps.length&&options?.image?.depth>1){
      const target=this.get(texture)
      const format=target.textureDescriptorGPU?.format
      const stride=format==='rgba8unorm'?4:format==='rg8unorm'?2:format==='r8unorm'?1:0
      const {width,height,depth,data}=options.image
      if(stride&&data instanceof Uint8Array&&data.length===width*height*depth*stride){
        this.device.queue.writeTexture({texture:target.texture},data,
          {bytesPerRow:width*stride,rowsPerImage:height},[width,height,depth])
        target.version=texture.version
        return
      }
    }
    return upload.call(this,texture,options)
  }
}

// Several unrelated uniforms (camera, wetness, wind, sun) change together.
// One short transfer is cheaper than a queue command per changed island.
// This only applies to CPU-owned uniform blocks with a complete CPU mirror.
export function combineWrites(backend){
  const update=backend.updateBinding
  if(!update||!backend.device?.queue)return
  backend.updateBinding=function(binding){
    if(binding.isUniformsGroup&&binding.updateRanges.length>1){
      const {buffer,updateRanges:r}=binding
      const first=r[0].start,last=r[r.length-1],end=last.start+last.count
      if(buffer instanceof Float32Array&&end-first<=512){
        this.device.queue.writeBuffer(this.get(binding).buffer,first*4,buffer,first,end-first)
        return
      }
    }
    return update.call(this,binding)
  }
}

// On r187, re-checking immutable maps on a moving mesh builds the full
// bind group cache key even when nothing is re-bound. In the common case
// only uniform values change. A version bump, a texture swap (including
// rotating sky captures), a storage allocation change or video needs Three's
// complete binding and mip generation path.
export function stableMaps(bindings){
  if(typeof bindings?._update!=='function')return
  const normal=bindings._update,plans=new WeakMap()
  function prepare(group){
    // The identical render group can feed hundreds of draws. With no
    // object fields, every lookup in updateGroup will give the same
    // answer after the first visit. Only use this for compiled groups
    // whose bindings all have the very same shared version counter.
    const shared=group.bindings[0]?.groupNode
    if(shared?.shared&&shared.updateType!=='object'&&group.bindings.length>1&&
       group.bindings.every(b=>b.groupNode===shared)){
      return {shared,version:shared.version}
    }
    const uniforms=[],maps=[],buffers=[]
    for(const entry of group.bindings){
      if(entry.isUniformBuffer)uniforms.push(entry)
      else if(entry.isSampler&&entry.textureNode&&entry.groupNode.updateType==='object')maps.push(entry)
      else if(entry.isStorageBuffer&&entry.access==='readOnly'&&entry.groupNode.updateType==='object'&&
              typeof bindings.attributes?.disposeVersion==='number'){
        buffers.push({entry,attribute:entry.attribute,version:entry.attribute.version})
      }
      else return null
    }
    return {maps,uniforms,buffers,disposed:bindings.attributes?.disposeVersion}
  }
  bindings._update=function(group,all){
    let plan=plans.get(group)
    if(plan===undefined){
      const result=normal.call(this,group,all)
      plans.set(group,prepare(group))
      return result
    }
    if(!plan)return normal.call(this,group,all)
    if(plan.shared){
      const version=plan.shared.version
      if(plan.version===version)return
      const result=normal.call(this,group,all)
      plan.version=version
      return result
    }
    const {maps,uniforms,buffers}=plan
    // Lighting lists are written by a compute pass. Reading their existing
    // GPU buffers needs no CPU upload or key rebuild. Recheck the device
    // allocation after any disposal, even for an unchanged attribute ID.
    for(let i=0;i<buffers.length;i++){
      const row=buffers[i],a=row.entry.attribute
      if(a!==row.attribute||a.version!==row.version||a.usage===DynamicDrawUsage||
         plan.disposed!==this.attributes.disposeVersion){
        const result=normal.call(this,group,all)
        for(let j=0;j<buffers.length;j++){
          const item=buffers[j]
          item.attribute=item.entry.attribute
          item.version=item.attribute.version
        }
        plan.disposed=this.attributes.disposeVersion
        return result
      }
    }
    for(let i=0;i<maps.length;i++){
      const b=maps[i],t=b.texture
      if(!t||b.textureNode.value!==t||b.version!==t.version||t.isStorageTexture||t.isVideoTexture)
        return normal.call(this,group,all)
    }
    for(let i=0;i<uniforms.length;i++){
      const b=uniforms[i]
      if(!this.nodes.updateGroup(b))continue
      if(b.update())this.backend.updateBinding(b)
      if(b.updateRanges.length)b.clearUpdateRanges()
    }
  }
}

// Resolve each field type once per compiled uniform block. Three's own
// typed setters still perform all comparisons and maintain dirty ranges.
function uploadFields(){
  const {uniforms,fieldSetters}=this
  let changed=false
  for(let i=0;i<uniforms.length;i++){
    if(fieldSetters[i].call(this,uniforms[i]))changed=true
  }
  return changed
}
function fieldSetter(field){
  if(field.isNumberUniform)return this.updateNumber
  if(field.isVector2Uniform)return this.updateVector2
  if(field.isVector3Uniform)return this.updateVector3
  if(field.isVector4Uniform)return this.updateVector4
  if(field.isColorUniform)return this.updateColor
  if(field.isMatrix3Uniform)return this.updateMatrix3
  if(field.isMatrix4Uniform)return this.updateMatrix4
  return this.updateByType
}

// Match r187 painterSortStable, returning small integers for depth so
// the sort doesn't box thousands of fractional differences each frame.
export function depthOrder(a,b){
  if(a.groupOrder!==b.groupOrder)return a.groupOrder-b.groupOrder
  if(a.renderOrder!==b.renderOrder)return a.renderOrder-b.renderOrder
  if(a.z!==b.z)return a.z<b.z?-1:a.z>b.z?1:0
  return a.id-b.id
}

// Renderer-local specialisations for Three r187. Leave shader compilation,
// binding lifetime, uploaded buffers and the choice of filters to Three.
export function renderStorage(backend){
  if(REVISION!=='187')return
  if(backend.isWebGPUBackend){
    if(backend.renderer?._opaqueSort===null)backend.renderer.setOpaqueSort(depthOrder)
    reuseUploads(backend.renderer)
    versionedGroups(backend.renderer?._nodes)
    cacheViewKey(backend.renderer?._nodes)
    volumeUploads(backend)
    combineWrites(backend)
    uniformPages(backend)
    stableMaps(backend.renderer?._bindings)
  }
  shareScreenSize(backend)
  if((backend.isWebGLBackend||backend.isWebGPUBackend)&&typeof backend.createUniformBuffer==='function'){
    const create=backend.createUniformBuffer
    backend.createUniformBuffer=function(group){
      const result=create.call(this,group)
      if(group.isUniformsGroup&&group._addedIndices instanceof Set&&
        Array.isArray(group._updateRanges)&&!group._addedIndices.size&&!group._updateRanges.length){
        group._addedIndices=group._updateRanges=new UniformRanges(group.uniforms.length)
        if(this.isWebGPUBackend&&group.updateByType&&group.isNodeUniformsGroup){
          group.fieldSetters=group.uniforms.map(fieldSetter,group)
          group.update=uploadFields
        }
        // Matrix comparisons use the original doubles, independently of
        // the GPU's float32 copy. Keep the CPU mirror unboxed. Leave mixed
        // groups containing booleans alone (true !== 1 in Three's cache).
        if(this.isWebGPUBackend&&group._values===null&&
           group.uniforms.some(u=>u.isMatrix4Uniform)&&
           !group.uniforms.some(u=>u.getType?.()==='bool')){
          group._values=new Float64Array(group.buffer)
        }
      }
      return result
    }
  }
  if(backend.isWebGPUBackend&&typeof backend.updateSampler==='function'){
    const update=backend.updateSampler,seen=new WeakMap()
    backend.updateSampler=function(binding){
      const t=binding.texture
      // A depth sampler can change its comparison mode per texture node.
      if(t.isDepthTexture)return update.call(this,binding)
      const row=seen.get(binding),data=this.get(binding)
      if(row&&data.sampler&&row.sampler===data.sampler&&row.key===data.samplerKey&&
        row.texture===t&&row.min===t.minFilter&&row.mag===t.magFilter&&
        row.s===t.wrapS&&row.t===t.wrapT&&row.r===t.wrapR&&row.aniso===t.anisotropy)return row.key
      const key=update.call(this,binding)
      seen.set(binding,{key,texture:t,sampler:data.sampler,min:t.minFilter,mag:t.magFilter,
        s:t.wrapS,t:t.wrapT,r:t.wrapR,aniso:t.anisotropy})
      return key
    }
  }
}
