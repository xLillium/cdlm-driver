// The metre-scale inspection row uses the same left/right grades as the
// street. Each export stays at its own local origin for the Pierre bake.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {dix,douze,axa,vingtDeux,vingtSix,onze,quinze,dixNeuf} from './anne_sud.js'

await ba.session.reset({width:900,height:640,fps:24})
const models={
  dix:dix(),douze:douze(),axa:axa(),vingtDeux:vingtDeux(),vingtSix:vingtSix(),
  onze:onze(),quinze:quinze(),dixNeuf:dixNeuf()
}
const offsets={
  douze:[-5.08035,0,.036],axa:[-13.50275,0,.102],vingtDeux:[-19.65824,0,.163],
  vingtSix:[-28.70921,0,.254],onze:[15,0,-.203],quinze:[24.06973,0,-.076],
  dixNeuf:[31.59103,0,-.009]
}
const {metrics}=await exportPack(bpy,ba,bulk,fs,models,{
  blendPath:'anne_sud.blend',jsonPath:'anne_sud.json',offsets
})
return {metrics}
