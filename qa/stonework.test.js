import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseGlb} from '../pipeline/landmarks.mjs'

const asset=suffix=>parseGlb(readFileSync(new URL('../public/assets/landmark_gambetta'+suffix+'.glb',import.meta.url)))
const {doc,bin}=asset('')
const stone=doc.meshes[0].primitives.filter(p=>doc.materials[p.material].name.endsWith(' | Taille'))
function attribute(id){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
  assert.ok(!v.byteStride)
  const Type=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType]
  return new Type(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),a.count*(a.type==='VEC2'?2:1))
}

test('the eight stone profiles share one PBR draw and cost no texture slots on the distant skyline',()=>{
  assert.equal(stone.length,1)
  const mat=doc.materials[stone[0].material],pbr=mat.pbrMetallicRoughness
  const maps=[pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture].map(t=>doc.textures[t.index])
  assert.deepEqual(maps.map(t=>doc.images[t.source].name),['taille-color','taille-normal','taille-orm'])
  assert.equal(new Set(maps.map(t=>t.sampler)).size,1)
  const lod=asset('_lod').doc
  assert.equal(lod.meshes[0].primitives.length,1)
  assert.equal(lod.textures?.length??0,0)
})

test('no bevel, arch or cornice interpolates UVs through a neighbouring strip or its mip guard',()=>{
  const p=stone[0],uv=attribute(p.attributes.TEXCOORD_0),idx=attribute(p.indices)
  const rows=new Set()
  for(let i=0;i<idx.length;i+=3){
    let face
    for(let j=i;j<i+3;j++){
      const y=uv[idx[j]*2+1]*1024,row=Math.floor(y/128)
      assert.ok(y>=row*128+14-.001&&y<=row*128+114+.001)
      if(j===i)face=row
      assert.equal(row,face)
      rows.add(row)
    }
  }
  assert.deepEqual([...rows].sort(),[0,1,2,3,4,5,6,7])
})
