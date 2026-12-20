import processor from './sound/processor.js?worker&url'
import {Mix} from './sound/mix.js'
import {Acoustics, spatialSources} from './sound/acoustics.js'
import {deckPhase} from './sound/road.js'
import {LifeCueTracker} from './sound/life.js'
import {CabinCues} from './sound/cabin.js'

const foot = (sample, wet) => {
  if (wet > .34 && (sample.asphalt || sample.curb)) return 'splash'
  if (sample.gravel) return 'gravel'
  return sample.curb || sample.asphalt ? 'heel' : 'grass'
}

export class SoundStage {
  constructor(settings) {
    this.settings = settings
    this.elapsed = 0
    this.enabled = this.playing = this.fault = false
    this.ctx = this.source = this.mix = null
    this.cabin = new CabinCues()
    this.reset()
    this.frame = {type: 'drive', car: 'rive', canopy: 0, horn: false, deckPhase: null, deckDir: 0}
    this.footstep = {}
    this.deckInfo = {phase: 0, dir: 0}
    this.life = new LifeCueTracker()
    this.car = null
  }
  reset() {
    this.acoustics?.reset()
    this.cabin.reset()
    this.half = this.lastGear = null
    this.blade = this.sweepDir = 0
    this.life?.reset()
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
    this.ctx = this.source = this.mix = this.car = null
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
      this.frame.horn = false
      this.source?.port.postMessage({type: 'horn', on: false})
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
    const side = kind === 'curb' && pan === 0 && this.car?.curbSide ? this.car.curbSide * .52 : pan
    if (this.playing && this.source) this.source.port.postMessage({type: 'hit', kind, power, pan: side})
  }
  pollLife(game) {
    const live = !!(this.source && this.playing && this.ctx?.state === 'running'
      && !(typeof document !== 'undefined' && document.hidden))
    this.life.poll(game, this.acoustics, this.source?.port, live)
  }
  update(game, dt) {
    this.pollLife(game)
    if (!this.source || !this.playing || this.ctx.state !== 'running') return
    this.elapsed += dt
    if (this.elapsed < .024) {
      this.acoustics.overhead(game.focus, game.stage.camera.position, dt)
      return
    }
    const {car, cam, walk, stage, model, net, visits} = game, f = this.frame
    this.car = car
    const park = walk.active, cabin = !!car.cockpit
    f.car = car.id
    f.speed = park ? 0 : Math.abs(car.speed)
    f.wheelbase = car.car.base
    this.cabin.update(game, f, this.elapsed, this)
    f.throttle = f.ignition ? car.throttle : 0
    f.rpm = f.ignition ? car.rpm : 0
    f.reverse = car.gear < 0
    f.hood = +(!park && cam.mode === 1)
    f.park = park
    f.horn = !park && game.state === 'play' && !game.promenade?.active && !document.hidden && !!game.controls?.input?.horn
    f.skid = park ? 0 : car.skid
    f.rough = car.rough
    f.cobbles = f.bridge = 0
    for (let i = 0; i < 4; i++) {
      if (car.wheels[i]?.bridge) f.bridge += .25
      if (car.wheels[i]?.cobbles) f.cobbles += .25
    }
    const deck = f.bridge > .5 && net.deck ? deckPhase(net.deck, car, this.deckInfo) : null
    f.deckPhase = deck ? deck.phase : null
    f.deckDir = deck ? deck.dir : 0
    f.deckStation = null
    if (!park && this.lastGear !== null && car.gear !== this.lastGear && (car.gear < 0 || this.lastGear < 0)) {
      this.hit('selector', .62, .18)
    }
    this.lastGear = park ? null : car.gear
    f.rain = stage.rain
    f.night = stage.hour
    f.wet = stage.wetness
    f.indoor = !!visits?.active
    f.cover = f.indoor ? 1 : stage.shower.shelter
    const blade = model.glass?.swept || 0, sweep = blade - this.blade
    f.blade = blade
    f.sweep = Math.min(1, Math.abs(sweep) / (this.elapsed * 3.64))
    if (Math.abs(sweep) > .0001) {
      if (cabin && this.sweepDir * sweep < 0) this.hit('wiper', .68, blade * .85 - .44)
      this.sweepDir = Math.sign(sweep)
    }
    this.blade = blade
    const moving = park && !game.boarding?.active && !game.seating?.active
    const phase = f.indoor ? visits.phase : walk.gait?.phase ?? walk.figure.phase
    const half = moving && Number.isFinite(phase) ? Math.floor(phase * 2) % 2 : null
    if (half !== null && this.half !== null && half !== this.half) {
      // On a verge one foot can be on stone while the other is in grass.
      // Use the animation's planted footprint, including a turning step.
      const heel = half ? walk.gait?.right : walk.gait?.left
      const pace = f.indoor ? walk.speed : Math.max(walk.speed, .32 * Math.abs(walk.turn))
      if (pace > .24) {
        const kind = f.indoor ? 'heel' : foot(net.sample(heel?.anchorX ?? walk.x,
          heel?.anchorZ ?? walk.z, walk.y, this.footstep), stage.wetness)
        this.hit(kind, Math.min(1, .32 + .19 * pace), half ? .24 : -.24)
      }
    }
    this.half = half
    this.acoustics.update(game, f, this.elapsed, dt)
    this.mix.position(f)
    this.source.port.postMessage(f)
    this.elapsed = 0
  }
}
