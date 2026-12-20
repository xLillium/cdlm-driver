import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,BufferAttribute,BufferGeometry,Group,Mesh,MeshPhysicalNodeMaterial,Vector3} from 'three/webgpu'
import {SurveySurface,STREET_LAYER,CAPTURE_LAYER} from '../src/survey.js'
import {installRuns} from '../src/ranges.js'
import {StreetBatch} from '../src/street-batch.js'
import {vehicleDepth} from '../src/vehicle-depth.js'

function street(){
  const tiles=Array.from({length:12},(_,i)=>({
    obj:{visible:true},box:new Box3(),c:new Vector3(i,0,0),indices:Uint32Array.of(3*i+2,3*i+1,3*i)
  }))
  const surfaces=[STREET_LAYER,CAPTURE_LAYER].map(layer=>new SurveySurface('test',{},tiles,{},layer))
  const backend={isWebGPUBackend:true,_draw(){}}
  assert.ok(installRuns(backend,surfaces))
  return surfaces
}

test('street depth and colour share one draw without altering the capture index or bridging gaps',()=>{
  const [main,capture]=street()
  const {index,drawRange}=main.geometry
  assert.equal(capture.geometry.index,index)
  const prefix=index.array.slice(0,36)
  const selected=new Set()
  const frustum={intersectsBox:box=>selected.has(box)}
  const draw=ids=>{
    selected.clear()
    for(const i of ids)selected.add(main.tiles[i].box)
    assert.ok(main.intersectsFrustum(frustum))
    assert.equal(main.runs.count,1)
    assert.deepEqual(index.array.slice(drawRange.start,drawRange.start+drawRange.count),
      Uint32Array.from(ids.flatMap(i=>[...main.tiles[i].indices])))
    assert.deepEqual(index.array.slice(0,36),prefix)
  }
  draw([0,2,4,5,8])
  assert.deepEqual(index.updateRanges,[{start:36,count:15}])
  index.clearUpdateRanges()
  draw([0,2,4,5,8])
  assert.equal(index.version,1)
  assert.ok(capture.intersectsFrustum(frustum))
  assert.equal(capture.runs.count,4)
  assert.equal(capture.geometry.drawRange.start,0)
  draw([0,2,4,5,9])
  assert.deepEqual(index.updateRanges,[{start:48,count:3}])
  draw([0,2,4,5])
  draw([9,10,11])
  assert.equal(drawRange.start,27)
  draw([0,2,4,5,9])
  assert.equal(index.version,3)
})

test('large views fall back to the original resident runs without a partial upload',()=>{
  const index=new BufferAttribute(new Uint32Array(400000),1)
  const cache=new StreetBatch(index,3)
  const runs={count:3,starts:Int32Array.of(0,400000,800000),counts:Int32Array.of(90000,90000,90000)}
  cache.pack(runs)
  assert.equal(runs.count,3)
  assert.equal(index.version,0)
  assert.equal(index.updateRanges.length,0)
})

test('moving an occluder can reuse both ends of a large selection without another upload',()=>{
  const index=new BufferAttribute(Uint32Array.from({length:180000},(_,i)=>i),1)
  const prefix=index.array.slice()
  const cache=new StreetBatch(index,60)
  const draw=ids=>{
    const runs={count:ids.length,starts:Int32Array.from(ids,i=>i*12000),counts:Int32Array.from(ids,()=>2400)}
    cache.pack(runs)
    const out=[]
    for(let i=0;i<runs.count;i++){
      const start=runs.starts[i]/4
      out.push(...index.array.subarray(start,start+runs.counts[i]))
    }
    assert.deepEqual(out,ids.flatMap(i=>Array.from(prefix.subarray(i*3000,i*3000+2400))))
    assert.deepEqual(index.array.subarray(0,prefix.length),prefix)
    return runs.count
  }
  const all=Array.from({length:40},(_,i)=>i)
  assert.equal(draw(all),1)
  index.clearUpdateRanges()
  assert.equal(draw(all.filter(i=>i!==7)),2)
  assert.equal(draw([0,1,2,43,...all.slice(4)]),3)
  assert.equal(draw(all.slice(5)),1)
  assert.equal(draw(all),1)
  assert.equal(index.version,1)
  assert.deepEqual(index.updateRanges,[])
})

test('vehicle priming shares the camera-relative transform and follows hidden and pivoted parts',()=>{
  const player=new Group(),survey=new Group(),wheel=new Group(),context={}
  player.add(wheel)
  const add=props=>{
    const material=Object.assign(new MeshPhysicalNodeMaterial({clearcoat:1}),{contextNode:context},props)
    const mesh=new Mesh(new BufferGeometry(),material)
    wheel.add(mesh)
    return mesh
  }
  const paint=add({})
  for(const skip of [{transparent:true},{positionNode:{}},{alphaToCoverage:true},{depthWrite:false},
    {alphaTest:.1},{depthNode:{}},{polygonOffset:true}])add(skip)
  vehicleDepth({survey,player})
  const [group]=survey.children
  assert.equal(group.children.length,1)
  const [depth]=group.children
  assert.equal(depth.material.contextNode,context)
  assert.equal(depth.geometry,paint.geometry)
  assert.equal(depth.layers.mask,1<<STREET_LAYER)
  assert.equal(depth.material.colorWrite,false)
  wheel.rotation.x=.21
  player.updateMatrixWorld()
  assert.equal(depth.matrixWorld,paint.matrixWorld)
  const frustum={intersectsObject:o=>o===paint}
  assert.ok(depth.intersectsFrustum(frustum))
  wheel.visible=false
  assert.equal(depth.intersectsFrustum(frustum),false)
})
