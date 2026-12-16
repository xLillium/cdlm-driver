import {Band, Noise, TAU, clamp01, decay, pole} from './dsp.js'

// The same sidechain controls the stereo air bed and the HRTF terrace stem.
// Only sustained engine/tyre energy ducks the scene, never a single impact.
export class AirGain {
  constructor(rate) {
    this.attack = pole(2.4, rate)
    this.release = pole(.32, rate)
    this.value = this.target = 1
  }
  set(frame) {
    const load = frame?.park ? 0 : frame?.throttle ?? 0
    const speed = frame?.speed ?? 0
    this.target = 1 - .53 * clamp01(Math.max((load - .42) / .56, (speed - 16) / 28))
  }
  tick() {
    this.value += (this.target < this.value ? this.attack : this.release) * (this.target - this.value)
    return this.value
  }
}

// Start/end Hz, bend at mid-note, duration and following rest in ms, accent.
// Each singer picks a motif, register, tempo and position per breath.
const blackbird = [
  [[1570, 2040, 265, 168, 61, 1], [1860, 1480, -184, 145, 38, .82],
   [1680, 2230, 111, 121, 24, .93], [2390, 1940, 214, 87, 30, .71], [2120, 1690, -78, 201, 0, .75]],
  [[1830, 1520, 318, 221, 88, .9], [1490, 1820, -210, 156, 66, 1],
   [1930, 2410, 190, 113, 15, .81], [2170, 1950, -86, 62, 16, .64],
   [2030, 2480, 184, 97, 23, .6], [2240, 1740, 206, 117, 0, .57]]
]
const chiffchaff = [
  [[3710, 2810, 487, 78, 104, .93], [4120, 3280, -418, 84, 146, 1],
   [3750, 2820, 520, 83, 169, .83], [4120, 3510, -345, 91, 0, .77]],
  [[4260, 3430, -420, 91, 165, .87], [3730, 2820, 451, 88, 123, 1],
   [4140, 3300, -313, 96, 0, .92]]
]
const pigeon = [
  [[409, 456, 15, 174, 76, .68], [461, 449, 26, 355, 117, 1], [414, 384, -4, 195, 141, .7],
   [389, 363, 13, 189, 70, .8], [366, 339, 11, 253, 0, .6]]
]

class Singer {
  constructor(rate, seed, songs, start, pause, level, side) {
    this.rate = rate
    this.rand = new Noise(seed)
    this.songs = songs
    this.pause = pause
    this.level = level
    this.side = side
    this.wait = Math.floor(start * rate)
    this.left = this.right = this.phase = this.length = this.age = this.index = 0
    this.song = songs[0]
    this.tune = this.tempo = this.start = this.glide = this.bend = this.volume = this.rest = 0
    this.flutter = pole(38, rate)
    this.breath = 0
    this.syrinx = songs === pigeon ? null : new Band(2000, 1.8, rate)
    this.air = Math.sqrt(rate / 48000)
  }
  note() {
    const rand = this.rand
    if (!this.index) {
      this.song = this.songs[Math.floor((1 + rand.next()) * .5 * this.songs.length)]
      this.tune = 1 + .084 * rand.next()
      this.tempo = 1 + .18 * rand.next()
      const pan = this.side * .45 + .46 * rand.next()
      this.left = Math.sqrt(1 - pan)
      this.right = Math.sqrt(1 + pan)
    }
    const n = this.song[this.index++]
    this.start = n[0]
    this.glide = n[1] - n[0]
    this.bend = n[2]
    this.length = Math.ceil(n[3] * .001 * this.tempo * this.rate)
    this.volume = n[5] * this.level * (.91 + .14 * rand.next())
    this.rest = n[4] * .001 * this.tempo
    if (this.syrinx) {
      const centre = (this.start + .5 * this.glide + .63 * this.bend) * this.tune
      this.syrinx.tune(centre, 1.78, this.rate)
      this.attack = .16 + .067 * rand.next()
      this.trill = TAU * (this.songs === chiffchaff ? 24 : 15) * (1 + .23 * rand.next()) / this.rate
    }
    if (this.index === this.song.length) {
      this.index = 0
      this.rest += this.pause * (1 + .49 * rand.next())
    }
    this.age = 0
  }
  tick() {
    if (this.wait > 0) { this.wait--; return 0 }
    if (this.age >= this.length) this.note()
    const t = this.age++ / this.length
    const arc = 4 * t * (1 - t)
    this.breath += this.flutter * (this.rand.next() - this.breath)
    const hz = this.start + t * this.glide + arc * this.bend
    const tremolo = this.syrinx ? Math.sin(this.age * this.trill * (.85 + .21 * t) + 2.4 * this.breath) : Math.sin(t * 19)
    this.phase += TAU * hz * this.tune * (1 + .071 * this.breath + .009 * tremolo) / this.rate
    if (this.phase > TAU) this.phase -= TAU
    if (this.age === this.length) this.wait = Math.ceil(this.rest * this.rate)
    const tone = Math.sin(this.phase) + .094 * Math.sin(this.phase * 2 + this.breath)
    if (!this.syrinx) return this.volume * arc * (tone * (1 + this.breath) + .044 * this.rand.next())
    // Air precedes full voicing. The attack is short and the pressure
    // decays slowly as each note bends out of the singer's register.
    const env = Math.min(t / this.attack, 1, (1 - t) * 1.37)
    const pressure = env * env * (3 - 2 * env)
    const air = this.syrinx.tick(this.rand.next() * this.air)
    const voice = tone * (1 + 1.7 * this.breath + .053 * tremolo)
    return this.volume * (pressure * voice + env * air * (.54 - .27 * pressure))
  }
}

class Cricket {
  constructor(rate, seed, hz) {
    this.rate = rate
    this.rand = new Noise(seed)
    this.step = TAU * hz / rate
    this.damp = decay(.008, rate)
    this.wait = this.phase = this.pulses = this.energy = 0
  }
  tick() {
    if (--this.wait <= 0) {
      if (!this.pulses) this.pulses = this.rand.next() < 0 ? 3 : 4
      this.energy = .81 + .19 * this.rand.next()
      this.wait = this.rate * (--this.pulses ? .034 + .003 * this.rand.next() : .28 + .13 * this.rand.next())
    }
    this.energy *= this.damp
    if (this.energy < .001) return 0
    this.phase += this.step * (1 + .054 * this.energy + .017 * this.rand.next())
    if (this.phase > TAU) this.phase -= TAU
    return .024 * Math.sin(this.phase) * this.energy * (1 - this.energy)
  }
}

export class Countryside {
  constructor(rate) {
    this.birds = [
      new Singer(rate, 925, blackbird, .17, 5.3, .027, -1),
      new Singer(rate, 543, chiffchaff, 1.58, 4.1, .014, 1),
      new Singer(rate, 217, pigeon, 3.7, 21, .018, 1)
    ]
    this.left = new Cricket(rate, 792, 3640)
    this.right = new Cricket(rate, 377, 4210)
    this.l = this.r = 0
  }
  tick(rain, cabin, night, cover, canopy, gain) {
    const dry = gain * clamp01((.25 - rain) * 5) * (1 - .85 * cabin) * (1 - .87 * cover)
    const day = dry * clamp01((.25 - night) * 6) * (.52 + .69 * canopy)
    let l = 0, r = 0
    if (day > 0) {
      for (let i = 0; i < this.birds.length; i++) {
        const bird = this.birds[i], sample = day * bird.tick()
        l += bird.left * sample
        r += bird.right * sample
      }
    }
    const dusk = dry * clamp01((night - .35) * 3) * (.61 + .75 * canopy)
    if (dusk > 0) {
      const a = this.left.tick(), b = this.right.tick()
      l += dusk * (a + .36 * b)
      r += dusk * (b + .36 * a)
    }
    this.l = l
    this.r = r
  }
}
