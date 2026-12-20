import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {unpackSurvey} from './survey-codec.js'
import {unpackField} from './field-codec.js'

self.onmessage=async({data:{id,packed,field}})=>{
  try{
    await MeshoptDecoder.ready
    const archive=field?unpackField(packed):unpackSurvey(packed,MeshoptDecoder)
    self.postMessage({id,archive},[archive])
  }catch(error){self.postMessage({id,error:error.message})}
}
