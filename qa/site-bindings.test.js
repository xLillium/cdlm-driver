import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,InstancedMesh,MeshStandardMaterial,Color} from 'three'
import {SiteState,siteBindings} from '../src/site-bindings.js'

test('fixed scenery can change draw ranges without replaying frame-independent uniforms',()=>{
  const state=new SiteState(),mesh=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),4)
  mesh.setColorAt(0,new Color())
  const target={},shadow={}
  const hit=()=>state.reusable(mesh,target,shadow,0)
  assert.equal(hit(),false)
  mesh.geometry.setDrawRange(12,6)
  assert.equal(hit(),true)
  for(const a of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.index]){
    a.needsUpdate=true
    assert.equal(hit(),false)
    assert.equal(hit(),true)
  }
  assert.equal(state.reusable(mesh,target,shadow,1),false)
  assert.equal(state.reusable(mesh,target,{},1),false)
  assert.equal(state.reusable(mesh,{},shadow,1),false)
})

test('soaking paving, drying grass and switching on the shop windows invalidate local data',()=>{
  const state=new SiteState(),material=new MeshStandardMaterial(),mesh={geometry:{},material}
  material.userData.wet={value:0}
  const hit=()=>state.reusable(mesh,null,null,0)
  assert.equal(hit(),false)
  for(const change of [
    ()=>{material.color.multiplyScalar(.71)},
    ()=>{material.emissiveIntensity=.651},
    ()=>{material.roughness=.381},
    ()=>{material.userData.wet.value=.04},
    ()=>{material.needsUpdate=true},
    ()=>{mesh.material=material.clone()}
  ]){
    assert.equal(hit(),true)
    change()
    assert.equal(hit(),false)
  }
})

test('the packed-index fallback retains the renderer refresh policy',()=>{
  const needsRefresh=()=>2
  const renderer={_nodes:{needsRefresh},_bindings:{updateSharedForRender(){}}}
  for(const stage of [{renderer,resident:false},{renderer:{},resident:true}]){
    assert.equal(siteBindings(stage),false)
  }
  assert.equal(renderer._nodes.needsRefresh,needsRefresh)
})
