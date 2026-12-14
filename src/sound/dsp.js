// Tiny persistent filters shared by the sample generators. No Three.js or DOM
// dependencies so the exact worklet can also render offline in the test suite.
export const TAU = 2 * Math.PI
export const clamp01 = x => Math.max(0, Math.min(1, x))
export const pole = (hz, rate) => 1 - Math.exp(-TAU * hz / rate)
export const decay = (seconds, rate) => Math.exp(-1 / (seconds * rate))
export const drive = x => x / Math.sqrt(1 + x * x)

export class Noise {
  constructor(seed) { this.seed = seed | 0 }
  next() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0
    return this.seed / 2147483648
  }
}

// Constant 0 dB peak gain band-pass. Choose low Q for hollow panels,
// high Q for the short metallic rings on top of a strike.
export class Band {
  constructor(hz, q, rate) {
    this.x1 = this.x2 = this.y1 = this.y2 = 0
    this.tune(hz, q, rate)
  }
  tune(hz, q, rate) {
    const w = TAU * Math.min(.435, hz / rate)
    const a = Math.sin(w) * .5 / q
    this.b = a / (1 + a)
    this.c = 2 * Math.cos(w) / (1 + a)
    this.d = (1 - a) / (1 + a)
  }
  tick(x) {
    const out = this.b * (x - this.x2) + this.c * this.y1 - this.d * this.y2
    this.x2 = this.x1; this.x1 = x
    this.y2 = this.y1; this.y1 = out
    return out
  }
}
