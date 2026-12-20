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
    this.release = decay(.00164, rate)
    this.wave = decay(.00029, rate)
    this.attack = pole(1610, rate)
    this.damping = pole(830, rate)
    this.block = pole(32, rate)
    this.cabin = pole(385, rate)
    this.hull = new Band(.51 / length, 1.04, rate)
    this.vowel = new Band(342, .88, rate)
    this.grain = new Band(1390, .84, rate)
    this.chassis = new Band(117, 1.27, rate)
    this.pop = 0
    this.burn = decay(.0094, rate)
    this.colour = Math.sqrt(rate / 48000)
  }
  tick(pressure, noise, pedal, inside) {
    // Finite valve opening and blowdown. Hot gas drives a damped line with
    // an open end (inverted return), then the second path in the silencer.
    this.gas = this.gas * this.release + pressure
    this.blast = this.blast * this.wave + pressure
    this.front += this.attack * (this.gas + (.14 + .93 * pedal) * this.blast - this.front)
    this.pop *= this.burn
    const eddy = this.grain.tick(noise * this.colour * (this.front + .018 + this.pop * .85))
    const port = this.front + eddy * (.35 + .47 * pedal) + this.pop * .31
    const echo = this.tail[this.t], can = this.can[this.c]
    this.wall += this.damping * (echo - this.wall)
    this.tail[this.t] = port - .56 * this.wall + .12 * can
    this.can[this.c] = .61 * echo + .37 * can
    if (++this.t === this.tail.length) this.t = 0
    if (++this.c === this.can.length) this.c = 0
    const sum = .47 * port + .82 * echo + .38 * can
    this.dc += this.block * (sum - this.dc)
    const dry = sum - this.dc
    const body = .74 * dry + 1.92 * this.hull.tick(dry) + (.17 + .37 * pedal) * this.vowel.tick(dry)
    this.mouth += this.damping * (body - this.mouth)
    this.felt += this.cabin * (this.mouth - this.felt)
    const exterior = this.mouth + (.15 + .35 * pedal) * (body - this.mouth)
    const cabin = .69 * this.felt + .38 * this.chassis.tick(this.felt)
    return exterior + inside * (cabin - exterior)
  }
}

export class Motor {
  constructor(rate, seed = 37550) {
    this.rate = rate
    this.turn = 1 / (15 * rate)
    this.noise = new Noise(seed)
    this.pipes = [new Pipe(rate, .00496, .0074), new Pipe(rate, .00391, .00965)]
    this.plenum = new Band(356, 1.16, rate)
    this.air = new Band(920, .84, rate)
    this.cover = new Band(186, 1.35, rate)
    this.cam = new Band(1820, 1.7, rate)
    this.presenceL = new Band(1980, 1.18, rate)
    this.presenceR = new Band(1980, 1.18, rate)
    this.glass = pole(574, rate)
    this.glassL = this.glassR = 0
    this.inlet = this.whine = this.biasL = this.biasR = this.note = 0
    this.inhale = pole(735, rate)
    this.track = pole(10, rate)
    this.slide = pole(5.2, rate)
    this.lift = decay(.38, rate)
    this.nextPop = this.combustion = 0
    this.afterfire = false
    this.fuel = new Noise(seed + 626)
    this.shiftTime = this.down = this.overrun = this.load = this.lastGas = 0
    this.rev = 940
    this.target = null
    this.phase = this.order = this.cabin = this.bonnet = this.level = 0
    this.offset = 1
    this.head = 0
    this.path = path.map(time => time * rate)
    this.dc = pole(24, rate)
    this.impulse = [new Float32Array(Math.ceil(.003 * rate)), new Float32Array(Math.ceil(.003 * rate))]
    this.pulses = 0
  }
  set(frame) {
    this.target = frame
    const {throttle, rpm} = frame
    // The throttle closes over several simulation frames. Accumulate the
    // unburned charge before metering it back out on the sample clock.
    const lift = this.lastGas - throttle
    if (lift > 0 && rpm > 2300 && !frame.park) {
      if (this.overrun < .1) {
        this.nextPop = this.rate * (.063 + this.fuel.next() * .035)
        this.afterfire = false
      }
      this.overrun = Math.min(1, this.overrun + lift * (.67 + .43 * clamp01((rpm - 2300) / 2800)))
    } else if (throttle > .56 || rpm < 1700 || frame.park) this.overrun = 0
    this.lastGas = throttle
  }
  shift(direction) {
    this.shiftTime = Math.round(this.rate * (direction > 0 ? .086 : .066))
    this.down = direction < 0
    if (this.down && this.rev > 1650) {
      this.overrun = Math.max(.68, this.overrun)
      this.nextPop = this.shiftTime + this.rate * .024
      this.afterfire = false
    }
  }
  render(left, right) {
    const {rpm, throttle, cabin, hood, park, speed, reverse} = this.target
    const stopped = park || this.target.ignition === false
    const rate = this.rate, pipes = this.pipes, impulse = this.impulse
    for (let i = 0; i < left.length; i++) {
      if (stopped && this.level < 1e-6) {
        left.fill(0, i)
        right.fill(0, i)
        return
      }
      const shifting = this.shiftTime > 0
      if (shifting) this.shiftTime--
      const lever = shifting ? (this.down ? .65 : .014) : throttle
      this.load += this.track * (lever - this.load)
      this.rev += this.track * (Math.max(520, rpm) - this.rev)
      this.level += this.slide * ((stopped ? 0 : 1) - this.level)
      this.cabin += this.slide * (cabin - this.cabin)
      this.bonnet += this.slide * (hood - this.bonnet)
      this.overrun *= this.lift
      const revs = clamp01(this.rev / 7550), idle = clamp01((1620 - this.rev) / 800)
      const normal = .36 + .23 * revs + .8 * this.load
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
        this.combustion += .18 * (variation - this.combustion)
        const fire = normal * energy[n] * (1 + variation * (.085 + .17 * idle) + .24 * this.combustion)
        const pressure = fire * (shifting && !this.down ? .34 : 1)
        line[at] += pressure * first
        line[(at + 1) % line.length] += pressure * (1 - first)
        valve = fire
        this.order = (n + 1) & 7
        this.offset = 1 + timing[this.order] - timing[n] + (.019 + .046 * idle) * this.noise.next()
      }
      // Late ignition in one hot collector. A steep pressure front excites
      // the same line as the cylinders, followed by a short turbulent burn.
      if (this.overrun > .14 && --this.nextPop <= 0 && this.load < .4 && !shifting) {
        const side = this.fuel.next() < 0 ? 0 : 1
        const charge = (.54 + this.overrun) * (1.31 + .81 * this.fuel.next()) * (this.afterfire ? .67 : 1)
        pipes[side].burn = decay(.0108 + .0053 * this.fuel.next(), rate)
        pipes[side].pop += charge
        impulse[side][this.head] += charge * (1.15 + .23 * this.fuel.next())
        // A pocket left in the collector can light once more before the
        // next charge arrives. Lengthen the quiet gaps as the pipes cool.
        this.afterfire = !this.afterfire && this.overrun > .24 && this.fuel.next() < -.32
        const gap = .5 + .5 * this.fuel.next()
        this.nextPop = rate * (this.afterfire ? .021 + .026 * gap : .061 + gap * gap * (.338 - .133 * this.overrun))
        this.overrun *= .92
      }
      const l = impulse[0][this.head], r = impulse[1][this.head]
      impulse[0][this.head] = impulse[1][this.head] = 0
      if (++this.head === impulse[0].length) this.head = 0
      const a = pipes[0].tick(l, this.noise.next(), this.load, this.cabin)
      const b = pipes[1].tick(r, this.noise.next(), this.load, this.cabin)
      // Common induction throat, injectors, and gear mesh. The gearbox
      // follows road speed instead of following the crank during a shift.
      this.inlet += this.inhale * (valve * rate / 5000 - this.inlet)
      const turbulence = this.noise.next() * (.14 + this.load) * (.16 + this.inlet)
      const inhale = this.plenum.tick(this.inlet + turbulence * .73)
      const grit = this.air.tick(turbulence)
      const cover = this.cover.tick(this.inlet)
      this.whine += TAU * (57 + speed * (reverse ? 65 : 28)) / rate
      if (this.whine > TAU) this.whine -= TAU
      this.note += TAU * 1.5 * step
      if (this.note > TAU) this.note -= TAU
      const gear = Math.sin(this.whine) * clamp01(speed / 10) * (reverse ? .065 : .009)
      const chain = Math.sin(this.note) * (.002 + this.load * .006) + .058 * this.cam.tick(this.inlet)
      const close = this.bonnet + this.cabin * .36
      const inlet = (.31 + close * .43) * ((inhale + grit * .56) * (.14 + this.load * .92) + .58 * cover)
      const centre = inlet + (gear + chain) * (1 + close)
      const scale = this.level * (.366 - .089 * revs + .09 * this.load * this.load)
      const width = .196 - .125 * this.cabin
      const middle = centre + .5 * (a + b) * (1 - .24 * this.bonnet)
      // Take the edge off the combined cam and port resonance after
      // saturation. Leave the low firing orders and part throttle alone.
      const soften = .32 * clamp01((this.load - .64) / .36) * clamp01((revs - .59) / .33)
      const rawL = scale * drive(middle + (a - b) * width)
      const rawR = scale * drive(middle - (a - b) * width)
      const outL = rawL - soften * this.presenceL.tick(rawL)
      const outR = rawR - soften * this.presenceR.tick(rawR)
      // Filter the entire interior mix including induction and gear mesh.
      this.glassL += this.glass * (outL - this.glassL)
      this.glassR += this.glass * (outR - this.glassR)
      const sealedL = outL + this.cabin * (.88 * this.glassL - outL)
      const sealedR = outR + this.cabin * (.88 * this.glassR - outR)
      this.biasL += this.dc * (sealedL - this.biasL)
      this.biasR += this.dc * (sealedR - this.biasR)
      left[i] = sealedL - this.biasL
      right[i] = sealedR - this.biasR
    }
  }
}
