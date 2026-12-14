import test from 'node:test'
import assert from 'node:assert/strict'
import {Motor} from '../src/sound/motor.js'
import {Road} from '../src/sound/road.js'
import {Strikes} from '../src/sound/strikes.js'
import {Weather} from '../src/sound/weather.js'
import {DriveSynth} from '../src/sound/synth.js'
import {readLevels, levels} from '../src/sound/mix.js'
import {db} from './audio-utils.mjs'

const frame = {type:'drive', throttle:.5, rpm:3600, speed:17, cabin:0, hood:0, park:false,
  reverse:false, rough:0, skid:0, cobbles:0, bridge:0, wet:0, rain:0, night:0, canopy:.2, sweep:0, cover:0}
const render = (voice, n, opts = {}) => {
  const l = new Float32Array(n), r = new Float32Array(n)
  voice.set({...frame, ...opts})
  voice.render(l, r)
  const left = db(l, Math.floor(n / 4))
  const right = db(r, Math.floor(n / 4))
  for (const x of [left, right]) {
    assert.ok(x.peak < -1 && x.delta < .55, JSON.stringify(x))
    assert.ok(Math.abs(x.dc) < .0035, JSON.stringify(x))
  }
  return {l, r, ...left}
}

test('Four exhaust pulses per crank turn stay in tune on different output devices', () => {
  for (const rate of [32000,44100,48000,96000]) {
    const motor = new Motor(rate)
    for (const rpm of [935,3540,7550]) {
      render(motor, rate >> 2, {rpm})
      const pulses = motor.pulses
      const sound = render(motor, rate, {rpm})
      assert.ok(Math.abs(motor.pulses - pulses - rpm / 15) <= 1.65)
      assert.ok(sound.rms > -38 && sound.rms < -18)
    }
  }
})

test('Throttle opens the intake, clutch cuts the engine and climbing out stops it', () => {
  const motor = new Motor(48000)
  const idle = render(motor, 30000, {rpm:935, throttle:0})
  const full = render(motor, 30000, {rpm:6280, throttle:1})
  assert.ok(full.rms - idle.rms > 9)
  motor.shift(1)
  render(motor, 3150, {rpm:4640, throttle:1})
  assert.ok(motor.load < .08)
  motor.shift(-1)
  render(motor, 2500, {rpm:5750, throttle:0})
  assert.ok(motor.load > .58)
  render(motor, 26500, {park:true, throttle:0, rpm:0, speed:0})
  assert.ok(render(motor, 4800, {park:true, throttle:0, rpm:0, speed:0}).rms < -120)
})

test('Road contact follows wheel speed, surface, standing water and sliding', () => {
  const run = opts => render(new Road(48000), 28000, opts)
  const dry = run({})
  assert.ok(run({speed:0}).rms < -140)
  assert.ok(run({wet:1}).rms > dry.rms + 3)
  assert.ok(run({skid:1}).rms > dry.rms + 4)
  for (const surface of ['bridge','rough','cobbles'])
    assert.ok(run({[surface]:1}).rms > dry.rms + 1.1)
})

test('Rain is quieter under a roof and in the cabin', () => {
  const run = opts => render(new Weather(48000), 42000, {rain:1,...opts}).rms
  const open = run({})
  assert.ok(run({cover:1}) < open - 9)
  assert.ok(run({cabin:1}) < open - 1)
  assert.ok(run({rain:0}) < open - 7)
})

test('Impact voices have a bounded pool, per-kind cooldowns, pan and a clean stop', () => {
  const strikes = new Strikes(48000)
  const l = new Float32Array(4096), r = l.slice()
  assert.ok(strikes.hit('gravel', 1, .6))
  for(let i=0;i<80;i++) assert.equal(strikes.hit('gravel', 1), false)
  strikes.add(l,r)
  assert.ok(db(r).rms > db(l).rms + 5)
  for(const key of ['curb','shift','heel','splash','door','wiper','impact'])strikes.hit(key,1)
  assert.equal(strikes.pool.length,6)
  strikes.clear()
  l.fill(0);r.fill(0)
  strikes.add(l,r)
  assert.equal(db(l).peak,-160)
})

test('Synthesis is deterministic across audio render quantum lengths', () => {
  const chunk = size => {
    const synth = new DriveSynth(48000)
    synth.message({...frame, rain:1, skid:.7, wet:.6})
    synth.message({type:'hit', kind:'impact', power:.37})
    const data = Array.from({length:3}, () => [new Float32Array(23040),new Float32Array(23040)])
    for (let i=0; i<data[0][0].length; i+=size)
      synth.render(data.map(pair => pair.map(a => a.subarray(i,i+size))))
    synth.message({type:'stop'})
    assert.equal(synth.active,false)
    return data
  }
  assert.deepEqual(chunk(128),chunk(307))
})

test('Mixer clamps persisted levels and restores defaults for missing controls', () => {
  assert.deepEqual(readLevels(),levels)
  assert.deepEqual(readLevels({master:1e6,motor:-20,tyres:NaN,world:56.2,other:3}),
    {master:100,motor:0,tyres:levels.tyres,world:56})
})
