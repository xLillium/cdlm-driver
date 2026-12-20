import {Band, Noise, decay, pole} from './dsp.js'
import {AirGain, Countryside} from './ambience.js'

class Rain {
  constructor(rate, seed) {
    this.rand = new Noise(seed)
    this.rate = rate
    this.power = Math.sqrt(rate / 48000)
    this.breeze = new Band(254, .71, rate)
    this.leaves = new Band(1360, .54, rate)
    this.sheet = new Band(2820, .81, rate)
    this.roof = new Band(428, 2.44, rate)
    this.panel = new Band(179, 2.12, rate)
    this.glass = new Band(2140 + seed % 173, 2.78, rate)
    this.rim = new Band(3470, 3.73, rate)
    this.mod = pole(.51, rate)
    this.tickRelease = decay(.0026, rate)
    this.big = decay(.012, rate)
    this.drift = this.ticks = this.drops = 0
  }
  tick(rain, cabin, night, cover, canopy, gain) {
    const air = this.rand.next() * this.power
    this.drift += this.mod * (air - this.drift)
    const wind = (.056 * this.breeze.tick(air) + (.009 + canopy * .016) * this.leaves.tick(air))
      * (.79 + this.drift * 32 + rain * .76) * (1 - night * .35) * (1 - .82 * cabin) * (1 - cover * .75) * gain
    if (rain < .0002) return wind
    // A broad wash on the road, finer contacts on the glass, a few heavy
    // drops on the roof. A covered road still hears rain outside the portal.
    const u = this.rand.next(), x = this.rand.next() * this.power
    const hits = (64 + rain * 149) * rain * (1 - cover) / this.rate
    const tap = u > 1 - 2 * hits ? .32 + .81 * this.rand.next() ** 2 : 0
    const drop = u < -1 + .43 * hits ? .42 + .83 * this.rand.next() ** 2 : 0
    this.ticks = this.ticks * this.tickRelease + tap
    this.drops = this.drops * this.big + drop
    const sheet = this.sheet.tick(x + air * .7) * .063 * rain
    const glass = this.glass.tick(x * this.ticks + tap * 1.56) + .64 * this.rim.tick(air * this.ticks + tap)
    const roof = this.roof.tick(x * this.drops) + .92 * this.panel.tick(air * this.drops + drop)
    return wind + sheet * (1 - cabin * .79) * (1 - .84 * cover)
      + (glass * (.052 + .104 * cabin) + roof * (.091 + .165 * cabin)) * rain
  }
}

export class Weather {
  constructor(rate) {
    this.l = new Rain(rate, 418)
    this.r = new Rain(rate, 572)
    this.life = new Countryside(rate)
    this.air = new AirGain(rate)
    this.pole = pole(3.21, rate)
    this.rain = this.cabin = this.gap = this.night = this.cover = this.canopy = 0
  }
  set(frame) {
    this.target = frame
    this.air.set(frame)
  }
  render(left, right) {
    const {rain, cabin, gap = 0, night, cover, canopy} = this.target
    for (let i = 0; i < left.length; i++) {
      this.rain += this.pole * (rain - this.rain)
      this.cabin += this.pole * (cabin - this.cabin)
      this.gap += this.pole * (gap - this.gap)
      this.night += this.pole * (night - this.night)
      this.cover += this.pole * (cover - this.cover)
      this.canopy += this.pole * (canopy - this.canopy)
      const gain = this.air.tick()
      this.life.tick(this.rain, this.cabin, this.night, this.cover, this.canopy, gain)
      // The road-side rain wash enters first at the open window. Blend a
      // little of each aperture into the other ear across the cabin.
      left[i] = this.l.tick(this.rain, this.cabin - .22 * this.gap, this.night, this.cover, this.canopy, gain) + this.life.l
      right[i] = this.r.tick(this.rain, this.cabin + .48 * this.gap, this.night, this.cover, this.canopy, gain) + this.life.r
    }
  }
}
