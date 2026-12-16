import processor from './sound/processor.js?worker&url'
import {Mix} from './sound/mix.js'
import {Acoustics, spatialSources} from './sound/acoustics.js'

const foot = (sample, wet) => {
  if (wet > .34 && (sample.asphalt || sample.curb)) return 'splash'
  if (sample.gravel) return 'gravel'
  return sample.curb || sample.asphalt ? 'heel' : 'grass'
}

// Measure from the abutment behind the car so joining a drive mid-span
// keeps the same joints under the wheels in both directions.
function deckStation(deck, car) {
  const dx = car.x - deck.x, dz = car.z - deck.z
  const s = (dx * deck.dx + dz * deck.dz) / deck.len
  if (s < 0 || s > deck.len || Math.abs(dz * deck.dx - dx * deck.dz) > 5 * deck.len) return null
  const forward = -Math.sin(car.yaw) * deck.dx - Math.cos(car.yaw) * deck.dz
  return (forward > 0) !== (car.gear < 0) ? s : deck.len - s
}

export class SoundStage {
  constructor(settings) {
    this.settings = settings
    this.elapsed = 0
    this.enabled = this.playing = this.fault = false
    this.ctx = this.source = this.mix = null
    this.reset()
    this.frame = {type: 'drive', canopy: 0}
    this.footstep = {}
  }
  reset() {
    this.acoustics?.reset()
    this.half = this.walking = null
    this.blade = this.sweepDir = 0
    this.elapsed = 1
  }
  // Device negotiation can take a tenth of a second. Prepare a suspended
  // graph under the load screen and activate playback only on a user gesture.
  prepare(net) {
    if (net) this.acoustics = new Acoustics(net)
    if (this.ctx || this.fault || this.settings.mute) return
    if (!globalThis.AudioContext || !globalThis.AudioWorkletNode) {
      this.fail('AudioWorklet needs HTTPS or localhost')
      return
    }
    try {
      const ctx = this.ctx = new AudioContext({latencyHint: 'interactive'})
      this.needsGesture = ctx.state === 'suspended'
      this.ready = Promise.all([ctx.suspend(), this.install(ctx)]).catch(err => this.fail(err))
    } catch (err) { this.fail(err) }
  }
  start() {
    if (this.fault || this.settings.mute || document.hidden) return
    this.prepare()
    if (!this.playing || !this.ctx || this.resuming) return
    if (this.needsGesture && navigator.userActivation && !navigator.userActivation.hasBeenActive) return
    if (this.ctx.state !== 'running' || this.suspending) {
      this.resuming = this.ctx.resume().then(() => { this.needsGesture = false })
        .catch(err => this.fail(err)).finally(() => { this.resuming = null })
    }
  }
  async install(ctx) {
    await ctx.audioWorklet.addModule(processor)
    if (ctx !== this.ctx) return
    const channels = [2, 2, 2, ...spatialSources.map(() => 1)]
    const node = new AudioWorkletNode(ctx, 'rive37', {
      numberOfInputs: 0, numberOfOutputs: channels.length, outputChannelCount: channels
    })
    node.onprocessorerror = () => this.fail('The audio processor stopped')
    this.source = node
    this.mix = new Mix(ctx, node, this.settings.quality !== 'performance')
    this.mix.output.connect(ctx.destination)
    this.sync()
  }
  fail(err) {
    this.fault = err?.message || String(err)
    console.warn('Sound unavailable', this.fault)
    this.dispose()
  }
  dispose() {
    clearTimeout(this.silence)
    this.source?.port.close()
    this.source?.disconnect()
    this.ctx?.close().catch(() => {})
    this.ctx = this.source = this.mix = null
    this.playing = false
  }
  enable(on) {
    this.enabled = on
    this.sync()
  }
  sync() {
    this.playing = this.enabled && !document.hidden && !this.settings.mute
    if (this.playing && !this.ctx && navigator.userActivation?.isActive) this.start()
    if (!this.mix) return
    this.mix.route(this.settings.audio, this.playing)
    clearTimeout(this.silence)
    this.reset()
    if (this.playing) {
      this.start()
    } else {
      this.silence = setTimeout(() => {
        if (this.playing || !this.ctx) return
        this.source.port.postMessage({type: 'stop'})
        if (this.ctx.state === 'running' || this.resuming) {
          this.suspending = this.ctx.suspend().catch(() => {}).finally(() => { this.suspending = null })
        }
      }, 95)
    }
  }
  hit(kind, power = 1, pan = 0) {
    if (kind === 'reset') { this.reset(); return }
    if (this.playing && this.source) this.source.port.postMessage({type: 'hit', kind, power, pan})
  }
  update(game, dt) {
    if (!this.source || !this.playing || this.ctx.state !== 'running') return
    this.elapsed += dt
    if (this.elapsed < .024) {
      this.acoustics.overhead(game.focus, game.stage.camera.position, dt)
      return
    }
    const {car, cam, walk, stage, model, net} = game, f = this.frame
    const park = walk.active, cabin = !!car.cockpit
    f.speed = park ? 0 : Math.abs(car.speed)
    f.wheelbase = car.car.base
    f.throttle = car.throttle
    f.rpm = car.rpm
    f.reverse = car.gear < 0
    f.cabin = +cabin
    f.hood = +(!park && cam.mode === 1)
    f.park = park
    f.skid = park ? 0 : car.skid
    f.rough = car.rough
    f.cobbles = f.bridge = 0
    for (let i = 0; i < 4; i++) {
      if (car.wheels[i]?.bridge) f.bridge += .25
      if (car.wheels[i]?.cobbles) f.cobbles += .25
    }
    f.deckStation = f.bridge > .5 && net.deck ? deckStation(net.deck, car) : null
    f.rain = stage.rain
    f.night = stage.hour
    f.wet = stage.wetness
    f.cover = stage.shower.shelter
    const blade = model.glass?.swept || 0, sweep = blade - this.blade
    f.blade = blade
    f.sweep = Math.min(1, Math.abs(sweep) / (this.elapsed * 3.64))
    if (Math.abs(sweep) > .0001) {
      if (cabin && this.sweepDir * sweep < 0) this.hit('wiper', .68, blade * .85 - .44)
      this.sweepDir = Math.sign(sweep)
    }
    this.blade = blade
    if (this.walking !== null && park !== this.walking) this.hit('door', .78, -.58)
    this.walking = park
    const half = park ? Math.floor(walk.figure.phase * 2) : null
    if (half !== null && this.half !== null && half !== this.half && walk.speed > .24) {
      const ground = net.sample(walk.x, walk.z, walk.y, this.footstep)
      this.hit(foot(ground, stage.wetness), Math.min(1, .41 + .13 * walk.speed), half ? .24 : -.24)
    }
    this.half = half
    this.acoustics.update(game, f, this.elapsed, dt)
    this.mix.position(f)
    this.source.port.postMessage(f)
    this.elapsed = 0
  }
}
