import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import {clamp,mix,smooth} from '../src/math.js'
import {contactBias,contactOverlap} from '../src/sun-contact.js'
import {cavity,microHorizon} from '../src/gtao-craft.js'

function scalar(shader){
  const {code}=shader().functionNode
  const names=code.match(/\(([^)]*)\)/)[1].split(',').map(p=>p.split(':')[0])
  const ops={clamp,mix,smoothstep:smooth,abs:Math.abs,max:Math.max,min:Math.min,inverseSqrt:x=>1/Math.sqrt(x)}
  const body=code.slice(code.indexOf('{')+1,code.lastIndexOf('}'))
  return compileFunction(body,[...Object.keys(ops),...names]).bind(null,...Object.values(ops))
}
const steps=[.017,.031,.049,.072,.102,.141,.19,.255,.34,.45]

test('solar contact ignores its own receiver at any slope and range',()=>{
  const bias=scalar(contactBias),overlap=scalar(contactOverlap)
  for(const z of [.6,2,8,16,31])for(const slope of [0,.01,.08,.4])for(const d of steps){
    const b=bias(z,slope)
    assert.ok(b>=.22*slope)
    assert.equal(overlap(d,0,b),0)
    assert.equal(overlap(d,-.2,b),0)
    // A tap a fifth of a texel deeper than the receiver is still the receiver.
    assert.equal(overlap(d,.2*slope,b),0)
  }
})

test('a kerb lip darkens its base, releases with distance and rejects a remote facade',()=>{
  const bias=scalar(contactBias),overlap=scalar(contactOverlap),b=bias(5,.02)
  assert.ok(overlap(.017,.03,b)>.95)
  let last=1
  for(const d of steps){
    const w=overlap(d,.03,b)
    assert.ok(w<=last)
    if(d<.05)assert.ok(w>.95)
    last=w
    assert.equal(overlap(d,.5,b),0)
  }
  assert.ok(last<1e-9)
})

test('both contact scales deepen a kerb corner without reaching black',()=>{
  const blocked=scalar(cavity),micro=scalar(microHorizon)
  assert.ok(blocked(0,.3)>.45&&blocked(0,.3)<.6)
  for(let v=0;v<=1;v+=.05)assert.ok(blocked(v,v)<=.82)
  assert.ok(micro(.02,.0008,.01,6,.3)>.5)
  assert.equal(micro(.0007,.0004,.01,8,.3),0)
})
