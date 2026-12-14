import {captureSunViews} from './sun-views.mjs'

// Both versions use the identical game clock, route sample, lens and car.
// This capture session is separate from all real-time driving benchmarks.
const places=[
  ['rive','at364',[2.1,1.1,5.25],[-.65,.967,.14],36],
  ['west','at520',[1.7,2.84,4.79],[-8,4.16,.36],48],
  ['north','at335'],
  ['towers','at1466',[.43,1.41,6.17],[.04,1.46,-1.47],37],
  ['heights','motte',[215,127,-558],[5,46,171],34,true],
  ['wheel','at335cockpit']
]
const moments=[['day',9+20/60],['gold',17+40/60],['sundown',18.5],['blue',19+20/60],['rain',9+20/60,true]]
const poses=places.flatMap(([label,where,...view])=>moments.map(([time,utc,wet])=>
  [label+'-'+time,where+(wet?'rain':''),utc,...view]))
await captureSunViews('valley',poses)
