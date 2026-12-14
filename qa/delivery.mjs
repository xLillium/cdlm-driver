import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {MeshoptEncoder} from 'meshoptimizer'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {parseGlb,packLandmark} from '../pipeline/landmarks.mjs'
import assert from 'node:assert/strict'

// Use the same decoder as Chromium. Every byte of every attribute and index
// must match, even the first vertex of each triangle, UVs and vertex colours.
const src='public/assets',dst=process.argv[2]
const images=new Map()
const files=readdirSync(src).filter(s=>/^landmark_.*\.glb$/.test(s))
let before=0,after=0,accessors=0,uses=0
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
for(const file of files){
  const original=readFileSync(join(src,file))
  const packed=dst?readFileSync(join(dst,file)):packLandmark(original,images)
  const {doc,bin}=parseGlb(original)
  const get=i=>{
    const v=doc.bufferViews[i],start=v.byteOffset||0
    return bin.subarray(start,start+v.byteLength)
  }
  const {doc:out,bin:data}=parseGlb(packed)
  before+=original.length;after+=packed.length
  assert.deepEqual(out.nodes,doc.nodes)
  assert.deepEqual(out.meshes,doc.meshes)
  assert.deepEqual(out.materials,doc.materials)
  assert.deepEqual(out.samplers,doc.samplers)
  assert.equal(out.accessors.length,doc.accessors.length)
  for(const [i,a] of doc.accessors.entries()){
    const b=out.accessors[i],v=out.bufferViews[b.bufferView]
    assert.deepEqual({...b,bufferView:a.bufferView},a,file+' accessor '+i)
    const e=v.extensions.EXT_meshopt_compression
    assert.equal(e.byteOffset%4,0)
    assert.equal(e.count*e.byteStride,v.byteLength)
    const decoded=Buffer.alloc(v.byteLength)
    MeshoptDecoder.decodeGltfBuffer(decoded,e.count,e.byteStride,data.subarray(e.byteOffset,e.byteOffset+e.byteLength),e.mode)
    assert.ok(decoded.equals(get(a.bufferView)),file+' attribute '+i)
    accessors++
  }
  for(const [i,{bufferView}] of (doc.images??[]).entries()){
    const {uri}=out.images[i]
    assert.match(uri,/^maps\/[\da-f]{32}\.(jpg|png)$/)
    if(dst&&!images.has(uri))images.set(uri,readFileSync(join(dst,uri)))
    assert.ok(images.get(uri).equals(get(bufferView)),file+' texture '+i)
    uses++
  }
}
assert.ok(files.length&&accessors&&uses)
const geometry=after
for(const bytes of images.values())after+=bytes.length
console.log({files:files.length,accessors,uses,images:images.size,before,after,geometry,saving:(100*(1-after/before)).toFixed(2)+'%'})
assert.ok(after<before)
