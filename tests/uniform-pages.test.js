import test from 'node:test'
import assert from 'node:assert/strict'
import WebGPUBindingUtils from 'three/src/renderers/webgpu/utils/WebGPUBindingUtils.js'
import {uniformPages} from '../src/uniform-pages.js'

globalThis.GPUBufferUsage??={UNIFORM:64,COPY_DST:8}

function setup(){
  const data=new WeakMap(),events=[]
  const backend={
    device:{
      limits:{minUniformBufferOffsetAlignment:256},
      createBuffer({size}){return {data:new Uint8Array(size),destroy(){this.dead=true}}},
      createBindGroup({entries}){return entries.map(e=>e.resource)},
      queue:{writeBuffer(gpu,offset,data,start,length){
        assert.ok(!gpu.dead)
        gpu.data.set(data.subarray(start,start+length),offset)
        events.push('write')
      }}
    },
    get(key){if(!data.has(key))data.set(key,{});return data.get(key)},
    delete(key){data.delete(key)},
    createUniformBuffer(group){this.get(group).buffer='standalone'},
    destroyUniformBuffer(){events.push('destroy')},
    updateBinding(){events.push('direct')},
    finishRender(name){events.push(name)},
    finishCompute(name){events.push(name)}
  }
  backend.bindingUtils=new WebGPUBindingUtils(backend)
  uniformPages(backend)
  const group=(n=16,visibility=7)=>{
    const b={isNodeUniformsGroup:true,isUniformBuffer:true,groupNode:{shared:false},
      visibility,buffer:new Float32Array(n)}
    backend.createUniformBuffer(b)
    return b
  }
  return {backend,events,group}
}

test('real Three binding descriptors keep uniform sizes, storage and bit-exact adjacent values',()=>{
  const {backend:b,events,group}=setup()
  const a=group(),c=group(28),storage={isStorageBuffer:true,attribute:{}}
  b.get(storage.attribute).buffer='storage'
  const [first,other,last]=b.bindingUtils.createBindGroup({bindings:[a,storage,c]}, {})
  assert.equal(first.buffer,last.buffer)
  assert.deepEqual([first.offset,first.size,other.buffer,last.offset,last.size],[0,64,'storage',256,112])
  new Uint32Array(a.buffer.buffer)[0]=0xff801234
  c.buffer[27]=9
  b.updateBinding(a);b.updateBinding(c)
  b.finishRender('shadow')
  const data=first.buffer.data
  assert.equal(new Uint32Array(data.buffer)[0],0xff801234)
  assert.equal(new Float32Array(data.buffer,last.offset)[27],9)
  c.buffer[27]=11
  b.updateBinding(c)
  b.finishRender('colour')
  assert.equal(new Float32Array(data.buffer,last.offset)[27],11)
  assert.deepEqual(events,['write','shadow','write','colour'])
})

test('zero uniforms replace old data and only the last release destroys a page',()=>{
  const {backend:b,events,group}=setup()
  const a=group(),keep=group()
  const gpu=b.get(a).buffer
  a.buffer.fill(4)
  b.updateBinding(a);b.finishRender('main')
  b.destroyUniformBuffer(a)
  assert.ok(!gpu.dead)
  const fresh=group()
  assert.equal(b.get(fresh).buffer,gpu)
  b.finishRender('rear')
  assert.ok(gpu.data.every(v=>v===0))
  b.updateBinding(keep)
  b.destroyUniformBuffer(keep);b.destroyUniformBuffer(fresh)
  b.finishRender('end')
  assert.ok(gpu.dead)
  assert.deepEqual(events,['write','main','write','rear','end'])
})

test('compute flushes visible uniform blocks before dispatch submission and leaves large buffers direct',()=>{
  const {backend:b,events,group}=setup()
  const compute=group(4),large=group(1024)
  assert.equal(b.get(large).buffer,'standalone')
  b.updateBinding(large);b.destroyUniformBuffer(large)
  b.updateBinding(compute)
  b.finishCompute('compute')
  b.finishRender('render')
  assert.deepEqual(events,['direct','destroy','write','compute','render'])
})
