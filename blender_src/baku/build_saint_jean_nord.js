// Inspect the street elevations unrolled. The survey transform, roof
// returns, letter outlines and single-sided glass are added by Pierre.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {saintJeanNord} from './saint_jean_nord.js'

await ba.session.reset({width:900,height:630,fps:24})
const offsets={
  hotel:[0,0,0],wicket:[9.65,0,0],bis:[11.438968,0,.042],sept:[20.565851,0,-.018],
  angle:[36,0,-.52],eve:[54,0,0],porche:[66,0,0],quatre:[84,0,0]
}
const {metrics}=await exportPack(bpy,ba,bulk,fs,saintJeanNord(),{
  blendPath:'saint_jean_nord.blend',jsonPath:'saint_jean_nord.json',offsets
})
return {metrics}
