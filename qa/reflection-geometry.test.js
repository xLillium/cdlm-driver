import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ReflectionGeometry,ReflectionMesh,captureDistance,unpackReflections} from '../src/reflection-geometry.js'
import {prepareReflections} from '../src/reflection-job.js'

test('a late local reflection build can still read the survey after geometry assembly',async()=>{
  const pos=Float32Array.of(0,0,0, 1,0,0, 0,1,0)
  const index=Uint32Array.of(0,1,2),color=new Uint8Array(12).fill(255)
  const row={part:{g:{m:'road'},pos,index,color},obj:{name:'land / road',material:{color:new T.Color()}}}
  const stage={backend:'WebGPU',batches:[row],landmarks:[],reflections:{detail:true}}
  const finish=prepareReflections(stage)
  row.part=null
  row.obj.material.color.setRGB(0,0,0)
  const {geometry,tiles}=await finish(async()=>{})
  assert.deepEqual(geometry.getAttribute('position').array,pos)
  assert.ok(geometry.getAttribute('pigment').getX(0)>.2)
  assert.deepEqual(geometry.index.array,index)
  assert.equal(tiles.length,1)
  assert.deepEqual(tiles[0].box.max,new T.Vector3(1,1,0))
})

function streets(){
  const capture=new ReflectionGeometry()
  const color=new T.Color(.2,.8,.32)
  const pos=new T.Float32BufferAttribute([1,1,1,2,1,1,1,4,1,2,4,1,1.005,1.0,1.0],3)
  const index=new Uint32Array([0,2,1,1,2,3,2,4,0])
  for(let i=0;i<15;i++){
    const m=new T.Matrix4().makeRotationY(.13*i)
    m.setPosition(i*25,1,2)
    capture.source(i?'Lampes':'Paint',pos,index,null,color,m,.01)
  }
  return capture.finish()
}

test('the reflection survey preserves large faces, their winding, colour and local transforms',()=>{
  const {tiles,geometry}=streets()
  const p=geometry.getAttribute('position'),c=geometry.getAttribute('pigment')
  assert.equal(tiles.length,15)
  assert.equal(p.count,15*4)
  assert.equal(geometry.index.count,15*6)
  assert.equal(c.getW(0),0)
  assert.equal(c.getW(4),1)
  assert.ok(Math.abs(c.getY(2)**2-.8)<.004)
  const point=new T.Vector3()
  for(let i=0;i<tiles.length;i++){
    const {box,indices}=tiles[i]
    for(const j of indices)assert.ok(box.containsPoint(point.fromBufferAttribute(p,j)))
    point.fromBufferAttribute(p,indices[0])
    assert.ok(point.distanceTo(new T.Vector3(1,1,1).applyAxisAngle(new T.Vector3(0,1,0),i*.13)
      .add(new T.Vector3(25*i,1,2)))<.00003)
    assert.equal(p.getY(indices[1]),5)
    assert.equal(p.getY(indices[2]),2)
  }
})

test('centre movement and each cube face clip the same immutable buffer conservatively',()=>{
  const data=streets(),mesh=new ReflectionMesh(data,new T.MeshBasicMaterial())
  const origin=new T.Vector3(30,5,0)
  const all={intersectsBox:()=>true}
  assert.equal(mesh.select(origin),true)
  assert.equal(mesh.select(origin.clone().addScalar(1)),false)
  for(let x=-189;x<=536;x+=.74){
    origin.x=x
    mesh.select(origin)
    for(const tile of mesh.tiles)if(tile.box.distanceToPoint(origin)<captureDistance)assert.ok(mesh.nearby.includes(tile))
    for(const test of [all,{intersectsBox:b=>b.max.x>x+3}]){
      const parts=mesh.nearby.filter(t=>test.intersectsBox(t.box))
      assert.equal(mesh.intersectsFrustum(test),parts.length>0)
      const visible=[]
      for(let i=0;i<mesh.runs.count;i++){
        const start=mesh.runs.starts[i]/4,end=start+mesh.runs.counts[i]
        visible.push(...data.geometry.index.array.subarray(start,end))
      }
      assert.deepEqual(visible,parts.flatMap(t=>[...t.indices]))
    }
  }
  assert.equal(mesh.geometry.index.version,0)
})

test('small faces stay in a separate close-range bin and cannot leak into distant probe views',()=>{
  const capture=new ReflectionGeometry()
  const p=new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,.1,0,0,0,.1,0],3)
  const index=new Uint32Array([0,1,2,0,3,4])
  capture.source('Iron',p,index,null,new T.Color(),null,.051,.0035)
  const packed=capture.pack()
  const buffer=packed.all.buffer
  const data=unpackReflections(structuredClone(packed,{transfer:Object.values(packed).map(a=>a.buffer)}))
  assert.equal(buffer.byteLength,0)
  for(const tile of data.tiles)assert.equal(tile.indices.buffer,data.geometry.index.array.buffer)
  assert.equal(data.tiles.length,2)
  assert.equal(data.tiles.filter(t=>t.local).length,1)
  const mesh=new ReflectionMesh(data,new T.MeshBasicMaterial())
  mesh.select(new T.Vector3())
  assert.equal(mesh.nearby.length,2)
  mesh.select(new T.Vector3(40,0,0))
  assert.equal(mesh.nearby.length,1)
  assert.equal(mesh.nearby[0].local,false)
  assert.deepEqual([...index],[0,1,2,0,3,4])
})
