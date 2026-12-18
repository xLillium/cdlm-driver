// Local assembly origins are retained in the JSON and individual GLBs.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {levis,charles,veranda,logis,agapes,passage,remise,pignons,parasol} from './brosse_coeur.js'

await ba.session.reset({width:900,height:620,fps:24})
const models={levis:levis(),charles:charles(),veranda:veranda(),logis:logis(),
  agapes:agapes(),passage:passage(),remise:remise(),pignons:pignons(),parasol:parasol()}
const offsets={charles:[-6,0,0],veranda:[9.6,0,0],logis:[16,0,0],agapes:[25,0,0],
  passage:[29.5,0,0],remise:[37,0,0],pignons:[47,0,0],parasol:[28,-2.116,-.126]}
const {metrics}=await exportPack(bpy,ba,bulk,fs,models,{
  blendPath:'brosse_coeur.blend',jsonPath:'brosse_coeur.json',offsets
})
return {metrics}
