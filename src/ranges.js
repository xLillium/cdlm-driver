import {REVISION} from 'three'
import {STREET_LAYER} from './survey.js'
import {StreetBatch} from './street-batch.js'

// The driver can see the same blocks for several frames. Keep the
// selected runs, including their first sort origin, only while the same
// tiles and occlusion cones are live and every boundary test agrees.
// Auxiliary cameras and solar casters use their independent exact scans.
export class StreetSelection {
  revision=-1
  edge=[]
  visible=[]
  reuse(frustum,view,membership){
    if(view.enabled&&view.revision>0&&view.revision===this.revision&&membership===this.membership){
      let i=0
      for(;i<this.edge.length;i++)if(frustum.intersectsBox(this.edge[i])!==this.visible[i])break
      if(i===this.edge.length)return true
    }
    this.revision=view.enabled?view.revision:-1
    this.membership=membership
    this.edge.length=this.visible.length=0
    return false
  }
  sees(box,frustum,view){
    if(!view.enabled||!view.revision)return frustum.intersectsBox(box)
    const result=view.classify(box)
    if(result)return result>0
    const visible=frustum.intersectsBox(box)
    this.edge.push(box)
    this.visible.push(visible)
    return visible
  }
}

// All buildings in a survey surface share their vertex streams, finish and
// render state. Their indices are already in paint order. All views share
// the resident prefix. The street can pack a fragmented selection after it.
export class IndexRuns {
  constructor(surface,shared){
    this.count=0
    if(shared){
      // Keep independent range lists and draw ranges per camera layer.
      // Other cameras read only the immutable prefix of the shared index.
      surface.geometry.setIndex(shared.geometry.index)
      this.starts=new Int32Array(shared.runs.starts.length)
      this.counts=new Int32Array(shared.runs.counts.length)
      return
    }
    const a=surface.geometry.index.array
    let write=0,capacity=0
    for(const tile of surface.tiles){
      tile.firstIndex=write
      const {indices,chunks}=tile
      if(chunks)for(const part of chunks){
        part.firstIndex=write+(part.indices.byteOffset-indices.byteOffset)/indices.BYTES_PER_ELEMENT
      }
      a.set(indices,write)
      write+=indices.length
      capacity+=chunks?.length??1
    }
    this.starts=new Int32Array(capacity)
    this.counts=new Int32Array(capacity)
  }
  clear(){
    this.count=0
    this.end=-1
  }
  append(part){
    const from=part.firstIndex,size=part.indices.length
    if(from===this.end)this.counts[this.count-1]+=size
    else{
      this.starts[this.count]=from*4
      this.counts[this.count++]=size
    }
    this.end=from+size
  }
  finish(range){
    this.batch?.pack(this)
    range.start=this.count?this.starts[0]/4:0
    range.count=this.count?this.counts[0]:0
    return this.count>0
  }
}

// Three r187 binds a material and all its buffers before _draw emits the
// indexed commands. Use the same encoder for any subsequent ranges. The
// WebGL2 backend already has a multi-draw helper with a portable fallback.
// Keep the integration here so other Three revisions use packed uploads.
export function installRuns(backend,surfaces){
  const standard=backend._draw
  if(REVISION!=='187'||typeof standard!=='function')return false
  if(backend.isWebGPUBackend){
    backend._draw=function(ro,info,context,pipeline,bindings,streams,draw,encoder,sets,slot){
      standard.call(this,ro,info,context,pipeline,bindings,streams,draw,encoder,sets,slot)
      const mesh=ro.object,runs=mesh.runs
      if(!runs||runs.count<2||!mesh.frustumCulled)return
      for(let i=1;i<runs.count;i++){
        const count=runs.counts[i]
        encoder.drawIndexed(count,1,runs.starts[i]/4,0,0)
        info.update(mesh,count,1)
      }
    }
  }else if(backend.isWebGLBackend){
    backend._draw=function(mesh,buffer,start,size,n,program){
      const runs=mesh.runs
      if(!runs||runs.count<2||!mesh.frustumCulled)return standard.call(this,mesh,buffer,start,size,n,program)
      buffer.renderMultiDraw(runs.starts,runs.counts,runs.count)
    }
  }else return false
  const layouts=new Map()
  for(const mesh of surfaces){
    const shared=layouts.get(mesh.tiles)
    mesh.runs=new IndexRuns(mesh,shared)
    if(backend.isWebGPUBackend&&mesh.layers?.isEnabled(STREET_LAYER)&&mesh.runs.starts.length>=6){
      mesh.runs.batch=new StreetBatch(mesh.geometry.index,mesh.runs.starts.length)
    }
    if(mesh.visibility)mesh.runs.sight=new StreetSelection()
    if(!shared)layouts.set(mesh.tiles,mesh)
  }
  return true
}
