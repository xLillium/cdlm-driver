import {Band, Noise, TAU, clamp01, decay, drive, pole} from './dsp.js'

// Measure the leading axle's phase within the 24 m bridge bays in the actual
// direction of motion (forward or reverse, northbound or southbound) so audio
// joints stay locked to chassis-feel.js even when deck.len is not a multiple of 24.
export function deckPhase(deck, car, out = null) {
  const dx = car.x - deck.x, dz = car.z - deck.z
  const s = (dx * deck.dx + dz * deck.dz) / deck.len
  if (s < 0 || s > deck.len || Math.abs(dz * deck.dx - dx * deck.dz) > 5 * deck.len) return null
  const forward = -Math.sin(car.yaw) * deck.dx - Math.cos(car.yaw) * deck.dz
  const move = Math.abs(car.speed) > .05 ? (car.speed > 0 ? 1 : -1) : (car.gear < 0 ? -1 : 1)
  const dir = forward * move >= 0 ? 1 : -1
  const halfBase = .5 * (car.car?.base ?? 2.613) * Math.abs(forward) / deck.len
  const lead = dir > 0 ? s + halfBase : -(s - halfBase)
  const phase = ((lead % 24) + 24) % 24
  if (out) { out.phase = phase; out.dir = dir; return out }
  return {phase, dir}
}

// Both axles read the same irregular rows of granite at different stations.
// The rear tyre reaches a given joint even if speed changed in between.
class Setts {
  constructor(seed) {
    this.rand = new Noise(seed)
    this.next = .03
  }
  cross(distance) {
    if (distance < this.next) return 0
    this.next += .174 + .033 * this.rand.next()
    return .84 + .51 * this.rand.next()
  }
}

class Contact {
  constructor(rate, seed, side) {
    this.rand = new Noise(seed)
    this.rate = rate
    this.side = side
    this.front = new Setts(seed + 13)
    this.rear = new Setts(seed + 13)
    this.power = Math.sqrt(rate / 48000)
    this.tyre = new Band(176 + 11 * side, .86, rate)
    this.drum = new Band(81 - 4 * side, 1.24, rate)
    this.sill = new Band(159 + 9 * side, 1.8, rate)
    this.rim = new Band(516 + 33 * side, 1.15, rate)
    this.steel = new Band(118 + 2 * side, 5.2, rate)
    this.girder = new Band(69, 3.8, rate)
    this.cable = new Band(264 + side * 17, 15, rate)
    this.grit = new Band(1840, .66, rate)
    this.wake = new Band(3460, .6, rate)
    this.jet = new Band(1180, .79, rate)
    this.wind = new Band(349, .54, rate)
    this.rubber = new Band(924 + 73 * side, 3.18, rate)
    this.screen = new Band(351, 2.36, rate)
    this.lip = new Band(983 + side * 71, 2, rate)
    this.flex = new Band(223 + side * 14, 2.16, rate)
    this.bladeNoise = new Noise(seed + 317)
    this.flipDecay = decay(.014, rate)
    this.release = decay(.00089, rate)
    this.strain = this.slip = this.flip = 0
    this.grip = .75
    this.body = pole(488, rate)
    this.flutter = pole(21, rate)
    this.randomPitch = pole(68, rate)
    this.fall = decay(.0021, rate)
    this.bounce = decay(.0046, rate)
    this.kick = decay(.0014, rate)
    this.stone = this.joint = this.chatter = 0
    this.dc = pole(24, rate)
    this.mean = 0
    this.whistle = this.swirl = this.phase = this.drift = 0
    this.pulse = this.felt = this.pitch = 0
  }
  tick(v, road, base, joint) {
    const {speed, skid, rough, cobbles, wet, bridge, cabin, sweep, blade, distance} = road
    const rand = this.rand, rate = this.rate
    const noise = rand.next() * this.power, noise2 = rand.next() * this.power
    this.swirl += this.flutter * (noise - this.swirl)
    const wind = this.wind.tick(noise) * (.79 + this.swirl * 3.8) * v * v
    const front = this.front.cross(distance), rear = this.rear.cross(distance - base)
    const loose = rand.next() > 1 - 9 * speed / rate ? rough * (1.19 + .81 * rand.next()) : 0
    this.stone = this.stone * this.kick + loose
    this.pulse = this.pulse * this.fall + cobbles * (front + .79 * rear) + .64 * loose
    this.chatter = this.chatter * this.bounce + cobbles * (rear + .46 * front)
    const roll = this.tyre.tick(noise2) * (1 + .42 * rough)
    const deck = this.drum.tick(noise + .38 * this.pulse)
    const hard = this.grit.tick(noise2 + this.stone * (1.4 + .91 * noise))
    const dry = (.31 + .15 * bridge) * roll + (.19 + .28 * bridge + .47 * rough + .19 * cobbles) * deck
    const coarse = (.039 + .075 * rough) * hard + .26 * this.sill.tick(this.chatter)
      + .123 * this.rim.tick(this.pulse + .43 * noise2 * this.chatter)
    // Both contact patches excite the same deck span, with short, different
    // metal transients at each wheel. Cable song builds with air speed.
    this.joint = this.joint * this.bounce + joint
    const knock = this.joint * (4.4 + 1.15 * noise)
    const steel = .57 * this.girder.tick(knock + .52 * bridge * v * noise)
      + .36 * this.steel.tick(knock + .78 * bridge * v * noise2)
    const wire = this.cable.tick(noise) * (.38 + 2.3 * this.swirl) * bridge * v * v
    this.drift += this.flutter * .165 * (noise2 - this.drift)
    const spray = wet * (this.wake.tick(noise + .38 * noise2) * (.089 + .059 * v + .74 * this.drift)
      + this.jet.tick(noise2) * (.084 + 1.8 * this.drift + .48 * this.swirl))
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
    const exterior = .138 * wind + v * (dry + coarse + spray) + steel + wire + friction
    this.felt += this.body * (exterior - this.felt)
    let wipe = 0
    if (sweep > .0001 || this.flip > .0001) {
      // The rubber loads with distance travelled. Each small release
      // excites the edge independently on the two halves of the glass.
      this.strain += sweep * (294 + 22 * this.side) / rate
      if (this.strain >= this.grip) {
        this.strain -= this.grip
        this.slip = this.grip
        this.grip = .91 + .58 * this.bladeNoise.next()
      }
      this.slip *= this.release
      this.flip *= this.flipDecay
      const edge = this.lip.tick(noise * (.78 + 1.65 * this.slip) + .68 * this.slip)
      const turn = this.flex.tick(this.flip * (.83 + 1.18 * noise2))
      const hiss = (.178 * this.screen.tick(noise2) + .093 * edge) * sweep
      wipe = (hiss * (1 + 2.6 * this.swirl) + .22 * turn) * (1 + .53 * this.side * (blade - .5))
    }
    const out = .57 * drive(1.71 * (exterior + cabin * (.73 * this.felt - .94 * exterior + wipe)))
    this.mean += this.dc * (out - this.mean)
    return out - this.mean
  }
}

export class Road {
  constructor(rate, seed = 891) {
    this.sides = [new Contact(rate, seed, -1), new Contact(rate, seed + 715, 1)]
    this.track = pole(8, rate)
    this.tread = pole(11, rate)
    this.cabin = this.speed = this.skid = this.sweep = 0
    this.rough = this.cobbles = this.wet = this.bridge = 0
    this.distance = this.blade = 0
    this.direction = 0
    this.span = -1
    this.deckDir = 0
    this.rate = rate
    this.target = null
  }
  set(frame) {
    // Sample the measured blade travel, not the audio block boundary.
    // The soft blade flip sits underneath the linkage sound in Strikes.
    const travel = (frame.blade ?? 0) - (this.target?.blade ?? 0)
    if (Math.abs(travel) > .0001) {
      if (frame.cabin && travel * this.direction < 0 && (frame.blade < .13 || frame.blade > .87)) {
        const pressure = frame.blade > .5 ? .68 : .86
        for (const side of this.sides) side.flip = pressure * (1 + .16 * side.bladeNoise.next())
      }
      this.direction = Math.sign(travel)
    }
    const phase = frame.deckPhase
    const station = frame.deckStation
    const base = frame.wheelbase ?? 2.613
    if (frame.bridge <= .5) {
      this.span = -1
      this.deckDir = 0
    } else if (phase != null) {
      const dir = frame.deckDir || 0
      const delta = this.span < 0 ? 24 : ((phase - this.span + 36) % 24) - 12
      if (this.span < 0 || (dir && this.deckDir && dir !== this.deckDir) || Math.abs(delta) > 3) {
        // Re-anchor on entry, travel reversal or a teleport.
        this.span = phase
      } else if (Math.abs(delta) > .25 && this.span > base + 1 && this.span < 23 && phase > base + 1 && phase < 23) {
        // Gently pull back slow sample-clock drift away from both axle triggers.
        this.span = phase
      }
      this.deckDir = dir
    } else if (this.span < 0 || frame.reverse !== this.target?.reverse ||
        Math.abs(station - this.target?.deckStation) > 8) {
      // Backward-compatible station anchor for callers without deckPhase.
      this.span = station == null ? 22.5 : ((station + .5 * base) % 24 + 24) % 24
    }
    this.target = frame
  }
  render(left, right) {
    const {speed, skid, rough, cobbles, wet, bridge, cabin, sweep, blade = .5, wheelbase = 2.613} = this.target
    const step = speed / this.rate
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
      this.blade += this.tread * (blade - this.blade)
      const v = clamp01(this.speed / (14 + .72 * this.speed))
      this.distance += step
      let joint = 0
      if (this.span >= 0) {
        const last = this.span
        this.span += step
        if (this.span >= 24) { this.span -= 24; joint = 1 }
        else if (last < wheelbase && this.span >= wheelbase) joint = .81
        joint *= .88 * v
      }
      left[i] = a.tick(v, this, wheelbase, joint)
      right[i] = b.tick(v, this, wheelbase, joint)
    }
  }
}
