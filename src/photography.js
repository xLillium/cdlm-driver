import {clamp} from './math.js'

// The long side of the virtual gate measures 36 mm. Landscape crops the
// height to fit the image, portrait the width, with no crop when saving.
export const gateHeight=aspect=>36/Math.max(1,aspect)
export const lensAngle=(mm,aspect)=>Math.atan(.5*gateHeight(aspect)/mm)*360/Math.PI
export const lensLength=(degrees,aspect)=>.5*gateHeight(aspect)/Math.tan(degrees*Math.PI/360)

// Infinity blur radius in pixels. A point at z metres casts a signed circle
// of confusion of radius r*(1 - focus/z). Thin lens, object distances in mm.
export function infinityRadius(height,aspect,mm,stop,focus){
  if(!stop)return 0
  return .5*height*mm*mm/(stop*gateHeight(aspect)*Math.max(1,1000*focus-mm))
}

export const stops=[0,16,11,8,5.6,4,2.8,2,1.4,1.2]
export const focusAt=i=>i===0?0:i===120?3800:.35*Math.pow(560,(i-1)/118)
export const focusMark=d=>d>=200?120:clamp(1+118*Math.log(d/.35)/Math.log(560),1,119)

// A small white-balance trim around the existing daylight grade. Preserve
// the luminance of a neutral surface even at the ends of the control.
export function balance(temperature,ev){
  const shift=(temperature-5500)/2800
  const red=2**(.555*shift),blue=2**(-.815*shift)
  const gain=2**ev/(.2126*red+.7152+.0722*blue)
  return [red*gain,gain,blue*gain]
}
