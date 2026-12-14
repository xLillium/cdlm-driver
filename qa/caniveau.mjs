import {front} from './gambetta-rig.mjs'
import {captureSunViews} from './sun-views.mjs'
import {DAY,GOLD,NIGHT} from '../src/daylight.js'

// Repeatable tyre, eye and roof-height checks on both sides of Gambetta.
// Keep the camera off the car for the short street views.
function street(id,x,across,height,along,target,aim,fov,utc=DAY,rain=''){
  const pos=(east,t,h)=>[east,42.415-.0243*(east-55)+h,-39.87-.14146*(east-105)+t]
  return [id,(x<96?'at1436':'at1515')+rain,utc,pos(x,across,height),pos(along,target,aim),fov,true]
}
const shots=[
  front('descente','cave',4.05,.11,3.54,-1.23,48,DAY,1.94),
  front('seuil','cave',2.92,.22,4.52,1.23,47),
  front('cave','cave',2.67,1.91,5.48,1.08,53),
  front('marche','cave',1.25,.04,2.44,-.42,50,DAY,1.81),
  front('ressaut','cave',4.1,-.28,1.84,.46,61,DAY,1.46),
  front('joint','cave',3.24,.015,2.53,-.91,47,DAY,1.44),
  front('retour','cave',4.28,.6,3.4,1.54,57,DAY,1.52),
  front('escalier','cave',3.82,.516,3.77,-1.42,50,NIGHT,1.55,'rain'),
  front('patisserie','patisserie',3.39,.86,4.31,1.84,59),
  front('fromagerie','fromagerie',6.95,.58,5.81,-2.62,48),
  front('tourelle','tourelle',.84,.39,4.42,-1.02,47),
  front('vins','vins',3.33,.88,4.31,1.2,45),
  front('banque','banque',5.94,.83,4.16,1.6,52),
  front('balcon','balcon',2.31,.27,4.02,-1.24,49),
  front('halles','halles',12.15,.68,3.56,1.32,51),
  front('porte','boucher',5.48,1.17,4.91,1.3,49),
  front('cafe','cafe',5.97,.94,5.73,2.75,50,GOLD),
  street('parvis',63,-1.46,1.68,54,-.54,-.06,56),
  street('grille',60.6,-1.23,1.39,55,-1.72,-.09,53),
  street('sol',62.8,.12,3.56,56,0,-.17,52),
  street('tapis',81.9,1.45,1.55,70,-.26,.084,50),
  street('bande',76.31,-.94,.95,70.6,-1.72,0,45),
  street('rigole',67.2,.35,1.62,62,1.52,-.04,48),
  street('asphalte',89,-.4,2.28,82,-.26,0,51),
  street('bas',90,-.92,.38,78.4,-1.01,.31,41,GOLD),
  street('caniveau',95.4,-.79,1.56,89.3,-1.41,.03,49),
  street('halle',97.2,-1.03,1.53,107,.67,.26,58),
  street('roumer',111.74,.23,1.69,128,.21,.24,53),
  street('averse',80,-1.9,1.57,73,-1.32,.16,51,DAY,'rain'),
  street('lampes',90,1.22,1.55,80.8,1.64,.065,47,NIGHT,'rain'),
  ['chateau','at1466',DAY],['pave','at1492',DAY],['pont','at1436',DAY],
  ['pointe','at1504hood',DAY],['conduite','at1454hood',DAY],
  ['crepuscule','at1478cockpit',GOLD],['pluie','at1463nightrain',NIGHT],
  ['soir','at1492rainhood',GOLD]
]
const only=new Set(process.argv.slice(2))
await captureSunViews('caniveau',only.size?shots.filter(([id])=>only.has(id)):shots)
