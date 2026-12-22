import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {float,vec4} from 'three/tsl'
import {demandLights,inQuad,sampleIf,sunlit} from '../src/shader-demand.js'

const sun=new T.DirectionalLight()

test('only lighting models with a known dark side skip the sun shadow',()=>{
  class Own extends T.PhysicalLightingModel{direct(){}}
  class Ranged extends Own{sunlit(lit,nl){return {lit,nl}}}
  assert.equal(sunlit(null,sun),null)
  assert.equal(sunlit(new Own(),sun),null)
  assert.ok(sunlit(new T.PhysicalLightingModel(),sun).isNode)
  assert.ok(sunlit(new T.PhongLightingModel(),sun).isNode)
  const own=sunlit(new Ranged(),sun)
  assert.ok(own.lit.isNode&&own.nl.isNode)
})

test('a clear coat keeps its own normal in the test',()=>{
  const plain=sunlit(new T.PhysicalLightingModel(),sun),coated=sunlit(new T.PhysicalLightingModel(true),sun)
  assert.equal(plain.node?.op??plain.op,'>')
  assert.equal(coated.node?.op??coated.op,'||')
})

test('the guarded sample is unconditional without a condition',()=>{
  assert.ok(sampleIf(null,vec4(1)).isNode)
  const wide=inQuad(float(1).greaterThan(0))
  assert.equal(wide.wide,true)
  assert.ok(sampleIf(wide,vec4(1)).isNode)
})

test('the renderer builds light lists that keep their lights and cache key',()=>{
  const renderer={lighting:new T.Lighting()},spot=new T.SpotLight()
  const stock=renderer.lighting.createNode([sun,spot])
  demandLights(renderer)
  const node=renderer.lighting.createNode([sun,spot])
  assert.ok(node instanceof T.LightsNode)
  assert.deepEqual(node.getLights(),stock.getLights())
  assert.equal(node.getCacheKey(),stock.getCacheKey())
})
