// Baku inspection layout. Every assembly exports in its own survey frame.
import bpy from 'bpy'
import {exportPack} from './langeais_kit.js'
import {fronts} from './boyer_ouest.js'

await ba.session.reset({width:800,height:640,fps:24})
const {metrics,objects}=await exportPack(bpy,ba,bulk,fs,fronts(),{
  blendPath:'boyer_ouest.blend',jsonPath:'boyer_ouest.json',
  offsets:{fougeray:[12,0,0],racan:[23,0,0],cour:[-16,0,0]}
})
const wall=await ba.spatial.section({object:'atelier_crepi_e6d6c3',axis:'z',value:1.75})
if(wall.open_chains)throw Error('Open restaurant wall section')
return {metrics,wall,objects}
