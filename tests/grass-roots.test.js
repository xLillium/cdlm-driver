import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Frustum,Matrix4,PerspectiveCamera,Quaternion,Vector3} from 'three'
import {boundRoots,Grass,GrassRegion,selectRoots} from '../src/grass.js'
import {random} from '../src/math.js'

test('only hidden grass cells wait for submission and far work yields to a late frame',()=>{
  const field=new GrassRegion(null,{}),focus=new Vector3()
  field.last.copy(focus)
  const visited=[]
  field.scatterNext=function(){
    const cell=this.queue.pop()
    visited.push(cell.d)
    return cell
  }
  field.queue=[6,3,1].map(d=>({d,box:{isEmpty:()=>false}}))
  assert.ok(field.populate(focus,true,10,false,true))
  assert.deepEqual(visited,[1])
  field.prefetch(0)
  assert.deepEqual(visited,[1,3])
  field.populate(focus,true,10,true,true)
  field.prefetch(Infinity)
  assert.deepEqual(visited,[1,3])
  field.populate(focus,true,10,false,true)
  field.prefetch(Infinity)
  assert.deepEqual(visited,[1,3,6])
})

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

function rootBlock(rng,cap=64){
  const block={data:new Float32Array(cap*11),slots:new Uint32Array(cap),span:new Float64Array(8),region:-1,selected:-1,layout:-1}
  return fill(rng,block)
}
// A cell of roots sharing one band of fade limits, as scatter() sows them.
function fill(rng,block){
  const size=[3,6,12][rng()*3|0],far=size===12,x=(rng()*20-10|0)*size,z=(rng()*20-10|0)*size
  block.count=1+(rng()*block.slots.length|0)
  for(let i=0;i<block.count;i++){
    const o=i*11
    for(let j=0;j<11;j++)block.data[o+j]=rng()
    block.data[o]=x+rng()*size;block.data[o+2]=z+rng()*size
    block.data[o+6]=far?16+rng()*6:-8
    block.data[o+7]=(size===3?13:size===6?32:94)-rng()*(far?22:5)
  }
  block.region=block.layout=block.selected=-1
  boundRoots(block)
  return block
}

test('settling a whole cell from its extremes agrees with testing every root',()=>{
  const rng=random(71),hidden=0xffffffff
  let whole=0,partial=0
  for(let n=0;n<400;n++){
    const block=rootBlock(rng),plain={...block,span:undefined,slots:block.slots.slice()}
    const owned=new Uint8Array(64),expected=new Uint8Array(64)
    const origin={x:block.span[0]+rng()*220-110,z:block.span[2]+rng()*220-110}
    for(let region=1;region<40;region++){
      // Resident slots, released as their roots leave.
      for(let i=0;i<block.count;i++)if(block.slots[i]!==hidden){
        block.slots[i]=plain.slots[i]=i
        owned[i]=expected[i]=1
      }
      origin.x+=(rng()-.5)*9;origin.z+=(rng()-.5)*9
      const got=selectRoots(block,origin,region,owned),want=selectRoots(plain,origin,region,expected)
      assert.equal(got,want)
      assert.deepEqual([...block.slots.subarray(0,block.count)].map(s=>s===hidden),
        [...plain.slots.subarray(0,block.count)].map(s=>s===hidden))
      assert.deepEqual(owned,expected)
      if(got===0||got===block.count)whole++
      else partial++
    }
  }
  assert.ok(whole>1000&&partial>500,`${whole} whole, ${partial} partial`)
})

test('submitted grass keeps a dense, correct and fully dirtied slot prefix as cells come, go and are recycled',()=>{
  const rng=random(1907),capacity=260
  const attribute=size=>({array:new Float32Array(capacity*size),itemSize:size,count:capacity,ranges:[],
    addUpdateRange(start,count){this.ranges.push([start,count])}})
  const mesh={instanceMatrix:attribute(16),geometry:{attributes:{collar:attribute(4),growth:attribute(4)}},
    occupied:new Uint8Array(capacity),layout:0,resident:0,blocks:[],pending:[],
    boundingSphere:{center:new Vector3()}}
  mesh.streams=[mesh.instanceMatrix,mesh.geometry.attributes.collar,mesh.geometry.attributes.growth]
  const camera=new PerspectiveCamera(90,1,1,4000)
  camera.position.set(0,900,0);camera.lookAt(0,0,0)
  const all=Array.from({length:40},()=>({box:new Box3(new Vector3(-1,0,-1),new Vector3(1,1,1)),blocks:[rootBlock(rng)]}))
  const last=new Vector3()
  const grass=Object.assign(Object.create(Grass.prototype),{net:{contact:true},parts:[mesh],cells:[],
    last,regionId:1,focus:{value:{set(){}}},eye:new Vector3(),direction:new Quaternion(),
    frustum:new Frustum(),matrix:new Matrix4(),populate:()=>true,
    stage:{camera,budget:{live:true},optics:{lens:{active:false}}}})
  let shown=new Set(all.slice(0,12)),overflows=0
  for(let step=0;step<1500;step++){
    for(let i=rng()*4|0;i>0;i--){
      const cell=all[rng()*all.length|0]
      if(!shown.delete(cell))shown.add(cell)
    }
    // Eviction hands a block to another cell, possibly one still drawn.
    if(rng()<.06)fill(rng,all[rng()*all.length|0].blocks[0])
    if(rng()<.6){last.x+=(rng()-.5)*12;last.z+=(rng()-.5)*12;grass.regionId++}
    if(Math.hypot(last.x,last.z)>60)last.set(0,0,0)
    grass.cells=[...shown]
    const before=mesh.streams.map(a=>a.array.slice())
    for(const a of mesh.streams)a.ranges.length=0
    grass.update(last,true)
    if(mesh.blocks.length<grass.cells.length)overflows++
    const taken=new Uint8Array(mesh.count)
    for(const block of mesh.blocks)for(let i=0;i<block.count;i++){
      const slot=block.slots[i]
      if(slot===0xffffffff)continue
      assert.ok(slot<mesh.count&&!taken[slot],`step ${step}: slot ${slot} of ${mesh.count}`)
      taken[slot]=1
      const o=i*11,m=mesh.instanceMatrix.array
      assert.equal(m[slot*16+12],block.data[o])
      assert.equal(m[slot*16+14],block.data[o+2])
      assert.equal(mesh.geometry.attributes.growth.array[slot*4+3],block.data[o+7])
    }
    assert.ok(taken.every(Boolean),`step ${step}: hole below the draw count`)
    for(const [k,a] of mesh.streams.entries())for(let i=0;i<a.array.length;i++){
      if(Object.is(a.array[i],before[k][i]))continue
      assert.ok(a.ranges.some(([start,count])=>i>=start&&i<start+count),`step ${step}: stream ${k} float ${i} not uploaded`)
    }
  }
  assert.ok(overflows>0)
})
