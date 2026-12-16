import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import {Vector3,Vector4} from 'three'
import {canopyActive,foliage,lanternGobo,leafCookie,sunPlane} from '../src/light-gobos.js'

// These scalar WGSL bodies use the same arithmetic syntax as JS. Supply
// their intrinsics so the tests exercise the shader coefficients directly.
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function smoothstep(a,b,x){
  const t=clamp((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}
const mix=(x,y,t)=>x*(1-t)+y*t
function scalar(shader,args,functions){
  const {code}=shader().functionNode
  const body=code.slice(code.indexOf('{')+1,code.lastIndexOf('}'))
  const fn=compileFunction(body,[...Object.keys(functions),...args])
  return fn.bind(null,...Object.values(functions))
}
const gobo=scalar(lanternGobo,['delta','d2'],{
  abs:Math.abs,min:Math.min,max:Math.max,inverseSqrt:x=>1/Math.sqrt(x),clamp,mix,smoothstep
})

test('four ribs, bevels and lower collar redistribute the bulb flux within bounds',()=>{
  let total=0,count=0
  for(let j=0;j<100;j++){
    const y=(j+.5)/100,r=Math.sqrt(1-y*y)
    for(let i=0;i<360;i++){
      const a=i*Math.PI/180
      const gain=gobo({x:r*Math.cos(a),y,z:r*Math.sin(a)},1)
      assert.ok(gain>=.66&&gain<=1.10)
      total+=gain
      count++
    }
  }
  assert.ok(Math.abs(total/count-1)<.005)
  for(const x of [-1,1]){
    assert.ok(gobo({x,y:0,z:0},1)<.8)
    assert.ok(gobo({x:0,y:0,z:x},1)<.8)
    assert.ok(gobo({x,y:0,z:1},2)>1)
  }
  const x=Math.sqrt(1-.835**2)
  assert.ok(gobo({x,y:.835,z:0},1)<gobo({x,y:-.835,z:0},1))
  assert.ok(Number.isFinite(gobo({x:0,y:0,z:0},0)))
})

test('the optical pattern fades continuously to neutral at six metres',()=>{
  const rib=r=>gobo({x:r,y:0,z:0},r*r)
  assert.ok(rib(3)<rib(5)&&rib(5)<rib(5.99))
  assert.ok(1-rib(5.99)<.0001)
  for(const r of [6,7,24]){
    assert.equal(rib(r),1)
    assert.equal(gobo({x:r,y:0,z:r},2*r*r),1)
  }
})

test('canopy lighting switches off at night, in rain, in cloud or below the horizon',()=>{
  for(const args of [[1,0,0,.8],[1,1,1,.6],[0,0,.75,.8],[0,.85,0,.8],[0,0,0,.03],[0,0,0,-1]])
    assert.equal(canopyActive(...args),0)
  assert.equal(canopyActive(0,.35,.2,.16),1)
  assert.ok(Math.abs(canopyActive(.5,.6,.475,.095)-1/16)<1e-8)
})

test('a dark probe alone cannot turn masonry into foliage',()=>{
  const signature=scalar(foliage,['leaf','openness'],{max:Math.max,smoothstep})
  for(const args of [[0,0],[.22,.31],[.08,.87],[.65,.88],[1,1]])
    assert.equal(signature(...args),0)
  assert.equal(signature(.5,.73),1)
  assert.ok(signature(.26,.8)>0&&signature(.26,.8)<1)
})

test('both cookie octaves stay aligned along a sun ray and reset with the wind',()=>{
  // Scalar equivalent of the shader's four unsigned lattice corners.
  const hash=(x,y)=>{
    const h=(Math.imul(x,1597334677)+Math.imul(y,3812015801))>>>0
    return (Math.imul(h^(h>>>16),2246822519)>>>0)/4294967296
  }
  const noise=([x,y])=>{
    const i=Math.floor(x),j=Math.floor(y),u=smoothstep(0,1,x-i),v=smoothstep(0,1,y-j)
    return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)
  }
  const sample=scalar(leafCookie,['u','v'],{
    vec2f:(x,y)=>[x,y],leafNoise:noise
  })
  let clear=0
  for(let i=0;i<10000;i++){
    const value=sample((i%100-50)*.12,Math.floor(i/100)*.12)
    assert.ok(value>=0&&value<=1)
    if(value>.59)clear++
  }
  assert.ok(clear>1500&&clear<4000)
  const u=new Vector4(),v=new Vector4(),p=new Vector4(23,42,13,1)
  for(const s of [new Vector3(0,1,0),new Vector3(.62,.65,.45).normalize()]){
    const project=q=>sample(q.dot(u),q.dot(v))
    sunPlane(s,0,.63,u,v)
    assert.ok(Math.abs(u.length()-1)<1e-12&&Math.abs(v.length()-1)<1e-12)
    assert.ok(Math.abs(u.dot(v))<1e-12)
    const frozen=project(p)
    const ray=new Vector4(s.x,s.y,s.z,0)
    assert.ok(Math.abs(project(p.clone().addScaledVector(ray,9.5))-frozen)<1e-12)
    sunPlane(s,1,.63,u,v)
    assert.notEqual(project(p),frozen)
    sunPlane(s,0,.98,u,v)
    assert.equal(project(p),frozen)
  }
})
