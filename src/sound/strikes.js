import {Band, Noise, TAU, clamp01, decay, drive} from './dsp.js'

// level, body Hz, decay seconds, shell Hz, attack brightness,
// noise decay, second contact delay, second contact gain, cooldown seconds
const profiles = {
  impact: [.53, 58, .105, 277, 1.48, .078, .056, .44, .17],
  curb:      [.32, 75, .057, 183, .89, .026, .019, .27, .046],
  shift:     [.132, 117, .031, 599, .95, .014, .039, .58, .033],
  clioShift: [.105, 148, .024, 710, .86, .012, .028, .52, .04],
  selector:  [.115, 165, .022, 820, .82, .011, .024, .46, .08],
  wiper:  [.091, 158, .031, 516, .63, .018, .013, .36, .14],
  door:   [.37, 82, .075, 211, 1.11, .036, .030, .63, .16],
  latch:  [.176, 231, .022, 1170, 1.36, .012, .037, .71, .1],
  key:    [.128, 308, .016, 1489, 1.25, .011, .044, .85, .09],
  gasket: [.112, 121, .021, 563, .65, .015, .016, .44, .08],
  switch: [.121, 352, .014, 1742, 1.18, .008, .016, .62, .06],
  relay:  [.084, 414, .011, 1550, 1.08, .005, .012, .35, .1],
  seat:   [.133, 107, .052, 478, 1.04, .061, .082, .51, .12],
  threshold: [.275, 94, .067, 499, .86, .027, .093, .68, .18],
  wood:   [.195, 176, .049, 810, .67, .023, .039, .58, .12],
  metal:  [.138, 362, .052, 1547, 1.05, .016, .022, .64, .09],
  paper:  [.117, 419, .016, 2406, 1.24, .061, .092, .89, .14],
  heel:   [.148, 143, .024, 352, .84, .022, .046, .54, .12],
  grass:  [.172, 91, .017, 230, 1.08, .036, .065, .59, .12],
  gravel: [.133, 129, .028, 594, 1.23, .034, .057, .65, .12],
  splash: [.145, 162, .019, 872, 1.49, .048, .042, .39, .12]
}
class Strike {
  constructor(rate, seed) {
    this.rate = rate
    this.rand = new Noise(seed)
    this.panel = new Band(100, 1.68, rate)
    this.shell = new Band(143, .81, rate)
    this.top = new Band(1800, .85, rate)
    this.power = Math.sqrt(rate / 48000)
    this.life = 0
    this.phase = this.metal = this.edge = 0
  }
  trigger(kind, power, pan) {
    const [gain, hz, tail, resonance, bright, hiss, gap, tap] = profiles[kind]
    const pitch = 1 + .091 * this.rand.next()
    this.level = gain * (.32 + .68 * clamp01(power)) * (1 + .061 * this.rand.next())
    this.left = Math.sqrt(1 - pan)
    this.right = Math.sqrt(1 + pan)
    this.life = Math.ceil((Math.max(tail, hiss) * 7 + gap) * this.rate)
    this.body = this.attack = this.onset = 1
    this.thump = decay(.0096, this.rate)
    this.phase = this.metal = 0
    this.tick = TAU * hz * pitch / this.rate
    this.fall = decay(tail, this.rate)
    this.release = decay(hiss, this.rate)
    this.bright = bright
    this.edge = kind === 'paper' ? .99 : kind === 'seat' ? .69
      : kind === 'gravel' ? .74 : kind === 'grass' ? .57 : kind === 'splash' ? .85 : .37
    this.knock = kind === 'metal' ? .28 : kind === 'impact' || kind === 'door' ? .114 : kind === 'shift' ? .049 : .017
    this.panel.tune(hz * pitch, kind === 'door' ? 2.65 : 1.45, this.rate)
    this.grains = kind === 'gravel' || kind === 'impact' || kind === 'paper'
    this.ring = TAU * resonance * pitch / this.rate
    this.delay = Math.round(gap * pitch * this.rate)
    this.tap = tap
    this.shell.tune(resonance * pitch, 1, this.rate)
    this.top.tune((kind === 'splash' ? 3500 : 1870) * pitch, .74, this.rate)
  }
  add(left, right) {
    const n = Math.min(left.length, this.life)
    this.life -= n
    for (let i = 0; i < n; i++) {
      if (--this.delay === 0) {
        this.body += this.tap
        this.attack += this.tap
        this.onset += this.tap * .66
      }
      this.phase += this.tick * (.79 + this.body * .57)
      this.metal += this.ring
      const x = this.rand.next()
      const crunch = this.grains && x > .982 ? 3.2 : 1
      const noise = x * this.power * this.attack * crunch
      const texture = 1.36 * this.shell.tick(noise) + this.edge * this.top.tick(noise)
      const thud = this.panel.tick(x * this.power * this.body) * 11.6
      const core = (thud + Math.sin(this.phase) * this.onset) * (1 - this.edge)
        + this.knock * Math.sin(this.metal) * this.body * this.body
      const out = this.level * drive(core + texture * this.bright)
      left[i] += out * this.left
      right[i] += out * this.right
      this.body *= this.fall
      this.onset *= this.thump
      this.attack *= this.release
    }
  }
}

export class Strikes {
  constructor(rate) {
    this.pool = Array.from({length: 6}, (_, i) => new Strike(rate, 771 + i * 3989))
    this.cool = Object.create(null)
    this.rate = rate
    this.time = this.index = 0
  }
  clear() {
    for (const hit of this.pool) hit.life = 0
    for (const kind in this.cool) this.cool[kind] = 0
  }
  hit(kind, power = 1, pan = 0) {
    if (!Object.hasOwn(profiles, kind) || this.cool[kind] > this.time) return false
    this.cool[kind] = this.time + this.rate * profiles[kind][8]
    let pick = this.index
    for (let i = 0; i < this.pool.length; i++) {
      const k = (this.index + i) % this.pool.length
      if (this.pool[k].life < this.pool[pick].life) pick = k
    }
    this.pool[pick].trigger(kind, Math.abs(power), Math.max(-.84, Math.min(.84, pan)))
    this.index = (pick + 1) % this.pool.length
    return true
  }
  add(left, right) {
    this.time += left.length
    for (let i = 0; i < this.pool.length; i++) {
      const hit = this.pool[i]
      if (hit.life > 0) hit.add(left, right)
    }
  }
}
