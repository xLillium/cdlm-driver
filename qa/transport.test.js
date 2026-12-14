import test from 'node:test'
import assert from 'node:assert/strict'
import {ACESFilmicToneMapping,AgXToneMapping,DirectionalLight,Vector3} from 'three'
import {transportOptions} from '../src/transport.js'
import {sunSplits} from '../src/sun-splits.js'
import {SUN_LAYER,alignSun} from '../src/shadows.js'

const options=(query='',renderer={},backend='WebGPU')=>transportOptions(backend,renderer,query)
const active=o=>Object.keys(o).filter(k=>o[k]).sort()

test('driving uses the measured WebGPU combination and preserves ACES',()=>{
  const renderer={toneMapping:ACESFilmicToneMapping}
  const keys=['field','indirect','march','reuse','span']
  assert.deepEqual(active(options('?place=gambetta',renderer)),keys)
  assert.equal(renderer.toneMapping,ACESFilmicToneMapping)
  assert.deepEqual(active(options('?transport=ref')),[])
  assert.deepEqual(active(options('?transport=agx',renderer)),['agx'])
  assert.equal(renderer.toneMapping,AgXToneMapping)
  assert.deepEqual(active(options('?qa&transport='+keys.join(','))),keys)
})

test('fallback and QA-only reference paths cannot leak into regular driving',()=>{
  const renderer={toneMapping:ACESFilmicToneMapping}
  assert.deepEqual(active(options('?qa&transport=surface,gi,agx,dense,span,hiz',renderer,'WebGL2')),[])
  assert.equal(renderer.toneMapping,ACESFilmicToneMapping)
  assert.equal(options('?transport=dense').dense,false)
  assert.equal(options('?qa&transport=dense').dense,true)
  assert.deepEqual(active(options('?transport=gi,contact,off')),['gi','indirect','surface'])
  assert.deepEqual(active(options('?transport=contact')),['contact'])
})

test('both sun cameras stay on their texel grids and honour capture freezes',()=>{
  const sun=new DirectionalLight(),dir=new Vector3(-.2,.7,-.5).normalize()
  const across=new Vector3(dir.z,0,-dir.x).normalize()
  const above=new Vector3().crossVectors(dir,across)
  assert.equal(sunSplits({sun,transport:options('?transport=ref')}),null)
  const {far,update}=sunSplits({sun,transport:options(),quality:'high'})
  assert.equal(far.parent,null)
  for(const light of [sun,far]){
    assert.equal(light.shadow.camera.layers.mask,1<<SUN_LAYER)
    assert.equal(light.shadow.mapSize.x,2048)
  }
  assert.equal(sun.shadow.camera.right,23)
  assert.equal(far.shadow.camera.right,157)
  for(const point of [new Vector3(131.22,57,-370.44),new Vector3(-117.8,46,19.1)]){
    update(dir,point)
    alignSun(sun,dir,point)
    for(const light of [sun,far]){
      const {camera,mapSize}=light.shadow,step=(camera.right-camera.left)/mapSize.x
      for(const axis of [across,above]){
        const cells=light.target.position.dot(axis)/step
        assert.ok(Math.abs(cells-Math.round(cells))<1e-8)
      }
      assert.ok(point.distanceTo(light.target.position)<step)
      assert.ok(light.position.clone().sub(light.target.position).normalize().distanceTo(dir)<1e-9)
    }
  }
  for(const state of [false,true]){
    sun.shadow.autoUpdate=state
    assert.equal(far.shadow.autoUpdate,state)
  }
})

test('reuse keeps distant depth and transform together across high refresh callbacks',()=>{
  const sun=new DirectionalLight(),dir=new Vector3(.3,.6,-.1).normalize()
  const point=new Vector3(5,2,1)
  const stage={sun,time:0,transport:options('?transport=span,reuse'),quality:'high'}
  const {far,update}=sunSplits(stage)
  update(dir,point)
  assert.ok(far.shadow.autoUpdate)
  const original=far.matrixWorld.clone()
  stage.time=1/144
  update(dir,point.clone().addScalar(.35))
  assert.ok(!far.shadow.autoUpdate)
  assert.ok(far.matrixWorld.equals(original))
  assert.ok(sun.shadow.autoUpdate)
  stage.time=3/144
  update(dir,point.clone().addScalar(.35))
  assert.ok(far.shadow.autoUpdate)
  assert.ok(!far.matrixWorld.equals(original))
  update(dir,point.clone().addScalar(100))
  assert.ok(far.shadow.autoUpdate)
  update(dir,point.clone().addScalar(100))
  assert.ok(!far.shadow.autoUpdate)
  update(dir.negate(),point.clone().addScalar(100))
  assert.ok(far.shadow.autoUpdate)
  stage.time=0
  update(dir,point.clone().addScalar(100))
  assert.ok(far.shadow.autoUpdate)
})

test('a mirror can postpone a distant refresh for a frame, never a camera cut',()=>{
  const stage={sun:new DirectionalLight(),time:1,transport:options('?transport=span,stagger')}
  const dir=new Vector3(1,.7,.1).normalize(),focus=new Vector3()
  const {far,update}=sunSplits(stage)
  update(dir,focus,true)
  assert.ok(far.shadow.autoUpdate)
  stage.time+=.020
  update(dir,focus,true)
  assert.ok(!far.shadow.autoUpdate)
  update(dir,focus,false)
  assert.ok(far.shadow.autoUpdate)
  stage.time+=.034
  update(dir,focus,true)
  assert.ok(far.shadow.autoUpdate)
  update(dir,focus.addScalar(30),true)
  assert.ok(far.shadow.autoUpdate)
})
