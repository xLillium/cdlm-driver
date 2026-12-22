// Three r187 gives each draw its own small uniform buffer. Keep the same
// WGSL layout and binding size, but place several blocks at aligned offsets
// in one GPU buffer. Only CPU-owned uniform groups can share a page.
const bytes=32768

export function uniformPages(backend){
  const {device,bindingUtils,createUniformBuffer,destroyUniformBuffer,updateBinding,finishRender,finishCompute}=backend
  const alignment=device?.limits?.minUniformBufferOffsetAlignment
  if(!alignment||alignment>256||!bindingUtils?.createBindGroup||!device.queue?.writeBuffer||
     !createUniformBuffer||!destroyUniformBuffer||!updateBinding||!finishRender||!finishCompute)return

  const pools=new Map(),dirty=[]
  function write(slot){
    const {page,offset,source}=slot
    // Copy bytes, including integer fields packed into a Float32Array.
    page.data.set(source,offset)
    if(!page.end)dirty.push(page)
    if(offset<page.start)page.start=offset
    const end=offset+source.length
    if(end>page.end)page.end=end
  }
  function allocate(group){
    const buffer=group.buffer,size=buffer.byteLength
    const stride=Math.ceil(size/alignment)*alignment
    // Keep view uniforms separate. Nested shadow and reflection passes
    // change them even when every object in the scene is stationary.
    const key=group.groupNode.shared?-stride:stride
    let pool=pools.get(key)
    if(!pool)pools.set(key,pool=new Set())
    let page=pool.values().next().value
    if(!page){
      const gpu=device.createBuffer({label:'Langeais uniforms',size:bytes,
        usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
      page={gpu,data:new Uint8Array(bytes),start:bytes,end:0,used:0,next:0,free:[],pool}
      pool.add(page)
    }
    const reused=page.free.length>0
    const offset=reused?page.free.pop():page.next
    if(!reused)page.next+=stride
    if(!page.free.length&&page.next+stride>bytes)pool.delete(page)
    page.used++
    const source=new Uint8Array(buffer.buffer,buffer.byteOffset,size)
    const slot={page,offset,source,resource:{buffer:page.gpu,offset,size}}
    // A freshly created GPU buffer is zero-filled. A recycled range may
    // contain a previous object's values even if the new group is all zero.
    if(reused)write(slot)
    return slot
  }
  backend.createUniformBuffer=function(group){
    if(!group.isNodeUniformsGroup||!group.groupNode||!group.buffer.byteLength||group.buffer.byteLength>1024)
      return createUniformBuffer.call(this,group)
    const data=this.get(group)
    if(data.buffer!==undefined)return
    const slot=data.uniformSlot=allocate(group)
    data.buffer=slot.page.gpu
  }
  backend.destroyUniformBuffer=function(group){
    const slot=this.get(group).uniformSlot
    if(!slot)return destroyUniformBuffer.call(this,group)
    const {page,offset}=slot
    if(--page.used){
      page.free.push(offset)
      page.pool.add(page)
    }else{
      page.pool.delete(page)
      page.gpu.destroy()
    }
    this.delete(group)
  }

  // r187 builds GPU resources in binding-point order. Supply the offsets
  // only at descriptor creation. Three still creates and caches all views,
  // samplers, groups and layouts. Never patch the application's GPUDevice.
  const createGroup=bindingUtils.createBindGroup
  let bindings
  const scope={backend:{get:item=>backend.get(item),device:{
    importExternalTexture:options=>device.importExternalTexture(options),
    createBindGroup(descriptor){
      for(const entry of descriptor.entries){
        const binding=bindings[entry.binding]
        if(!binding.isUniformBuffer)continue
        const slot=backend.get(binding).uniformSlot
        if(slot)entry.resource=slot.resource
      }
      return device.createBindGroup(descriptor)
    }
  }}}
  bindingUtils.createBindGroup=function(group,layout){
    const previous=bindings
    bindings=group.bindings
    try{return createGroup.call(scope,group,layout)}
    finally{bindings=previous}
  }
  backend.updateBinding=function(group){
    if(group.isNodeUniformsGroup){
      const slot=this.get(group).uniformSlot
      if(slot)return write(slot)
    }
    return updateBinding.call(this,group)
  }
  function flush(){
    // A nested camera submits independently. Flush before each submit,
    // never at the end of the animation callback.
    for(let i=0;i<dirty.length;i++){
      const {gpu,data,start,end,used}=dirty[i]
      if(used)device.queue.writeBuffer(gpu,start,data,start,end-start)
      dirty[i].start=bytes
      dirty[i].end=0
    }
    dirty.length=0
  }
  // r187 marks node uniform groups visible in all three shader stages,
  // even when a group only supplies one vertex shader.
  backend.finishCompute=function(group){
    flush()
    return finishCompute.call(this,group)
  }
  backend.finishRender=function(context){
    flush()
    return finishRender.call(this,context)
  }
}
