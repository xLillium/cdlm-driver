// Two unrolled street elevations at their relative NGF heights. Export
// each local front before offsetting it in the inspection scene.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {vingtHuit,trenteDeux,trenteSix,vingtTrois,vingtCinq,vingtSept,vingtNeuf,salon} from './anne_bout.js'

await ba.session.reset({width:1024,height:720,fps:24})
const models={
  vingtHuit:vingtHuit(),trenteDeux:trenteDeux(),trenteSix:trenteSix(),
  vingtTrois:vingtTrois(),vingtCinq:vingtCinq(),vingtSept:vingtSept(),vingtNeuf:vingtNeuf(),
  salon:salon()
}
const offsets={
  trenteDeux:[-11.950314,-.566,.027],trenteSix:[-23.196,-.006,-.124],
  vingtTrois:[11,0,-.186],vingtCinq:[16.303772,0,-.127],vingtSept:[25.638653,0,-.048],
  vingtNeuf:[32.924941,0,-.009],salon:[54.537,0,-.182]
}
const {metrics}=await exportPack(bpy,ba,bulk,fs,models,{
  blendPath:'anne_bout.blend',jsonPath:'anne_bout.json',offsets
})
return {metrics}
