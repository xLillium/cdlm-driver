import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'

// 1994 Renault Clio I Chipie 1.2 (60 ch inline-4, 5-speed JB1 manual).
// Two firing events per crank revolution, single modest rear silencer, subtle
// valvetrain/alternator hum and restrained plastic airbox intake. No V8 pops.
const timing = [.007, -.006, .005, -.006]
const energy = [1.03, .97, 1.02, .98]

class Muffler {
  constructor(rate) {
    this.tail = new Float32Array(Math.round(.00375 * rate))
    this.can = new Float32Array(Math.round(.0062 * rate))
    this.t = this.c = this.gas = this.front = 0
    this.wall = this.mouth = this.dc = this.felt = 0
    this.release = decay(.0019, rate)
    this.attack = pole(1280, rate)
    this.damping = pole(620, rate)
    this.block = pole(28, rate)
    this.cabin = pole(430, rate)
    this.body = new Band(152, 1.15, rate)
    this.throat = new Band(365, 1.25, rate)
    this.hiss = new Band(1120, .85, rate)
    this.firewall = new Band(108, 1.15, rate)
    this.colour = Math.sqrt(rate / 48000)
  }
  tick(pressure, noise, pedal, inside) {
    this.gas = this.gas * this.release + pressure
    this.front += this.attack * (this.gas - this.front)
    const puff = this.hiss.tick(noise * this.colour * (this.front + .012))
    const port = this.front + puff * (.22 + .34 * pedal)
    const echo = this.tail[this.t], can = this.can[this.c]
    this.wall += this.damping * (echo - this.wall)
    this.tail[this.t] = port - .48 * this.wall + .16 * can
    this.can[this.c] = .58 * echo + .40 * can
    if (++this.t === this.tail.length) this.t = 0
    if (++this.c === this.can.length) this.c = 0
    const sum = .38 * port + .74 * echo + .46 * can
    this.dc += this.block * (sum - this.dc)
    const dry = sum - this.dc
    const shaped = .68 * dry + 1.35 * this.body.tick(dry) + (.14 + .28 * pedal) * this.throat.tick(dry)
    this.mouth += this.damping * (shaped - this.mouth)
    this.felt += this.cabin * (this.mouth - this.felt)
    const exterior = this.mouth + (.12 + .24 * pedal) * (shaped - this.mouth)
    const cabin = .64 * this.felt + .32 * this.firewall.tick(this.felt)
    return exterior + inside * (cabin - exterior)
  }
}

export class ClioMotor {
  constructor(rate, seed = 19941) {
    this.rate = rate
    // Inline-4: two combustion pulses per crankshaft revolution.
    this.turn = 1 / (30 * rate)
    this.noise = new Noise(seed)
    this.muffler = new Muffler(rate)
    this.airbox = new Band(445, 1.35, rate)
    this.intake = new Band(980, .95, rate)
    this.tappet = new Band(1960, 2.2, rate)
    this.belt = new Band(1420, 3.1, rate)
    this.glass = pole(610, rate)
    this.inhale = pole(640, rate)
    this.track = pole(10.5, rate)
    this.slide = pole(5.5, rate)
    this.dc = pole(24, rate)
    this.colour = Math.sqrt(rate / 48000)
    this.glassL = this.glassR = this.biasL = this.biasR = 0
    this.inlet = this.whine = this.crank = this.combustion = 0
    this.shiftTime = this.down = this.load = 0
    this.rev = 810
    this.target = null
    this.phase = this.order = this.cabin = this.bonnet = this.level = 0
    this.offset = 1
    this.pulses = 0
  }
  set(frame) {
    this.target = frame
  }
  shift(direction) {
    this.shiftTime = Math.round(this.rate * (direction > 0 ? .095 : .075))
    this.down = direction < 0
  }
  render(left, right) {
    const {rpm, throttle, cabin, hood, park, speed, reverse} = this.target
    const stopped = park || this.target.ignition === false
    const rate = this.rate
    for (let i = 0; i < left.length; i++) {
      if (stopped && this.level < 1e-6) {
        left.fill(0, i)
        right.fill(0, i)
        return
      }
      const shifting = this.shiftTime > 0
      if (shifting) this.shiftTime--
      const lever = shifting ? (this.down ? .42 : .018) : throttle
      this.load += this.track * (lever - this.load)
      this.rev += this.track * (Math.max(480, rpm) - this.rev)
      this.level += this.slide * ((stopped ? 0 : 1) - this.level)
      this.cabin += this.slide * (cabin - this.cabin)
      this.bonnet += this.slide * (hood - this.bonnet)
      const revs = clamp01(this.rev / 6100), idle = clamp01((1350 - this.rev) / 650)
      const normal = .30 + .28 * revs + .66 * this.load
      const step = this.rev * this.turn
      this.phase += step
      let valve = 0
      if (this.phase >= this.offset) {
        const n = this.order
        this.pulses++
        this.phase -= this.offset
        const v = this.noise.next()
        this.combustion += .16 * (v - this.combustion)
        const fire = normal * energy[n] * (1 + v * (.055 + .09 * idle) + .14 * this.combustion)
        valve = fire * (shifting && !this.down ? .32 : 1)
        this.order = (n + 1) & 3
        this.offset = 1 + timing[this.order] - timing[n] + (.012 + .028 * idle) * this.noise.next()
      }
      const n1 = this.noise.next()
      const exhaust = this.muffler.tick(valve, n1, this.load, this.cabin)
      // Modest 1.2L induction throat and characteristic Cléon/Energy valvetrain hum.
      this.inlet += this.inhale * (valve * rate / 6400 - this.inlet)
      const turb = this.noise.next() * this.colour * (.10 + .68 * this.load) * (.14 + this.inlet)
      const air = this.airbox.tick(this.inlet + turb * .62) + .42 * this.intake.tick(turb)
      this.crank += TAU * step
      if (this.crank > TAU) this.crank -= TAU
      const mech = (.014 + .026 * revs) * this.tappet.tick(this.inlet + n1 * this.colour * .08)
        + (.006 + .014 * revs) * (Math.sin(this.crank) + .45 * Math.sin(this.crank * 2))
        + .008 * revs * this.belt.tick(n1 * this.colour)
      this.whine += TAU * (62 + speed * (reverse ? 74 : 34)) / rate
      if (this.whine > TAU) this.whine -= TAU
      const gear = Math.sin(this.whine) * clamp01(speed / 9) * (reverse ? .072 : .011)
      const close = this.bonnet + this.cabin * .48
      const frontBay = (.24 + close * .38) * (air * (.12 + .78 * this.load) + mech + gear)
      // Slight left-bias for the single rear-left tailpipe, centred inside the cabin.
      const scale = this.level * (.295 - .04 * revs + .075 * this.load)
      const tailPan = .075 * (1 - .75 * this.cabin)
      const bodyL = scale * drive(frontBay + exhaust * (.52 + tailPan))
      const bodyR = scale * drive(frontBay + exhaust * (.52 - tailPan))
      this.glassL += this.glass * (bodyL - this.glassL)
      this.glassR += this.glass * (bodyR - this.glassR)
      const sealedL = bodyL + this.cabin * (.82 * this.glassL - bodyL)
      const sealedR = bodyR + this.cabin * (.82 * this.glassR - bodyR)
      this.biasL += this.dc * (sealedL - this.biasL)
      this.biasR += this.dc * (sealedR - this.biasR)
      left[i] = sealedL - this.biasL
      right[i] = sealedR - this.biasR
    }
  }
}
