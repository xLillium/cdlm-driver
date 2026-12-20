import {Band, Noise, TAU, clamp01, pole} from './dsp.js'

// Starter pinion and compression strokes turn together. Let the actual
// vehicle motor take over at the catch, with a shorter crank for the GT.
export class Starter {
  constructor(rate) {
    this.rate = rate
    this.noise = new Noise(9941)
    this.gear = new Band(1430, 1.86, rate)
    this.block = new Band(129, 1.16, rate)
    this.colour = Math.sqrt(rate / 48000)
    this.left = 0
  }
  set(frame) {
    if (!frame.ignition || frame.park) {
      this.left = 0
    } else if (frame.start) {
      this.clio = frame.car === 'clio'
      this.left = this.length = Math.round((this.clio ? .43 : .31) * this.rate)
      this.stroke = this.phase = 0
    }
  }
  add(l, r) {
    const n = Math.min(this.left, l.length)
    for (let i = 0; i < n; i++) {
      const t = 1 - this.left-- / this.length
      const spin = clamp01(t * 7)
      const caught = clamp01((t - .57) * 3.35)
      this.stroke += TAU * (this.clio ? 7.6 : 13.2) * spin / this.rate
      const load = .5 - .5 * Math.cos(this.stroke)
      const rev = (this.clio ? 344 : 282) * (.44 + .56 * spin + .34 * caught - .18 * load)
      this.phase += TAU * rev / this.rate
      const air = this.noise.next() * this.colour
      const teeth = .33 * Math.sin(this.phase) + .17 * Math.sin(this.phase * 3) + this.gear.tick(air)
      const body = this.block.tick(air) * (1 + 4 * load)
      const envelope = spin * clamp01((1 - t) * 4)
      const sound = envelope * (.068 * teeth * (.68 + load) + .09 * body)
      l[i] = l[i] * caught + sound
      r[i] = r[i] * caught + .96 * sound
    }
  }
}

// One regulator per side. The pitch follows measured travel, including
// deceleration into the seal and a little more load on the way back up.
export class WindowMotor {
  constructor(rate, right) {
    this.rate = rate
    this.right = right
    this.rand = new Noise(right ? 1337 : 901)
    this.rail = new Band(736, 1.12, rate)
    this.brush = new Band(1730, .91, rate)
    this.follow = pole(12, rate)
    this.colour = Math.sqrt(rate / 48000)
    this.clear()
  }
  clear() {
    this.phase = this.level = this.target = this.timer = 0
  }
  set(speed = 0) {
    this.target = speed
    // A long rendering hitch must not leave a motor running indefinitely.
    this.timer = Math.round(this.rate * .18)
  }
  add(l, r) {
    if (!this.target && !this.level) return
    const near = this.right ? r : l, far = this.right ? l : r
    for (let i = 0; i < l.length; i++) {
      if (--this.timer <= 0) this.target = 0
      const speed = this.target
      this.level += this.follow * (Math.abs(speed) - this.level)
      if (!speed && this.level < .00004) { this.level = 0; return }
      this.phase += TAU * ((speed < 0 ? 93 : 105) + 71 * this.level) / this.rate
      if (this.phase > TAU) this.phase -= TAU
      const air = this.rand.next() * this.colour
      const gear = Math.sin(this.phase) + .52 * Math.sin(3 * this.phase)
      const rasp = this.rail.tick(air) + .48 * this.brush.tick(air)
      const sample = this.level * (.018 * gear + .092 * rasp)
      near[i] += sample
      far[i] += .49 * sample
    }
  }
}
