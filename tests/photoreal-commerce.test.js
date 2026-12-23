import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,Color} from 'three'
import {duck,canvasGlow,shopGrade} from '../src/commerce-craft.js'

const code=readFileSync(new URL('../src/commerce-craft.js',import.meta.url),'utf8').replaceAll('\r\n','\n')
const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n)

test('canvas transmits only from its far side, below the light that reached it',()=>{
  for(const altitude of range(-.3,1,13))for(const towards of range(-1,1,10)){
    for(const facing of range(0,1,5))assert.equal(canvasGlow(facing,towards,altitude),0)
    for(const facing of range(-1,0,10)){
      const glow=canvasGlow(facing,towards,altitude)
      assert.ok(glow>=0&&glow<=duck.diffuse+duck.forward)
      // Including the sun-to-sky ratio, the thickest pigment in the terrace
      // (0.7 linear) never returns more than about one sky's worth of light.
      for(const tint of [duck.day,duck.low])assert.ok(.7*duck.sun*glow*Math.max(...tint)<1.2)
    }
  }
})

test('the glow rises towards the sun, leaves no step at the terminator and sets with it',()=>{
  const sweep=range(-1,0,40).map(facing=>canvasGlow(facing,.9,.3))
  for(let i=1;i<sweep.length;i++)assert.ok(sweep[i]<=sweep[i-1]+1e-9)
  assert.ok(canvasGlow(-.001,1,.3)<.003)
  assert.ok(canvasGlow(-.5,1,.3)>canvasGlow(-.5,.2,.3))
  assert.equal(canvasGlow(-1,1,-.1),0)
})

test('seams and the doubled valance stay darker than a single thickness of cloth',()=>{
  const open=canvasGlow(-.6,.7,.4)
  const seam=canvasGlow(-.6,.7,.4,1),hem=canvasGlow(-.6,.7,.4,0,1)
  assert.ok(seam<open&&hem<open)
  assert.ok(canvasGlow(-.6,.7,.4,1,1)>0)
  // Low sun is warmer than noon through the same weave.
  assert.ok(duck.low[2]/duck.low[0]<duck.day[2]/duck.day[0])
})

test('terrace chairs join the grade that grounds the joinery, without moving other tags',()=>{
  const position=new BufferAttribute(new Float32Array([0,10,0, 0,10.5,0, 0,10,0]),3)
  const color=new BufferAttribute(new Float32Array(12).fill(1),4)
  const tags=new Uint8Array(12)
  tags[0]=9;tags[4]=9;tags[8]=10
  shopGrade({groundAt:()=>10},{position,color},tags)
  assert.ok(Math.abs(color.getW(0)*6-.5)<1e-5)
  assert.ok(Math.abs(color.getW(1)*6-1)<1e-5)
  assert.equal(color.getW(2),1)
  assert.ok(new Color().fromBufferAttribute(color,0).equals(new Color(1,1,1)))
})

// WGSL pow() is undefined for a negative base, and drivers may return NaN.
const strictPow=(x,y)=>x<0?NaN:x**y
function shipped(name,scope){
  const body=code.match(new RegExp(`let ${name}=([^;]+);`))?.[1]
  assert.ok(body,name)
  const env={exp:Math.exp,pow:strictPow,...scope}
  return Function(...Object.keys(env),`return ${body}`)(...Object.values(env))
}

test('mouldings and canopy seams stay finite on both sides of their centre lines',()=>{
  for(const run of [0,.01,.033,.034,.035,.2])for(const reach of [.0065,.04]){
    const crest=shipped('crest',{run,reach}),hollow=shipped('hollow',{crest})
    for(const v of [shipped('bead',{crest}),shipped('quirk',{hollow})])assert.ok(v>=0&&v<=1)
  }
  for(const span of [0,.4,.95,.956,1]){
    const offset=shipped('offset',{span,scallop:.956,soft:.02})
    const line=shipped('line',{offset,soft:.02})
    assert.ok(line>=0&&line<=.007/.02)
  }
  // The profile is even about its centre, as the squared distance requires.
  assert.equal(shipped('bead',{crest:-.8}),shipped('bead',{crest:.8}))
})

test('every WGSL pow() has a base clamped to its domain',()=>{
  const wgsl=[...code.matchAll(/wgslFn\(`([\s\S]*?)`\)/g)].map(m=>m[1]).join('\n').replace(/\/\/.*/g,'')
  const bases=[...wgsl.matchAll(/\bpow\((.{0,12})/g)].map(m=>m[1])
  assert.ok(bases.length)
  for(const base of bases)assert.match(base,/^(?:max\(0\.,|abs\()/)
})

test('the commercial finish adds no texture binding',()=>{
  // Glass wipe, letter mask, label atlas and table contacts, as before.
  assert.equal([...code.matchAll(/\btexture\(/g)].length,4)
  assert.doesNotMatch(code,/viewportSharedTexture|new T\.(?:RenderTarget|StorageTexture)/)
})
