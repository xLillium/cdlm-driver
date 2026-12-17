import {DynamicDrawUsage,REVISION} from 'three'
import {renderGroup,screenSize} from 'three/tsl'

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

// Renderer-local specialisations for Three r187. Leave shader compilation,
// binding lifetime, uploaded buffers and the choice of filters to Three.
export function renderStorage(backend){
  if(REVISION!=='187')return
  if(backend.isWebGPUBackend)reuseUploads(backend.renderer)
  shareScreenSize(backend)
  if((backend.isWebGLBackend||backend.isWebGPUBackend)&&typeof backend.createUniformBuffer==='function'){
    const create=backend.createUniformBuffer
    backend.createUniformBuffer=function(group){
      const result=create.call(this,group)
      if(group.isUniformsGroup&&group._addedIndices instanceof Set&&
        Array.isArray(group._updateRanges)&&!group._addedIndices.size&&!group._updateRanges.length){
        group._addedIndices=group._updateRanges=new UniformRanges(group.uniforms.length)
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
