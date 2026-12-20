import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {ContactShadow} from '../src/sun-splits.js'

function sample(){
  const s={budget:{live:true},sun:{shadow:{map:{depthTexture:{}},autoUpdate:true}},hour:1,
    sunVector:new Vector3(0,1,0),focus:new Vector3(),time:0,frame:1,
    fastDrive:true,optics:{sceneScale:.75},splits:{far:{shadow:{autoUpdate:false}}}}
  const shadow=new ContactShadow()
  assert.equal(shadow.reuse(s),false)
  const step=(ms=8,dist=.1)=>{
    s.time+=ms/1000
    s.frame++
    s.focus.x+=dist
    return shadow.reuse(s)
  }
  return {s,step}
}

test('the 120 Hz contact cascade reuses at most one short, low-motion tick',()=>{
  const {s,step}=sample()
  assert.ok(step())
  assert.ok(!step())
  assert.ok(!step(13))
  assert.ok(!step(8,.19))
  s.hour=0
  assert.ok(!step())
  assert.ok(step(7,.02))
  assert.ok(!step(7,.02))
})

test('camera cuts, time scrubs, full resolution, sunlight and depth changes refresh the near map',()=>{
  for(const change of [
    s=>s.budget.live=false,s=>s.fastDrive=false,s=>s.optics.sceneScale=1,
    s=>s.splits.far.shadow.autoUpdate=true,s=>s.sun.shadow.needsUpdate=true,
    s=>s.sunVector.x+=.001,s=>s.sun.shadow.map.depthTexture={},s=>s.time-=1
  ]){
    const {s,step}=sample()
    change(s)
    assert.equal(step(),false)
  }
})
