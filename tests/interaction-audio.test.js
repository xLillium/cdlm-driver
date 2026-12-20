import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {Grid} from '../src/math.js'
import {Acoustics} from '../src/sound/acoustics.js'
import {CabinCues, cabinSeal} from '../src/sound/cabin.js'
import {DriveSynth} from '../src/sound/synth.js'
import {db} from '../qa/audio-utils.mjs'

const drive = {
  type:'drive', car:'rive', ignition:true, rpm:942, throttle:0, speed:0,
  cabin:1, hood:0, park:false, skid:0, rough:0, cobbles:0, bridge:0, wet:0,
  rain:0, night:0, canopy:0, sweep:0, cover:0
}
const output = n => Array.from({length:3}, () => [new Float32Array(n), new Float32Array(n)])

test('Boarding contacts follow the hinge and feet, even when the driver opens the door first', () => {
  const car = {cockpit:true, ignition:true}
  const game = {walk:{active:false}, car, boarding:{active:false}}
  const cues = new CabinCues(), hits = [], frame = {}
  const sound = {hit:(kind, power, pan) => hits.push({kind, pan})}
  const sample = () => cues.update(game, frame, 1/35, sound)
  sample()
  for (const door of [.002,.023,.34,.23,.47,1]) {
    car.doorOpen = door
    sample()
  }
  game.walk.active = game.boarding.active = true
  for (const phase of [0,.38,.48,.5,.5,.66,.7,.7,.81,.97]) {
    game.boarding.phase = phase
    if (phase > .94) car.doorOpen = 0
    sample()
  }
  assert.deepEqual(hits.map(h => h.kind), ['latch','key','heel','heel','door'])
  assert.ok(hits[0].pan < 0 && hits[4].pan < 0)
  hits.length = 0
  game.boarding.phase = .43
  sample()
  game.walk.active = game.boarding.active = false
  sample()
  assert.equal(frame.start, true)
  sample()
  assert.equal(frame.start, false)
  assert.deepEqual(hits.map(h => h.kind), ['seat','key'])

  // Neither picking up an open door on resume nor a silent recovery should
  // play contact sounds from the previous state.
  car.passengerDoorOpen = 1
  cues.reset()
  sample()
  hits.length = 0
  car.passengerDoorOpen = 0
  sample()
  sample()
  assert.deepEqual(hits.map(h => h.kind), ['door'])
  assert.ok(hits[0].pan > 0)
  car.ignition = false
  sample()
  car.ignition = true
  cues.reset()
  sample()
  assert.equal(frame.start, false)
})

test('Cabin leakage varies continuously, motor switch and seal contacts occur once per sweep', () => {
  const car = {cockpit:true, windowOpen:0}, game = {car, walk:{active:false}}
  const cues = new CabinCues(), frame = {}, hits = []
  const sound = {hit:kind => hits.push(kind)}
  const sample = () => cues.update(game, frame, 1/32, sound)
  sample()
  let seal = frame.cabin
  assert.equal(seal, 1)
  for (let i=1;i<=32;i++) {
    car.windowOpen = i/32
    sample()
    assert.ok(frame.cabin < seal && frame.cabin > 0)
    assert.ok(frame.gap > 0)
    assert.equal(frame.windowL, 1)
    assert.equal(frame.windowR, 0)
    seal = frame.cabin
  }
  sample()
  sample()
  assert.deepEqual(hits, ['switch','gasket'])
  assert.equal(frame.windowL, 0)
  assert.ok(cabinSeal({cockpit:true, passengerWindowOpen:1}) > seal)
  assert.equal(cabinSeal({cockpit:false, windowOpen:1}), 0)
  car.hazards = true
  sample()
  car.hazardBlink = 1
  sample()
  sample()
  car.hazardBlink = 0
  sample()
  assert.deepEqual(hits.slice(2), ['relay','relay'])
})

test('Ignition off is silent in either driving seat, and cranking joins the running engine', () => {
  for (const car of ['rive','clio']) for (const rate of [44100,48000,96000]) {
    const synth = new DriveSynth(rate)
    const render = (opts, n) => {
      const out = output(n)
      synth.message({...drive, car, ...opts})
      synth.render(out)
      return out[0][0]
    }
    assert.ok(db(render({}, rate/4)).rms > -57)
    const stop = render({ignition:false, rpm:0}, rate)
    assert.ok(stop.subarray(rate/2).every(v=>v===0))
    const start = render({start:true, rpm:185}, Math.round(.2 * rate))
    const catchUp = render({rpm:car==='clio'?810:942}, Math.round(.5 * rate))
    assert.ok(db(start).rms > -48 && db(start).peak < -4)
    assert.ok(db(catchUp, Math.round(.36 * rate)).rms > -57)
    assert.equal(synth.starter.left, 0)
  }
})

test('Moving glass pans to the right door, stops on lost input and preserves sample timing', () => {
  const run = size => {
    const synth = new DriveSynth(48000), data = output(24000)
    synth.message({...drive, windowR:-1, start:true})
    for (let i=0;i<24000;i+=size) synth.render(data.map(bus => bus.map(a => a.subarray(i,i+size))))
    return data
  }
  const audio = run(128)
  assert.deepEqual(audio, run(307))
  const [l,r] = audio[1]
  assert.ok(db(r).rms > db(l).rms + 5)
  assert.ok(r.subarray(19000).every(v => v===0))
})

test('Interaction cues are audible, bounded and completely cleared on stop', () => {
  for (const kind of ['key','switch','relay','latch','gasket','seat','threshold','paper','wood','metal','cup','glass','bell']) {
    const synth = new DriveSynth(48000), out = output(12000)
    synth.message({...drive, ignition:false})
    synth.message({type:'hit', kind, power:.8})
    synth.render(out)
    const bus = ['cup','glass','bell'].includes(kind) ? 2 : 1
    const sample = db(out[bus][0])
    assert.ok(sample.rms > -54 && sample.peak < -2, kind+' '+JSON.stringify(sample))
    synth.message({type:'stop'})
    assert.ok(synth.strikes.pool.every(s => !s.life) && synth.life.pool.every(s => !s.life))
  }
})

test('The indoor listener hears distant street sounds through the door at the correct bearing', () => {
  const ac = new Acoustics({map:{waters:[]}, walls:new Grid(12), headroom:()=>90})
  const camera = new PerspectiveCamera()
  const game = {
    stage:{camera:new PerspectiveCamera(),woodland:{lots:[]}},
    visits:{room:{id:'chateau', depth:8},camera},
    rail:{ride:{}}, traffic:{near:[]}, settings:{traffic:true},
    focus:{x:0,y:42,z:0,yaw:0,speed:0}
  }
  camera.position.set(0,1.61,3)
  camera.updateMatrixWorld()
  game.stage.camera.position.set(0,43,0)
  const f = {...drive,cabin:0}
  const read = () => {
    ac.update(game,f,1/30)
    return {...ac.source(3,3,43,0,6,60)}
  }
  const outside = read()
  f.indoor = true
  const close = read()
  assert.ok(close.gain < .3 * outside.gain && close.cutoff < .12 * outside.cutoff)
  assert.ok(close.z > 0)
  camera.rotation.y = Math.PI
  camera.position.z = -3
  camera.updateMatrixWorld()
  const far = read()
  assert.ok(far.gain < close.gain && far.z < 0)
})
