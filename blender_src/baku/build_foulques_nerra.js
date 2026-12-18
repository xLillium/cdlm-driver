import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {fronts} from './foulques_nerra.js'

await ba.session.reset({width:980,height:680,fps:24})
// Unfold the bend for inspection. Local origins in the JSON stay on
// the IGN vertices, including the two very short facets at 10 and 11 bis.
const offsets={aile:[10.13,0,0],quatre:[20,0,0],pelouse:[28.5,0,0],six:[38,0,0],
  dix:[49,0,0],pan:[56,0,0],caves:[61,0,0],remise:[75,0,0],cellier:[79.7,0,.053],
  est:[87,0,0],ouest:[92.15,0,0]}
const {metrics}=await exportPack(bpy,ba,bulk,fs,fronts(),{
  blendPath:'foulques_nerra.blend',jsonPath:'foulques_nerra.json',offsets
})
return {metrics}
