import {front} from './gambetta-rig.mjs'
import {captureSunViews} from './sun-views.mjs'
import {DAY,GOLD,NIGHT} from '../src/daylight.js'

import {tracks,shot} from './etages-rig.mjs'

const frames=Object.keys(tracks).flatMap(id=>[-1.85,0,1.85].map((r,i)=>shot(id,r,id+'-'+i)))
frames.push(front('matin','boucher',4.7,4.63,6.45,1.35,48),
  front('veille','boucher',4.7,4.63,6.45,1.35,48,NIGHT),
  front('ardoise','galerie',2.5,5.87,6.27,1.6,45,GOLD),
  front('roumer','coiffure',5.38,4.47,5.64,1.94,43,NIGHT,2.95),
  front('averse','cafe',4.56,4.57,5.99,2.32,45,NIGHT,1.58,'rain'),
  ['halles','at1492',DAY],['volant','at1478cockpit',GOLD],['soir','at1466rain',NIGHT])
// Stand clear of the wooden mullions for the handheld stereo checks.
frames.push(shot('comptoir',-.79,'bulb-l'),shot('comptoir',.79,'bulb-r'),
  shot('chambre',-.78,'piano-l'),shot('chambre',.29,'piano-r'))
const only=new Set(process.argv.slice(2))
await captureSunViews('etages',only.size?frames.filter(([id])=>only.has(id)):frames)
