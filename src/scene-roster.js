import {REVISION,Object3D,Vector4} from 'three'

// Three r187 walks the whole scene graph once per camera. In the street
// that is some 1,500 nodes for each of the driver, the sun and the mirror,
// and most are the empty joints of the residents. Keep the same walk as a
// flat list. Visibility, layers, levels of detail and culling are still
// read from the live objects, in the original order, for every camera.
const NODE=0,DRAW=1,LIGHT=2,LOD=3,SPRITE=4
const point=new Vector4()

// Every change to the shape of any graph goes through these methods.
let edits=0
for(const key of ['add','remove','attach']){
  const change=Object3D.prototype[key]
  Object3D.prototype[key]=function(...args){
    edits++
    return change.apply(this,args)
  }
}

const kindOf=o=>o.isLOD?LOD:o.isLight?LIGHT:o.isSprite?SPRITE:o.isMesh||o.isLine||o.isPoints?DRAW:NODE

export class SceneRoster {
  nodes=[]
  supported=true
  constructor(scene){
    const kinds=[],ends=[],groups=[]
    // Returns whether anything below can appear in a render list. A branch
    // with nothing to draw has no effect, whatever its flags become.
    const visit=(o,group)=>{
      if(o.isBundleGroup||o.isClippingGroup||o.isLineLoop)this.supported=false
      const i=this.nodes.length,kind=kindOf(o)
      this.nodes.push(o);kinds.push(kind);ends.push(0);groups.push(group)
      const inner=o.isGroup?i:group
      let used=kind!==NODE
      for(const child of o.children)used=visit(child,inner)||used
      if(used)ends[i]=this.nodes.length
      else this.nodes.length=kinds.length=ends.length=groups.length=i
      return used
    }
    visit(scene,-1)
    this.kinds=Uint8Array.from(kinds)
    // First entry after the node's own descendants, taken when it is hidden.
    this.ends=Int32Array.from(ends)
    // Nearest enclosing group, which supplies the order of the draw.
    this.groups=Int32Array.from(groups)
  }
  order(i,mask){
    const {groups,nodes}=this
    for(let g=groups[i];g>=0;g=groups[g])if((nodes[g].layers.mask&mask)!==0)return nodes[g].renderOrder
    return 0
  }
  collect(pipeline,camera,list,clipping){
    const {nodes,kinds,ends}=this,{mask}=camera.layers
    const frustum=pipeline._frustum,sort=pipeline.renderer.sortObjects===true
    const e=pipeline._projScreenMatrix.elements
    for(let i=0,n=nodes.length;i<n;){
      const o=nodes[i]
      if(o.visible===false){i=ends[i];continue}
      const kind=kinds[i++]
      if(kind===NODE||(o.layers.mask&mask)===0)continue
      if(kind===LOD){
        if(o.autoUpdate===true)o.update(camera)
        continue
      }
      if(kind===LIGHT){list.pushLight(o);continue}
      if(o.frustumCulled&&!o.intersectsFrustum(frustum))continue
      const {geometry,material}=o
      let z=0
      if(sort){
        if(kind===SPRITE)point.setFromMatrixPosition(o.matrixWorld)
        else{
          if(geometry.boundingSphere===null)geometry.computeBoundingSphere()
          point.copy(geometry.boundingSphere.center).applyMatrix4(o.matrixWorld)
        }
        z=e[2]*point.x+e[6]*point.y+e[10]*point.z+e[14]*point.w
      }
      if(kind===DRAW&&Array.isArray(material)){
        for(const group of geometry.groups){
          const m=material[group.materialIndex]
          if(m&&m.visible)list.push(o,geometry,m,this.order(i-1,mask),z,group,clipping)
        }
      }else if(material.visible)list.push(o,geometry,material,this.order(i-1,mask),z,null,clipping)
    }
  }
}

// Actors join and leave the street while it streams in. Walk the graph
// itself until its shape has settled for a few views, then list it again.
const settle=6
export function sceneRoster(stage){
  const {renderer,scene}=stage,{drawingPipeline}=renderer
  if(REVISION!=='187'||typeof drawingPipeline?.project!=='function')return null
  const walk=drawingPipeline.project
  const state={enabled:true,roster:null,built:-1,seen:-1,calm:0}
  drawingPipeline.project=function(object,camera,order,list,clipping){
    if(object!==scene||!state.enabled||order!==0||camera.isArrayCamera||this._bundleDepth>0)
      return walk.call(this,object,camera,order,list,clipping)
    if(state.built!==edits){
      if(state.seen!==edits){state.seen=edits;state.calm=0;state.roster=null}
      if(++state.calm<=settle)return walk.call(this,object,camera,order,list,clipping)
      state.roster=new SceneRoster(scene)
      state.built=edits
    }
    if(!state.roster.supported)return walk.call(this,object,camera,order,list,clipping)
    state.roster.collect(this,camera,list,clipping)
  }
  return state
}
