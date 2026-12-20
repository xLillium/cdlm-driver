import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshoptEncoder} from 'meshoptimizer'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {packSurvey} from '../pipeline/landmarks.mjs'
import {unpackSurvey} from '../src/survey-codec.js'
import {geometryParts} from '../src/contact.js'

test('survey delivery retains the tile directory, exact float bits and first corner of both index widths',async()=>{
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
  const rows=[{o:0,v:4,i:3,m:'ground'},{o:120,v:65537,i:6,m:'path'}]
  const json=JSON.stringify(rows)
  const prefix=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4))
  const raw=Buffer.alloc(4+prefix.length+120+65537*28+24)
  raw.writeUInt32LE(prefix.length)
  prefix.copy(raw,4)
  const [a,b]=geometryParts(raw.buffer)
  a.pos.set([-0,1.05,-44,7.36,95.3,1e-8])
  a.uv.set([.125,-.73])
  a.normal.set([-127,0,127,-1])
  b.color.set([0,47,82,255])
  a.index.set([2,0,1])
  b.index.set([65536,1,7,3,7,1])
  const packed=packSurvey(raw)
  const bytes=packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length)
  assert.ok(raw.equals(Buffer.from(unpackSurvey(bytes,MeshoptDecoder))))
  assert.throws(()=>unpackSurvey(bytes.slice(0,-1),MeshoptDecoder))
})

test('planar survey tiles recover signed UV residuals and preserve off-grid positions',async()=>{
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
  const rows=[{o:0,v:4,i:6,m:'stripe'},{o:124,v:4,i:6,m:'ground'}]
  const json=JSON.stringify(rows)
  const prefix=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4))
  const raw=Buffer.alloc(4+prefix.length+248)
  raw.writeUInt32LE(prefix.length)
  prefix.copy(raw,4)
  for(const {g,pos,uv,index} of geometryParts(raw.buffer)){
    pos.set([-430.49,51.25,76.94,1.3,1e-10,23.1,10,7.82345,7.88,12.48,38,-100.45])
    if(g.m==='stripe')pos[0]+=0.003
    for(let i=0;i<4;i++){
      uv[i*2]=pos[i*3]/4.2
      uv[i*2+1]=pos[i*3+2]/4.2
    }
    const bits=new Int32Array(uv.buffer,uv.byteOffset,uv.length)
    bits[3]++
    bits[4]--
    index.set([1,0,2,3,2,0])
  }
  const packed=packSurvey(raw)
  const bytes=packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length)
  const start=8+prefix.length
  assert.equal(packed[start],2)
  assert.equal(packed[start+49],1)
  assert.equal(packed.readUInt32LE(start+98),4200)
  assert.ok(raw.equals(Buffer.from(unpackSurvey(bytes,MeshoptDecoder))))
  new Uint8Array(bytes)[start]=255
  assert.throws(()=>unpackSurvey(bytes,MeshoptDecoder),/position format/)
})

test('repeated coordinates keep exact float bits across a full byte of history and reject invalid distances',async()=>{
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
  const n=4096,json=JSON.stringify([{o:0,v:n,i:6,m:'stone'}])
  const prefix=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4))
  const raw=Buffer.alloc(4+prefix.length+28*n+12)
  raw.writeUInt32LE(prefix.length)
  prefix.copy(raw,4)
  const [{pos,index}]=geometryParts(raw.buffer)
  let state=1436
  for(let i=0;i<pos.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    pos[i]=(state>>>26)/7.31
  }
  pos[0]=pos[255*3]=-0
  index.set([12,23,2,2,23,5])
  const packed=packSurvey(raw),start=8+prefix.length
  const bytes=packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length)
  assert.equal(packed[start],3)
  assert.equal(packed[start+5+255],255)
  assert.ok(raw.equals(Buffer.from(unpackSurvey(bytes,MeshoptDecoder))))
  new Uint8Array(bytes)[start+5]=1
  assert.throws(()=>unpackSurvey(bytes,MeshoptDecoder),/position reference/)
  new DataView(bytes).setUint32(start+1,n+1,true)
  assert.throws(()=>unpackSurvey(bytes,MeshoptDecoder),/literal count/)
})
