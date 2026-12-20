import {clamp01} from './dsp.js'

// A lowered pane admits more sound near the driver's ear. A swung door
// exposes the whole aperture, including the space below the waist rail.
function opening(door, glass) {
  const gap = Math.sin(clamp01(door || 0) * Math.PI * .5)
  return gap + (1 - gap) * .79 * Math.sqrt(clamp01(glass || 0))
}

export function cabinSeal(car, frame) {
  const left = car?.cockpit ? opening(car.doorOpen, car.windowOpen) : 0
  const right = car?.cockpit ? opening(car.passengerDoorOpen, car.passengerWindowOpen) : 0
  if (frame) frame.gap = left - right
  return car?.cockpit ? clamp01(1 - .66 * left - .34 * right) : 0
}

class Side {
  constructor(pan) {
    this.pan = pan
    this.latched = true
    this.glass = this.direction = 0
  }
  update(door = 0, glass = 0, dt, sound, armed) {
    // The pawl only releases once, even when the hinge reverses part-way.
    if (!armed) this.latched = door < .014
    else if (door > .014 && this.latched) {
      sound.hit('latch', .86, this.pan)
      this.latched = false
    } else if (door < .004 && !this.latched) {
      sound.hit('door', .78, this.pan)
      this.latched = true
    }
    const speed = armed ? (glass - this.glass) / dt : 0
    const dir = Math.abs(speed) > .003 ? Math.sign(speed) : 0
    if (dir && dir !== this.direction) sound.hit('switch', .57, this.pan)
    if (armed && this.direction && !dir && (glass < .01 || glass > .99)) {
      sound.hit('gasket', glass < .01 ? .78 : .51, this.pan)
    }
    this.glass = glass
    this.direction = dir
    return dir * clamp01(Math.abs(speed))
  }
}

// Main-thread edges belong to the animation, never to the render quantum or
// an input event. Re-arm from the live pose after a pause, mute or teleport.
export class CabinCues {
  left = new Side(-.58)
  right = new Side(.58)
  reset() {
    this.armed = false
    this.phase = null
  }
  update(game, frame, dt, sound) {
    const {car, boarding, walk} = game
    frame.cabin = cabinSeal(car, frame)
    frame.windowL = this.left.update(car.doorOpen, car.windowOpen, dt, sound, this.armed)
    frame.windowR = this.right.update(car.passengerDoorOpen, car.passengerWindowOpen, dt, sound, this.armed)
    frame.ignition = !walk.active && car.ignition !== false
    // A held ignition switch or resuming partway through a start must
    // never make the starter engage twice.
    frame.start = !!this.armed && frame.ignition && !this.ignition
    if (this.armed && this.ignition !== frame.ignition) sound.hit('key', .77, .12)
    if (this.armed && game.lightSwitch != null && game.lightSwitch !== this.lights) {
      sound.hit('switch', .58, -.12)
    }
    this.lights = game.lightSwitch
    const lit = car.hazardBlink > .5
    if (this.armed && this.hazards && car.hazards && lit !== this.lit && !walk.active) {
      sound.hit('relay', lit ? .68 : .43, .14)
    }
    this.hazards = car.hazards
    this.lit = lit
    this.ignition = frame.ignition
    this.armed = true

    // Boarding phase runs from seated to standing and backwards. On the
    // return, the soles leave the pavement and the seat takes the weight.
    const p = boarding?.active ? boarding.phase : null
    if (p != null && this.phase != null) {
      if (this.phase < .46 && p >= .46) sound.hit('heel', .7, -.47)
      if (this.phase < .67 && p >= .67) sound.hit('heel', .6, -.22)
      if (this.phase >= .47 && p < .47) sound.hit('seat', .64, -.21)
    }
    this.phase = p
  }
}
