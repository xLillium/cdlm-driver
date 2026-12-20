import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {SurfaceIndex} from '../src/contact.js'
import {coverage} from '../src/coverage.js'
import {shareLandmarkMaterials,releaseLandmarkCache} from '../src/assets.js'
import {captureExclusions,primeDraw} from '../src/warmup.js'
import {copyPositions,copyNormals} from '../src/landmark-streams.js'
import {surveySteps} from '../src/survey-steps.js'
import {vergeSurvey,lawnSurvey} from '../src/verges.js'
import {sharedUniforms,SiteState} from '../src/site-bindings.js'

test('a change of rain shelter invalidates even a previously hidden wet surface',()=>{
  const state=new SiteState(),mesh={geometry:{},material:{userData:{}}}
  const reuse=portal=>state.reusable(mesh,null,null,0,null,portal)
  assert.equal(reuse(0),false)
  assert.equal(reuse(0),true)
  assert.equal(reuse(1),false)
  assert.equal(reuse(1),true)
  // Two more portals passed while this mesh was outside the frustum.
  assert.equal(reuse(3),false)
  assert.equal(reuse(3),true)
})

test('compiled site bindings keep shared uniform buffers in draw order',()=>{
  const first={isNodeUniformsGroup:true,groupNode:{shared:true}}
  const local={isNodeUniformsGroup:true,groupNode:{shared:false}}
  const second={isNodeUniformBuffer:true,groupNode:{shared:true}}
  const sampler={isSampler:true}
  assert.deepEqual(sharedUniforms([{bindings:[first,local]},{bindings:[sampler,second]}]),[first,second])
  assert.deepEqual(sharedUniforms([{bindings:[local,sampler]}]),[])
})

test('yielding between survey batches keeps the synchronous order and return value',async()=>{
  function* build(items){
    for(let i=0;i<4;i++){items.push(i*i);yield}
    return items.reduce((a,b)=>a+b,0)
  }
  const direct=[],sliced=[],checkpoints=[]
  const result=surveySteps(build(direct))
  const pending=surveySteps(build(sliced),async()=>{checkpoints.push(sliced.length)})
  assert.equal(result,14)
  assert.deepEqual(sliced,[0])
  assert.equal(await pending,result)
  assert.deepEqual(checkpoints,[1,2,3,4])
  assert.deepEqual(sliced,direct)
})

test('transferred ground UVs match lawn sampling without baking the archive twice',()=>{
  const pos=new Float32Array([0,47,0, 0,47,12, 0,47,20])
  const ground={g:{m:'ground',v:3},pos,uv:new Float32Array(6)}
  const map={buildings:[{h:4,pts:[[0,0],[0,20],[2,20]]}],railway:{axes:[[[-20,0],[20,0]]]}}
  const net={extent:[-20,-20,20,20],map,contact:{tiles:[ground]}}
  const survey=vergeSurvey(net)
  const copy=structuredClone({net,survey},{transfer:[ground.uv.buffer]})
  const tile=copy.net.contact.tiles[0]
  assert.deepEqual(Array.from(tile.uv),[0,1,0,1,1,0])
  const expected=tile.uv.slice()
  tile.uv.fill(-1)
  const lawn=lawnSurvey(copy.net,copy.survey.edges,false)
  for(let i=0;i<3;i++)assert.equal(lawn(pos[i*3],pos[i*3+2],pos[i*3+1]),expected[i*2])
  assert.ok(tile.uv.every(v=>v===-1))
})

test('one-metre rejection preserves clamped edges, thin faces and stacked surface selection',()=>{
  const parts=[]
  for(const [x,z,r,y,m] of [[-8,-8,17,0,'ground'],[-2,-1,5,4,'road'],[-2,-1,5,9,'paving'],
    [-4.001,-1,.002,12,'path'],[6.1,7.1,3,7,'parking'],[-9,-9,4,2,'cycleway']]){
    parts.push({g:{m},pos:new Float32Array([x,y,z,x+r,y+.5,z,x,y-.5,z+r]),index:new Uint16Array([0,1,2])})
  }
  const fast=new SurfaceIndex(parts,[-8,-8,8,8])
  const full=Object.assign(Object.create(SurfaceIndex.prototype),fast,{masks:fast.masks.slice().fill(255)})
  const out={}
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++)for(const d of [-.000009,0,.000009,.25,.999999]){
    for(const y of [undefined,0,4.2,8.9,14]){
      const x=i+d,z=j-d
      assert.deepEqual(fast.lookup(x,z,y,out),full.lookup(x,z,y))
    }
  }
  assert.ok(fast.masks.some(x=>x!==255))
})

test('worker coverage round-trips the same occupied rows at every tile boundary',()=>{
  const mask=coverage([-4,-4,8,8])
  mask.scan(new Float32Array([-3,4,-3,6,0,4,-2,5,6]),new Uint16Array([0,1,2]))
  mask.triangle(32,32,45,33,56,39)
  const packed=mask.pack()
  assert.ok(packed.length>33)
  const copy=[]
  for(let i=0;i<packed.length;i+=33)copy[packed[i]]=packed.subarray(i+1,i+33)
  for(let i=0;i<mask.cells.length;i++)assert.deepEqual(copy[i],mask.cells[i])
})

test('auxiliary precompile keeps near high LOD, river brush and mixed batches',()=>{
  const high={},low={},street={},hero={},brush={},grass={},player={}
  const view=(...owners)=>({tiles:owners.map(obj=>({obj}))})
  const hidden=view(street,hero),mixed=view(street,high),distant=view(low)
  const stage={player,landmarks:[{high,low}],woodland:{parts:[brush,grass]},
    water:{omit:[street,hero,grass,player],brush:[brush],inland:{}},views:[hidden,mixed,distant]}
  const excluded=captureExclusions(stage,{omit:[street,hero]})
  assert.deepEqual(excluded,new Set([street,hero,player,grass,hidden]))
  stage.water.inland=null
  assert.ok(captureExclusions(stage,{omit:[street,hero]}).has(brush))
})

test('the first-use pass restores backend hooks before waiting and on failure',async()=>{
  let complete
  const work=new Promise(resolve=>{complete=resolve}),drawn=[]
  const createRenderPipeline=(obj,jobs)=>jobs.push(work),draw=obj=>drawn.push(obj)
  const backend={isWebGPUBackend:true,createRenderPipeline,draw}
  const known={pipeline:{}},late={pipeline:{}}
  const task=primeDraw({backend},()=>{
    backend.createRenderPipeline(late,null)
    backend.draw(known)
    backend.draw(late)
  })
  assert.equal(backend.createRenderPipeline,createRenderPipeline)
  assert.equal(backend.draw,draw)
  assert.deepEqual(drawn,[known])
  complete()
  await task
  await assert.rejects(primeDraw({backend},()=>{throw Error('interrupted')}),/interrupted/)
  assert.equal(backend.createRenderPipeline,createRenderPipeline)
  assert.equal(backend.draw,draw)
})

test('GLB finish sharing respects linear colours, map identity, sides and lamp schedules',()=>{
  const root=new T.Group(),map=new T.Texture()
  const add=options=>{
    const mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({name:'Loire | Rameaux',map,...options}))
    root.add(mesh)
    return mesh
  }
  const a=add(),b=add(),c=add({map:map.clone()}),d=add({side:T.DoubleSide})
  const e=add({color:new T.Color(.9999,1,1)}),f=add({name:'Loire | Lampes'}),g=add({name:'Loire | Lampes'})
  shareLandmarkMaterials(root)
  releaseLandmarkCache()
  assert.equal(a.material,b.material)
  for(const mesh of [c,d,e])assert.notEqual(a.material,mesh.material)
  assert.notEqual(f.material,g.material)
})

test('affine fast path produces the original float stores including normalisation',()=>{
  const transform=new T.Matrix4().makeRotationY(.135).scale(new T.Vector3(1.7,.32,2)).setPosition(152.14,41,-96.89)
  const rotation=new T.Matrix3().getNormalMatrix(transform)
  for(const attr of [new T.Float32BufferAttribute([1,2,-3,0,0,0,-.00001,.03,1],3),
    new T.Int16BufferAttribute([128,234,-234,0,0,0,41,90,32767],3,true)]){
    for(const [copy,matrix,method] of [[copyPositions,transform,'applyMatrix4'],[copyNormals,rotation,'applyNormalMatrix']]){
      const actual=new Float32Array(12),expected=actual.slice()
      copy(actual,1,attr,matrix)
      for(let i=0;i<attr.count;i++)new T.Vector3().fromBufferAttribute(attr,i)[method](matrix).toArray(expected,3+3*i)
      assert.deepEqual(actual,expected)
    }
  }
})
