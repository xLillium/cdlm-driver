import test from 'node:test'
import assert from 'node:assert/strict'
import {crownShadow} from '../src/skylight.js'
import {brushHeight} from '../src/thicket.js'

test('low sun projects canopy down-sun in proportion to height with a finite horizon',()=>{
  const sun={x:-.48,z:.64,y:.6}
  const noon=crownShadow(sun,9)
  assert.equal(noon.y,0)
  const low={x:-.6,z:.75,y:.28}
  const a=crownShadow(low,7),b=crownShadow(low,14)
  assert.ok(a.x>0&&a.z<0&&a.y>0)
  assert.ok(Math.abs(a.x*low.y+7*low.x)<1e-6)
  assert.equal(b.x,2*a.x)
  assert.equal(b.z,2*a.z)
  const horizon=crownShadow({x:-1,y:0,z:0},10)
  assert.equal(horizon.x,36)
  assert.equal(horizon.y,0)
})

test('Allée du Lac coppice lifts broad crowns and drops the narrow ends without changing young shoots',()=>{
  const row=[[842.5,-497.5,1.27],[847.5,-500.5,2.01],[843.5,-496.5,2.57],[845.5,-499.5,1.27]]
  const heights=row.map(([x,z,r])=>brushHeight(x,z,4.19,r))
  assert.ok(Math.max(...heights)-Math.min(...heights)>.5)
  for(const [x,z,r] of row){
    assert.equal(brushHeight(x,z,1.7,r),1.7)
    assert.ok(brushHeight(x,z,4,2.7)>brushHeight(x,z,4,1.3))
  }
})
