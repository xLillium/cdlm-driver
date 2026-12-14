import test from 'node:test'
import assert from 'node:assert/strict'
import {paneCalibration} from '../../src/solar-glass.js'
import {reflectionOptions} from '../../src/vehicle-reflections.js'

test('the RIVE glass passes the same amount of light at normal incidence',()=>{
  const {f,absorption:a}=paneCalibration(.405)
  assert.ok(f>.04&&f<.044)
  assert.ok(a>.59&&a<.7)
  const t=(1-f)**2*a/(1-(f*a)**2)
  assert.ok(Math.abs(t-.595)<1e-10)
  const reflection=f*(1+t*a)
  assert.ok(t+reflection<=1&&reflection>f)
  assert.equal(paneCalibration(1).absorption,0)
})

test('the reflection comparison cannot change WebGL2 or carry over between URLs',()=>{
  const params='?reflect=cache,detail,shade,flux,glass,wide,dash,rear'
  assert.ok(!Object.values(reflectionOptions('WebGL2',params)).some(Boolean))
  assert.ok(reflectionOptions('WebGPU',params).detail)
  assert.ok(!Object.values(reflectionOptions('WebGPU','?reflect=ref')).some(Boolean))
  const v=reflectionOptions('WebGPU','?reflect=shade')
  assert.ok(v.shade&&!v.detail&&!v.glass&&!v.rear)
})

test('normal WebGPU play selects the measured paint path without changing the fallback',()=>{
  const flags=reflectionOptions('WebGPU','?place=gambetta')
  assert.deepEqual(Object.keys(flags).filter(k=>flags[k]).sort(),
    ['cache','detail','flux','glass','mid','shade','soft'])
  assert.deepEqual(flags,reflectionOptions('WebGPU','?reflect=shade,detail,flux,glass,cache,mid,soft'))
  assert.ok(!Object.values(reflectionOptions('WebGL2','')).some(Boolean))
})
