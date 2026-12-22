import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,InstancedBufferAttribute,InstancedMesh,Matrix4,MeshBasicMaterial,OrthographicCamera,Vector3} from 'three'
import {InstanceSpans} from '../src/instance-spans.js'

test('partial grass uploads preserve the same bounds as a full scan after shrinking and growing',()=>{
  const geometry=new BoxGeometry(.1,2,.1)
  const roots=new InstancedBufferAttribute(new Float32Array(128*4),4)
  geometry.setAttribute('collar',roots)
  const mesh=new InstancedMesh(geometry,new MeshBasicMaterial(),128)
  const spans=new InstanceSpans(mesh,true)
  for(let i=0;i<128;i++)roots.setXYZW(i,i,1,-i,.7)
  spans.fit(mesh)
  for(const [count,first,last] of [[128,30,33],[93,13,16],[101,92,100],[113,4,4],[32,0,31]]){
    mesh.count=count
    for(let i=first;i<=last;i++)roots.setXYZW(i,1000+i,count,i,.9)
    roots.addUpdateRange(first*4,(last-first+1)*4)
    roots.needsUpdate=mesh.instanceMatrix.needsUpdate=true
    spans.updateRoots(mesh)
    roots.clearUpdateRanges()
    spans.fit(mesh)
    const reference=new InstanceSpans(mesh,true)
    reference.fit(mesh)
    assert.deepEqual(spans.boxes.slice(0,reference.boxes.length),reference.boxes)
  }
})

test('non-indexed landscape draws preserve first vertex and original instance numbers',()=>{
  const geometry=new BoxGeometry().toNonIndexed()
  const mesh=new InstancedMesh(geometry,new MeshBasicMaterial(),100)
  const camera=new OrthographicCamera(-1,1,1,-1,.1,10)
  camera.position.z=5
  camera.updateMatrixWorld()
  for(let i=0;i<100;i++)mesh.setMatrixAt(i,new Matrix4().makeTranslation(i===39||i===98?0:10,0,0))
  const spans=new InstanceSpans(mesh),calls=[]
  const pass={draw(...args){calls.push(args)}}
  const info={update(){}}
  assert.ok(spans.draw(pass,info,{object:mesh,camera},3000,100,6,false))
  assert.deepEqual(calls,[[3000,32,6,32],[3000,4,6,96]])
})

test('indexed spans retain firstInstance, winding and visible order across nested cameras and district changes',()=>{
  const geometry=new BoxGeometry()
  geometry.setIndex(new Array(15000).fill(0))
  const mesh=new InstancedMesh(geometry,new MeshBasicMaterial(),8)
  const camera=new OrthographicCamera(-1,1,1,-1,.1,10)
  camera.position.z=5
  const side=camera.clone()
  side.position.x=9
  camera.updateMatrixWorld()
  side.updateMatrixWorld()
  for(let i=0;i<8;i++)mesh.setMatrixAt(i,new Matrix4().makeTranslation([9,0,1.49,9,0,9,9,0][i],0,0))
  const spans=new InstanceSpans(mesh)
  function draw(view){
    const rows=[]
    let total=0
    const info={update(m,n,k){assert.equal(m,mesh);assert.equal(n,15000);total+=k}}
    const pass={drawIndexed(n,k,first,base,start){
      assert.deepEqual([n,first,base],[15000,3,0])
      for(let j=0;j<k;j++)rows.push(start+j)
    }}
    assert.ok(spans.draw(pass,info,{object:mesh,camera:view},15000,mesh.count,3))
    assert.equal(total,rows.length)
    return rows
  }
  assert.deepEqual(draw(camera),[1,2,4,7])
  assert.deepEqual(draw(side),[0,3,5,6])
  mesh.setMatrixAt(1,new Matrix4().makeTranslation(9,0,0))
  mesh.instanceMatrix.needsUpdate=true
  assert.deepEqual(draw(camera),[2,4,7])
  mesh.count=6
  assert.deepEqual(draw(side),[0,1,3,5])
})

test('grass bounds follow the streamed collar and include bent, flattened and fully grown stems',()=>{
  const geometry=new BoxGeometry(.1,2,.1).translate(0,1,0)
  const roots=new InstancedBufferAttribute(new Float32Array(33*4),4)
  geometry.setAttribute('collar',roots)
  const mesh=new InstancedMesh(geometry,new MeshBasicMaterial(),33)
  for(let i=0;i<33;i++)roots.setXYZW(i,i,1,-i,.7)
  const spans=new InstanceSpans(mesh,true)
  spans.fit(mesh)
  const [first,last]=spans.boxes
  for(const p of [new Vector3(-.228,.968,0),new Vector3(31,2.4,-31.228)])assert.ok(first.containsPoint(p))
  assert.ok(last.containsPoint(new Vector3(32.228,1,-32)))
  assert.ok(!last.containsPoint(new Vector3(31,1,-31)))
  roots.setXYZW(32,100,20,-90,.8)
  roots.needsUpdate=true
  spans.fit(mesh)
  assert.ok(!last.containsPoint(new Vector3(32,1,-32)))
  assert.ok(last.containsPoint(new Vector3(100,21.6,-90.228)))
})
