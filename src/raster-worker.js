import {surfaceRasters} from './surface-rasters.js'

self.onmessage=({data})=>{
  const result=surfaceRasters(data)
  const buffers=data?.strokes?[result.buffer]:Object.values(result).flat().map(a=>a.buffer)
  self.postMessage(result,buffers)
}
