import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,BoxGeometry,Euler,Frustum,InstancedMesh,Matrix4,MeshBasicMaterial,
  PerspectiveCamera,Quaternion,Vector3} from 'three'
import {random} from '../src/math.js'
import {InstanceView,instanceViews} from '../src/instance-view.js'

function batch(n,wind=0){
  const geom=new BoxGeometry(1.43,4.2,3.8).translate(.85,2.4,-1.7)
  const mesh=new InstancedMesh(geom,new MeshBasicMaterial(),n)
  mesh.frustumCulled=false
  const view=new InstanceView(mesh,wind)
  return {mesh,view}
}
function facing(to){
  const cam=new PerspectiveCamera(60,16/9,.13,250)
  cam.lookAt(to,0,0)
  cam.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
}

test('rotated, sloping and stretched plants include all eight corners and the full wind margin',()=>{
  const {mesh,view}=batch(140,.76)
  const rng=random(37130),m=new Matrix4()
  for(let i=0;i<mesh.count;i++){
    const scale=()=>rng()*9+.13
    m.compose(new Vector3(1500*rng(),33+70*rng(),4600*rng()-2300),
      new Quaternion().setFromEuler(new Euler(.3*rng(),rng()*6.28,rng()*1.8)),
      new Vector3(scale(),scale(),scale()))
    mesh.setMatrixAt(i,m)
    const actual=new Box3().copy(mesh.geometry.boundingBox).applyMatrix4(m).expandByScalar(.76)
    const result=view.bounds(i,mesh.instanceMatrix.array)
    assert.ok(result.containsBox(actual))
    assert.ok(result.getSize(new Vector3()).distanceTo(actual.getSize(new Vector3()))<.023)
  }
})

test('camera, shadow and rear-view queries share bounds without changing instance order or count',()=>{
  const {mesh,view}=batch(8)
  const m=new Matrix4(),a=facing(1),b=facing(-1)
  mesh.count=3
  for(let i=0;i<mesh.count;i++)mesh.setMatrixAt(i,m.makeTranslation(10+5*i,-1,0))
  mesh.instanceMatrix.needsUpdate=true
  const reference=mesh.instanceMatrix.array.slice()
  assert.equal(view.intersects(a),true)
  assert.equal(view.valid,1)
  assert.equal(view.intersects(b),false)
  assert.equal(view.intersects(a),true)
  assert.equal(mesh.count,3)
  assert.deepEqual(reference,mesh.instanceMatrix.array)
  mesh.setMatrixAt(2,m.makeTranslation(-25,-1,0))
  mesh.instanceMatrix.needsUpdate=true
  assert.equal(view.intersects(b),true)
  mesh.count=2
  assert.equal(view.intersects(b),false)
  mesh.count=0
  assert.equal(view.intersects(a),false)
})

test('only district instances participate, and the ordinary path can be compared on the same frame',()=>{
  const {mesh}=batch(1)
  const toggle=instanceViews({woodland:{parts:[mesh]}})
  assert.equal(mesh.frustumCulled,true)
  toggle(false)
  assert.equal(mesh.frustumCulled,false)
  toggle(true)
  assert.equal(mesh.frustumCulled,true)
})
