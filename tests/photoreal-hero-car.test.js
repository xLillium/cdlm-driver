import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BufferAttribute,BufferGeometry,Mesh,MeshPhysicalNodeMaterial,Raycaster,Vector3} from 'three/webgpu'
import {float} from 'three/tsl'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {groundOcclusion,vehicleAsset,vehicleFactory} from '../src/vehicles.js'
import {BEAD_LIGHT,PaintRain,paintExposure,wetCoat} from '../src/vernis.js'
import {batchRive} from '../src/vehicle_finish.js'
import {openRearCorners} from '../src/rive-craft.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const id of ['rive','rive_cabin','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const shell=scene=>scene.getObjectByName('RIVE_37_GT_Surface').children
const paintOf=scene=>shell(scene).find(m=>m.material?.name?.startsWith('01 '))
const source=paintOf(models.rive).geometry
const vertices=source.attributes.position.array.slice(),count=source.attributes.position.count
const make=vehicleFactory(models)
const car=make('rive')
const resources=[],body=batchRive(car.native,resources)[0]
const drawn=shell(car.native).length,packed=body.mesh.geometry.attributes.position
const caster=shell(car.native).find(m=>m!==body.mesh&&m.geometry?.attributes.position===packed)
const casters=Array.from(caster.geometry.index.array)
openRearCorners(body.mesh.parent,body)
car.update({parked:true})

test('the opened bumper keeps the baked paint order and never writes to the prototype',()=>{
  assert.deepEqual(paintOf(models.rive).geometry.attributes.position.array,vertices)
  const {geometry}=paintOf(car.native),{position}=geometry.attributes
  assert.deepEqual(position.array.slice(0,vertices.length),vertices)
  assert.ok(position.count>count)
  // A field linear in Y must survive both the door and corner splits.
  const baked=new BufferAttribute(Float32Array.from({length:count},(_,i)=>position.getY(i)),1)
  const exposure=paintExposure(geometry,baked)
  assert.equal(exposure.count,position.count)
  for(let i=count;i<position.count;i++)assert.ok(Math.abs(exposure.getX(i)-position.getY(i))<1e-5)
})

test('both rear tyres can be seen down to the road from the chase camera',()=>{
  car.root.updateMatrixWorld(true)
  const eye=new Vector3(0,2.24,6.63),target=new Vector3(),ray=new Raycaster()
  const solid=shell(car.native).filter(m=>m.isMesh&&m.layers.isEnabled(0))
  for(const side of [-1,1])for(const [y,z] of [[.03,1.45],[.12,1.55],[.25,1.63]]){
    target.set(side*.925,y,z)
    ray.set(eye,target.clone().sub(eye).normalize())
    ray.far=eye.distanceTo(target)-.02
    assert.deepEqual(ray.intersectObjects(solid,false).map(h=>h.object.name||h.object.material.name),[],
      `tyre hidden at ${side} ${y}`)
  }
})

test('the housings share the fittings draw and every vertex keeps its finish',()=>{
  const meshes=shell(car.native),{geometry}=body.mesh,{position}=geometry.attributes
  assert.equal(meshes.length,drawn)
  assert.ok(position.count>packed.count)
  assert.deepEqual(position.array.slice(0,packed.array.length),packed.array)
  for(const key in geometry.attributes)assert.equal(geometry.attributes[key].count,position.count,key)
  // Spans tile the stream without a gap, which is how finishes are looked up.
  let next=0
  for(const {start,count:n} of body.spans){assert.equal(start,next);next+=n}
  assert.equal(next,position.count)
  assert.equal(body.spans.at(-1).id,30)
  // The sun's depth draw must follow the doors through the new buffer.
  const depth=meshes.filter(m=>m!==body.mesh&&m.name.endsWith('· shadow'))
  assert.ok(depth.length)
  assert.ok(depth.every(m=>m.geometry.attributes.position===position))
})

const area=points=>{
  const sum=new Vector3(),[o]=points
  for(let i=2;i<points.length;i++)
    sum.add(points[i-1].clone().sub(o).cross(points[i].clone().sub(o)))
  return sum.length()/2
}
// The removed volume, written out independently of the clipper. Return the
// part of a triangle that survives cutting by all four half-spaces.
function insideCorner(points){
  const planes=[
    p=>Math.abs(p.z)-.802,p=>.446-p.y,p=>p.x-1.5,
    p=>.55*(Math.abs(p.z)-.802)+.83*(.446-p.y)-.024
  ].map(f=>p=>f(p)-1e-6)
  let shape=points
  for(const f of planes){
    const next=[]
    shape.forEach((b,i)=>{
      const a=shape.at(i-1),u=f(a),v=f(b)
      if((u<0)!==(v<0))next.push(a.clone().lerp(b,u/(u-v)))
      if(v>=0)next.push(b)
    })
    shape=next
  }
  return shape.length>2?shape:null
}
function survey(index,position){
  let count=0,total=0,removed=0
  for(let i=0;i<index.length;i+=3){
    const face=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,index[i+k]))
    const inside=insideCorner(face)
    total+=area(face)
    if(inside){count++;removed+=area(inside)}
  }
  return {count,total,removed}
}

test('the sun casts nothing from the removed corners and keeps every other caster',()=>{
  const {geometry}=caster,{position}=body.mesh.geometry.attributes,index=geometry.index.array
  const before=survey(casters,packed),after=survey(index,position)
  assert.equal(before.count,323,'the source casters reach into the corners')
  assert.ok(before.removed>.01)
  assert.equal(after.count,0)
  // Faces beside the opening may be split, but only the corners lose area.
  assert.ok(Math.abs(before.total-before.removed-after.total)<1e-4)
  const paint=paintOf(car.native).geometry
  assert.equal(survey(paint.index.array,paint.attributes.position).count,0)
  assert.equal(geometry.attributes.position,position)
  const faces=list=>new Set(Array.from({length:list.length/3},(_,i)=>list.slice(3*i,3*i+3).join()))
  // Still a subset of the visible fittings, on the same shared vertices.
  const visible=faces(Array.from(body.mesh.geometry.index.array)),kept=faces(Array.from(index))
  for(const face of kept)assert.ok(visible.has(face))
})

// Fold the constant shading graph itself, instead of a copy of its formula.
function value(node){
  if(node.isConstNode)return node.value
  const [a,b,c]=[node.aNode,node.bNode,node.cNode].map(n=>n&&value(n))
  switch(node.method??node.op){
    case '+':return a+b
    case '*':return a*b
    case 'mix':return a+(b-a)*c
    case 'clamp':return Math.min(Math.max(a,b),c)
  }
  if(node.node)return value(node.node)
  throw Error('Unexpected node '+node.type+' '+(node.method??node.op))
}

test('wet beads never push the clear coat past full coverage',()=>{
  // More of the vault than this and a drop reads as a chip in the paint.
  assert.ok(BEAD_LIGHT>=.25&&BEAD_LIGHT<=.35)
  let peak=0
  for(let coat=0;coat<=1;coat+=.25)for(let wet=0;wet<=1;wet+=.125)for(let bead=0;bead<=1;bead+=.25){
    const weight=value(wetCoat(float(coat),float(wet),float(bead)))
    assert.ok(weight>=0&&weight<=1,`${coat} ${wet} ${bead}: ${weight}`)
    peak=Math.max(peak,weight)
  }
  assert.equal(peak,1)
  assert.equal(value(wetCoat(float(1),float(.5),float(1))),1)
  assert.ok(Math.abs(value(wetCoat(float(.2),float(1),float(.5)))-.855)<1e-9)
  // The installed varnish has to use that bounded weight.
  const player=new Mesh(new BufferGeometry(),new MeshPhysicalNodeMaterial({name:'Paint'}))
  new PaintRain({stride:.406}).install({player,renderer:{library:{fromMaterial:m=>m}}})
  assert.equal(player.material.clearcoatNode.method,'clamp')
})

test('the contact shadow has a near-black core and lets go within ten centimetres of the sills',()=>{
  const at=(x,z)=>groundOcclusion(car.spec,car.wheels,x,z)
  assert.ok(at(0,0)>=.88&&at(0,0)<=.94)
  for(const w of car.wheels){
    const patch=at(w.right,-w.forward)
    assert.ok(patch>=.94&&patch<=.98,String(patch))
  }
  assert.ok(at(car.width/2+.1,0)<.01)
  assert.ok(at(0,car.length/2+.1)<.01)
  assert.ok(at(car.width/2-.2,0)>.8)
  let last=1
  for(let x=0;x<1.4;x+=.05){const v=at(x,0);assert.ok(v<=last+1e-9);last=v}
})
