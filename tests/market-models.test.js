import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshStandardMaterial,Scene} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshoptEncoder} from 'meshoptimizer'
import {packLandmark} from '../pipeline/landmarks.mjs'
import {SundayMarket} from '../src/market.js'
import {propShapes} from '../src/street-props.js'
import {accessories} from '../src/errand-props.js'

const raw=readFileSync(new URL('../public/assets/market.glb',import.meta.url))
const load=async data=>propShapes((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene)
const shapes=await load(raw)

test('Market stock and carried goods keep their local colours, normals and indices after delivery',async()=>{
  await MeshoptEncoder.ready
  const maps=new Map(),packed=packLandmark(raw,maps)
  assert.equal(maps.size,0)
  assert.ok(packed.length<600*1024)
  const decoded=await load(packed)
  assert.deepEqual(Object.keys(decoded).sort(),Object.keys(shapes).sort())
  for(const [name,g] of Object.entries(shapes)){
    const loaded=decoded[name]
    assert.deepEqual(loaded.index.array,g.index.array,name)
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    for(const key of ['color','position','normal']){
      const a=g.attributes[key]
      assert.equal(a.count,g.attributes.position.count)
      assert.ok(a.array.every(Number.isFinite),name)
      assert.deepEqual(loaded.attributes[key].array,a.array,name+' '+key)
    }
  }
})

test('All eight counters share two draws and leave the cloth dye mask untouched',t=>{
  const ctx=new Proxy({},{get:()=>()=>{}})
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const weave=shapes.Toile.attributes.color.array.slice()
  const stage={scene:new Scene()}
  const market=new SundayMarket({height:()=>0},stage,new MeshStandardMaterial(),shapes)
  assert.equal(market.group.visible,false)
  assert.equal(market.group.children.length,2)
  const [stock,signs]=market.group.children
  assert.ok(stock.geometry.index.count/3<270000)
  assert.equal(stock.geometry.groups.length,0)
  assert.equal(signs.geometry.groups.length,0)
  assert.ok(signs.geometry.attributes.uv.array.every(v=>v>=0&&v<=1))
  assert.deepEqual(shapes.Toile.attributes.color.array,weave)
  for(const mesh of [stock,signs]){
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.color?.array.every(Number.isFinite)??true)
  }
})

test('Carried shapes share buffers and fit the existing palm and tabletop heights',()=>{
  const rows=['bag','bag','coffee','book'].map(carry=>({carry}))
  accessories(rows,[],new Scene(),new MeshStandardMaterial(),shapes)
  const [bag,other,cup,book]=rows.map(r=>r.item)
  assert.equal(bag.geometry,other.geometry)
  assert.notEqual(bag,other)
  assert.equal(cup.castShadow,false)
  for(const mesh of [bag,cup,book])mesh.geometry.computeBoundingBox()
  const b=bag.geometry.boundingBox,c=cup.geometry.boundingBox
  assert.ok(b.min.y>=-.401&&b.max.y<.16&&b.max.x<.1&&b.min.x>-.1)
  assert.ok(Math.abs(c.min.y+.039)<.0002&&Math.abs(c.max.y-.034)<.0002)
  assert.ok(Math.abs(c.max.x-.064)<.001)
  assert.ok(book.geometry.boundingBox.max.x<.029)
})

test('The surveyed cycle fittings clear the adjacent hoop and close every edge',()=>{
  const {parts}=JSON.parse(readFileSync(new URL('../blender_src/baku/bike_local.json',import.meta.url)))
  let tris=0
  for(const {name,verts,faces,lacMat} of parts){
    assert.ok(['iron','paint','matte'].includes(lacMat))
    assert.equal(verts.length%3,0)
    for(let i=0;i<verts.length;i+=3){
      const x=verts[i],y=verts[i+1],z=verts[i+2]
      assert.ok(Math.abs(x)<1&&Math.abs(y)<.30&&z>.14&&z<.97,name)
      if(z<.865)assert.ok(y<.09,name+' at the rack')
    }
    const edges=new Map()
    for(const face of faces){
      assert.ok(face.length>=3&&new Set(face).size===face.length)
      tris+=face.length-2
      for(const [i,a] of face.entries()){
        assert.ok(Number.isInteger(a)&&a>=0&&a<verts.length/3)
        const b=face[(i+1)%face.length],key=Math.min(a,b)*verts.length+Math.max(a,b)
        edges.set(key,(edges.get(key)??0)+1)
      }
    }
    for(const count of edges.values())assert.equal(count,2,name)
  }
  assert.ok(tris>0&&tris<=6500)
})
