import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseGlb} from '../pipeline/landmarks.mjs'
import {Vector3} from 'three'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const {doc,bin}=parseGlb(read('public/assets/landmark_gambetta.glb'))
const {rooms}=JSON.parse(read('qa/landmarks/landmark_gambetta.json'))
const {facades}=JSON.parse(read('blender_src/gambetta_site.json'))
function attribute(id){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
  assert.ok(!v.byteStride)
  const Type=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType]
  const count=({SCALAR:1,VEC2:2,VEC3:3})[a.type]
  return new Type(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),a.count*count)
}

test('the street probes and room UVs reproduce each pane in metres, with its outward face intact',()=>{
  const counts=rooms.map(()=>0)
  for(const p of doc.meshes[0].primitives){
    const type=doc.materials[p.material].name.split(' | ').at(-1)
    if(!['Veille','Logis'].includes(type))continue
    const points=attribute(p.attributes.POSITION),normals=attribute(p.attributes.NORMAL)
    const uv=attribute(p.attributes.TEXCOORD_0),idx=attribute(p.indices)
    for(let i=0;i<idx.length;i+=3){
      const ids=idx.slice(i,i+3)
      const [a,b,c]=Array.from(ids,j=>new Vector3().fromArray(points,3*j))
      const face=b.sub(a).cross(c.sub(a)).normalize()
      const probe=Math.round(uv[ids[0]*2+1]/4)
      counts[probe]++
      const r=rooms[probe]
      const angle=facades[r.facade].angle
      const outward=new Vector3(Math.sin(angle),0,Math.cos(angle))
      assert.ok(face.dot(outward)>.999999,r.facade+' winding')
      assert.equal(r.lit,type==='Veille')
      for(const j of ids){
        const normal=new Vector3().fromArray(normals,3*j)
        assert.ok(normal.dot(outward)>.999999)
        const code=Math.floor(uv[j*2]/4+.5)
        assert.equal(code,r.room+(r.mirrored?8:0))
        const x=uv[j*2]-code*4,y=probe*4-uv[j*2+1]
        assert.ok(Math.abs(Math.abs(x)*2-r.width)<.0001)
        assert.ok(Math.abs(Math.abs(y)*2-r.height)<.0001)
        const [e,n,z]=r.centre
        const world=new Vector3(e+x*normal.z,z+y,-n-x*normal.x)
        assert.ok(world.distanceTo(new Vector3().fromArray(points,3*j))<.0001,r.facade+' alignment')
      }
    }
  }
  assert.ok(counts.every(n=>n===2))
  assert.equal(rooms.length,67)
  assert.equal(rooms.filter(r=>r.lit).length,25)
  assert.equal(rooms.filter(r=>r.dormer).length,11)
  assert.equal(new Set(rooms.map(r=>r.room)).size,8)
  for(const r of rooms){
    assert.ok(r.width<3.76&&r.height+.78<3.14)
    if(r.dormer)assert.equal(r.room,7)
  }
})

test('the day and lamp atlas and the outward probes retain their padded page dimensions',()=>{
  // Read only the WebP container. No browser image conversion in geometry tests.
  const dimensions=name=>{
    const f=read('public/textures/'+name+'.webp')
    assert.equal(f.toString('ascii',8,12),'WEBP')
    const type=f.toString('ascii',12,16)
    if(type==='VP8X')return [1+f.readUIntLE(24,3),1+f.readUIntLE(27,3)]
    assert.equal(type,'VP8L')
    const bits=f.readUInt32LE(21)
    return [1+(bits&16383),1+((bits>>>14)&16383)]
  }
  assert.deepEqual(dimensions('logis'),[16*(240+2*8),8*(240+2*8)])
  assert.deepEqual(dimensions('reflets'),[8*(120+2*4),9*(120+2*4)])
  assert.ok(rooms.length<=8*9)
})
