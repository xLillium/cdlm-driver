import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Frustum,InstancedMesh,Matrix4,MeshBasicMaterial,
  PerspectiveCamera,OrthographicCamera} from 'three'
import {InstanceView} from '../src/instance-view.js'
import {StreetVisibility} from '../src/visibility.js'

function projection(camera){
  camera.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
}

test('Wall occlusion follows only the driver eye, including a jittered film plane',()=>{
  const walls=new StreetVisibility(null,{occlusion:true})
  const camera=new PerspectiveCamera(65,1.8,.1,200)
  camera.position.set(132.4,42,26.8)
  walls.eye.copy(camera.position)
  walls.count=1
  assert.ok(walls.covers(projection(camera)))
  camera.setViewOffset(1920,1080,.5,-.35,1920,1080)
  assert.ok(walls.covers(projection(camera)))
  camera.position.x+=.6
  assert.ok(!walls.covers(projection(camera)))
  assert.ok(!walls.covers(projection(new OrthographicCamera(-23,23,23,-23,3,300))))
  walls.enabled=false
  camera.position.copy(walls.eye)
  assert.ok(!walls.covers(projection(camera)))
})

test('A batch needs every in-view instance hidden and a rewritten slot loses its old result',()=>{
  const walls=new StreetVisibility(null,{occlusion:true})
  walls.count=1
  walls.cones[0].contains=b=>b.max.z<-10
  const mesh=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),2)
  const frustum=projection(new PerspectiveCamera(60,1,.1,150))
  const view=new InstanceView(mesh)
  view.stage={visibility:walls}
  mesh.setMatrixAt(0,new Matrix4().makeTranslation(0,0,-12))
  mesh.setMatrixAt(1,new Matrix4().makeTranslation(0,0,-17))
  assert.equal(view.intersects(frustum),false)
  mesh.setMatrixAt(1,new Matrix4().makeTranslation(0,0,-6))
  mesh.instanceMatrix.needsUpdate=true
  assert.equal(view.intersects(frustum),true)
  assert.equal(mesh.count,2)
})
