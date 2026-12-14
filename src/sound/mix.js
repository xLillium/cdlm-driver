export const levels = {master: 90, motor: 100, tyres: 95, world: 100}

export function readLevels(stored) {
  const values = {...levels}
  for (const id in values) if (Number.isFinite(stored?.[id]))
    values[id] = Math.max(0, Math.min(100, Math.round(stored[id])))
  return values
}

function channel(ctx, dest, level) {
  const node = ctx.createGain()
  node.gain.value = level
  node.connect(dest)
  return node
}

// Keep normal transients linear. Round off simultaneous impacts within a
// conservative ceiling. No compressor attack latency on steering or shifts.
function ceiling(ctx) {
  const curve = new Float32Array(4097)
  const shape = ctx.createWaveShaper()
  for (let i = 0; i < curve.length; i++) {
    const x = 2 * i / (curve.length - 1) - 1
    const a = Math.abs(x)
    curve[i] = a < .53 ? x : Math.sign(x) * (.53 + .24 * Math.tanh((a - .53) / .24))
  }
  shape.curve = curve
  shape.oversample = '2x'
  return shape
}

export class Mix {
  constructor(ctx, source) {
    this.ctx = ctx
    this.output = ceiling(ctx)
    this.master = channel(ctx, this.output, 0)
    this.motor = channel(ctx, this.master, 1)
    this.tyres = channel(ctx, this.master, 1)
    this.world = channel(ctx, this.master, 1)
    source.connect(this.motor, 0)
    source.connect(this.tyres, 1)
    source.connect(this.world, 2)
  }
  route(values, enabled) {
    for (const key in levels) {
      const gain = this[key].gain
      const value = !enabled && key === 'master' ? 0 : (values[key] * .01) ** 2
      gain.setTargetAtTime(value, this.ctx.currentTime, .009)
    }
  }
}
