import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {parseGlb,packLandmark} from '../pipeline/landmarks.mjs'
import {fieldFiles,unpackField} from '../src/field-codec.js'
import {surveyFiles,unpackSurvey} from '../src/survey-codec.js'
import {unpackWorld} from '../src/world-codec.js'
import assert from 'node:assert/strict'

// Use the same decoder as Chromium. Every byte of every attribute and index
// must match, even the first vertex of each triangle, UVs and vertex colours.
const src='public/assets',dst=process.argv[2]
const images=new Map()
const files=readdirSync(src).filter(s=>/^(?:landmark_.*|market|escale)\.glb$/.test(s))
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
  before+=original.length;after+=packed.length
  const verify=packed=>{
    const {doc:out,bin:data}=parseGlb(packed)
    assert.deepEqual(out.nodes,doc.nodes)
    assert.deepEqual(out.meshes,doc.meshes)
    assert.deepEqual(out.materials,doc.materials)
    assert.deepEqual(out.samplers,doc.samplers)
    assert.equal(out.accessors.length,doc.accessors.length)
    for(const [i,a] of doc.accessors.entries()){
      const b=out.accessors[i],v=out.bufferViews[b.bufferView]
      assert.deepEqual({...b,bufferView:a.bufferView},a,file+' accessor '+i)
      const e=v.extensions?.EXT_meshopt_compression
      if(e){
        assert.equal(v.buffer,1)
        assert.equal(e.byteOffset%4,0)
        assert.equal(e.count*e.byteStride,v.byteLength)
        const decoded=Buffer.alloc(v.byteLength)
        MeshoptDecoder.decodeGltfBuffer(decoded,e.count,e.byteStride,data.subarray(e.byteOffset,e.byteOffset+e.byteLength),e.mode)
        assert.ok(decoded.equals(get(a.bufferView)),file+' attribute '+i)
      }else{
        assert.equal(v.buffer,0)
        assert.equal(v.byteOffset%4,0)
        assert.ok(data.subarray(v.byteOffset,v.byteOffset+v.byteLength).equals(get(a.bufferView)),file+' raw attribute '+i)
      }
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
  verify(packed)
  verify(dst?gunzipSync(readFileSync(join(dst,file+'.gz'))):packLandmark(original,images,true))
}
assert.ok(files.length&&accessors&&uses)
const geometry=after
if(dst){
  let wire=0
  for(const name of readdirSync(src).filter(s=>s.endsWith('.glb'))){
    const bytes=readFileSync(join(dst,name+'.gz'))
    if(!files.includes(name))assert.ok(gunzipSync(bytes).equals(readFileSync(join(dst,name))),name+' wire archive mismatch')
    wire+=bytes.length
  }
  console.log('Checked compressed delivery of all GLBs',wire,'bytes')
  const manifest=readFileSync(join(dst,'../map/world.trees.gz'))
  const town=gunzipSync(manifest)
  const packedMap=unpackWorld(town.buffer.slice(town.byteOffset,town.byteOffset+town.length))
  const map=JSON.parse(gunzipSync(readFileSync('public/map/world.json.gz')))
  assert.equal(packedMap.trees.length,map.trees.length*6)
  for(let i=0;i<map.trees.length;i++)for(let j=0;j<6;j++)
    assert.equal(packedMap.trees[i*6+j],map.trees[i][j])
  packedMap.trees=map.trees
  assert.deepEqual(packedMap,map)
  console.log('Checked navigation and tree survey',map.trees.length,'trees',manifest.length,'wire bytes')
  let total=0
  for(const name of surveyFiles){
    const bytes=readFileSync(join(dst,'../map',name+'.bin.tiles.gz'))
    const packed=gunzipSync(bytes)
    const decoded=unpackSurvey(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length),MeshoptDecoder)
    const raw=gunzipSync(readFileSync(join('public/map',name+'.bin.gz')))
    assert.ok(raw.equals(Buffer.from(decoded)),name+' geometry differs from source')
    total+=bytes.length
  }
  console.log('Checked exact survey bytes',surveyFiles.length,'archives',total,'wire bytes')
  let fields=0
  for(const name of fieldFiles){
    const bytes=readFileSync(join(dst,'../map',name+'.bin.grid.gz'))
    const packed=gunzipSync(bytes)
    const decoded=unpackField(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length))
    const raw=gunzipSync(readFileSync(join('public/map',name+'.bin.gz')))
    assert.ok(raw.equals(Buffer.from(decoded)),name+' field differs from source')
    fields+=bytes.length
  }
  console.log('Checked exact terrain and light bytes',fieldFiles.length,'archives',fields,'wire bytes')
}
for(const bytes of images.values())after+=bytes.length
console.log({files:files.length,accessors,uses,images:images.size,before,after,geometry,saving:(100*(1-after/before)).toFixed(2)+'%'})
assert.ok(after<before)
