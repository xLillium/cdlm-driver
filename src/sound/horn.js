import {Band, Noise, TAU, decay, drive, pole} from './dsp.js'

// Dual-trumpet French GT electro-pneumatic klaxon (410 Hz / 515 Hz, major third).
// Pure sample-clock state machine: deterministic across audio quanta, zero CPU
// when idle, and routes through the vehicle bus into StreetReflections.
export class Horn {
  constructor(rate, seed = 41051) {
    this.rate = rate
    this.rand = new Noise(seed)
    this.power = Math.sqrt(rate / 48000)
    this.lowBell = new Band(1040, 1.35, rate)
    this.highBell = new Band(2160, 1.55, rate)
    this.clioBell = new Band(1280, 1.75, rate)
    this.clioReed = new Band(2480, 1.9, rate)
    this.buzz = new Band(1480, 1.1, rate)
    this.attack = pole(48, rate)
    this.release = decay(.024, rate)
    this.sagDecay = decay(.018, rate)
    this.clickDecay = decay(.011, rate)
    this.glass = pole(860, rate)
    this.slide = pole(12, rate)
    this.dc = pole(24, rate)
    this.minSamples = Math.round(.092 * rate)
    this.clear()
  }
  clear() {
    this.pressed = false
    this.active = false
    this.env = this.hold = this.sag = this.click = 0
    this.p1 = this.p2 = 0
    this.cabin = this.hood = 0
    this.glassL = this.glassR = this.biasL = this.biasR = 0
    this.target = null
  }
  set(frame) {
    this.target = frame
    const want = !!frame?.horn && !frame.park
    if (want && !this.pressed) {
      this.hold = this.minSamples
      this.sag = 1
      this.click = 1
      this.active = true
    }
    this.pressed = want
  }
  add(left, right) {
    if (!this.active) return
    const targetCabin = this.target?.cabin ?? 0
    const targetHood = this.target?.hood ?? 0
    const clio = this.target?.car === 'clio'
    const rate = this.rate
    for (let i = 0; i < left.length; i++) {
      const gate = this.pressed || this.hold > 0
      if (this.hold > 0) this.hold--
      if (gate) this.env += this.attack * (1 - this.env)
      else this.env *= this.release
      if (!gate && this.env < .00002) {
        this.env = this.sag = this.click = 0
        this.active = false
        break
      }
      this.cabin += this.slide * (targetCabin - this.cabin)
      this.hood += this.slide * (targetHood - this.hood)
      this.sag *= this.sagDecay
      this.click *= this.clickDecay
      const detune = 1 + .016 * this.sag
      let extL, extR
      if (clio) {
        // Classic 1990s single-disc French Klaxon (435 Hz reedy electromagnetic disc).
        this.p1 += TAU * 435 * detune / rate
        if (this.p1 > TAU) this.p1 -= TAU
        const w = Math.sin(this.p1) + .54 * Math.sin(2 * this.p1) + .36 * Math.sin(3 * this.p1) + .18 * Math.sin(4 * this.p1)
        const air = this.buzz.tick(this.rand.next() * this.power) * (.04 + .20 * this.click)
        const s = drive(.96 * w + air)
        const tone = .34 * s + .44 * this.clioBell.tick(s) + .22 * this.clioReed.tick(s)
        const gain = .235 * this.env * (1 + .06 * this.hood)
        extL = gain * tone * 1.02
        extR = gain * tone * .98
      } else {
        this.p1 += TAU * 410 * detune / rate
        if (this.p1 > TAU) this.p1 -= TAU
        this.p2 += TAU * 515 * (1 + .012 * this.sag) / rate
        if (this.p2 > TAU) this.p2 -= TAU
        const w1 = Math.sin(this.p1) + .48 * Math.sin(2 * this.p1) + .28 * Math.sin(3 * this.p1) + .12 * Math.sin(4 * this.p1)
        const w2 = Math.sin(this.p2) + .46 * Math.sin(2 * this.p2) + .26 * Math.sin(3 * this.p2) + .11 * Math.sin(4 * this.p2)
        const air = this.buzz.tick(this.rand.next() * this.power) * (.045 + .22 * this.click)
        const a = drive(.92 * w1 + air)
        const b = drive(.88 * w2 + air)
        const rawA = .42 * a + .58 * this.lowBell.tick(a)
        const rawB = .40 * b + .60 * this.highBell.tick(b)
        const width = .16 - .09 * this.cabin
        const gain = .255 * this.env * (1 + .06 * this.hood)
        extL = gain * (rawA * (.5 + width) + rawB * (.5 - width))
        extR = gain * (rawA * (.5 - width) + rawB * (.5 + width))
      }
      this.glassL += this.glass * (extL - this.glassL)
      this.glassR += this.glass * (extR - this.glassR)
      const outL = extL + this.cabin * (.58 * this.glassL - extL)
      const outR = extR + this.cabin * (.58 * this.glassR - extR)
      this.biasL += this.dc * (outL - this.biasL)
      this.biasR += this.dc * (outR - this.biasR)
      const sumL = left[i] + outL - this.biasL, absL = Math.abs(sumL)
      left[i] = absL < .65 ? sumL : Math.sign(sumL) * (.65 + .22 * Math.tanh((absL - .65) / .22))
      const sumR = right[i] + outR - this.biasR, absR = Math.abs(sumR)
      right[i] = absR < .65 ? sumR : Math.sign(sumR) * (.65 + .22 * Math.tanh((absR - .65) / .22))
    }
  }
}
