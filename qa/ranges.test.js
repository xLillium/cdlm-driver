import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry} from 'three'
import {installRuns,IndexRuns} from '../src/ranges.js'

function make(){
  const raw=new Uint32Array(61*3).map((_,i)=>i)
  const geometry=new BufferGeometry()
  geometry.setIndex(new BufferAttribute(new Uint32Array(raw.length),1))
  const middle=raw.subarray(9,12*3)
  const tiles=[
    {indices:raw.subarray(0,9)},
    {indices:middle,chunks:[{indices:middle.subarray(0,9)},{indices:middle.subarray(9,21)},{indices:middle.subarray(21)}]},
    {indices:raw.subarray(36,120)},
    {indices:raw.subarray(120)}
  ]
  return {tiles,frustumCulled:true,geometry}
}

function submit(mesh,visible){
  const {runs,geometry}=mesh
  const assembled=[]
  runs.clear()
  for(const entry of visible)runs.append(entry)
  assert.equal(runs.finish(geometry.drawRange),visible.length>0)
  for(let i=0;i<runs.count;i++){
    const start=runs.starts[i]/4
    assembled.push(...geometry.index.array.subarray(start,start+runs.counts[i]))
  }
  assert.deepEqual(assembled,visible.flatMap(p=>[...p.indices]))
  assert.equal(geometry.index.version,0)
}

test('resident index runs keep every visible triangle in original order',()=>{
  const mesh=make()
  mesh.runs=new IndexRuns(mesh)
  const [a,b,c,d]=mesh.tiles,parts=[a,...b.chunks,c,d]
  for(let i=0;i<1<<parts.length;i++){
    const visible=parts.filter((p,k)=>(i>>k)&1)
    submit(mesh,visible)
    const expected=visible.filter((p,k)=>!k||p.firstIndex!==visible[k-1].firstIndex+visible[k-1].indices.length).length
    assert.equal(mesh.runs.count,expected)
  }
  submit(mesh,mesh.tiles)
  assert.equal(mesh.runs.count,1)
  assert.deepEqual(mesh.geometry.drawRange,{start:0,count:183})
  submit(mesh,[b.chunks[1],c])
  assert.deepEqual(mesh.geometry.drawRange,{start:18,count:12})
})

test('WebGPU retains bindings, first command, per-command counts and warmup range',()=>{
  const mesh=make(),draws=[],calls=[]
  const backend={isWebGPUBackend:true,_draw(ro,info,context,pipeline,bindings,streams,draw,encoder){
    encoder.drawIndexed(draw.count,1,draw.start,0,0)
    info.update(ro.object,draw.count,1)
  }}
  assert.ok(installRuns(backend,[mesh]))
  const [a,b,c]=mesh.tiles
  submit(mesh,[a,b.chunks[1],c])
  const encoder={drawIndexed(...args){draws.push(args)}}
  const info={update(obj,n,instances){assert.equal(obj,mesh);calls.push([n,instances])}}
  const draw=()=>backend._draw({object:mesh},info,null,null,null,null,mesh.geometry.drawRange,encoder,{})
  draw()
  assert.deepEqual(draws,[[9,1,0,0,0],[12,1,18,0,0],[84,1,36,0,0]])
  assert.deepEqual(calls,[[9,1],[12,1],[84,1]])
  mesh.frustumCulled=false
  mesh.geometry.drawRange.count=3
  draw()
  assert.equal(draws.length,4)
  assert.equal(draws[3][0],3)
})

test('WebGL2 sends byte offsets and element counts and leaves unrelated meshes alone',()=>{
  const mesh=make(),calls=[]
  const backend={isWebGLBackend:true,_draw(obj,buffer,start,size){calls.push([start,size])}}
  assert.ok(installRuns(backend,[mesh]))
  const [a,b,c]=mesh.tiles
  const buffer={renderMultiDraw(first,n,count){
    calls.push([[...first.subarray(0,count)],[...n.subarray(0,count)]])
  }}
  submit(mesh,[a,b.chunks[1],c])
  backend._draw(mesh,buffer,0,9,1)
  submit(mesh,[b])
  backend._draw(mesh,buffer,36,27,1)
  backend._draw({},buffer,12,30,1)
  assert.deepEqual(calls,[[[0,72,144],[9,12,84]],[36,27],[12,30]])
})

test('unknown backends retain the packed path',()=>{
  const mesh=make()
  assert.equal(installRuns({},[mesh]),false)
  assert.equal(installRuns({_draw(){}},[mesh]),false)
  assert.equal(mesh.runs,undefined)
})

test('street and reflection cameras reuse the same data but keep independent draw order',()=>{
  const front=make(),rear=make(),other=make()
  rear.tiles=front.tiles
  const gl={_draw(){},isWebGLBackend:true}
  assert.equal(installRuns(gl,[front,rear,other]),true)
  assert.equal(front.geometry.index,rear.geometry.index)
  assert.notEqual(other.geometry.index,front.geometry.index)
  const [a,b,c,d]=front.tiles
  submit(front,[a,b.chunks[1],d])
  submit(rear,[b,c])
  assert.deepEqual(front.geometry.drawRange,{start:0,count:9})
  assert.deepEqual(rear.geometry.drawRange,{start:9,count:111})
  assert.equal(front.runs.count,3)
  assert.equal(rear.runs.count,1)
  assert.deepEqual([...front.runs.starts].slice(0,3),[0,72,480])
  assert.deepEqual([...front.runs.counts].slice(0,3),[9,12,63])
  submit(rear,[])
  assert.equal(front.runs.count,3)
})
