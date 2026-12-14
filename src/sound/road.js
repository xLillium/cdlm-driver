import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'

class Contact {
  constructor(rate, seed, side) {
    this.rand = new Noise(seed)
    this.rate = rate
    this.side = side
    this.power = Math.sqrt(rate / 48000)
    this.tyre = new Band(176 + 11 * side, .86, rate)
    this.drum = new Band(81 - 4 * side, 1.24, rate)
    this.grit = new Band(1840, .66, rate)
    this.wake = new Band(3460, .6, rate)
    this.wind = new Band(349, .54, rate)
    this.rubber = new Band(924 + 73 * side, 3.18, rate)
    this.screen = new Band(426, 1.83, rate)
    this.body = pole(488, rate)
    this.flutter = pole(21, rate)
    this.randomPitch = pole(68, rate)
    this.fall = decay(.0026, rate)
    this.whistle = this.swirl = this.phase = this.drift = 0
    this.road = this.pulse = this.felt = this.pitch = 0
  }
  tick(v, speed, skid, rough, cobbles, wet, bridge, cabin, sweep) {
    const rand = this.rand, rate = this.rate
    const noise = rand.next() * this.power, noise2 = rand.next() * this.power
    this.swirl += this.flutter * (noise - this.swirl)
    const wind = this.wind.tick(noise) * (.79 + this.swirl * 3.8) * v * v
    // Fine tread, broad panel resonance on the deck, and stones kicked up
    // over gravel. A row joint is crossed roughly every 17 cm on setts.
    this.road += speed / (.17 * rate)
    let ridge = 0
    if (this.road > 1) {
      this.road -= 1 + .21 * rand.next()
      ridge = cobbles * (1 + .61 * rand.next())
    }
    const grain = rand.next()
    const loose = grain > 1 - 14 * speed / rate ? rough * (1.2 + noise * .7) : 0
    this.pulse = this.pulse * this.fall + ridge + loose
    const roll = this.tyre.tick(noise2) * (1 + .42 * rough)
    const deck = this.drum.tick(noise + this.pulse * .55)
    const hard = this.grit.tick(noise2 + this.pulse * 1.4)
    const dry = (.31 + .21 * bridge) * roll + (.19 + .52 * bridge + .47 * rough + .28 * cobbles) * deck
    const coarse = (.039 + .081 * rough + .043 * cobbles) * hard
    this.drift += this.flutter * .165 * (noise2 - this.drift)
    const spray = this.wake.tick(noise + .38 * noise2) * (.107 + .051 * v + .74 * this.drift) * wet
    let friction = 0
    if (skid > .001) {
      // The two patches break into stick/slip independently. Vary pitch at
      // audio rate to keep prolonged handbrake slides from whistling in tune.
      this.pitch += this.randomPitch * (noise - this.pitch)
      this.phase += TAU * (616 + this.side * 43 + 264 * skid + v * 170 + this.pitch * 990 + this.drift * 3560) / rate
      if (this.phase > TAU) this.phase -= TAU
      this.whistle += TAU * (1264 - 69 * this.side + 242 * skid + this.swirl * 1360 + this.drift * 3340) / rate
      if (this.whistle > TAU) this.whistle -= TAU
      const chirp = .76 * Math.sin(this.phase) + .22 * Math.sin(this.whistle) + .18 * Math.sin(this.phase * 2)
      const scrape = this.rubber.tick(noise2 + chirp * .5)
      friction = skid * ((1 - .72 * wet) * (1 - .95 * rough) * (.069 * chirp + .086 * scrape) * (.91 + 3.9 * this.swirl)
        + (rough * .093 + .028 + wet * .067) * hard)
    }
    const exterior = (.138 * wind + v * (dry + coarse + spray) + friction)
    this.felt += this.body * (exterior - this.felt)
    const wipe = this.screen.tick(noise2) * .065 * sweep
    return .57 * drive(1.71 * (exterior + cabin * (.73 * this.felt - .94 * exterior + wipe)))
  }
}

export class Road {
  constructor(rate, seed = 891) {
    this.sides = [new Contact(rate, seed, -1), new Contact(rate, seed + 715, 1)]
    this.track = pole(8, rate)
    this.tread = pole(11, rate)
    this.cabin = this.speed = this.skid = this.sweep = 0
    this.rough = this.cobbles = this.wet = this.bridge = 0
    this.target = null
  }
  set(frame) { this.target = frame }
  render(left, right) {
    const {speed, skid, rough, cobbles, wet, bridge, cabin, sweep} = this.target
    const a = this.sides[0], b = this.sides[1]
    for (let i = 0; i < left.length; i++) {
      this.speed += this.track * (speed - this.speed)
      this.skid += this.tread * (skid - this.skid)
      this.rough += this.tread * (rough - this.rough)
      this.cobbles += this.tread * (cobbles - this.cobbles)
      this.wet += this.track * (wet - this.wet)
      this.bridge += this.track * (bridge - this.bridge)
      this.cabin += this.track * (cabin - this.cabin)
      this.sweep += this.tread * (sweep - this.sweep)
      const v = clamp01(this.speed / (14 + .72 * this.speed))
      left[i] = a.tick(v, this.speed, this.skid, this.rough, this.cobbles, this.wet, this.bridge, this.cabin, this.sweep)
      right[i] = b.tick(v, this.speed, this.skid, this.rough, this.cobbles, this.wet, this.bridge, this.cabin, this.sweep)
    }
  }
}
