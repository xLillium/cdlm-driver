import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {GrassRegion,selectRoots} from '../src/grass.js'

test('returning from the title keeps the warmed drive disk without growing the grass cache',()=>{
  const grass=new GrassRegion(null,{})
  const drive=new Vector3(67.59,43.27,931.71)
  grass.region(drive)
  const visible=new Set(grass.cells)
  for(const cell of visible)cell.ready=true
  grass.region(new Vector3(425,43,122))
  for(const cell of grass.cells)cell.ready=true
  grass.region(drive)
  assert.equal(grass.cells.length,visible.size)
  assert.ok(grass.cells.every(cell=>visible.has(cell)&&cell.ready))
  for(let i=1;i<=35;i++){
    grass.region(new Vector3(358*i,45,115.75*i))
    for(const cell of grass.cells)cell.ready=true
    assert.ok(grass.cache.size<=1200)
  }
})

test('grass roots stay resident through a region of travel and can re-enter without stealing an occupied slot',()=>{
  const block={count:5,data:new Float32Array(55),slots:new Uint32Array([0,1,2,3,4])}
  for(const [i,d] of [5,8.2,15,21.8,22].entries()){
    block.data[i*11]=d
    block.data[i*11+6]=10
    block.data[i*11+7]=20
  }
  assert.equal(selectRoots(block,{x:0,z:0},1),3)
  assert.deepEqual([...block.slots],[0xffffffff,1,2,3,0xffffffff])
  assert.equal(selectRoots(block,{x:1.8,z:0},1),3)
  assert.equal(selectRoots(block,{x:5,z:0},2),3)
  assert.deepEqual([...block.slots],[0xffffffff,0xffffffff,2,3,0xfffffffe])
  block.data[6]=-8
  assert.equal(selectRoots(block,{x:5,z:0},3),4)
  assert.ok(block.slots[0]>block.count)
})
