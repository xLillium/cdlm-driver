import { clamp, random, smooth } from './math.js'

// The first eight values also index the mipmapped surface library. The
// artist's two face bands share the hand microstructure, retaining the
// authored complexion, freckles and beard map. Zero is reserved for trim.
export const TRIM = 0, WOOL = 1, DENIM = 2, SKIN = 3, HIDE = 4, NOMEX = 5, ENAMEL = 6, HAIR = 7

// Periodic layers, with independent mip chains. RG hold signed fibre slopes,
// B the dye modulation, A pore/flake variance or droplet coverage. One
// filtered read resolves the weave even on an oblique, moving sleeve.
function samples() {
  const size = 256, area = size * size
  const pixels = new Uint8Array(8 * area * 4)
  const height = new Float32Array(area)
  const rng = random(3737)
  const hair = Float32Array.from({ length: size }, () => rng() - .5)
  const at = (x, y) => (x & 255) + (y & 255) * size
  const tau = 2 * Math.PI
  for (let layer = 0; layer < 8; layer++) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = at(x, y), j = 4 * (area * layer + i)
      const noise = rng() - .5
      const twill = Math.sin((x * 2 + y) * tau / 16)
      const warp = Math.cos(x * tau / 4) * Math.sin(y * tau / 4)
      let h = 0, dye = 0, variance = noise + .5
      if (layer === WOOL) {
        const rib = Math.cos(x * tau / 16 + .6 * Math.sin(y * tau / 8))
        h = rib * .57 + twill * .24 + warp * .21 + noise * .32
        dye = h * .55
      } else if (layer === DENIM) {
        h = twill * .66 + warp * .21 + noise * .26
        dye = h * .68 + Math.cos(x * tau / 8) * .19
      } else if (layer === NOMEX) {
        const chevron = Math.abs((x % 32) - 16)
        h = Math.sin((chevron + y) * tau / 8) * .61 + warp * .27 + noise * .18
        dye = h * .69 + Math.cos(x * tau / 32) * .2
      } else if (layer === HIDE) {
        const u = x * tau / 8, v = y * tau / 8
        // A tight pebble grain interrupted by longer, branching valleys.
        // Integer harmonics keep both ends of the 13 cm tile continuous.
        const bend = .81*Math.sin(u/8) + .36*Math.sin((u+v)/4)
        const furrow = Math.abs(Math.sin(v/8 + bend + .21*Math.sin(v/2)))
        const crease = (1-smooth(.015,.194,furrow))*(.67+.33*Math.cos((u-v)/16))
        const ridge = 1-smooth(.01,.13,Math.abs(furrow-.213))
        const grain = Math.sin(u + Math.cos(v * .375)) * Math.cos(v + Math.sin(u * .625))
        h = grain*.56 + noise*.39 - .69*crease + .138*ridge
        dye = h*.337 - .239*crease + .051*ridge
        variance = clamp(.43 + .74*noise + .39*crease - .11*ridge,0,1)
      } else if (layer === SKIN) {
        h = noise * .35 - (rng() < .087 ? .51 : 0)
      } else if (layer === HAIR) {
        const drift = Math.round(2 * Math.sin(y * tau / 128) + 1.6 * Math.sin(y * tau / 64))
        h = hair[(x + drift) & 255] + .58 * hair[((x + drift) & 255) >> 2] + noise * .24
        dye = h
      } else if (layer === ENAMEL) {
        dye = noise
        variance = 0
      }
      if (layer === WOOL || layer === DENIM || layer === NOMEX) {
        // Broad changes in nap survive the mip where the twill disappears.
        const nap = Math.sin(y*tau/64 + 1.37*Math.cos(x*tau/128) + .44*Math.sin((x+y)*tau/32))
        h += .17*nap
        dye += .072*nap
        variance = .5 + .55*noise + .215*nap
      }
      height[i] = h
      pixels[j + 2] = clamp(128 + 126 * dye, 0, 255)
      pixels[j + 3] = variance * 255
    }
    if (layer === ENAMEL) {
      // Spherical cap heights and a soft meniscus. Only water can tilt
      // the outer lacquer, the dry flakes live below it.
      for (let k = 0; k < 410; k++) {
        const cx = rng() * size, cy = rng() * size, r = .95 + rng() ** 3 * 3.2
        for (let y = Math.floor(cy-r); y <= cy+r; y++) for (let x = Math.floor(cx-r); x <= cx+r; x++) {
          const t = 1 - ((x-cx)**2 + (y-cy)**2) / (r*r)
          if (t <= 0) continue
          const i = at(x,y)
          height[i] = Math.max(height[i], .94 * Math.sqrt(t))
          pixels[4 * (area * layer + i) + 3] = 255 * smooth(0, .36, t)
        }
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const j = 4 * (area * layer + at(x, y))
      pixels[j] = clamp(128 + 94 * (height[at(x-1,y)] - height[at(x+1,y)]), 0, 255)
      pixels[j+1] = clamp(128 + 94 * (height[at(x,y-1)] - height[at(x,y+1)]), 0, 255)
    }
  }
  return pixels
}

// Pre-integrate the cosine against a two-scale diffusion profile on a
// curved surface. Red travels farther than green and blue. The vertical
// axis spans broad planes through thin, highly curved ears and fingers.
function diffusionTable() {
  const w = 128, h = 16, data = new Uint8Array(w*h*4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const theta = Math.acos(2 * x / (w-1) - 1)
    for (let c = 0; c < 3; c++) {
      const width = [.39, .24, .18][c] * (.68 + .86 * y / (h-1))
      let sum = 0, weight = 0
      for (let j = -32; j <= 32; j++) {
        const angle = j * .055, t = angle * angle / (width * width)
        const k = .74 * Math.exp(-t * 2.4) + .26 * Math.exp(-t * .33)
        sum += k * Math.max(0, Math.cos(theta + angle))
        weight += k
      }
      data[4 * (x + y*w) + c] = Math.round(sum / weight * 255)
    }
  }
  return data
}

export function portraitRasters() {
  return [samples(), diffusionTable()]
}
