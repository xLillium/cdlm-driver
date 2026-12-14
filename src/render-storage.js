import {REVISION} from 'three'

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

// Renderer-local specialisations for Three r187. Leave shader compilation,
// binding lifetime, uploaded buffers and the choice of filters to Three.
export function renderStorage(backend){
  if(REVISION!=='187')return
  if(backend.isWebGLBackend&&typeof backend.createUniformBuffer==='function'){
    const create=backend.createUniformBuffer
    backend.createUniformBuffer=function(group){
      const result=create.call(this,group)
      if(group.isUniformsGroup&&group._addedIndices instanceof Set&&
        Array.isArray(group._updateRanges)&&!group._addedIndices.size&&!group._updateRanges.length){
        group._addedIndices=group._updateRanges=new UniformRanges(group.uniforms.length)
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
