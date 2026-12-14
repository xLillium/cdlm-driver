import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector4} from 'three'
import {SceneViewport} from '../src/scene-viewport.js'

function rect(){
  const target={setViewport(...v){this.viewport=v},setScissor(...v){this.scissor=v}}
  return new SceneViewport(target)
}
test('scene and scissor use the same integer dimensions at odd output sizes',()=>{
  const canvas={width:1887,height:1079}
  const camera=new PerspectiveCamera()
  const v=rect(),image=v.image
  for(const s of [1,.875,.75,.875,1]){
    v.set(canvas,camera,s)
    const w=Math.floor(s*canvas.width),h=Math.floor(s*canvas.height)
    assert.deepEqual(image.viewport,[0,0,w,h])
    assert.deepEqual(image.scissor,s===1?[null]:image.viewport)
    const {x,y,z}=v.bounds.value
    assert.equal(x,w/canvas.width)
    assert.equal(y,h/canvas.height)
    assert.equal(z,s===1?1:(w-.5)/canvas.width)
    assert.equal(v.bounds.value.w,s===1?1:(h-.5)/canvas.height)
  }
})
test('depth reconstruction retains the same sight lines during scale and FOV changes',()=>{
  const view=rect(),canvas={width:2571,height:1453}
  const camera=new PerspectiveCamera(65,canvas.width/canvas.height,.12,3800)
  for(const scale of [1,.625,.625,.75,1]){
    camera.fov+=3
    camera.updateProjectionMatrix()
    view.set(canvas,camera,scale)
    const {x:sx,y:sy}=view.bounds.value
    for(const [x,y,z] of [[.11,.07,.37],[.5,.5,.75],[.89,.72,.01],[.28,.94,.993]]){
      const scene=new Vector4(2*x*sx-1,1-2*y*sy,z,1).applyMatrix4(view.inverse)
      const full=new Vector4(2*x-1,1-2*y,z,1).applyMatrix4(camera.projectionMatrixInverse)
      assert.ok(scene.sub(full).length()<1e-10)
    }
  }
})
test('resizing from a small view to a matching native viewport removes the scissor',()=>{
  const v=rect(),camera=new PerspectiveCamera()
  v.set({width:1920,height:1080},camera,.75)
  v.set({width:1440,height:810},camera,1)
  assert.deepEqual(v.image.scissor,[null])
  assert.deepEqual(v.bounds.value.toArray(),[1,1,1,1])
  assert.equal(v.scale,1)
})
