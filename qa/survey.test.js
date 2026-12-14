import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {assembleSurvey,CAPTURE_LAYER,STREET_LAYER} from '../src/survey.js'
import {SUN_LAYER} from '../src/shadows.js'

test('survey reuses packed vertices and updates only the changed indices in each view',()=>{
  const material=new T.MeshStandardMaterial({vertexColors:true})
  const make=x=>{
    const pos=new Float32Array([x,0,0,x,0,1,x+1,0,0])
    return {box:new T.Box3().setFromArray(pos),c:new T.Vector3(x+.5,0,.5),
      obj:{visible:true,material,castShadow:true,name:'test'},
      part:{pos,g:{v:3},uv:new Float32Array(6),index:new Uint16Array([0,2,1]),
        normal:new Int8Array([0,127,0,0,0,127,0,0,0,127,0,0]),
        color:new Uint8Array(12).fill(255)}}
  }
  const tiles=[make(-24),make(0),make(27)]
  const [street,auxiliary,shadow]=assembleSurvey(new T.Group(),tiles)
  const {geometry:g}=street
  const indices=m=>Array.from(m.geometry.index.array.subarray(0,m.geometry.drawRange.count))
  const all={intersectsBox:()=>true}
  const east={intersectsBox:b=>b.max.x>0}
  for(const [mesh,layer] of [[street,STREET_LAYER],[auxiliary,CAPTURE_LAYER],[shadow,SUN_LAYER]]){
    assert.equal(mesh.layers.mask,1<<layer)
    assert.equal(mesh.geometry.attributes.position,g.attributes.position)
  }
  assert.equal(g.attributes.normal.normalized,true)
  assert.equal(g.attributes.color.normalized,true)
  assert.ok(street.intersectsFrustum(all))
  assert.deepEqual(indices(street),[0,2,1,3,5,4,6,8,7])
  const first=g.index.version
  street.intersectsFrustum(all)
  assert.equal(g.index.version,first)
  tiles[1].obj.visible=false
  street.intersectsFrustum(all)
  assert.deepEqual(indices(street),[0,2,1,6,8,7])
  assert.deepEqual(g.index.updateRanges,[{start:3,count:3}])
  tiles[1].obj.visible=true
  tiles[1].obj.castShadow=false
  auxiliary.intersectsFrustum(east)
  shadow.intersectsFrustum(east)
  assert.deepEqual(indices(auxiliary),[3,5,4,6,8,7])
  assert.deepEqual(indices(shadow),[6,8,7])
  assert.deepEqual(indices(street),[0,2,1,6,8,7])
  tiles[2].obj.visible=false
  assert.equal(shadow.intersectsFrustum(east),false)
  assert.deepEqual(indices(shadow),[])
  tiles[2].obj.visible=true
  tiles[1].obj.castShadow=true
  assert.equal(shadow.intersectsFrustum(all),true)
  assert.deepEqual(indices(shadow),[0,2,1,3,5,4,6,8,7])
})
