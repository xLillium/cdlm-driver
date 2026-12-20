import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {REVISION} from 'three'
import {queuePipelines,expandWGSL} from '../src/webgpu-warmup.js'

const tick=()=>new Promise(resolve=>setImmediate(resolve))
function archive(){
  const descriptor={
    vertex:{entryPoint:'main',module:{code:[0,1],ids:[]}},
    fragment:{module:{code:[0,2,3],ids:[16,0,9]},targets:[{format:'rgba16float'}]},
    layout:{bindGroupLayouts:[{entries:[{binding:0,visibility:2,texture:{}}]}]},
    multisample:{count:4},depthStencil:{format:'depth32float'}
  }
  return {revision:REVISION,lines:['// shared','vertex','nodeVar$=nodeConst$+nodeUniform$',''],pipelines:Array(8).fill(descriptor)}
}

function fakeDevice(){
  const rows=[],scopes=[],resolve=[]
  const device={
    pushErrorScope:type=>scopes.push(type),
    popErrorScope(){scopes.pop();return Promise.resolve(null)},
    createBindGroupLayout:group=>({group}),
    createPipelineLayout:layout=>({layout}),
    createShaderModule:module=>({module}),
    createRenderPipelineAsync(options){
      rows.push(options)
      return new Promise(done=>resolve.push(done))
    }
  }
  return {device,rows,scopes,resolve}
}

test('the shipping archive contains complete WGSL modules for both scene layouts',()=>{
  const file=new URL('../src/webgpu-warmup.gz',import.meta.url)
  const {revision,lines,pipelines}=JSON.parse(gunzipSync(readFileSync(file)))
  assert.equal(revision,REVISION)
  const outputs=new Set()
  for(const row of pipelines){
    const targets=row.fragment.targets.map(t=>t.format)
    outputs.add(row.multisample.count+' '+targets.join(' '))
    assert.equal(row.depthStencil.format,'depth32float')
    assert.ok(row.layout.bindGroupLayouts.every(group=>Array.isArray(group.entries)))
    for(const stage of ['vertex','fragment']){
      const {code,ids}=row[stage].module
      assert.ok(code.every(i=>Number.isInteger(i)&&typeof lines[i]==='string'))
      assert.ok(ids.every(Number.isInteger))
      assert.ok(expandWGSL({code,ids},lines).includes('@'+stage))
    }
  }
  assert.deepEqual(outputs,new Set(['4 rgba16float rgba8unorm','1 rgba16float']))
})

test('preloaded pipelines preserve shader source and descriptors with bounded parallelism',async()=>{
  const {device,rows,scopes,resolve}=fakeDevice()
  const input=archive(),original=structuredClone(input)
  const finish=queuePipelines(device,async()=>input,2)
  await tick()
  assert.equal(rows.length,2)
  assert.deepEqual(scopes,[])
  const row=rows[0]
  assert.equal(row.vertex.module.module.code,'// shared\nvertex')
  assert.equal(row.fragment.module.module.code,'// shared\nnodeVar16=nodeConst0+nodeUniform9\n')
  assert.equal(row.multisample.count,4)
  assert.equal(row.depthStencil.format,'depth32float')
  assert.deepEqual(row.layout.layout.bindGroupLayouts[0].group,input.pipelines[0].layout.bindGroupLayouts[0])
  assert.deepEqual(input,original)
  resolve[1]({})
  await tick()
  assert.equal(rows.length,3)
  let done=false
  const pending=finish().then(()=>{done=true})
  resolve[0]({})
  await tick()
  assert.equal(done,false)
  resolve[2]({})
  await pending
  assert.equal(rows.length,3)
  assert.equal(done,true)
})

test('a late archive cannot delay launch or queue work after the loader',async()=>{
  const {device,rows}=fakeDevice()
  let finishRead,signal
  const finish=queuePipelines(device,s=>{signal=s;return new Promise(done=>{finishRead=done})})
  await finish()
  assert.ok(signal.aborted)
  finishRead(archive())
  await tick()
  assert.equal(rows.length,0)
})

test('unavailable, malformed or obsolete archives leave the device untouched',async()=>{
  const {device,rows}=fakeDevice()
  for(const read of [async()=>{throw Error('offline')},async()=>null,async()=>({}),
    async()=>({...archive(),revision:'unknown'})]){
    const finish=queuePipelines(device,read)
    await tick()
    await finish()
  }
  assert.equal(rows.length,0)
})

test('driver rejection and synchronous failures release validation scopes and stop prefetch',async()=>{
  for(const mode of ['sync','async','validation']){
    const {device,scopes}=fakeDevice()
    let attempts=0
    device.createRenderPipelineAsync=()=>{
      attempts++
      if(mode==='sync')throw Error('unsupported')
      return mode==='async'?Promise.reject(Error('unsupported')):Promise.resolve({})
    }
    if(mode==='validation')device.popErrorScope=async()=>{scopes.pop();return Error('invalid')}
    const finish=queuePipelines(device,async()=>archive(),1)
    await tick()
    await finish()
    assert.equal(attempts,1)
    assert.deepEqual(scopes,[])
  }
})
