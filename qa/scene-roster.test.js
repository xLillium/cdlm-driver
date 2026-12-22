import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DirectionalLight,Group,Line,LineLoop,LOD,Mesh,MeshBasicMaterial,Object3D,PerspectiveCamera,Scene,Sprite,SpriteMaterial} from 'three'
import StandardDrawingPipeline from 'three/src/renderers/common/StandardDrawingPipeline.js'
import {sceneRoster} from '../src/scene-roster.js'

// Three's own walk is the reference: every list must match it entry by entry.
function pipelineFor(){
  const pipeline=new StandardDrawingPipeline()
  pipeline.renderer={sortObjects:true,backend:{}}
  return pipeline
}
function collect(pipeline,scene,camera){
  const out=[]
  pipeline.begin(camera,{})
  pipeline.project(scene,camera,0,{
    push:(o,geometry,material,order,z,group,clipping)=>out.push([o.id,geometry.id,material.id,order,z,group?.materialIndex,clipping]),
    pushLight:o=>out.push(['light',o.id])
  },'clip')
  return out
}
function random(seed){
  return ()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}
function street(seed){
  const next=random(seed),scene=new Scene(),parents=[scene],all=[]
  const box=new BoxGeometry(),plain=new MeshBasicMaterial(),hidden=new MeshBasicMaterial({visible:false})
  const make=[
    ()=>new Object3D(),()=>new Object3D(),()=>new Group(),()=>new Group(),
    ()=>new Mesh(box,plain),()=>new Mesh(box,plain),()=>new Mesh(box,hidden),
    ()=>new Mesh(box,[plain,hidden,plain,undefined,plain,plain]),
    ()=>new Line(new BoxGeometry(),plain),()=>new Sprite(new SpriteMaterial()),()=>new DirectionalLight(),
    ()=>{
      const lod=new LOD()
      for(const distance of [0,8,20])lod.addLevel(new Mesh(box,plain),distance)
      return lod
    }
  ]
  for(let i=0;i<160;i++){
    const o=make[Math.floor(next()*make.length)]()
    o.position.set(next()*16-8,next()*10-5,next()*16-8)
    if(next()<.2)o.renderOrder=Math.floor(next()*5)
    if(next()<.15)o.frustumCulled=false
    parents[Math.floor(next()*parents.length)].add(o)
    parents.push(o);all.push(o)
  }
  // Flags change while driving, without any change to the graph.
  const shuffle=()=>{
    for(const o of all){
      if(next()<.2)o.visible=next()<.7
      if(next()<.2)o.layers.set(Math.floor(next()*2))
      if(next()<.05)o.renderOrder=Math.floor(next()*5)
      if(next()<.1)o.position.x+=next()-.5
    }
    scene.updateMatrixWorld()
  }
  const camera=new PerspectiveCamera(50,1.6,.1,60)
  const look=()=>{
    camera.position.set(next()*20-10,next()*6-3,next()*20-10)
    camera.lookAt(next()*8-4,0,next()*8-4)
    camera.layers.mask=1+Math.floor(next()*3)
    camera.updateMatrixWorld()
  }
  shuffle();look()
  return {scene,camera,all,next,shuffle,look}
}

test('the flat list draws what Three\'s own walk draws, in the same order',()=>{
  let draws=0
  for(let seed=1;seed<=12;seed++){
    const {scene,camera,all,next,shuffle,look}=street(seed)
    const three=pipelineFor(),ours=pipelineFor()
    const state=sceneRoster({renderer:{drawingPipeline:ours},scene})
    for(let view=0;view<60;view++){
      // Actors also leave and join now and then.
      if(view%20===9){
        const o=all[Math.floor(next()*all.length)]
        if(o.parent)o.removeFromParent();else scene.add(o)
      }
      shuffle();look()
      const expected=collect(three,scene,camera)
      assert.deepEqual(collect(ours,scene,camera),expected,`seed ${seed}, view ${view}`)
      draws+=expected.length
    }
    assert.ok(state.roster?.supported)
    assert.ok(state.roster.nodes.length<1+all.length+3*all.filter(o=>o.isLOD).length,'Empty branches should be left out')
  }
  assert.ok(draws>5000,String(draws))
})

test('an edited graph goes back to Three until its shape settles',()=>{
  const {scene,camera}=street(3),pipeline=pipelineFor()
  const state=sceneRoster({renderer:{drawingPipeline:pipeline},scene})
  const settle=()=>{for(let i=0;i<8;i++)collect(pipeline,scene,camera)}
  settle()
  const first=state.roster
  assert.ok(first)
  collect(pipeline,scene,camera)
  assert.equal(state.roster,first,'An unchanged graph keeps its list')
  const late=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
  late.frustumCulled=false
  camera.layers.mask=1
  const has=()=>collect(pipeline,scene,camera).some(([id])=>id===late.id)
  scene.add(late)
  assert.ok(has(),'A new object is drawn at once')
  assert.equal(state.roster,null,'The old list is let go')
  settle()
  assert.notEqual(state.roster,first)
  assert.ok(has())
  scene.remove(late)
  assert.ok(!has(),'A removed object disappears at once')
})

test('other scenes, group clipping and the off switch use Three\'s walk',()=>{
  const {scene,camera}=street(4),pipeline=pipelineFor()
  let walks=0
  const own=StandardDrawingPipeline.prototype.project
  pipeline.project=function(...args){if(args[0].isScene)walks++;return own.apply(this,args)}
  const state=sceneRoster({renderer:{drawingPipeline:pipeline},scene})
  const walked=target=>{const before=walks;collect(pipeline,target,camera);return walks-before}
  for(let i=0;i<8;i++)walked(scene)
  assert.equal(walked(scene),0)
  assert.equal(walked(new Scene()),1)
  state.enabled=false
  assert.equal(walked(scene),1)
  state.enabled=true
  for(let i=0;i<8;i++)walked(scene)
  assert.equal(walked(scene),0)
  // The list does not cover this type, so it must never take over.
  const loop=new LineLoop(new BoxGeometry(),new MeshBasicMaterial())
  loop.visible=false
  scene.add(loop)
  for(let i=0;i<8;i++)walked(scene)
  assert.equal(walked(scene),1)
})
