import {front} from './gambetta-rig.mjs'
import {DAY,GOLD,NIGHT} from '../src/daylight.js'

// The camera travels parallel to the façade at the same height. Its target
// is the middle of the pane. Frames are also used to check the moving eye.
export const tracks={
  comptoir:['boucher',2.884,4.69,4.44,26,NIGHT,1.67],
  salon:['coiffure',4.826,4.61,4.02,26,GOLD,1.67],
  cafe:['cafe',4.475,4.99,4.47,27,DAY,1.69],
  livres:['coiffure',1.971,4.6,4.5,26,NIGHT,3.8],
  entree:['boucher',7.016,4.53,4.92,27,DAY,2.1],
  chambre:['coiffure',7.71,4.57,3.88,27,NIGHT,4.52],
  pignon:['pignon',1.437,5.213,4.94,36,DAY,2.39],
  garde:['halles',7.011,4.906,5.05,29,NIGHT,1.67],
  zinc:['boucher',8.285,7.398,4.7,23,GOLD,4.21],
  reflets:['coiffure',7.71,4.57,5.12,26,DAY,3.83]
}
export function shot(id,u,tag){
  const [wall,x,z,depth,fov,utc,height]=tracks[id]
  return front(tag,wall,x,z,depth,u,fov,utc,height)
}
