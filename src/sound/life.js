import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'
import {cabinSeal} from './cabin.js'

// Spatial hearing envelopes (metres) shared by SoundStage / Acoustics.
// Market/café cues stay intimate; tennis rally cues carry cleanly across the court.
export const lifeRanges = {
  cup:    {near: 5.5, range: 28},
  crate:  {near: 6.5, range: 32},
  racket: {near: 11,  range: 72},
  bounce: {near: 9.5, range: 58}
}

// Restrained per-kind cooldowns (seconds) so rapid triggers never stack harshly.
const cooldowns = {cup: .28, crate: .32, racket: .18, bounce: .16, glass: .12, bell: .2}

class LifeVoice {
  constructor(rate, seed) {
    this.rate = rate
    this.rand = new Noise(seed)
    this.scale = Math.sqrt(rate / 48000)
    this.bandA = new Band(1000, 1, rate)
    this.bandB = new Band(2400, 1, rate)
    this.life = 0
    this.lp1 = this.lp2 = 0
    this.cut = 1
    this.left = this.right = 0
    this.kind = ''
    this.level = 0
    this.p1 = this.p2 = this.p3 = 0
    this.w1 = this.w2 = this.w3 = 0
    this.bend = 0
    this.e1 = this.e2 = this.e3 = this.eNoise = 0
    this.d1 = this.d2 = this.d3 = this.dNoise = 0
    this.delay = 0
    this.second = 0
    this.rise = 0
    this.riseStep = 0
  }
  trigger(kind, power, pan, gain, cutoff) {
    const r = this.rate
    const p = clamp01(power)
    const g = clamp01(gain)
    const jitter = 1 + .055 * this.rand.next()
    const levelJitter = 1 + .05 * this.rand.next()
    const clampedPan = Math.max(-.88, Math.min(.88, pan))
    // Equal-power stereo law matching Strikes.
    this.left = Math.sqrt(.5 * (1 - clampedPan))
    this.right = Math.sqrt(.5 * (1 + clampedPan))
    this.cut = pole(Math.max(240, 11000 * clamp01(cutoff)), r)
    this.lp1 = this.lp2 = 0
    this.kind = kind
    this.p1 = this.p2 = this.p3 = 0
    this.delay = 0
    this.second = 0
    this.bend = 0
    this.rise = 1
    this.riseStep = 0

    if (kind === 'bell' || kind === 'glass') {
      // Short bright glass tap or a desk bell with a slowly beating rim.
      const bell = kind === 'bell'
      const hz = (bell ? 1260 : 3060) * jitter
      this.level = (bell ? .097 : .076) * (.42 + .58 * p) * g * levelJitter
      this.w1 = TAU * hz / r
      this.w2 = TAU * (bell ? hz + 5.2 : hz * 1.41) / r
      this.w3 = this.w1 * (bell ? 2.64 : 1.96)
      this.e1 = 1; this.e2 = .41; this.e3 = .32; this.eNoise = .5
      this.d1 = decay(bell ? .237 : .038, r)
      this.d2 = decay(bell ? .17 : .023, r)
      this.d3 = decay(bell ? .088 : .016, r)
      this.dNoise = decay(.0026, r)
      this.bandA.tune(2280 * jitter, 1.7, r)
      this.bandB.tune(644 * jitter, 1.2, r)
      this.life = Math.ceil((bell ? 1.8 : .3) * r)
    } else if (kind === 'cup') {
      // Porcelain cup-on-saucer clink: three inharmonic ceramic partials + brief
      // glaze contact tap + subtle secondary settle rock ~38 ms later.
      const f0 = 2340 * jitter
      this.level = .14 * (.42 + .58 * p) * g * levelJitter
      this.w1 = TAU * f0 / r
      this.w2 = TAU * (f0 * 1.485) / r
      this.w3 = TAU * (f0 * 2.195) / r
      this.e1 = 1; this.e2 = .62; this.e3 = .34; this.eNoise = .48
      this.d1 = decay(.046, r)
      this.d2 = decay(.034, r)
      this.d3 = decay(.021, r)
      this.dNoise = decay(.0032, r)
      this.bandA.tune(Math.min(f0 * 1.8, r * .4), 2.1, r)
      this.bandB.tune(Math.min(f0 * .78, r * .38), 1.4, r)
      this.delay = Math.round((.036 + .007 * Math.abs(this.rand.next())) * r)
      this.second = .34
      this.life = Math.ceil(.36 * r)
    } else if (kind === 'crate') {
      // Soft wooden crate set-down + brief canvas/fibrous rustle.
      const f0 = 138 * jitter
      this.level = .175 * (.4 + .6 * p) * g * levelJitter
      this.w1 = TAU * f0 / r
      this.w2 = TAU * (f0 * 2.64) / r
      this.w3 = 0
      this.e1 = 1; this.e2 = .48; this.e3 = 0; this.eNoise = .72
      this.d1 = decay(.042, r)
      this.d2 = decay(.02, r)
      this.d3 = 0
      this.dNoise = decay(.058, r)
      this.bandA.tune(860 * jitter, 1.05, r)
      this.bandB.tune(1480 * jitter, 1.35, r)
      this.rise = 0
      this.riseStep = 1 / Math.max(1, Math.round(.012 * r))
      this.delay = Math.round((.046 + .008 * Math.abs(this.rand.next())) * r)
      this.second = .42
      this.life = Math.ceil(.44 * r)
    } else if (kind === 'racket') {
      // Strung tennis racket strike: taut stringbed ping with slight downward pitch
      // sweep + damped hoop thump + crisp felt-on-strings snap.
      const f0 = 472 * jitter
      this.level = .24 * (.38 + .62 * p) * g * levelJitter
      this.w1 = TAU * f0 / r
      this.w2 = TAU * (f0 * 1.54) / r
      this.w3 = TAU * (168 * jitter) / r
      this.bend = .13
      this.e1 = 1; this.e2 = .52; this.e3 = .74; this.eNoise = .85
      this.d1 = decay(.056, r)
      this.d2 = decay(.034, r)
      this.d3 = decay(.023, r)
      this.dNoise = decay(.0095, r)
      this.bandA.tune(1950 * jitter, 1.4, r)
      this.bandB.tune(820 * jitter, 1.1, r)
      this.life = Math.ceil(.42 * r)
    } else {
      // Pressurized tennis ball bounce on hard court: hollow rubber-air pop +
      // short court-grit felt tap, softer and more grounded than a racket hit.
      const f0 = 258 * jitter
      this.level = .185 * (.4 + .6 * p) * g * levelJitter
      this.w1 = TAU * f0 / r
      this.w2 = TAU * (f0 * 1.82) / r
      this.w3 = 0
      this.bend = .09
      this.e1 = 1; this.e2 = .28; this.e3 = 0; this.eNoise = .62
      this.d1 = decay(.026, r)
      this.d2 = decay(.014, r)
      this.d3 = 0
      this.dNoise = decay(.0085, r)
      this.bandA.tune(1180 * jitter, 1.25, r)
      this.bandB.tune(480 * jitter, 1.4, r)
      this.life = Math.ceil(.22 * r)
    }
  }
  add(left, right) {
    const n = Math.min(left.length, this.life)
    this.life -= n
    const kind = this.kind
    for (let i = 0; i < n; i++) {
      if (this.delay > 0 && --this.delay === 0) {
        this.e1 += this.second * .75
        this.e2 += this.second * .6
        this.eNoise += this.second * .45
      }
      const x = this.rand.next() * this.scale
      let raw = 0
      if (kind === 'cup' || kind === 'bell' || kind === 'glass') {
        this.p1 += this.w1
        this.p2 += this.w2
        this.p3 += this.w3
        const ring = this.e1 * Math.sin(this.p1)
          + this.e2 * Math.sin(this.p2)
          + this.e3 * Math.sin(this.p3)
        const tap = this.bandA.tick(x * this.eNoise) * 1.35 + this.bandB.tick(x * this.eNoise) * .45
        raw = ring * .58 + tap * .52
      } else if (kind === 'crate') {
        this.p1 += this.w1
        this.p2 += this.w2
        if (this.rise < 1) this.rise = Math.min(1, this.rise + this.riseStep)
        const wood = this.e1 * Math.sin(this.p1) * .68 + this.e2 * Math.sin(this.p2) * .38
        const brush = (this.bandA.tick(x) * .85 + this.bandB.tick(x) * .55) * this.eNoise * this.rise
        raw = wood + brush * .95
      } else if (kind === 'racket') {
        const sweep = 1 + this.bend * this.e3
        this.p1 += this.w1 * sweep
        this.p2 += this.w2 * sweep
        this.p3 += this.w3
        const strings = this.e1 * Math.sin(this.p1) * .72 + this.e2 * Math.sin(this.p2) * .38
        const hoop = this.e3 * Math.sin(this.p3) * .62
        const snap = (this.bandA.tick(x) * 1.15 + this.bandB.tick(x) * .55) * this.eNoise
        raw = strings + hoop + snap * .68
      } else {
        const sweep = 1 + this.bend * this.e1
        this.p1 += this.w1 * sweep
        this.p2 += this.w2
        const pop = this.e1 * Math.sin(this.p1) * .78 + this.e2 * Math.sin(this.p2) * .26
        const grit = (this.bandA.tick(x) * .95 + this.bandB.tick(x) * .6) * this.eNoise
        raw = pop + grit * .58
      }
      this.e1 *= this.d1
      this.e2 *= this.d2
      this.e3 *= this.d3
      this.eNoise *= this.dNoise

      const shaped = this.level * drive(raw)
      this.lp1 += this.cut * (shaped - this.lp1)
      this.lp2 += this.cut * (this.lp1 - this.lp2)
      left[i] += this.lp2 * this.left
      right[i] += this.lp2 * this.right
    }
    if (this.life === 0) this.lp1 = this.lp2 = 0
  }
}

export class LifeEvents {
  constructor(rate) {
    this.pool = Array.from({length: 4}, (_, i) => new LifeVoice(rate, 4129 + i * 2971))
    this.cool = Object.create(null)
    this.rate = rate
    this.time = this.index = 0
  }
  clear() {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].life = 0
      this.pool[i].lp1 = this.pool[i].lp2 = 0
    }
    for (const kind in this.cool) this.cool[kind] = 0
  }
  trigger(kind, power = 1, pan = 0, gain = 1, cutoff = 1) {
    if (!Object.hasOwn(cooldowns, kind) || gain <= .0005 || this.cool[kind] > this.time) return false
    this.cool[kind] = this.time + this.rate * cooldowns[kind]
    let pick = this.index
    for (let i = 0; i < this.pool.length; i++) {
      const k = (this.index + i) % this.pool.length
      if (this.pool[k].life < this.pool[pick].life) pick = k
    }
    this.pool[pick].trigger(kind, Math.abs(power), pan, gain, cutoff)
    this.index = (pick + 1) % this.pool.length
    return true
  }
  add(left, right) {
    this.time += left.length
    for (let i = 0; i < this.pool.length; i++) {
      const v = this.pool[i]
      if (v.life > 0) v.add(left, right)
    }
  }
}

// Main-thread consumer for game.residents.sounds ({serial,kind,x,y,z,power}).
// Enforces zero pre-unlock/reset/pause/mute/traffic-off replay and reuses one
// message object with zero per-tick allocations.
export class LifeCueTracker {
  msg = {type: 'life', kind: '', power: 1, pan: 0, gain: 0, cutoff: 1}
  serial = 0
  armed = false
  reset() {
    this.armed = false
  }
  poll(game, acoustics, port, live) {
    const sounds = game?.residents?.sounds
    if (!sounds) return false
    const active = !!(live && port && game.state === 'play'
      && game.settings?.traffic && !game.settings?.mute && !game.visits?.active)
    if (!active) {
      this.serial = sounds.serial
      this.armed = false
      return false
    }
    if (!this.armed) {
      this.serial = sounds.serial
      this.armed = true
      return false
    }
    if (sounds.serial === this.serial) return false
    this.serial = sounds.serial
    if (sounds.serial <= 0) return false
    const spec = lifeRanges[sounds.kind]
    if (!spec || !acoustics) return false
    const msg = this.msg
    if (!acoustics.cue(game.stage.camera, sounds.x, sounds.y, sounds.z, spec.near, spec.range, cabinSeal(game.car), msg)) return false
    msg.kind = sounds.kind
    msg.power = Number.isFinite(sounds.power) ? sounds.power : 1
    port.postMessage(msg)
    return true
  }
}
