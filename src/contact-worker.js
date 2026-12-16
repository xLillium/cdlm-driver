import {vergeSurvey} from './verges.js'
import {geometryParts,SurfaceIndex} from './contact.js'

// The height lookup is built on precisely the triangles that will draw
// the street. Return ownership of one buffer, shared by all typed views.
self.onmessage=({data:{archive,extent,map}})=>{
  try{
    const groups=geometryParts(archive)
    const contact=new SurfaceIndex(groups,extent)
    const transfer=[archive,contact.pool.buffer,contact.cells.buffer,contact.masks.buffer]
    const verges=map?vergeSurvey({map,contact,extent}):null
    if(verges)transfer.push(verges.field.data.buffer,verges.field.starts.buffer)
    self.postMessage({groups,contact,verges},transfer)
  }catch(error){self.postMessage({error:error.message})}
}
