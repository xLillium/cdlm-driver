import {readFileSync} from 'node:fs'
import {captureSunViews} from './sun-views.mjs'
import {DAY,GOLD,NIGHT} from '../src/daylight.js'

// Survey coordinates are east, north, elevation. Camera height is above
// the street at the front. Aim a little above head height to see the soffits.
// Angles describe real fields of view on a 16:9 canvas.
const data=JSON.parse(readFileSync('blender_src/gambetta_site.json')).facades
function front(id,wall,along,at,across,shift,fov,utc=DAY,lens=1.68,weather=''){
  const {origin:[e,n,z],angle:a,ground}=data[wall]
  const pt=(x,y,h)=>[e+x*Math.cos(a)-y*Math.sin(a),z+h,-n-x*Math.sin(a)-y*Math.cos(a)]
  const h=ground[Math.round((ground.length-1)/2)]+lens
  return [id,'at1491'+weather,utc,pt(along+shift,-across,h),pt(along,0,at),fov,true]
}
const shots=[
  ['chateau','at1466',DAY],['marche','at1492',DAY],['volant','at1478cockpit',DAY],
  front('boucher','boucher',4.48,4.35,5.67,1.36,51),
  front('cafe','cafe',3.91,4.37,5.58,-2.36,57),
  front('porche','boucher',7.61,4.92,4.87,4.66,35),
  front('dentils','boucher',2.92,5.51,3.8,1.23,31),
  front('taille','assurances',2.29,4.97,4.61,-2.03,39),
  front('cave','cave',2.57,3.72,6.51,-1.34,61),
  front('banque','banque',4.12,4.68,5.39,1.86,49),
  front('galerie','galerie',2.63,4.84,5.02,1.25,44),
  front('vert','vert',2.92,4.12,5.52,-1.23,57),
  front('halles','halles',7.34,3.37,5.69,3.92,55),
  front('vins','vins',5.38,4.63,6.17,-2.11,58),
  front('coiffure','coiffure',6.26,3.65,5.12,3.43,52),
  front('pause','pause',5.04,4.72,5.85,-1.56,55),
  front('rabelais','pignon',2.69,4.89,6.11,-2.17,55),
  front('lucarnes','vert',4.98,6.977,7.44,1.79,44,DAY,1.91),
  front('galerie-toit','galerie',2.93,6.51,6.75,2.38,44,DAY,1.78),
  front('toits','vert',5.04,7.35,7.74,4.2,46,DAY,10.81),
  front('souches','boucher',1.731,7.28,7.42,8.29,52,DAY,11.58),
  front('ciselure','pause',4.06,6.35,5.97,-1.7,30,DAY,1.61),
  front('ferrure','halles',7.23,4.78,4.65,.42,37),
  front('salon','coiffure',3.75,4.74,4.23,2.4,32,GOLD),
  front('porche-or','boucher',7.75,4.96,4.22,-1.78,34,GOLD),
  ['village','at1484hood',GOLD],['apres','at1452',18.9],
  front('nuit','boucher',6.65,3.29,5.06,5.28,48,NIGHT),
  front('pluie','halles',6.76,3.96,5.46,4.2,45,DAY,1.45,'rain'),
  ['averse','at1466rain',NIGHT]
]
const only=new Set(process.argv.slice(2))
await captureSunViews('gambetta',only.size?shots.filter(([id])=>only.has(id)):shots)
