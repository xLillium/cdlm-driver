import {Noise, TAU, pole} from './dsp.js'

// The map determines the sends. Tap delays, scattering and absorption are
// listening estimates. Each channel has its own wall distances and diffusion.
function diffuse(data, rate, seed, start, rt60, high, low, level) {
  const rand = new Noise(seed)
  const scatter = pole(high, rate), damp = pole(low, rate), sub = pole(64, rate)
  let a = 0, b = 0, dc = 0, energy = 0
  for (let i = Math.floor(start * rate); i < data.length; i++) {
    const t = i / rate - start
    a += scatter * (rand.next() - a)
    b += damp * (a - b)
    // The bright component dies before the diffuse low-mid field.
    const x = b + (a - b) * .79 * Math.exp(-t * 7 / rt60)
    dc += sub * (x - dc)
    const fade = Math.min(1, (data.length - i) / (.018 * rate), Math.max(0, t * 43))
    data[i] = (x - dc) * fade * Math.exp(-6.91 * t / rt60)
    energy += data[i] * data[i]
  }
  // A band-limited tail has more correlated samples per cycle at a higher
  // device rate. Preserve its acoustic gain relative to the discrete taps.
  const gain = level * Math.sqrt(48000 / (rate * (energy || 1)))
  for (let i = 0; i < data.length; i++) data[i] *= gain
}

function taps(data, rate, side, walls) {
  for (const [left, right, volume] of walls) {
    const i = Math.round((side ? right : left) * .001 * rate)
    data[i] += volume * .62
    data[i + 1] += volume * .29
    data[i + 2] += volume * .09
  }
  return data
}

export function streetResponse(data, rate, side) {
  diffuse(data, rate, 8658 + 61 * side, .032, .66, 3420, 906, .345)
  return taps(data, rate, side, [
    [11.8, 16.9, .55], [21.7, 26.4, -.38], [33.3, 30.2, .32],
    [39.1, 44.6, .27], [51.8, 48.3, -.19], [73.1, 82.4, .11]
  ])
}

export function tunnelResponse(data, rate, side) {
  diffuse(data, rate, 2176 + 49 * side, .016, 1.35, 6450, 1360, .321)
  // Low axial and tangential modes under the SNCF deck. Scale by dt so
  // a mode has the same on-resonance gain at different device sample rates.
  for (const [hz, tau, gain] of [[107, .184, 8], [164, .161, 8.7], [241, .123, 8], [357, .092, 9.2]]) {
    const w = TAU * hz
    for (let i = Math.ceil(rate * .013); i < data.length; i++) {
      const t = i / rate - .013
      data[i] += gain / rate * Math.sin(w * t + side * .43) * Math.exp(-t / tau) * Math.min(1, t * 145)
    }
  }
  return taps(data, rate, side, [
    [5.1, 6.7, .54], [9.6, 8.4, .41], [13.2, 15.7, -.31], [18.5, 20.8, .26],
    [23.9, 25.3, .24], [28.2, 30.9, -.19], [36.4, 39.3, .15], [52.7, 49.6, .13]
  ])
}

export function valleyResponse(data, rate, side) {
  diffuse(data, rate, 3713 + 73 * side, .099, .89, 4280, 1720, .25)
  return taps(data, rate, side, [
    [46.3, 59.4, .31], [77.1, 92.4, .24], [127.8, 105.3, -.16], [149.7, 164.5, .14]
  ])
}

export function spatialOutput(ctx, input, index, world, hrtf) {
  const panner = ctx.createPanner()
  panner.panningModel = hrtf ? 'HRTF' : 'equalpower'
  panner.rolloffFactor = 0
  input.connect(panner, index + 3)
  panner.connect(world)
  return panner
}

function zone(ctx, input, dest, length, response) {
  const rate = ctx.sampleRate, ir = ctx.createBuffer(2, Math.ceil(rate * length), rate)
  for (let i = 0; i < 2; i++) response(ir.getChannelData(i), rate, i)
  const convolver = ctx.createConvolver()
  convolver.normalize = false
  convolver.buffer = ir
  const send = ctx.createGain()
  send.gain.value = 0
  input.connect(send)
  send.connect(convolver)
  convolver.connect(dest)
  return {gain: send.gain, level: 0}
}

// Only replace automation from "now" onward. Start each exponential from
// the instantaneous value, including a second edit in the same quantum.
// No future ramps or events are queued by the mixer.
export function target(param,value,time,tau){
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(time)
  else param.cancelScheduledValues(time)
  param.setTargetAtTime(value,time,tau)
}

// Fade the input of each room. A tail already in flight rings out naturally
// after the car leaves a tunnel, even on a camera change.
function fade(zone, value, time, tau) {
  if (zone.level === value || (value !== 0 && Math.abs(zone.level - value) < .0008)) return
  zone.level = value
  target(zone.gain,value,time,tau)
}

export class StreetReflections {
  constructor(ctx, mix) {
    this.send = ctx.createGain()
    mix.motor.connect(this.send)
    mix.tyres.connect(this.send)
    mix.world.connect(this.send)
    this.street = zone(ctx, this.send, mix.master, .727, streetResponse)
    this.tunnel = zone(ctx, this.send, mix.master, 1.38, tunnelResponse)
    this.valley = zone(ctx, this.send, mix.master, 1, valleyResponse)
  }
  set(time, room, frame) {
    const through = 1 - .64 * (frame?.cabin ?? 0)
    fade(this.street, (frame?.street ?? room) * .32 * through, time, .069)
    fade(this.tunnel, (frame?.tunnel ?? 0) * .58 * through, time, .014)
    fade(this.valley, (frame?.valley ?? 1 - room) * .21 * through, time, .093)
  }
}
