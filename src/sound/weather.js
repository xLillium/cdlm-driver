import {Band, Noise, decay, pole} from './dsp.js'

class Rain {
  constructor(rate, seed) {
    this.rand = new Noise(seed)
    this.rate = rate
    this.power = Math.sqrt(rate / 48000)
    this.breeze = new Band(254, .71, rate)
    this.leaves = new Band(1360, .54, rate)
    this.sheet = new Band(2820, .81, rate)
    this.roof = new Band(561, 1.91, rate)
    this.glass = new Band(2040, 1.31, rate)
    this.mod = pole(.51, rate)
    this.tickRelease = decay(.0035, rate)
    this.big = decay(.0088, rate)
    this.drift = this.ticks = this.drops = 0
  }
  tick(rain, cabin, night, cover, canopy) {
    const air = this.rand.next() * this.power
    this.drift += this.mod * (air - this.drift)
    const wind = (.045 * this.breeze.tick(air) + (.006 + canopy * .014) * this.leaves.tick(air))
      * (.73 + this.drift * 39 + rain * .84) * (1 - night * .39) * (1 - .82 * cabin) * (1 - cover * .75)
    if (rain < .0002) return wind
    // A broad wash on the road, finer contacts on the glass, a few heavy
    // drops on the roof. A covered road still hears rain outside the portal.
    const u = this.rand.next(), x = this.rand.next() * this.power
    const hits = (108 + rain * 214) * rain * (1 - cover) / this.rate
    this.ticks = this.ticks * this.tickRelease + (u > 1 - 2 * hits ? .27 + x * x * .83 : 0)
    this.drops = this.drops * this.big + (u > 1 - .24 * hits ? .48 + x * x * .85 : 0)
    const sheet = this.sheet.tick(x + air * .7) * .043 * rain
    const glass = this.glass.tick(x * this.ticks) * (.049 + cabin * .014)
    const roof = this.roof.tick(x * this.drops) * (.092 + cabin * .146)
    return wind + sheet * (1 - cabin * .76) * (1 - .84 * cover) + (glass + roof) * rain
  }
}

export class Weather {
  constructor(rate) {
    this.l = new Rain(rate, 418)
    this.r = new Rain(rate, 572)
    this.pole = pole(3.21, rate)
    this.rain = this.cabin = this.night = this.cover = this.canopy = 0
  }
  set(frame) { this.target = frame }
  render(left, right) {
    const {rain, cabin, night, cover, canopy} = this.target
    for (let i = 0; i < left.length; i++) {
      this.rain += this.pole * (rain - this.rain)
      this.cabin += this.pole * (cabin - this.cabin)
      this.night += this.pole * (night - this.night)
      this.cover += this.pole * (cover - this.cover)
      this.canopy += this.pole * (canopy - this.canopy)
      left[i] = this.l.tick(this.rain, this.cabin, this.night, this.cover, this.canopy)
      right[i] = this.r.tick(this.rain, this.cabin, this.night, this.cover, this.canopy)
    }
  }
}
