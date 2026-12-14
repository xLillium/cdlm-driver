import {readFileSync} from 'node:fs'
import {DAY} from '../src/daylight.js'

// Survey coordinates are east, north, elevation. Camera height is above
// the street at the front. Aim a little above head height to see the soffits.
// Angles describe real fields of view on a 16:9 canvas.
const data=JSON.parse(readFileSync('blender_src/gambetta_site.json')).facades
export function front(id,wall,along,at,across,shift,fov,utc=DAY,lens=1.68,weather=''){
  const {origin:[e,n,z],angle:a,ground}=data[wall]
  const pt=(x,y,h)=>[e+x*Math.cos(a)-y*Math.sin(a),z+h,-n-x*Math.sin(a)-y*Math.cos(a)]
  const h=ground[Math.round((ground.length-1)/2)]+lens
  return [id,'at1491'+weather,utc,pt(along+shift,-across,h),pt(along,0,at),fov,true]
}
