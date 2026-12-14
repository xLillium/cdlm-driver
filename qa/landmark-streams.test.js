import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {copyPositions,copyNormals,fillPairs} from '../src/landmark-streams.js'

test('landmark streams match Three transforms bit for bit at nonzero offsets',()=>{
  const world=new T.Matrix4().compose(
    new T.Vector3(-421.9652,40.31,1108.001),
    new T.Quaternion().setFromEuler(new T.Euler(.853,1.81,-.01)),
    new T.Vector3(1.81,3.911,.091))
  const normal=new T.Matrix3().getNormalMatrix(world)
  const sources=[
    new T.BufferAttribute(new Float32Array([0,0,0,1.231,-2.8,.471,-1.07,-0,1e-10]),3),
    new T.BufferAttribute(new Int16Array([-32768,32767,0,-12,-30,188]),3,true),
    new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array([5,1.1,2.1,3.1,0,4,0,0,6,0]),5),3,1)
  ]
  for(const a of sources){
    const p=new Float32Array(33).fill(17),n=p.slice(),q=p.slice(),m=p.slice()
    for(let i=0;i<a.count;i++){
      const v=new T.Vector3().fromBufferAttribute(a,i)
      v.clone().applyMatrix4(world).toArray(q,6+i*3)
      v.applyNormalMatrix(normal).toArray(m,6+i*3)
    }
    copyPositions(p,2,a,world)
    copyNormals(n,2,a,normal)
    assert.deepEqual(p,q);assert.deepEqual(n,m)
  }
  const layer=new Float32Array(8).fill(2)
  fillPairs(layer,1,3,4,.85)
  assert.deepEqual(layer,new Float32Array([2,2,4,.85,4,.85,2,2]))
})
