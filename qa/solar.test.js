import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {prepareSolar,solarSurvey,weldDepth} from '../src/solar-survey.js'
import {depthMesh,boundSurveyMesh,SUN_LAYER} from '../src/shadows.js'
import {SurveySurface} from '../src/survey.js'

test('depth welding keeps original position bits, even on a hash collision',()=>{
  let seed=812
  const values=[]
  for(let i=0;i<400000;i++){
    seed=Math.imul(seed,1664525)+1013904223>>>0
    const x=(seed%1230133)/10-6700
    values.push(x,37.44,x+.001,x,37.44,x+.001,x,37.44,x+.0011)
  }
  values.push(-0,0,-0,0,-0,0)
  const input=new Float32Array(values)
  const {points,mapping}=weldDepth(input.slice())
  const a=new Uint32Array(input.buffer),b=new Uint32Array(points.buffer)
  for(let i=0;i<a.length;i+=3){
    const j=3*mapping[i/3]
    if(a[i]!==b[j]||a[i+1]!==b[j+1]||a[i+2]!==b[j+2])assert.fail('Incorrect mapping at '+i)
  }
  assert.ok(points.length<=input.length*2/3+6)
})

test('cross-street shadow group follows independent LOD, frustum and cast flags',()=>{
  const survey=new T.Group()
  const building=x=>{
    const root=new T.Group()
    const mesh=depthMesh(new T.BoxGeometry(1,2,3).rotateY(.316).translate(x,55,-3),'Wall')
    root.add(mesh);survey.add(root)
    root.updateMatrixWorld(true)
    boundSurveyMesh(mesh)
    return {root,mesh}
  }
  const a=building(-4),b=building(114),span=building(-8)
  span.root.position.set(-35,46,730)
  span.root.rotation.y=.48
  span.root.updateMatrixWorld(true)
  boundSurveyMesh(span.mesh)
  const caster={visible:true,castShadow:true},bounds=new T.Box3(new T.Vector3(-3,55,0),new T.Vector3(1,59,1))
  const tiles=[{obj:caster,indices:new Uint32Array([0,1,2]),c:bounds.getCenter(new T.Vector3()),box:bounds}]
  const attr=new T.Float32BufferAttribute([-3,55,0,1,55,0,0,59,1],3)
  const make=props=>{
    const part=new SurveySurface('Road',new T.MeshBasicMaterial({side:T.DoubleSide,...props}),tiles,{position:attr},SUN_LAYER)
    survey.add(part)
    return part
  }
  const solid=make({}),lattice=make({alphaTest:.3})
  const stage={survey,surfaces:[solid,lattice],landmarks:[
    {high:a.root},{high:b.root},{high:span.root,name:'bridge'}
  ]}
  const batch=solarSurvey(stage,true)
  const [whole]=batch.combined
  assert.equal(whole.layers.mask,1<<SUN_LAYER)
  assert.equal(whole.tiles.length,3)
  assert.deepEqual(stage.surfaces,[lattice])
  assert.equal(span.mesh.parent,span.root)
  assert.ok(!solid.parent&&!a.mesh.parent&&!b.mesh.parent)
  const inside={intersectsBox:box=>box.min.x<25}
  const vertices=()=>{
    if(!whole.intersectsFrustum(inside))return []
    const {runs,geometry}=whole,out=[]
    for(let i=0;i<runs.count;i++){
      const n=runs.starts[i]/4
      for(let j=0;j<runs.counts[i];j++)out.push(new T.Vector3().fromBufferAttribute(
        geometry.attributes.position,geometry.index.getX(n+j)))
    }
    return out
  }
  let p=vertices()
  assert.equal(p.length,39)
  for(let i=0;i<36;i++){
    const geo=a.mesh.geometry
    const q=new T.Vector3().fromBufferAttribute(geo.attributes.position,geo.index.getX(i)).applyMatrix4(a.mesh.matrixWorld)
    assert.ok(p[i].distanceTo(q)<.00001)
  }
  a.root.visible=false
  p=vertices()
  assert.equal(p.length,3)
  assert.ok(p[0].equals(bounds.min))
  caster.castShadow=false
  assert.equal(vertices().length,0)
  a.root.visible=true
  assert.equal(vertices().length,36)
  batch.enable(false)
  assert.equal(a.mesh.parent,a.root)
  assert.equal(solid.parent,survey)
  assert.equal(whole.visible,false)
  batch.enable(true)
  assert.equal(a.mesh.parent,null)
  assert.equal(whole.visible,true)
})

test('parallel caster preparation and a worker failure retain identical depth streams',async t=>{
  const Worker=globalThis.Worker
  t.after(()=>{if(Worker)globalThis.Worker=Worker;else delete globalThis.Worker})
  const world=()=>{
    const survey=new T.Group()
    const landmarks=[]
    for(let i=0;i<6;i++){
      const high=new T.Group()
      const mesh=depthMesh(new T.BoxGeometry(1,2,3).translate(8*i,55,0),'Wall')
      high.position.z=i%2?34:-25
      high.add(mesh);survey.add(high)
      high.updateMatrixWorld(true)
      boundSurveyMesh(mesh)
      landmarks.push({high})
    }
    return {survey,landmarks,surfaces:[]}
  }
  const reference=solarSurvey(world()).combined
  assert.equal(reference.length,2)
  let closed=0
  for(const fail of [false,true]){
    globalThis.Worker=class {
      postMessage(data,transfer){
        const batch=structuredClone(data,{transfer})
        if(fail)this.onerror({preventDefault(){}})
        else this.onmessage({data:batch.map(weldDepth)})
      }
      terminate(){closed++}
    }
    const stage=world(),prepared=await prepareSolar(stage)
    assert.equal(!!prepared.batches,!fail)
    const result=await solarSurvey(stage,false,async()=>{},prepared)
    for(const [i,{geometry:g}] of result.combined.entries()){
      const target=reference[i].geometry
      assert.deepEqual(g.index.array,target.index.array)
      assert.deepEqual(g.attributes.position.array,target.attributes.position.array)
    }
  }
  assert.equal(closed,2)
})
