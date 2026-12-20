import assert from 'node:assert/strict'
import test from 'node:test'
import {packWorld} from '../pipeline/world.mjs'
import {unpackWorld} from '../src/world-codec.js'
import {TreeSurvey} from '../src/tree-survey.js'

const source=Buffer.from('{"ways":[[-0,1.234567890123]],"trees": [ [0, -0, 3, 0, 4, 1],'+
  '[-26.53, 14.15, 5.3407, 2.76, 1.01, 3], [0.005, -75.54, 6, 9.71, 2.03, 0] ],"water":true}')
const rows=JSON.parse(source).trees
const packed=packWorld(source,rows)
const bits=packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength)

test('tree columns preserve signed zeros, sparse full precision and the original trunk buckets',()=>{
  const map=unpackWorld(bits)
  const trees=new TreeSurvey(map.trees)
  assert.equal(trees.data,map.trees)
  assert.deepEqual(trees.trunks.buckets,new TreeSurvey(rows).trunks.buckets)
  assert.deepEqual({...map,trees:[...trees]},JSON.parse(source))
})

test('a tree survey rejects wrong row sizes, missing columns and dangling bytes',()=>{
  assert.throws(()=>packWorld(source,[[1]]))
  assert.throws(()=>unpackWorld(bits.slice(0,20)))
  assert.throws(()=>unpackWorld(bits.slice(0,-1)))
  assert.throws(()=>unpackWorld(new Uint8Array([...packed,0]).buffer))
})
