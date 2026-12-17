import test from 'node:test'
import assert from 'node:assert/strict'
import {transportOptions,wetViews} from '../src/transport.js'
import {WetInspector} from '../src/debug.js'
import {rtt,vec4} from 'three/tsl'

test('only explicit WebGPU QA requests may add wet reflection instrumentation',()=>{
  const read=(query,backend='WebGPU')=>transportOptions(backend,{},query)
  const normal=read('')
  assert.equal(normal.wetView,null)
  for(const name of wetViews){
    const query='?wetView='+name
    assert.deepEqual(read(query),normal)
    assert.deepEqual(read(query+'&qa'),{...normal,wetView:name})
    assert.equal(read(query+'&qa','WebGL2').wetView,null)
    assert.equal(read(query+'&qa&transport=show').wetView,null)
  }
  for(const value of ['','on','off','1','anything'])assert.deepEqual(read('?qa&wetView='+value),normal)
})

test('inspection covers the right side, the whole road or none of it',()=>{
  for(const [query,value] of [['',.5],['?wetSplit=',.5],['?wetSplit=bad',.5],
    ['?wetSplit=0',0],['?wetSplit=23',.23],['?wetSplit=120',1],['?wetSplit=-10',0]]){
    assert.equal(new WetInspector('source',query).split.value,value)
  }
})

test('inspection shares the camera size while leaving the first colour target alone',()=>{
  const probe=new WetInspector('confidence')
  const scene=vec4(0)
  const hdr=rtt(probe.output(scene),1920,1080,{depthBuffer:false,count:2})
  probe.display(scene,hdr.renderTarget)
  assert.notEqual(probe.map,hdr.value)
  assert.equal(probe.map,hdr.renderTarget.textures[1])
  assert.equal(wetViews[probe.mode.value],'confidence')
  assert.equal(probe.split.value,.5)
  assert.equal(probe.map.image.width,1920)
  assert.equal(probe.map.image.height,1080)
  hdr.renderTarget.setSize(1280,720)
  assert.equal(probe.map.image.width,1280)
  assert.equal(probe.map.image.height,720)
  hdr.dispose()
})
