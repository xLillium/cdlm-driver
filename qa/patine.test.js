import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseGlb} from '../pipeline/landmarks.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const sheet=JSON.parse(read('blender_src/patine_layout.json'))
const site=JSON.parse(read('blender_src/gambetta_site.json'))
const {doc,bin}=parseGlb(read('public/assets/landmark_gambetta.glb'))
const [W,H]=sheet.size
const faces=doc.meshes[0].primitives.filter(p=>doc.materials[p.material].name.endsWith(' | Patine'))

function buffer(view,offset=0,size){
  const v=doc.bufferViews[view]
  assert.ok(!v.byteStride)
  const a=(v.byteOffset??0)+offset
  return bin.subarray(a,a+(size??v.byteLength))
}
function data(id){
  const a=doc.accessors[id],Type=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType]
  const n=a.count*({SCALAR:1,VEC2:2,VEC3:3})[a.type]
  const b=buffer(a.bufferView,a.byteOffset,n*Type.BYTES_PER_ELEMENT)
  return new Type(b.buffer,b.byteOffset,n)
}

test('the 31 fronts share one weathered draw with the original colour, relief and aggregate maps',()=>{
  assert.equal(faces.length,1)
  const mat=doc.materials[faces[0].material],pbr=mat.pbrMetallicRoughness
  const maps=[pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture]
  for(const [i,t] of maps.entries()){
    const src=doc.images[doc.textures[t.index].source]
    assert.equal(src.name,'patine-'+['color','normal','orm'][i])
    assert.equal(src.mimeType,'image/jpeg')
    assert.ok(buffer(src.bufferView).equals(read('blender_out/landmark_textures/'+src.name+'.jpg')))
  }
  assert.equal(Object.keys(site.facades).length,31)
  assert.deepEqual(Object.keys(sheet.walls).sort(),Object.keys(site.facades).sort())
  const boxes=Object.values({...sheet.walls,...sheet.insets}).map(({box})=>box)
  for(const [i,[x,y,w,h]] of boxes.entries()){
    assert.ok(x>=0&&y>=0&&x+w<=W&&y+h<=H)
    for(const [a,b,c,d] of boxes.slice(0,i)){
      assert.ok(a+c<=x||a>=x+w||b+d<=y||b>=y+h)
    }
  }
})

test('the assembled street faces outwards and the stain field follows every surveyed cut to 0.1 mm',()=>{
  const {indices,attributes:a}=faces[0]
  const xyz=data(a.POSITION),normal=data(a.NORMAL),uv=data(a.TEXCOORD_0),idx=data(indices)
  const local=Object.entries({...sheet.walls,...sheet.insets}).map(([key,{box,ppm,at,wall}])=>{
    const {origin,angle}=site.facades[wall??key]
    return {box,ppm,key,at,c:Math.cos(angle),s:Math.sin(angle),o:origin.map((v,i)=>v-site.origin[i])}
  })
  const seen=new Set()
  let walls=0,bases=0,insets=0
  for(let i=0;i<idx.length;i+=3){
    let face,depth
    for(let j=0;j<3;j++){
      const p=idx[i+j]
      const u=uv[2*p]*W,v=(1-uv[2*p+1])*H
      const tile=local.find(({box:[a,b,w,h]})=>a<u&&u<a+w&&b<v&&v<b+h)
      assert.ok(tile)
      const {key,box:[a,b,w,h],ppm,c,s,o,at}=tile
      if(j===0)face=key
      assert.equal(key,face)
      seen.add(key)
      // Account for surveyed rounded outlines extending up to 0.5 mm.
      assert.ok(Math.min(u-a,v-b,a+w-u,b+h-v)>=sheet.guard-.08)
      const east=xyz[p*3]-o[0],north=-xyz[p*3+2]-o[1],z=xyz[p*3+1]-o[2]
      const x=east*c+north*s,y=north*c-east*s
      const dx=u-a-sheet.guard,dz=v-b-sheet.guard
      const match=at?Math.hypot(at[0]+(dx/(w-2*sheet.guard)-.5)*at[3]-x,
        at[2]+(dz/(h-2*sheet.guard)-.5)*at[4]-z):Math.hypot(dx/ppm-x,dz/ppm+sheet.datum-z)
      assert.ok(match<.0001,key+' drift '+match)
      assert.ok(normal[p*3]*s+normal[p*3+2]*c>.99999,key+' inward normal')
      if(j===0)depth=at?at[1]:y<-.015?-.03:0
      assert.ok(Math.abs(y-depth)<.0001)
    }
    if(depth&&depth!==-.03)insets++
    else if(depth)bases++
    else walls++
  }
  assert.equal(seen.size,35)
  assert.equal(insets,2*Object.values(sheet.insets).reduce((n,t)=>n+t.boards,0))
  assert.ok(walls>1000&&bases>200)
})
