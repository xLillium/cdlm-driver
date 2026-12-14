import {front} from './gambetta-rig.mjs'
import {captureSunViews} from './sun-views.mjs'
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
  pignon:['pignon',1.05,5.08,4.94,36,DAY,2.39],
  garde:['halles',7.2,4.86,5.05,29,NIGHT,1.67]
}
export function shot(id,u,tag){
  const [wall,x,z,depth,fov,utc,height]=tracks[id]
  return front(tag,wall,x,z,depth,u,fov,utc,height)
}
const frames=Object.keys(tracks).flatMap(id=>[-1.85,0,1.85].map((r,i)=>shot(id,r,id+'-'+i)))
frames.push(front('matin','boucher',4.7,4.63,6.45,1.35,48),
  front('veille','boucher',4.7,4.63,6.45,1.35,48,NIGHT),
  front('ardoise','galerie',2.5,5.87,6.27,1.6,45,GOLD),
  front('roumer','coiffure',5.38,4.47,6.16,-2.36,44,NIGHT),
  front('averse','cafe',4.56,4.57,5.99,2.32,45,NIGHT,1.58,'rain'),
  ['halles','at1492',DAY],['volant','at1478cockpit',GOLD],['soir','at1466rain',NIGHT])
const only=new Set(process.argv.slice(2))
await captureSunViews('etages',only.size?frames.filter(([id])=>only.has(id)):frames)
