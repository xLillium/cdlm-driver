import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {InstancedMesh,Matrix4,Vector3} from 'three/webgpu'
import {uniform,uniformArray} from 'three/tsl'
import {Practicals} from '../src/night-craft.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')

function town(){
  const optics={night:uniform(0),dusk:uniform(0)},added=[]
  const stage={optics,scene:{add:o=>added.push(o)},details:{parts:[]}}
  const data=Array.from({length:12},()=>new Vector3())
  const practicals=Object.assign(Object.create(Practicals.prototype),{stage,night:optics.night,
    lamps:[{p:new Vector3(4,45,-7)},{p:new Vector3(-12,46,3)}],displays:[{p:new Vector3(1,2,3)}],
    nearest:[],data:data.map(()=>({set(...v){this.v=v}})),count:uniform(0,'int'),
    table:uniformArray([new Vector3()],'vec4')})
  practicals.dress(stage)
  return {practicals,optics,added}
}

test('dusk lanterns share one forward, depth-tested draw at their surveyed mantles',()=>{
  const {practicals,added}=town()
  assert.equal(added.length,1)
  const [halo]=added
  assert.ok(halo instanceof InstancedMesh)
  assert.equal(halo.count,practicals.lamps.length)
  assert.ok(halo.material.depthTest&&!halo.material.depthWrite&&halo.material.transparent)
  assert.ok(!halo.castShadow)
  const at=new Matrix4()
  practicals.lamps.forEach(({p},i)=>{
    halo.getMatrixAt(i,at)
    assert.ok(new Vector3().setFromMatrixPosition(at).distanceTo(p)<1e-5)
  })
})

test('the halo is skipped by day and hands over to the night volume',()=>{
  const {practicals,optics}=town(),eye=new Vector3()
  const state=(night,dusk)=>{
    optics.night.value=night;optics.dusk.value=dusk
    practicals.update(eye)
    return [practicals.halo.visible,practicals.count.value]
  }
  assert.deepEqual(state(0,0),[false,0])
  assert.deepEqual(state(0,1),[true,1])
  assert.deepEqual(state(.6,.4),[true,1])
  assert.deepEqual(state(1,0),[false,1])
  // Golden hour must not wake the half-resolution night march.
  assert.match(read('src/night-air.js'),/this\.field\.autoUpdate=hour>\.001/)
})

test('fabric detail reuses the existing raster binding',()=>{
  const code=read('src/character-craft.js')
  const maps=new Set([...code.matchAll(/\btexture\((this\.lut|map|atlas)\b/g)].map(m=>m[1]))
  assert.deepEqual([...maps].sort(),['atlas','map','this.lut'])
  assert.doesNotMatch(code,/new T\.(?:DataTexture|DataArrayTexture)\([^)]*melange/)
})
