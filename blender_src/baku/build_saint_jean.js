// Inspection street elevations and closed, outward-wound Baku parts.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {saintJean} from './saint_jean.js'

await ba.session.reset({width:840,height:630,fps:24})
// Unroll the street edges for the inspection cameras. The Blender bake
// restores the survey rotations, including the two shallow café bends.
const offsets={
  trois:[-5.701,0,-.106],fournil:[0,0,0],passage:[6.91,0,.139],
  sept:[9.08,0,.185],james:[21.4,0,.429],six:[30,0,.316],huit:[36.14,0,.497],
  cafe:[50,0,0],salle:[54.061,0,0],angle:[57.142,0,0],terrasse:[55.15,-1.16,.233]
}
const {metrics}=await exportPack(bpy,ba,bulk,fs,saintJean(),{
  blendPath:'saint_jean.blend',jsonPath:'saint_jean.json',offsets
})
return {metrics}
