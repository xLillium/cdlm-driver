// Unroll the square and hill streets. Pierre restores the surveyed
// orientation, glazing, interior, slate roof planes and lighting.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {preceptDunois} from './precept_dunois.js'

await ba.session.reset({width:900,height:630,fps:24})
const offsets={
  link:[0,0,-.027],precept:[2.529822,0,0],court:[15,0,0],
  terrace:[31,0,0],gable:[40.272001,0,-.183],huit:[49,0,0],
  six:[57,0,0],descartes:[70,0,0]
}
const {metrics}=await exportPack(bpy,ba,bulk,fs,preceptDunois(),{
  blendPath:'precept_dunois.blend',jsonPath:'precept_dunois.json',offsets
})
return {metrics}
