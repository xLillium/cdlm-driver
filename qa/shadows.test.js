import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {alignSun,prepareLandmark,solarCasters,SUN_LAYER} from '../src/shadows.js'

test('depth batching retains the world-space triangles and keeps cutouts separate',()=>{
  const survey=new T.Group(),root=new T.Group()
  solarCasters(survey)
  root.position.set(-35,46,736)
  root.rotation.y=.492
  const parts=[]
  for(let i=0;i<5;i++){
    const m=new T.MeshStandardMaterial({side:i<2?T.FrontSide:T.DoubleSide,alphaTest:i===4?.36:0})
    const part=new T.Mesh(new T.BoxGeometry(1,2,3),m)
    part.position.set(i*3,1,-2*i)
    part.rotation.x=.4*i
    part.castShadow=true
    root.add(part)
    parts.push(part)
  }
  root.updateMatrixWorld(true)
  prepareLandmark(root)
  survey.add(root)
  const [closed,open]=root.children.slice(5)
  assert.equal(root.children.length,7)
  assert.equal(parts[4].castShadow,true)
  assert.equal(parts[4].layers.isEnabled(SUN_LAYER),true)
  assert.equal(parts[4].layers.isEnabled(0),true)
  const vertex=(m,i)=>new T.Vector3().fromBufferAttribute(m.geometry.attributes.position,
    m.geometry.index.getX(i)).applyMatrix4(m.matrixWorld)
  for(const [j,obj] of [closed,open].entries()){
    assert.equal(obj.layers.isEnabled(0),false)
    assert.equal(obj.layers.isEnabled(SUN_LAYER),true)
    assert.equal(obj.material.side,parts[j*2].material.side)
    let k=0
    for(const part of parts.slice(j*2,j*2+2)){
      assert.equal(part.castShadow,false)
      assert.equal(part.layers.isEnabled(SUN_LAYER),false)
      for(let i=0;i<part.geometry.index.count;i++){
        const point=vertex(obj,k++)
        assert.ok(point.distanceTo(vertex(part,i))<.00001)
        assert.ok(obj.worldBox.distanceToPoint(point)<.00001)
      }
    }
    assert.equal(k,obj.geometry.index.count)
  }
})

test('fixed sun projects the street onto whole shadow texels at arbitrary bearings',()=>{
  const sun=new T.DirectionalLight()
  sun.shadow.mapSize.setScalar(2048)
  const c=sun.shadow.camera
  Object.assign(c,{left:-64,right:64,bottom:-64,top:64,near:3,far:300})
  c.updateProjectionMatrix()
  for(const heading of [new T.Vector3(.74,.67,.40),new T.Vector3(-.89,.217,.34)]){
    heading.normalize()
    let last
    for(let i=0;i<200;i++){
      const target=new T.Vector3(-51+i*.12,39+.45*Math.sin(i*.07),340+i*.08)
      alignSun(sun,heading,target)
      assert.ok(sun.target.position.distanceTo(target)<.045)
      sun.updateMatrixWorld();sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      const pixel=new T.Vector3(-46,46,321).project(c).multiplyScalar(1024)
      if(last){
        for(const v of [pixel.x-last.x,pixel.y-last.y])assert.ok(Math.abs(v-Math.round(v))<1e-8)
      }
      last=pixel
    }
  }
})
