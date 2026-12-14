import test from 'node:test'
import assert from 'node:assert/strict'
import {gateHeight,lensAngle,lensLength,infinityRadius,balance,focusAt,focusMark} from '../src/photography.js'

test('36 mm long gate and focal length round trip in both orientations',()=>{
  for(const a of [9/19,1,16/9,23/9]){
    assert.equal(gateHeight(a)*Math.max(1,a),36)
    for(const mm of [12,35,85,180]){
      const fov=lensAngle(mm,a)
      assert.ok(Math.abs(lensLength(fov,a)-mm)<1e-8)
    }
  }
})

test('Thin lens scales in stops, resolution and object distance',()=>{
  const radius=(mm,stop,d,h=1080)=>infinityRadius(h,16/9,mm,stop,d)
  const r=radius(50,2,5)
  assert.ok(Math.abs(r-6.734)<.001)
  assert.equal(radius(50,4,5),r*.5)
  assert.equal(radius(50,2,5,2160),r*2)
  assert.equal(radius(50,0,1.8),0)
  assert.ok(radius(50,2,2)>r)
  assert.ok(radius(85,2,5)>2*r)
  for(const mark of [1,2.4,23.72,50,100,119,120]){
    assert.ok(Math.abs(focusMark(focusAt(mark))-mark)<1e-6)
  }
})

test('White-balance preserves grey luminance and a stop doubles radiance',()=>{
  assert.deepEqual(balance(5500,0),[1,1,1])
  for(const t of [3200,5500,8500]){
    for(const ev of [-2,-1,.3,1,2]){
      const [r,g,b]=balance(t,ev)
      assert.ok(Math.abs(r*.2126+g*.7152+b*.0722-2**ev)<1e-6)
    }
  }
})
