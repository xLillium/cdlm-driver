import {front} from './gambetta-rig.mjs'
import {captureSunViews} from './sun-views.mjs'
import {DAY,GOLD,NIGHT} from '../src/daylight.js'

// Survey the rise from the cellar steps to the painted shopfronts.
// Keep the original pavement grade in the frame even on the downhill side.
const frames=[
  front('marche','cave',1.17,.82,3.54,1.64,41),
  front('soupiraux','cave',2.45,.84,2.44,-.18,41,DAY,1.38),
  front('cave','cave',2.67,1.91,5.48,1.08,53),
  front('fronton','cave',2.7,5.54,6.34,-1.57,62),
  front('banque','banque',3.8,4.81,6.86,-1.17,46),
  front('ecailles','banque',5.14,3.74,4.41,1.73,34),
  front('fer','banque',1.66,6.2,5.32,-1.67,39,GOLD),
  front('balcon','balcon',4.24,5.16,6.85,-1.29,53),
  front('halles','halles',6.26,3.77,6.94,-2.14,54),
  front('coin','halles',12.46,1.78,4.22,2.01,49),
  front('pilastre','halles',.98,2.77,4.13,-1.08,43),
  front('galerie','galerie',2.67,4.68,6.32,1.71,45),
  front('linteau','robes',3.72,4.4,6.42,-.72,47),
  front('cour','divine',2.62,4.72,6.26,-1.38,45,GOLD),
  front('enduit','pause',3.27,5.12,5.72,.72,46),
  front('boucher','boucher',5.81,2.43,5.54,1.67,47),
  front('vin','vins',3.51,5.13,5.68,1.94,58),
  front('roches','fromagerie',9.67,1.65,4.96,-1.82,51),
  front('porche','porche',1.34,1.4,4.31,-.54,42),
  front('cafe','cafe',5.4,4.53,5.76,-1.72,46),
  front('atelier','coiffure',6.43,4.16,6.13,-2.04,48),
  front('sucre','pignon',2.57,3.7,5.15,-1.47,55),
  front('zinc','vert',4.4,2.32,4.24,1.22,55),
  front('escalier','cave',1.4,.953,3.44,-1.2,43,NIGHT,1.73,'rain'),
  front('soleil','cave',2.87,2.27,5.71,-1.54,61,GOLD),
  front('nuit','banque',2.93,4.37,6.92,-.88,55,NIGHT,1.54,'rain'),
  ['pave','at1492',DAY],['cote','at1466',GOLD],['volant','at1478cockpit',GOLD],['soir','at1466rain',NIGHT]]
const only=new Set(process.argv.slice(2))
await captureSunViews('patine',only.size?frames.filter(([id])=>only.has(id)):frames)
