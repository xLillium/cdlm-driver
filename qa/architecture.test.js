import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {prepareLandmark,SUN_LAYER} from '../src/shadows.js'
import {assembleArchitecture} from '../src/architecture.js'
import {CAPTURE_LAYER,STREET_LAYER} from '../src/survey.js'

test('multiple landmarks share stone but keep the same triangles, orientation, glazing and shadows',()=>{
  const scene=new T.Group()
  const original=[],landmarks=[]
  const map=new T.Texture()
  for(let i=0;i<3;i++){
    const root=new T.Group()
    root.position.set(-54*i,42+i,7.01)
    root.rotation.y=.283*i
    landmarks.push({name:'Site '+i,high:root})
    scene.add(root)
    for(const [name,opts] of [
      ['Stone',{map}],['Plaster',{roughness:.7+i*.1}],['Glass',{transparent:true}],
      ['Slats',{alphaTest:.32}],['Night',{emissive:0xffe6c6}]
    ]){
      const shape=new T.BoxGeometry(1,2.7,3)
      shape.clearGroups()
      const a=new Uint16Array(shape.attributes.position.count*4)
      a.fill(39721+i)
      shape.setAttribute('color',new T.BufferAttribute(a,4,true))
      const part=new T.Mesh(shape,new T.MeshStandardMaterial({vertexColors:true,...opts}))
      part.name=name
      part.material.name=root.id+' | '+name
      part.castShadow=part.receiveShadow=true
      part.position.set(1,i*.4,-3)
      part.scale.set(.8,2,1.3)
      part.rotation.x=-.8*i
      root.add(part)
      if(name==='Stone')original.push(part)
    }
    root.updateMatrixWorld(true)
    prepareLandmark(root)
  }
  const [main,capture,...other]=assembleArchitecture(scene,landmarks.reverse())
  assert.equal(other.length,0)
  assert.ok(main.layers.isEnabled(STREET_LAYER))
  assert.ok(capture.layers.isEnabled(CAPTURE_LAYER))
  assert.equal(main.geometry.attributes.position,capture.geometry.attributes.position)
  const all={intersectsBox:()=>true}
  assert.ok(main.intersectsFrustum(all))
  assert.equal(main.geometry.drawRange.count,108)
  const source=new T.Vector3(),dst=new T.Vector3(),nm=new T.Matrix3()
  for(const [i,part] of original.entries()){
    const root=landmarks[2-i].high
    assert.ok(root.children.some(m=>m.castShadow&&m.layers.isEnabled(SUN_LAYER)))
    for(const name of ['Plaster','Glass','Slats','Night'])assert.ok(root.getObjectByName(name))
    assert.equal(part.parent,null)
    const g=part.geometry
    nm.getNormalMatrix(part.matrixWorld)
    for(let k=0;k<g.index.count;k++){
      const before=g.index.getX(k),after=main.geometry.index.getX(i*g.index.count+k)
      source.fromBufferAttribute(g.attributes.position,before).applyMatrix4(part.matrixWorld)
      dst.fromBufferAttribute(main.geometry.attributes.position,after)
      assert.ok(source.distanceTo(dst)<.00001)
      source.fromBufferAttribute(g.attributes.normal,before).applyNormalMatrix(nm)
      dst.fromBufferAttribute(main.geometry.attributes.normal,after)
      assert.ok(source.distanceTo(dst)<.00001)
      for(const field of ['uv','color']){
        source.fromBufferAttribute(g.attributes[field],before)
        dst.fromBufferAttribute(main.geometry.attributes[field],after)
        assert.equal(source.x,dst.x)
        assert.equal(source.y,dst.y)
      }
    }
  }
  landmarks[1].high.visible=false
  assert.ok(capture.intersectsFrustum(all))
  assert.equal(capture.geometry.drawRange.count,72)
  assert.equal(main.geometry.drawRange.count,108)
  main.intersectsFrustum({intersectsBox:b=>b.max.x>0})
  assert.equal(main.geometry.drawRange.count,36)
})
