import test from 'node:test'
import assert from 'node:assert/strict'
import {packField} from '../pipeline/fields.mjs'
import {unpackField} from '../src/field-codec.js'

function check(bytes,width){
  const packed=packField(bytes,width)
  const data=unpackField(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length))
  assert.ok(bytes.equals(Buffer.from(data)))
}

test('terrain prediction preserves signed elevations, overflow and both masks',()=>{
  const bytes=Buffer.alloc(48)
  new Int16Array(bytes.buffer,0,12).set([0,-1,32767,0,-32768,-1929,3,259,-1,0,1024,-7])
  for(let i=24;i<48;i++)bytes[i]=i*23
  for(const width of [1,2,3,4,12])check(bytes,width)
  assert.throws(()=>packField(bytes,5),/grid/)
})

test('light prediction keeps the RGBA slices, sparse addresses and row boundaries',()=>{
  for(const sky of [false,true]){
    const header=sky?[0x3152504c,7,5,3]:[0x314d4c4c,4,3,2,7,5,3,12]
    const bytes=Buffer.alloc((sky?40:52+4*4*3*2)+7*5*3*4)
    for(let i=0;i<bytes.length;i++)bytes[i]=Math.imul(i*i,i+1)>>>2
    new Uint32Array(bytes.buffer,0,header.length).set(header)
    check(bytes)
    assert.throws(()=>packField(bytes.subarray(0,-4)),/field/)
  }
})
