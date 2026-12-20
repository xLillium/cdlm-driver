import {weldDepth} from './depth-weld.js'

self.onmessage=({data})=>{
  const batches=data.map(weldDepth)
  self.postMessage(batches,batches.flatMap(({points,mapping})=>[points.buffer,mapping.buffer]))
}
