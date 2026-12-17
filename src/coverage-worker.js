import {coverage} from './coverage.js'

let mask
self.onmessage=({data})=>{
  if(data.extent)mask=coverage(data.extent)
  else if(data.positions)mask.scan(data.positions,data.indices)
  else{
    const packed=mask.pack(data.parking)
    self.postMessage(packed,[packed.buffer])
  }
}
