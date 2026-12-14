import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'

// The RIVE's engine sound is an interpretation. Four firing events per turn,
// with unequal intervals in each bank of a cross-plane V8. Timing differences
// are fractions of a firing interval, not offsets in samples at one fixed rpm.
const bank = [0, 1, 0, 0, 1, 0, 1, 1]
const timing = [.025, -.048, .014, -.013, .043, -.032, -.022, .012]
const energy = [1.12, .91, 1.07, .88, 1.13, .97, .87, 1.05]
// Estimated time from each exhaust valve to its branch of the collector.
// Fixed lengths change the interference pattern as the driver accelerates.
const path = [.00149, .00120, .00189, .00171, .00111, .00135, .00166, .00194]

class Pipe {
  constructor(rate, length, chamber) {
    this.tail = new Float32Array(Math.round(length * rate))
    this.can = new Float32Array(Math.round(chamber * rate))
    this.t = this.c = this.gas = this.front = this.blast = 0
    this.wall = this.mouth = this.dc = this.felt = 0
    this.release = decay(.00097, rate)
    this.wave = decay(.000175, rate)
    this.attack = pole(2160, rate)
    this.damping = pole(965, rate)
    this.block = pole(36, rate)
    this.cabin = pole(480, rate)
    this.hull = new Band(107, 1.24, rate)
    this.vowel = new Band(368, .82, rate)
    this.grain = new Band(1230, .73, rate)
  }
  tick(pressure, noise, pedal, inside) {
    // Finite valve opening and blowdown. Hot gas drives a damped line with
    // an open end (inverted return), then the second path in the silencer.
    this.gas = this.gas * this.release + pressure
    this.blast = this.blast * this.wave + pressure
    this.front += this.attack * (this.gas + (.23 + 1.05 * pedal) * this.blast - this.front)
    const eddy = this.grain.tick(noise * (this.front + .044))
    const port = this.front + eddy * (.62 + .5 * pedal)
    const echo = this.tail[this.t], can = this.can[this.c]
    this.wall += this.damping * (echo - this.wall)
    this.tail[this.t] = port - .52 * this.wall + .14 * can
    this.can[this.c] = .68 * echo + .34 * can
    if (++this.t === this.tail.length) this.t = 0
    if (++this.c === this.can.length) this.c = 0
    const sum = .73 * port + .64 * echo + .47 * can
    this.dc += this.block * (sum - this.dc)
    const dry = sum - this.dc
    const body = .84 * dry + 1.65 * this.hull.tick(dry) + .31 * this.vowel.tick(dry)
    this.mouth += this.damping * (body - this.mouth)
    this.felt += this.cabin * (this.mouth - this.felt)
    const grain = (.25 + .45 * pedal) * (body - this.mouth)
    return this.mouth + grain + inside * (1.12 * this.felt - this.mouth - grain)
  }
}

export class Motor {
  constructor(rate, seed = 37550) {
    this.rate = rate
    this.turn = 1 / (15 * rate)
    this.noise = new Noise(seed)
    this.pipes = [new Pipe(rate, .00474, .0072), new Pipe(rate, .00368, .00965)]
    this.plenum = new Band(592, 1.35, rate)
    this.air = new Band(1130, .71, rate)
    this.cover = new Band(236, 1.91, rate)
    this.inlet = this.whine = this.biasL = this.biasR = this.note = 0
    this.inhale = pole(735, rate)
    this.track = pole(13.6, rate)
    this.slide = pole(5.2, rate)
    this.lift = decay(.19, rate)
    this.shiftTime = this.down = this.overrun = this.load = this.lastGas = 0
    this.rev = 940
    this.target = null
    this.phase = this.order = this.cabin = this.bonnet = this.level = 0
    this.offset = 1
    this.head = 0
    this.path = path.map(time => time * rate)
    this.dc = pole(28, rate)
    this.impulse = [new Float32Array(Math.ceil(.003 * rate)), new Float32Array(Math.ceil(.003 * rate))]
    this.pulses = 0
  }
  set(frame) {
    this.target = frame
    const {throttle, rpm} = frame
    if (throttle < this.lastGas && rpm > 2770)
      this.overrun = Math.min(1, this.overrun + (this.lastGas - throttle) * .93)
    this.lastGas = throttle
  }
  shift(direction) {
    this.shiftTime = Math.round(this.rate * (direction > 0 ? .086 : .066))
    this.down = direction < 0
  }
  render(left, right) {
    const {rpm, throttle, cabin, hood, park, speed, reverse} = this.target
    const rate = this.rate, pipes = this.pipes, impulse = this.impulse
    for (let i = 0; i < left.length; i++) {
      const shifting = this.shiftTime > 0
      if (shifting) this.shiftTime--
      const lever = shifting ? (this.down ? .65 : .014) : throttle
      this.load += this.track * (lever - this.load)
      this.rev += this.track * (Math.max(520, rpm) - this.rev)
      this.level += this.slide * ((park ? 0 : 1) - this.level)
      this.cabin += this.slide * (cabin - this.cabin)
      this.bonnet += this.slide * (hood - this.bonnet)
      this.overrun *= this.lift
      const revs = clamp01(this.rev / 7550), idle = clamp01((1620 - this.rev) / 800)
      const normal = .38 + .29 * revs + .66 * this.load
      const step = this.rev * this.turn
      this.phase += step
      let valve = 0
      if (this.phase >= this.offset) {
        const n = this.order, side = bank[n]
        this.pulses++
        this.phase -= this.offset
        // Distribute each event across the surrounding sample interval.
        const arrival = this.path[n] - Math.min(1, this.phase / step)
        const delay = Math.floor(arrival)
        const first = 1 - (arrival - delay)
        const line = impulse[side], at = (this.head + delay) % line.length
        const variation = this.noise.next()
        const fire = normal * energy[n] * (1 + variation * (.111 + .18 * idle))
        const misfire = this.overrun > .19 && this.noise.next() > .959
        const pressure = fire * (shifting && !this.down ? .45 : 1) + (misfire ? .67 * this.overrun : 0)
        line[at] += pressure * first
        line[(at + 1) % line.length] += pressure * (1 - first)
        valve = fire
        this.order = (n + 1) & 7
        this.offset = 1 + timing[this.order] - timing[n] + (.019 + .046 * idle) * this.noise.next()
      }
      const l = impulse[0][this.head], r = impulse[1][this.head]
      impulse[0][this.head] = impulse[1][this.head] = 0
      if (++this.head === impulse[0].length) this.head = 0
      const a = pipes[0].tick(l, this.noise.next(), this.load, this.cabin)
      const b = pipes[1].tick(r, this.noise.next(), this.load, this.cabin)
      // Common induction throat, injectors, and gear mesh. The gearbox
      // follows road speed instead of following the crank during a shift.
      this.inlet += this.inhale * (valve * rate / 5000 - this.inlet)
      const turbulence = this.noise.next() * (.15 + this.load) * (.22 + this.inlet)
      const inhale = this.plenum.tick(this.inlet + turbulence * .61)
      const grit = this.air.tick(turbulence)
      const cover = this.cover.tick(this.inlet)
      this.whine += TAU * (57 + speed * (reverse ? 65 : 28)) / rate
      if (this.whine > TAU) this.whine -= TAU
      this.note += TAU * 1.5 * step
      if (this.note > TAU) this.note -= TAU
      const gear = Math.sin(this.whine) * clamp01(speed / 10) * (reverse ? .065 : .009)
      const chain = Math.sin(this.note) * (.003 + this.load * .011)
      const close = this.bonnet + this.cabin * .63
      const inlet = (.126 + close * .51) * ((inhale + grit * .88) * (.17 + this.load * .87) + .45 * cover)
      const centre = inlet + (gear + chain) * (1 + close)
      const scale = this.level * (.24 - .071 * revs)
      const width = .169 - .097 * this.cabin
      const middle = centre + .5 * (a + b) * (1 - .24 * this.bonnet)
      const outL = scale * drive(middle + (a - b) * width)
      const outR = scale * drive(middle - (a - b) * width)
      this.biasL += this.dc * (outL - this.biasL)
      this.biasR += this.dc * (outR - this.biasR)
      left[i] = outL - this.biasL
      right[i] = outR - this.biasR
    }
  }
}
