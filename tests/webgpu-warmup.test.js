import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {REVISION} from 'three'
import {queuePipelines,expandWGSL,mergeUltra} from '../src/webgpu-warmup.js'
import {ARCHIVE,ultraPath,fingerprint,shaderSources,staleness,splitUltra,descriptorHashes} from '../scripts/warmup-archive.mjs'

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

// A miniature project: one shader module, the helper it imports, and a module
// that cannot reach a shader.
function project(t,eol='\n'){
  const root=mkdtempSync(join(tmpdir(),'warmup-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const write=(path,text)=>writeFileSync(join(root,path),text.replaceAll('\n',eol))
  mkdirSync(join(root,'src'))
  write('vite.config.js','export default {}\n')
  write('src/sky.js',"import {float} from 'three/tsl'\nimport {HAZE} from './haze.js'\n")
  write('src/haze.js','export const HAZE=2\n')
  write('src/menu.js','export const menu=1\n')
  return {root,write}
}

test('the fingerprint follows shader inputs and ignores line endings and location',t=>{
  const {root,write}=project(t),before=fingerprint(root,'187')
  assert.deepEqual(shaderSources(root).map(([file])=>file),['src/haze.js','src/sky.js'])
  assert.equal(fingerprint(project(t,'\r\n').root,'187'),before)
  write('src/menu.js','export const menu=2\n')
  assert.equal(fingerprint(root,'187'),before)
  assert.notEqual(fingerprint(root,'188'),before)
  write('src/haze.js','export const HAZE=3\n')
  const helper=fingerprint(root,'187')
  assert.notEqual(helper,before)
  write('vite.config.js','export default {base:1}\n')
  assert.notEqual(fingerprint(root,'187'),helper)
})

test('both archives must exist, match the sources and come from one capture',t=>{
  const {root,write}=project(t)
  const save=(path,value)=>writeFileSync(join(root,path),gzipSync(JSON.stringify(value)))
  assert.match(staleness(root),/warmup\.gz is missing/)
  const stamp=fingerprint(root)
  save(ARCHIVE,{fingerprint:stamp,id:'a'})
  assert.match(staleness(root),/warmup-ultra\.gz is missing/)
  save(ultraPath(ARCHIVE),{fingerprint:stamp,base:'b'})
  assert.match(staleness(root),/different capture/)
  save(ultraPath(ARCHIVE),{fingerprint:stamp,base:'a'})
  assert.equal(staleness(root),undefined)
  write('src/haze.js','export const HAZE=3\n')
  assert.match(staleness(root),/current shader sources/)
})

test('the Ultra delta stores only new descriptors and restores the Ultra queue',()=>{
  const {lines,pipelines}=archive()
  const highOnly={...pipelines[0],multisample:{count:1}}
  const base={revision:REVISION,id:'a',lines,pipelines:[pipelines[0],highOnly]}
  const own={...pipelines[0],fragment:{...pipelines[0].fragment,module:{code:[4],ids:[]}}}
  const all=[...lines,'ultra']
  const ultra=[own,pipelines[0],own]
  const delta=splitUltra(base,ultra,all)
  assert.deepEqual(delta.lines,['ultra'])
  assert.deepEqual(delta.pipelines,[own])
  assert.deepEqual(descriptorHashes(mergeUltra(base,delta)),descriptorHashes({lines:all,pipelines:ultra}))
})

test('an absent or mismatched Ultra delta queues nothing',async()=>{
  const base={...archive(),id:'a'}
  const delta=splitUltra(base,base.pipelines,base.lines)
  const {device,rows}=fakeDevice()
  for(const value of [undefined,{},{...delta,base:'b'},{...delta,revision:'unknown'}]){
    const finish=queuePipelines(device,async()=>mergeUltra(base,value))
    await tick()
    await finish()
  }
  assert.deepEqual(mergeUltra({},delta),{})
  assert.equal(rows.length,0)
})

const ultraFile=new URL('../'+ultraPath(ARCHIVE),import.meta.url)
test('the shipping Ultra delta completes the shared archive',{skip:!existsSync(ultraFile)},()=>{
  const read=file=>JSON.parse(gunzipSync(readFileSync(file)))
  const {lines,pipelines}=mergeUltra(read(new URL('../'+ARCHIVE,import.meta.url)),read(ultraFile))
  assert.ok(pipelines?.length)
  for(const row of pipelines){
    for(const stage of ['vertex','fragment'])assert.ok(expandWGSL(row[stage].module,lines).includes('@'+stage))
  }
})
