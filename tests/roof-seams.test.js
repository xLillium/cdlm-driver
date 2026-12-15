import test from 'node:test'
import assert from 'node:assert/strict'
import {repairRoofSeams} from '../src/roof-seams.js'

function joint(height=9){
  const gable={
    g:{m:'gables',block:[0,1],v:4,i:6},
    pos:Float32Array.of(0,height,0,10,height,0,10,11,0,0,3,0),
    normal:new Int8Array(16),color:new Uint8Array(16).fill(192),
    uv:Float32Array.of(0,0,4,0,4,1,0,1),index:Uint16Array.of(0,1,2,0,2,3)
  }
  const roof={
    g:{m:'slate',block:[0,1]},
    pos:Float32Array.of(10,height,0,0,height,0,5,8,2, 0,3,0,5,6,0,2,3,-2, 5,6,0,10,3,0,9,3,-2),
    index:Uint16Array.of(0,1,2,3,4,5,6,7,8)
  }
  return [gable,roof].map(part=>({part,obj:{name:'houses / '+part.g.m}}))
}

test('a gable follows the opposing ridge and both eaves without extending its footprint',()=>{
  const batches=joint(),g=batches[0].part
  assert.equal(repairRoofSeams(batches),1)
  assert.deepEqual([...g.pos],[0,9,0,5,9,0,5,6,0,0,3,0, 5,9,0,10,9,0,10,3,0,5,6,0])
  assert.equal(g.g.v,8)
  assert.equal(g.g.i,12)
  assert.equal(g.uv[2],g.uv[8])
  assert.ok(g.color.every(c=>c===192))
  assert.ok(g.index.every(i=>i<g.g.v))
  assert.equal(repairRoofSeams(batches),0)
})

test('crossing pitches split at the intersection and face the lower roof on either side',()=>{
  const batches=joint(5),g=batches[0].part
  assert.equal(repairRoofSeams(batches),1)
  assert.equal(g.g.v,16)
  for(let i=0;i<g.g.v;i+=4){
    const j=i*3,left=g.pos[j+10]-g.pos[j+1],right=g.pos[j+7]-g.pos[j+4]
    assert.ok(left*right>=0)
    assert.equal(g.normal[4*i+2],127*Math.sign(left+right))
  }
})

test('incomplete, duplicate and already matching seams leave the source buffers intact',()=>{
  for(const kind of ['gap','overlap','matches']){
    const batches=joint(),[{part:g},{part:roof}]=batches
    g.pos[7]=7
    const original=g.pos
    if(kind==='gap')roof.index=roof.index.slice(0,6)
    if(kind==='overlap')roof.index=Uint16Array.of(...roof.index,6,7,8)
    if(kind==='matches'){
      roof.pos[13]=roof.pos[19]=5
      roof.pos[22]=7
    }
    assert.equal(repairRoofSeams(batches),0)
    assert.equal(g.pos,original)
  }
})

test('a simple crossed pair closes at its true intersection, even without a T junction',()=>{
  const [wall]=joint(),g=wall.part
  assert.equal(repairRoofSeams([wall]),1)
  assert.deepEqual([...g.pos],[0,9,0,7.5,9,0,7.5,9,0,0,3,0, 7.5,9,0,10,9,0,10,11,0,7.5,9,0])
  assert.equal(repairRoofSeams([wall]),0)
})

test('Allée de la Douve, batiment.327257 closes down to the near eave at 45.09 m NGF',()=>{
  const batches=joint(),[{part:g},{part:roof}]=batches
  const a=[-119.919,57.171,-31.305],b=[-129.309,57.535,-52.183]
  const low=[a[0],45.053,a[2]],high=[b[0],45.09,b[2]]
  const ridge=[-124.63028,54.53698,-41.78051]
  g.pos.set([...a,...b,b[0],57.89,b[2],...low])
  roof.pos.set([...b,...a,-121,49,-43, ...low,...ridge,-132,45,-36, ...ridge,...high,-134,45,-46])
  assert.equal(repairRoofSeams(batches),1)
  assert.equal(g.pos[7],Math.fround(ridge[1]))
  assert.equal(g.pos[19],Math.fround(high[1]))
  assert.equal(g.pos[22],g.pos[7])
  assert.equal(repairRoofSeams(batches),0)
})
