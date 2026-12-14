import {StreetVisibility} from './visibility.js'
import {CAPTURE_LAYER} from './survey.js'

// The mirror shares the conservative opaque walls, never the main eye's
// cache or its frustum. The river uses the same CAPTURE_LAYER surfaces a
// moment later, so install the rear view only for this synchronous draw.
export class RearVisibility extends StreetVisibility{
  parts=[]
  constructor(stage){
    super(stage,stage.visibility)
    this.surfaces=stage.views.filter(mesh=>mesh.layers.isEnabled(CAPTURE_LAYER))
  }
  begin(camera){
    this.update(camera)
    for(const mesh of this.surfaces)mesh.visibility=this
  }
  end(){
    for(const mesh of this.surfaces)mesh.visibility=undefined
  }
  hidden(box){
    for(let i=0;i<this.count;i++)if(this.cones[i].contains(box))return true
    return false
  }
  sections(tile){
    const p=this.parts
    p.length=0
    for(const c of tile.chunks){
      if(this.classify(c.box)>=0&&!this.hidden(c.box))p.push(c)
    }
    return p.length===tile.chunks.length?null:p
  }
}
