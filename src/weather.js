import {clamp,damp} from './math.js'

// Accelerated drainage for the game clock. A fresh shower fills the road
// film progressively, then shallow water dries quicker in full sun. Grip,
// speculars, sound and spray use the same film even after the sky clears.
export function roadWater(film,rain,night,dusk,dt){
  if(dt<=0)return film
  if(rain>film)return damp(film,rain,1.08,dt)
  const sunshine=clamp(1-night-.64*dusk,0,1)
  const rate=(.016+.022*sunshine)*(1-.72*rain)
  return Math.max(rain,film-rate*dt)
}
