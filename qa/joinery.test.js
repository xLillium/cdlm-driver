import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Ray,Vector3} from 'three'
import {parseGlb} from '../pipeline/landmarks.mjs'

const source=path=>readFileSync(new URL('../'+path,import.meta.url))
const landmarks=JSON.parse(source('src/landmarks.json'))
const site=id=>landmarks.find(s=>s.asset===id)??JSON.parse(source('blender_src/quartier_'+id+'.json'))

// Read the actual Blender export before the lossless delivery step. Keep
// probe points independent of triangle order and the matching texture layer.
function model(id,lod=false){
  const {position:pos,yaw=0}=site(id)
  assert.equal(yaw,0)
  const {doc,bin}=parseGlb(source('public/assets/landmark_'+id+(lod?'_lod':'')+'.glb'))
  assert.equal(doc.nodes.length,1)
  assert.ok(!doc.nodes[0].rotation&&!doc.nodes[0].matrix&&!doc.nodes[0].translation)
  const data=i=>{
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView]
    const Type=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType]
    assert.ok(Type&&!v.byteStride)
    return new Type(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),a.count*(a.type==='SCALAR'?1:3))
  }
  const layers=new Map(doc.meshes[0].primitives.map(p=>[
    doc.materials[p.material].name.split(' | ').at(-1),
    {v:data(p.attributes.POSITION),indices:data(p.indices)}
  ]))
  return (key,point,normal)=>{
    const {v,indices}=layers.get(key)
    const direction=new Vector3(...normal).normalize()
    const origin=new Vector3(...point).sub(new Vector3(...pos)).addScaledVector(direction,-.2)
    const ray=new Ray(origin,direction)
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3(),depths=[]
    for(let i=0;i<indices.length;i+=3){
      a.fromArray(v,indices[i]*3)
      b.fromArray(v,indices[i+1]*3)
      c.fromArray(v,indices[i+2]*3)
      if(!ray.intersectTriangle(a,b,c,false,hit))continue
      const d=hit.distanceTo(origin)-.2
      if(Math.abs(d)<.15)depths.push(d)
    }
    return depths.sort((a,b)=>a-b)
  }
}

test('the three school ramps meet the registered walk surface at both levels of detail',()=>{
  const ramps=site('pellet').floors.filter(f=>f.name==='Rampe d’accès')
  assert.equal(ramps.length,3)
  for(const lod of [false,true]){
    const read=model('pellet',lod)
    for(const {ring,plane} of ramps){
      const [a,b,c]=plane
      for(const u of [.05,.31,.54,.73,.96])for(const v of [.113,.5,.884]){
        const at=i=>ring[0][i]+(ring[1][i]-ring[0][i])*u+(ring[3][i]-ring[0][i])*v
        const x=at(0),z=at(1)
        const hits=read(lod?'Matte':'Beton',[x,a*x+b*z+c,z],[0,-1,0])
        assert.ok(Math.abs(hits[0])<.0002,JSON.stringify({x,z,lod,hits}))
      }
    }
  }
})

test('applied finishes do not share the facade plane at the square and the shop windows',()=>{
  const models=new Map()
  // World-space intersections found in the moving camera comparisons.
  const surfaces=[
    ['pellet','Crepi','Mineral',[225.38374,44.45422,-34.36455],[-.794,0,.608]],
    ['pellet','Crepi','Tuffeau',[225.45043,41.59318,-34.56694],[-.608,0,-.794]],
    ['pellet','Ardoise','Tuffeau',[285.09388,54.65561,35.30994],[.375,-.882,-.286]],
    ['kiosque','Moellon','Crepi',[265.68130,42.65799,46.52805],[.598,0,.802]],
    ['fringale','Tuffeau','Mineral',[253.92162,47.489,61.56706],[0,-1,0]],
    ['thiers','Tuffeau','Mineral',[180.10234,43.58747,-84.10921],[.805,0,.594]],
    ['gambetta','Tuffeau','Mineral',[71.25136,44.96974,-30.878],[.226,0,.974]],
    ['gambetta','Piece','Mineral',[66.28456,44.94259,-29.72828],[.226,0,.974]]
  ]
  for(const [id,left,right,p,n] of surfaces){
    if(!models.has(id))models.set(id,model(id))
    const read=models.get(id),a=read(left,p,n),b=read(right,p,n)
    const msg=JSON.stringify({id,p,left,right,a,b})
    assert.ok([...a,...b].some(d=>Math.abs(d)<.012),msg)
    for(const da of a)for(const db of b)assert.ok(Math.abs(da-db)>.0009,msg)
  }
})
