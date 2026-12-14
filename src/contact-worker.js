import {geometryParts,SurfaceIndex} from './contact.js'

// The height lookup is built on precisely the triangles that will draw
// the street. Return ownership of one buffer, shared by all typed views.
self.onmessage=({data:{archive,extent}})=>{
  try{
    const groups=geometryParts(archive)
    const contact=new SurfaceIndex(groups,extent)
    self.postMessage({groups,contact},[archive,contact.pool.buffer,contact.cells.buffer])
  }catch(error){self.postMessage({error:error.message})}
}
