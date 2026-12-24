import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import {smooth} from '../src/math.js'
import {stoneCooling} from '../src/camera-craft.js'

// Evaluate the actual camera WGSL, including its saturation roll-off.
const {code}=stoneCooling().functionNode
const cooling=compileFunction(code.slice(code.indexOf('{')+1,code.lastIndexOf('}')),
  ['smoothstep','yellow']).bind(null,smooth)

test('open shade spares neutral grey and pale limestone but cools orange bounce',()=>{
  assert.equal(cooling(0),0)
  assert.equal(cooling(.18),0)
  assert.ok(cooling(.25)<.1)
  assert.ok(cooling(.45)>.85)
  assert.equal(cooling(.55),1)
  assert.equal(cooling(.9),0)
  for(let i=1;i<=50;i++)assert.ok(cooling(i/100)>=cooling((i-1)/100))
})
