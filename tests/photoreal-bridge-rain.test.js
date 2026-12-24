import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three/webgpu'
import {float} from 'three/tsl'
import {RainImpacts} from '../src/vfx-craft.js'
import {beamSliceWeight} from '../src/shower.js'
import {lineSegment,smooth} from '../src/math.js'

test('overlapping headlamp beams stay faint by day and brighten through dusk',()=>{
  // Full rain, no shelter, and both sets of 32 slices on axis. Additive
  // weight also bounds the corresponding source-over opacity from above.
  function cumulative(night,dusk){
    let total=0
    for(let i=0;i<32;i++){
      const falloff=1-smooth(0,32,i+.5)
      total+=2*beamSliceWeight(night,dusk)*falloff
    }
    return total
  }
  const day=cumulative(0,0),dusk=cumulative(0,1),night=cumulative(1,0)
  assert.ok(day>=0&&day<=.01)
  assert.ok(day<dusk&&dusk<night)
  assert.ok(night>=.15&&night<=.20)
  assert.equal(cumulative(1,1),night)
})

test('bridge hardware keeps the six material batches and a single silhouette draw',async()=>{
  for(const [suffix,draws,budget] of [['',6,260000],['_lod',1,30000]]){
    const bytes=await readFile(new URL('../public/assets/landmark_bridge'+suffix+'.glb',import.meta.url))
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    const parts=gltf.meshes.flatMap(m=>m.primitives)
    assert.equal(parts.length,draws)
    assert.ok(parts.every(p=>Number.isInteger(p.attributes.COLOR_0)))
    assert.ok(parts.reduce((n,p)=>n+gltf.accessors[p.indices].count/3,0)<budget)
  }
})

function rain(net){
  const stage={scene:new T.Scene(),camera:new T.PerspectiveCamera(),focus:{y:46},optics:{rain:float(1)}}
  return new RainImpacts({stage,fall:float(0),fade:float(1),clearance:()=>float(1),mesh:{visible:true}},net)
}

test('nine times the strike density fits the old triangle budget and reuses surveyed sites',()=>{
  let queries=0
  const impacts=rain({deckAt:()=>null,contact:{lookup(x,z,h,out){
    queries++
    out.code=2
    out.y=h
    return true
  }}})
  impacts.update(true)
  const {geometry,material}=impacts.mesh
  assert.equal(geometry.instanceCount,32*32*9)
  assert.ok(geometry.instanceCount*geometry.index.count/3<=32*32*46)
  assert.equal(material.blendSrcAlpha,T.ZeroFactor)
  assert.equal(material.blendDstAlpha,T.OneFactor)
  const before=impacts.sites.slice()
  impacts.update(true)
  assert.equal(queries,96*96)
  impacts.stage.camera.position.x=-.1
  impacts.update(true)
  assert.equal(queries,96*97)
  impacts.stage.camera.position.x=0
  impacts.update(true)
  assert.deepEqual(impacts.sites,before)
  impacts.update(false)
  assert.equal(impacts.mesh.visible,false)
  impacts.dispose()
})

test('bridge strikes stay on asphalt and falling beads start at the parapet or cable',()=>{
  const deck=lineSegment(0,0,359.961,0)
  const impacts=rain({deck,contact:{lookup:()=>false},deckAt(x,z,h,out){
    if(Math.abs(z)>4.4)return null
    return Object.assign(out,{t:x/deck.len,off:z,y:46})
  }})
  impacts.stage.camera.position.x=90
  impacts.update(true)
  const {attributes:{strike},instanceCount}=impacts.mesh.geometry
  let rail=0,cable=0,paved=0
  for(let i=0;i<instanceCount;i++){
    const off=Math.abs(strike.getZ(i)),height=strike.getY(i)-46
    if(strike.getW(i)>0){
      assert.ok(off<=2.98&&Math.abs(height-.004)<.00001)
      paved++
    }else if(height<1){
      assert.ok(Math.abs(off-4.04)<.001)
      rail++
    }else{
      assert.ok(Math.abs(off-4.31)<.001&&height>1.8)
      cable++
    }
  }
  assert.ok(rail&&cable&&paved)
  impacts.dispose()
})
