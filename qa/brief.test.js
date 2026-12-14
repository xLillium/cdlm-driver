import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { brief, format, live } from './brief.mjs'

const released = tag => JSON.parse(readFileSync(new URL('../docs/releases/'+tag+'/checks.json',import.meta.url)))
const base = released('v0.9.0')
const current = base.driving.at(-1)

test('release timings exclude controls and different paths on the same build', () => {
  for (const [data, frames, late, excluded] of [[released('v0.8.0'),6203,2,17],[base,6058,3,10]]) {
    const report = brief(data)
    assert.equal(report.groups.length,1)
    assert.equal(report.excluded,excluded)
    assert.equal(report.groups[0].frames,frames)
    assert.equal(report.groups[0].late,late)
    assert.ok(format(report).includes(late+'/'+frames+' over'))
  }
})

test('fallback, resolution and missing scale records retain their own meaning', () => {
  const withVariants = brief({...base,driving:[
    current, {...current,renderer:'WebGL2'}, {...current,resolution:[3840,2160]},
    {...current,scaleCounts:undefined,completed:false,collisions:1,warnings:2,errors:3},
  ]})
  assert.equal(withVariants.groups.length,3)
  assert.equal(withVariants.groups[0].scaled,null)
  assert.equal(withVariants.groups[1].scaled,0)
  assert.match(format(withVariants),/scaled \? incomplete 1 collisions 1 errors 3 warnings 2/)
})

test('do not publish an empty cohort or contradictory counts', () => {
  for (const patch of [{build:'control'},{variant:'trial'},{scaleCounts:{1:1}},{late:0},{worst:1},{errors:null}]) {
    assert.throws(() => brief({...base,driving:[{...current,...patch}]}))
  }
})

test('live summary recomputes intervals and reports downscaling even for a single frame', () => {
  const d = {fields:['ms','sceneScale'],records:[[13.8,1],[20.8,.875]],start:{collisions:0},
    end:{backend:'WebGPU',quality:'high',collisions:0},config:{from:0,to:10},resources:[],
    output:[1920,1080],errors:[],warnings:[],budget:1000/60,finished:true,stats:{late:1,worst:20.8,frames:2}}
  assert.equal(live(d).instrumented,false)
  assert.equal(live(d).groups[0].scaled,1)
  assert.match(format(live({...d,sampling:true})),/instrumented/)
  assert.throws(() => live({...d,records:[[13.8,1],[13.8,1]]}))
})
