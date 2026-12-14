import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Matrix4,Vector4,Texture,DepthTexture,LinearFilter,RepeatWrapping,NearestFilter} from 'three'
import WebGPUTextureUtils from 'three/src/renderers/webgpu/utils/WebGPUTextureUtils.js'
import UniformsGroup from 'three/src/renderers/common/UniformsGroup.js'
import {NumberNodeUniform,Vector4NodeUniform,ColorNodeUniform,Matrix4NodeUniform} from 'three/src/renderers/common/nodes/NodeUniform.js'
import {renderGroup,uniform,screenSize} from 'three/tsl'
import {renderStorage,UniformRanges} from '../src/render-storage.js'
import {random} from '../src/math.js'

test('WebGL2 changes exactly the same bytes and ranges as the stock uniform groups',()=>{
  const rng=random(37130)
  const renderer={isWebGLBackend:true,createUniformBuffer(g){return g.buffer}}
  renderStorage(renderer)
  const a=new UniformsGroup('original'),b=new UniformsGroup('packed')
  const nodes=[]
  for(let i=0;i<60;i++){
    const [ctor,type,value]=[
      [NumberNodeUniform,'float',0],[NumberNodeUniform,'int',0],
      [Vector4NodeUniform,'vec4',new Vector4()],[Matrix4NodeUniform,'mat4',new Matrix4()],
      [ColorNodeUniform,'color',new Color()]
    ][i%5]
    const node={name:'field'+i,type,value}
    nodes.push(node)
    a.addUniform(new ctor(node))
    b.addUniform(new ctor(node))
  }
  assert.equal(renderer.createUniformBuffer(b),b.buffer)
  assert.ok(b.updateRanges instanceof UniformRanges)
  assert.equal(a.buffer.length,b.buffer.length)
  for(let frame=0;frame<512;frame++){
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i]
      if(frame%7!==0&&rng()>(frame%6)*.18)continue
      if(n.type==='int')n.value=(rng()-.5)*1400|0
      else if(n.type==='float')n.value=1000*rng()
      else if(n.type==='vec4')n.value.set(rng(),rng(),rng(),rng())
      else if(n.type==='color')n.value.setRGB(rng(),rng(),rng())
      else n.value.makeRotationY(rng()*6)
    }
    assert.equal(a.update(),b.update())
    assert.equal(a.update(),b.update())
    assert.deepEqual(a.buffer,b.buffer)
    assert.deepEqual(a.updateRanges,[...b.updateRanges])
    for(let j=0;j<a.updateRanges.length;j++)assert.deepEqual(a.updateRanges[j],b.updateRanges[j])
    assert.equal(b.updateRanges[b.updateRanges.length],undefined)
    a.clearUpdateRanges();b.clearUpdateRanges()
    assert.equal(b.updateRanges[0],undefined)
    assert.equal(b.updateRanges.length,0)
  }
  // Creating another device buffer must preserve pending uploads.
  b.addUniformUpdateRange(b.uniforms[7])
  const ranges=b.updateRanges
  renderer.createUniformBuffer(b)
  assert.equal(b.updateRanges,ranges)
  assert.equal(ranges.length,1)
  assert.ok(new UniformsGroup('other')._addedIndices instanceof Set)
})

function device(optimize){
  const pool=new WeakMap()
  let calls=0
  const backend={isWebGPUBackend:true,
    device:{createSampler:d=>({...d})},
    hasCompatibility:()=>true,
    get(b){if(!pool.has(b))pool.set(b,{});return pool.get(b)},
    updateSampler(b){calls++;return utils.updateSampler(b)}
  }
  const utils=new WebGPUTextureUtils(backend)
  if(optimize)renderStorage(backend)
  return {backend,utils,calls:()=>calls}
}
test('WebGPU retains filter keys only for unchanged colour samplers and live resources',()=>{
  const stock=device(false),cached=device(true)
  let compare=false
  const b={texture:new Texture(),textureNode:{isSampleCompare:()=>compare}}
  const sync=()=>{
    const expected=stock.backend.updateSampler(b)
    assert.equal(cached.backend.updateSampler(b),expected)
    assert.deepEqual(stock.backend.get(b),cached.backend.get(b))
    assert.deepEqual(stock.utils._samplerCache,cached.utils._samplerCache)
  }
  for(let i=0;i<100;i++)sync()
  assert.equal(cached.calls(),1)
  for(const [field,v] of [['minFilter',LinearFilter],['magFilter',NearestFilter],['wrapS',RepeatWrapping],
    ['wrapT',RepeatWrapping],['wrapR',RepeatWrapping],['anisotropy',4]]){
    const hits=cached.calls()
    b.texture[field]=v;sync();sync()
    assert.equal(cached.calls(),hits+1)
  }
  b.texture=new Texture()
  sync()
  for(const d of [cached,stock])d.utils._releaseSampler(d.backend.get(b))
  sync()
  b.texture=new DepthTexture(16,16)
  b.texture.compareFunction=515
  sync();compare=true;sync();compare=false;sync()
  b.texture=new Texture()
  sync()
  assert.ok(cached.calls()<stock.calls()/5)
})

test('only WebGL2 screen-size wrappers with the same live value share their layout key',()=>{
  const make=()=>({
    getUniformFromNode(node,type,stage,name){return {node,type,stage,name,owner:this}}
  })
  const gl={isWebGLBackend:true,createNodeBuilder:make}
  const gpu={isWebGPUBackend:true,createNodeBuilder:make}
  renderStorage(gl);renderStorage(gpu)
  assert.equal(gpu.createNodeBuilder,make)
  const a=screenSize.setup(),b=screenSize.setup(),first=gl.createNodeBuilder()
  const lookup=(n,type='vec2',builder=gl.createNodeBuilder())=>builder.getUniformFromNode(n,type,'fragment','height')
  const common=lookup(a,'vec2',first)
  assert.deepEqual(common,{node:common.node,type:'vec2',stage:'fragment',name:'height',owner:first})
  assert.notEqual(a,b)
  assert.equal(common.node,lookup(b).node)
  assert.equal(common.node.value,b.value)
  assert.equal(lookup(a,'vec4').node,a)
  const own=uniform(a.value.clone()).setGroup(renderGroup)
  const isolated=uniform(a.value)
  const custom=screenSize.setup().onRenderUpdate(()=>a.value)
  for(const node of [own,isolated,custom])assert.equal(lookup(node).node,node)
  assert.equal(lookup(a,'vec2',gpu.createNodeBuilder()).node,a)
})
