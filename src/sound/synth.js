import {Motor} from './motor.js'
import {ClioMotor} from './clio-motor.js'
import {Horn} from './horn.js'
import {Road} from './road.js'
import {Strikes} from './strikes.js'
import {Weather} from './weather.js'
import {LifeEvents} from './life.js'
import {spatialVoices} from './sources.js'
import {Starter, WindowMotor} from './mechanisms.js'

// One sample clock for the motor, contact patches and weather. Each bus
// leaves the processor separately for gain control and spatial routing.
export class DriveSynth {
  constructor(rate) {
    this.motor = new Motor(rate)
    this.clio = new ClioMotor(rate)
    this.starter = new Starter(rate)
    this.windowL = new WindowMotor(rate, false)
    this.windowR = new WindowMotor(rate, true)
    this.horn = new Horn(rate)
    this.road = new Road(rate)
    this.strikes = new Strikes(rate)
    this.weather = new Weather(rate)
    this.life = new LifeEvents(rate)
    this.sources = spatialVoices(rate)
    this.active = false
    this.isClio = false
  }
  message(data) {
    switch (data.type) {
      case 'drive':
        this.isClio = data.car === 'clio'
        if (this.isClio) this.clio.set(data)
        else this.motor.set(data)
        this.starter.set(data)
        this.windowL.set(data.windowL)
        this.windowR.set(data.windowR)
        this.horn.set(data)
        this.road.set(data)
        this.weather.set(data)
        if (data.voices) for (let i = 0; i < this.sources.length; i++) {
          const voice = data.voices[i] ?? data.places?.[i - data.voices.length]
          if (voice) this.sources[i].set(voice, data)
        }
        this.active = true
        break
      case 'hit':
        if (!this.active) return
        if (data.kind === 'shift') {
          if (this.isClio) this.clio.shift(data.power)
          else this.motor.shift(data.power)
          this.strikes.hit(this.isClio ? 'clioShift' : 'shift', data.power, data.pan)
        } else if (data.kind === 'cup' || data.kind === 'bell' || data.kind === 'glass') {
          this.life.trigger(data.kind, data.power, data.pan)
        } else {
          this.strikes.hit(data.kind, data.power, data.pan)
        }
        break
      case 'life':
        if (!this.active) return
        this.life.trigger(data.kind, data.power, data.pan, data.gain, data.cutoff)
        break
      case 'horn':
        if (!data.on) this.horn.clear()
        break
      case 'stop':
        this.strikes.clear()
        this.starter.left = 0
        this.windowL.clear()
        this.windowR.clear()
        this.horn.clear()
        this.life.clear()
        this.active = false
        break
    }
  }
  render(out) {
    if (!this.active) return
    if (this.isClio) this.clio.render(out[0][0], out[0][1])
    else this.motor.render(out[0][0], out[0][1])
    if (this.starter.left) this.starter.add(out[0][0], out[0][1])
    this.horn.add(out[0][0], out[0][1])
    this.road.render(out[1][0], out[1][1])
    this.strikes.add(out[1][0], out[1][1])
    this.windowL.add(out[1][0], out[1][1])
    this.windowR.add(out[1][0], out[1][1])
    this.weather.render(out[2][0], out[2][1])
    this.life.add(out[2][0], out[2][1])
    for (let i = 3; i < out.length; i++) this.sources[i - 3].render(out[i][0])
  }
}
