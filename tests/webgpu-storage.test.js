import test from 'node:test'
import assert from 'node:assert/strict'
import {cacheViewKey,combineWrites,depthOrder,stableMaps,versionedGroups,volumeUploads} from '../src/render-storage.js'

test('successive draws reuse a view key only inside the same renderer call, scene and lights',()=>{
  let visits=0
  const nodes={renderer:{info:{calls:1}},getCacheKey(){return ++visits}}
  cacheViewKey(nodes)
  const scene={},lights={}
  assert.equal(nodes.getCacheKey(scene,lights),1)
  assert.equal(nodes.getCacheKey(scene,lights),1)
  nodes.renderer.info.calls++
  assert.equal(nodes.getCacheKey(scene,lights),2)
  assert.equal(nodes.getCacheKey(scene,{}),3)
  assert.equal(nodes.getCacheKey({},lights),4)
  assert.equal(nodes.getCacheKey(scene,lights),5)
})

test('shared view blocks advance once, read-only storage checks identity, version and disposal',()=>{
  let full=0,local=0
  const bindings={attributes:{disposeVersion:0},nodes:{updateGroup:()=>true},_update(){full++}}
  stableMaps(bindings)
  const shared={updateType:'render',shared:true,version:2}
  const group={bindings:[{groupNode:shared},{groupNode:shared}]}
  bindings._update(group);bindings._update(group)
  shared.version++
  bindings._update(group);bindings._update(group)
  assert.equal(full,2)
  const storage={isStorageBuffer:true,access:'readOnly',groupNode:{updateType:'object'},attribute:{version:0}}
  const uniform={isUniformBuffer:true,update(){local++;return false},updateRanges:[]}
  const mixed={bindings:[storage,uniform]}
  bindings._update(mixed);bindings._update(mixed)
  storage.attribute.version++
  bindings._update(mixed)
  storage.attribute={version:1}
  bindings._update(mixed)
  bindings.attributes.disposeVersion++
  bindings._update(mixed);bindings._update(mixed)
  assert.equal(full,6)
  assert.equal(local,2)
})

test('one volume write respects subarray offsets and tightly packed 3D rows',()=>{
  const writes=[],other=[]
  const target={texture:{},textureDescriptorGPU:{format:'rgba8unorm'}}
  const backend={device:{queue:{writeTexture(...args){writes.push(args)}}},get:()=>target,
    updateTexture(t){other.push(t)}}
  volumeUploads(backend)
  const t={isData3DTexture:true,mipmaps:[],version:8}
  const data=new Uint8Array(new ArrayBuffer(52+12*5*4),52)
  const options={image:{data,width:3,height:5,depth:4}}
  backend.updateTexture(t,options)
  assert.equal(writes.length,1)
  assert.equal(writes[0][1],data)
  assert.deepEqual(writes[0],[{texture:target.texture},data,{bytesPerRow:12,rowsPerImage:5},[3,5,4]])
  assert.equal(target.version,8)
  for(const flags of [{flipY:true},{isData3DTexture:false},{isRenderTargetTexture:true},
    {mipmaps:[{}]},{layerUpdates:new Set([2])}])backend.updateTexture({...t,...flags},options)
  backend.updateTexture(t,{image:{...options.image,data:data.subarray(8)}})
  target.textureDescriptorGPU.format='rgba16float'
  backend.updateTexture(t,options)
  assert.equal(other.length,7)
  assert.equal(writes.length,1)
})

test('opaque depth sorting preserves group, material order, tiny depth differences and ties',()=>{
  const rows=Array.from({length:138},(_,id)=>({
    id,groupOrder:id%3-1,renderOrder:id%4,z:[.1,.1+Number.EPSILON,.1,-.4,0][id%5]
  })).reverse()
  const expected=rows.slice().sort((a,b)=>
    a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id)
  assert.deepEqual(rows.sort(depthOrder),expected)
})

test('WebGPU uniform versions are independent across bindings, group swaps and object passes',()=>{
  const nodes={updateGroup(){}}
  versionedGroups(nodes)
  const shared={updateType:'render',version:7}
  const a={groupNode:shared},b={groupNode:shared}
  assert.equal(nodes.updateGroup(a),true)
  assert.equal(nodes.updateGroup(a),false)
  assert.equal(nodes.updateGroup(b),true)
  shared.version++
  assert.equal(nodes.updateGroup(a),true)
  assert.equal(nodes.updateGroup(b),true)
  a.groupNode={...shared}
  assert.equal(nodes.updateGroup(a),true)
  a.groupNode={updateType:'object',version:8}
  assert.equal(nodes.updateGroup(a),true)
  assert.equal(nodes.updateGroup(a),true)
})

test('coalesced writes use byte offsets on the device and elements in the complete CPU mirror',()=>{
  const writes=[],dest={}
  const backend={device:{queue:{writeBuffer(...args){writes.push(args)}}},get:()=>({buffer:dest}),
    updateBinding(b){writes.push([b])}}
  combineWrites(backend)
  const buffer=new Float32Array(1024)
  const b={isUniformsGroup:true,buffer,updateRanges:[{start:12,count:2},{start:36,count:16}]}
  backend.updateBinding(b)
  assert.deepEqual(writes.pop(),[dest,48,buffer,12,40])
  b.updateRanges.push({start:800,count:2})
  backend.updateBinding(b)
  assert.deepEqual(writes.pop(),[b])
  b.updateRanges.length=1
  backend.updateBinding(b)
  assert.deepEqual(writes.pop(),[b])
})

test('moving draws refresh uniforms and revert to Three on swaps, version changes and storage maps',()=>{
  const t={version:3},map={isSampler:true,textureNode:{value:t},groupNode:{updateType:'object'},texture:t,version:3}
  let full=0,updates=0,clears=0
  const uniform={isUniformBuffer:true,update:()=>true,updateRanges:[{}],clearUpdateRanges(){clears++}}
  const group={bindings:[map,uniform]}
  const bindings={nodes:{updateGroup:()=>true},backend:{updateBinding(){updates++}},_update(){full++}}
  stableMaps(bindings)
  bindings._update(group)
  bindings._update(group)
  assert.deepEqual([full,updates,clears],[1,1,1])
  map.textureNode.value={version:3}
  bindings._update(group)
  map.textureNode.value=t
  t.version++
  bindings._update(group)
  map.version=4
  t.isStorageTexture=true
  bindings._update(group)
  assert.deepEqual([full,updates,clears],[4,1,1])
  const storage={bindings:[{isStorageBuffer:true}]}
  bindings._update(storage)
  bindings._update(storage)
  assert.equal(full,6)
})
