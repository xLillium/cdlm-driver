import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {uniformArray} from 'three/tsl'
import {crownTiles,treeForm} from '../src/thicket.js'
import {brushQuad} from '../src/impostor-craft.js'
import {STREET_LAYER,CAPTURE_LAYER} from '../src/survey.js'
import {IndexRuns} from '../src/ranges.js'
import {TreeSurvey} from '../src/tree-survey.js'
import {Grid,clamp} from '../src/math.js'
import {Acoustics} from '../src/sound/acoustics.js'

test('packed crowns keep the original precision, collision order and padded grid boundaries',()=>{
  const rows=[[-17.13,18.79,37.92,12,.54,4],[-20,20,39,14,9,0],[.31,-.02,41.02,13,3,1]]
  const trees=new TreeSurvey(rows),grid=new Grid(20)
  for(const [x,z,y,h,r] of rows)grid.rect(x,z,x,z,{x,z,y,h,r:clamp(r*.059,.10,.46)},3.7)
  assert.deepEqual([...trees],rows)
  const near=[],reflection=[]
  assert.equal(trees.at(1,near),near)
  trees.at(2,reflection)
  assert.deepEqual(near,rows[1])
  assert.deepEqual(reflection,rows[2])
  for(let x=-46;x<46;x+=4)for(let z=-44;z<44;z+=4){
    assert.deepEqual(trees.trunks.at(x,z),grid.at(x,z))
  }
})

test('canopy ambience reads sorted woodland lot distances and IDs and follows the listener',()=>{
  const rows=[[45,0,38,7,5,0],[1,0,40,9,4,1]]
  const lots=[{id:1,d:1},{id:0,d:2025}]
  for(const trees of [rows,new TreeSurvey(rows)]){
    const sound=new Acoustics({map:{trees,waters:[]}})
    assert.equal(sound.canopyCover(lots,{x:0,z:0}),.47*(16/25))
    assert.equal(sound.canopyCover(lots,{x:4,z:0}),.47*(16/33))
    assert.equal(sound.canopyCover([],{x:1,z:0}),0)
  }
})

function nursery(){
  const species=Array.from({length:8},(_,i)=>({
    r:3+i*.2,h:9+i*.5,bounds:new T.Vector4(4,4,5,6)
  }))
  const bounds=uniformArray(species.map(s=>s.bounds))
  const atlas={bounds,species,color:new T.StorageTexture(),shape:new T.StorageTexture()}
  const stage={backend:'WebGPU',survey:new T.Group()}
  const trees=[[750,124,39,12,4,0],[11,47,45,19,3,5],[-400,310,64,15,4,2]]
  const update=crownTiles(stage,trees,null,species.map(()=>[1,1,1]),atlas)
  return {atlas,trees,update,meshes:stage.survey.children}
}

test('street and planar captures retain each measured nursery transform, including ash aliases',()=>{
  const {atlas,trees,meshes:[street,capture]}=nursery()
  assert.ok(street.layers.isEnabled(STREET_LAYER))
  assert.ok(capture.layers.isEnabled(CAPTURE_LAYER))
  assert.equal(street.material,capture.material)
  const {position,treeAxis,treeSize}=street.geometry.attributes
  assert.equal(capture.geometry.attributes.treeAxis,treeAxis)
  for(const [id,row] of trees.entries()){
    const [x,z,y,h,r,kind]=row,slot=kind===5?3:kind
    const species=atlas.species[slot],form=treeForm(row,id,species)
    assert.equal(form.yaw,id*2.399963)
    for(let i=4*id;i<4*id+4;i++){
      assert.equal(position.getX(i),x)
      assert.equal(position.getY(i),Math.fround(y-.02))
      assert.equal(position.getZ(i),z)
      assert.equal(treeSize.getW(i),slot)
      assert.equal(treeSize.getX(i),Math.fround(r/species.r))
      assert.equal(treeSize.getY(i),Math.fround(h/species.h))
      assert.equal(treeSize.getZ(i),Math.fround(form.depth))
      assert.equal(treeAxis.getZ(i),Math.fround(Math.cos(form.yaw)))
      assert.equal(treeAxis.getW(i),Math.fround(Math.sin(form.yaw)))
    }
  }
})

test('front-to-back tile reordering preserves immutable index runs for both cameras',()=>{
  const {update,meshes:[street,capture]}=nursery()
  street.runs=new IndexRuns(street)
  capture.runs=new IndexRuns(capture,street)
  const indices=street.geometry.index.array.slice()
  for(const x of [-400,750]){
    update(new T.Vector3(x,43,215),127,1650)
    assert.equal(street.tiles[0].c.x,x)
    for(const mesh of [street,capture]){
      assert.ok(mesh.intersectsFrustum({intersectsBox:box=>box.min.x<x&&box.max.x>x}))
      assert.equal(mesh.geometry.drawRange.start,street.tiles[0].firstIndex)
      assert.equal(mesh.geometry.drawRange.count,6)
      assert.deepEqual(mesh.geometry.index.array,indices)
    }
  }
})

test('brush projections use the final three species and preserve buried root bounds',()=>{
  const {atlas}=nursery()
  for(let i=0;i<3;i++){
    atlas.species[i+5].bounds.set(.45,1.25,.7,1.42)
    const quad=brushQuad(atlas,i)
    assert.equal(quad.index.count,6)
    for(let k=0;k<4;k++)assert.equal(quad.attributes.position.getZ(k),i+5)
    assert.ok(quad.boundingBox.containsPoint(new T.Vector3(-1.25,-.24,1.25)))
    assert.ok(quad.boundingBox.containsPoint(new T.Vector3(1.25,1.15,-1.25)))
  }
})
