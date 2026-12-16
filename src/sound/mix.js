import {spatialSources} from './acoustics.js'
import {spatialOutput, StreetReflections, target} from './reflections.js'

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
  constructor(ctx, source, hrtf) {
    this.ctx = ctx
    this.output = ceiling(ctx)
    this.master = channel(ctx, this.output, 0)
    this.motor = channel(ctx, this.master, 1)
    this.tyres = channel(ctx, this.master, 1)
    this.world = channel(ctx, this.master, 1)
    source.connect(this.motor, 0)
    source.connect(this.tyres, 1)
    source.connect(this.world, 2)
    this.panners = spatialSources.map((_, i) => spatialOutput(ctx,source,i,this.world,hrtf))
    this.walls = new StreetReflections(ctx,this)
    this.positions = new Float64Array(3*this.panners.length).fill(NaN)
    this.targets = Object.create(null)
  }
  position(frame) {
    const time=this.ctx.currentTime
    this.walls.set(time,frame.room,frame)
    for (let i=0; i<this.panners.length; i++) {
      const v=frame.voices[i] ?? frame.places?.[i-frame.voices.length], p=this.panners[i]
      if (!v || v.gain < .00001) continue
      // Panners have zero rolloff. Limit angular error to about a half
      // degree, down to 2 mm at close range. Test each axis against its
      // last scheduled target so small movements accumulate.
      const last=this.positions, j=3*i
      const epsilon=Math.max(.002,.005*Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z))
      if(!(Math.abs(v.x-last[j])<epsilon))target(p.positionX,last[j]=v.x,time,.019)
      if(!(Math.abs(v.y-last[j+1])<epsilon))target(p.positionY,last[j+1]=v.y,time,.019)
      if(!(Math.abs(v.z-last[j+2])<epsilon))target(p.positionZ,last[j+2]=v.z,time,.019)
    }
  }
  route(values, enabled) {
    for (const key in levels) {
      const gain = this[key].gain
      const value = !enabled && key === 'master' ? 0 : (values[key] * .01) ** 2
      if(this.targets[key]===value)continue
      this.targets[key]=value
      target(gain,value,this.ctx.currentTime,.009)
    }
  }
}
