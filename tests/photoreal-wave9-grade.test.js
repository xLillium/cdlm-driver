import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import {float} from 'three/tsl'
import {clamp,smooth} from '../src/math.js'
import {stoneCooling} from '../src/camera-craft.js'
import {mineralLight} from '../src/road-craft.js'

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

// Read the actual scalar TSL graph shared by the aggregate and binder.
const ops={'+':(a,b)=>a+b,'*':(a,b)=>a*b,oneMinus:x=>1-x,clamp,smoothstep:smooth}
function scalar(node){
  if(node.value!==undefined)return node.value
  return ops[node.op??node.method](...[node.aNode,node.bNode,node.cNode].filter(Boolean).map(scalar))
}
const lift=(wet,dusk=0,night=0)=>scalar(mineralLight({wetness:float(wet),dusk:float(dusk),night:float(night)}))

test('road dust fades continuously through wet-film onset and drying',()=>{
  assert.equal(lift(0),1)
  assert.ok(lift(.0005)>.999)
  assert.equal(lift(.15),.5)
  assert.equal(lift(.3),0)
  assert.equal(lift(1),0)
  let prev=lift(0)
  for(let i=1;i<=600;i++){
    const now=lift(i/2000)
    assert.ok(now<=prev&&prev-now<.003)
    prev=now
  }
})

test('mineral and tar dust stay unlit throughout the dusk to night handover',()=>{
  for(let i=0;i<=10;i++)assert.equal(lift(0,1-i/10,i/10),0)
  assert.equal(lift(0,.5),.5)
})
