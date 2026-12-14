import {captureSunViews} from './sun-views.mjs'
import {DAY,GOLD,NIGHT} from '../src/daylight.js'

// Repeatable views using the normal driving rig plus two close-ups and
// a distant view. No traffic in the pictures. Timing runs keep traffic on.
const moments=[
  ['day',DAY],['gold',GOLD],['apricot',18.5],['blue',19+20/60],
  ['night',NIGHT],['rain',DAY,true],['lamp',NIGHT,true]
]
const places=[
  ['gambetta','at1466'],
  ['pont','at335'],
  ['clocher','at1545'],
  ['coteau','motte'],
  ['volant','at1478cockpit'],
  ['ailes','at1466',[-2.25,1.08,-5.24],[.14,.781,-.17],33],
  ['quai','at520',[1.7,2.84,4.79],[-8,4.16,.36],48]
]
const views=places.flatMap(([label,where,...view])=>moments.map(([time,utc,wet])=>
  [label+'-'+time,where+(wet?'rain':''),utc,...view]))
await captureSunViews('colour-script',views)
