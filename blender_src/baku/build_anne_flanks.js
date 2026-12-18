// Fronts remain local in anne_flanks.json. Lay them out as elevations
// in the inspection scene only, after validating each individual GLB.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {marguerite,huit,huitbis,quinzeBis,retour,quinze} from './anne_flanks.js'

await ba.session.reset({width:840,height:580,fps:24})
const models={
  marguerite:marguerite(),huit:huit(),huitbis:huitbis(),
  quinzeBis:quinzeBis(),retour:retour(),quinze:quinze()
}
const offsets={huit:[-10.62544,0,.118],huitbis:[-20.66785,0,.262],
  quinzeBis:[17,0,0],retour:[34,0,0],quinze:[51,0,0]}
const {metrics}=await exportPack(bpy,ba,bulk,fs,models,{
  blendPath:'anne_flanks.blend',jsonPath:'anne_flanks.json',offsets
})
return {metrics}
