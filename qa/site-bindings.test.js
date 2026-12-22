import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,InstancedMesh,MeshStandardMaterial,Color} from 'three'
import {Node,NodeFrame,UniformNode,ReferenceNode} from 'three/webgpu'
import {renderGroup} from 'three/tsl'
import {SiteState,SiteUpdates,ViewFields,siteBindings} from '../src/site-bindings.js'

test('a different street index with the same version requires a fresh upload',()=>{
  const state=new SiteState(),mesh={geometry:new BoxGeometry(),material:new MeshStandardMaterial()}
  assert.ok(!state.reusable(mesh))
  assert.ok(state.reusable(mesh))
  mesh.geometry.setIndex(mesh.geometry.index.clone())
  assert.ok(!state.reusable(mesh))
})

test('full updates retain object callbacks and retry failed view updates after the first visit',()=>{
  const frame=new NodeFrame(),calls=[]
  const local=new UniformNode(1).onObjectUpdate(()=>{calls.push('local');return 2})
  const camera=new Node().onRenderUpdate(f=>calls.push(f.renderId))
  const retry=new Node().onRenderUpdate(()=>{calls.push('retry');return false})
  const plan=new SiteUpdates([local,camera,retry],frame,null,false)
  for(const id of [1,1,2,1]){frame.renderId=id;plan.apply(frame)}
  assert.deepEqual(calls,['local',1,'retry','local','retry','local',2,'retry','local',1,'retry'])
})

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

test('survey reuses local data while shared lights, mixed cameras and callbacks stay live',()=>{
  const frame=new NodeFrame(),calls=[]
  const render=new Node().onRenderUpdate(f=>calls.push(f.renderId))
  const time=new Node().onFrameUpdate(f=>calls.push('frame '+f.frameId))
  const local=new UniformNode(1).onObjectUpdate(()=>{calls.push('local');return 2})
  const shared=new UniformNode(0).setGroup(renderGroup).onObjectUpdate(()=>{calls.push('shared');return 7})
  const source={value:1}
  const ref=new ReferenceNode('value','float',source)
  const global=new ReferenceNode('value','float',source).setGroup(renderGroup)
  const event=new Node().onObjectUpdate(()=>calls.push('event'))
  const list=[render,time,local,ref,shared,global,event]
  frame.frameId=1;frame.renderId=12
  for(const node of list)frame.updateNode(node)
  const plan=new SiteUpdates(list,frame)
  calls.length=0
  source.value=5
  plan.apply(frame)
  assert.deepEqual(calls,['shared','event'])
  assert.equal(ref.node.value,1)
  assert.equal(global.node.value,5)
  frame.renderId=13
  frame.updateNode(render)
  frame.renderId=12
  plan.apply(frame)
  frame.frameId++
  plan.apply(frame)
  assert.deepEqual(calls,['shared','event',13,12,'shared','event','frame 2','shared','event'])
})

test('custom reference keys and failed updates retry inside a render',()=>{
  const frame=new NodeFrame(),keys=[{},{}]
  let tries=0,updates=0,key=0
  const retry=new Node().onRenderUpdate(()=>{tries++;return false})
  const keyed=new Node().onRenderUpdate(()=>updates++)
  keyed.updateReference=()=>keys[key]
  frame.renderId=4
  frame.updateNode(keyed);frame.updateNode(retry)
  const plan=new SiteUpdates([retry,keyed],frame)
  for(const i of [0,1,1,0]){key=i;plan.apply(frame)}
  assert.equal(updates,2)
  assert.equal(tries,5)
})

test('fog and shadow references refresh per field and camera while model values update per draw',()=>{
  const fog={density:.22,color:23},shadow={bias:.004},other={bias:.008}
  const lookups=[[fog,'density'],[fog,'color'],[shadow,'bias'],[other,'bias']]
  const nodes=lookups.map(([obj,key])=>new ReferenceNode(key,'float',obj).setGroup(renderGroup))
  const frame=new NodeFrame(),calls=[0,0,0,0]
  frame.renderId=12
  for(const [i,node] of nodes.entries()){
    frame.updateNode(node)
    const update=node.update
    node.update=function(f){calls[i]++;return update.call(this,f)}
  }
  const view=new ViewFields(fog,shadow)
  const a=new SiteUpdates(nodes,frame,view),b=new SiteUpdates(nodes.slice(0,3),frame,view)
  a.apply(frame);b.apply(frame);a.apply(frame)
  assert.deepEqual(calls,[1,1,1,2])
  frame.renderId=13;fog.density=.8;shadow.bias=.008
  b.apply(frame);a.apply(frame)
  assert.equal(nodes[0].node.value,.8)
  assert.equal(nodes[2].node.value,.008)
  assert.deepEqual(calls,[2,2,2,3])
  frame.renderId=12;fog.density=.22
  a.apply(frame);b.apply(frame)
  assert.equal(nodes[0].node.value,.22)
  assert.deepEqual(calls,[3,3,3,4])
})

test('a replaced valley shadow invalidates static mirror scenery',()=>{
  const state=new SiteState(),mesh={geometry:{},material:new MeshStandardMaterial()}
  const mirror={},sun={},valley={}
  assert.equal(state.reusable(mesh,mirror,sun,1,valley),false)
  assert.equal(state.reusable(mesh,mirror,sun,1,valley),true)
  assert.equal(state.reusable(mesh,mirror,sun,1,{}),false)
  assert.equal(state.reusable(mesh,mirror,sun,1,undefined),false)
})
