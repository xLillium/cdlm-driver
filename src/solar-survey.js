import * as T from 'three'
import {surveySteps} from './survey-steps.js'
import {SUN_LAYER} from './shadows.js'
import {SurveySurface} from './survey.js'
import {IndexRuns} from './ranges.js'

// Static depth depends on position and face orientation. The shutter colour,
// roof normal map and glazing finish do not contribute. Keep cut-outs, open
// screens, moving branches and skinned actors with their own depth programs.
function solid(mesh){
  const m=mesh.material
  return mesh.castShadow&&mesh.layers.mask===1<<SUN_LAYER&&mesh.geometry.index&&
    !m.transparent&&!m.alphaTest&&!m.alphaHash&&!m.alphaMap&&!m.displacementMap&&
    !m.positionNode&&m.shadowSide==null&&!mesh.customDepthMaterial
}

// Corners are duplicated by UV seams, split normals and material groups in
// the colour meshes. Collapse only bit-identical depth positions. A direct
// mapped cache trades a few missed matches for bounded memory, even over
// the whole town. Writing to the compact prefix cannot affect unread data.
export function weldDepth(xyz){
  const bits=new Int32Array(xyz.buffer,xyz.byteOffset,xyz.length)
  const lookup=new Uint32Array(1<<18),mapping=new Uint32Array(xyz.length/3)
  let length=0
  for(let i=0,j=0;i<xyz.length;i+=3,j++){
    const x=bits[i],y=bits[i+1],z=bits[i+2]
    const tag=(Math.imul(x,0x91e10da5)^Math.imul(y,0x6c8e9cf5)^Math.imul(z,0xb5297a4d))>>>14
    const id=lookup[tag]-1,k=id*3
    if(id>=0&&bits[k]===x&&bits[k+1]===y&&bits[k+2]===z){
      mapping[j]=id
    }else{
      const k=3*length
      bits[k]=x;bits[k+1]=y;bits[k+2]=z
      mapping[j]=length
      lookup[tag]=++length
    }
  }
  return {points:xyz.slice(0,3*length),mapping}
}

const rank=c=>Math.floor(c.x/56)+65536*Math.floor(c.z/56)
function assemble(sources){
  const firstSource=sources[0],side=firstSource.material.side
  const capacity=sources.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0)
  const xyz=new Float32Array(3*capacity)
  const tiles=[]
  let offset=0
  for(const mesh of sources){
    const {index,attributes:{position}}=mesh.geometry
    xyz.set(position.array,offset*3)
    if(mesh.tiles){
      for(const {obj,indices,box,c} of mesh.tiles)tiles.push({obj,indices,box,c,offset,rank:rank(c)})
    }else{
      const root=mesh.parent,box=mesh.worldBox,c=box.getCenter(new T.Vector3())
      const obj={dynamic:true,castShadow:true,get visible(){return root.visible}}
      tiles.push({obj,indices:index.array,box,c,offset,rank:rank(c)})
    }
    offset+=position.count
  }
  // Nearby casters usually make one run in the immutable GPU index.
  tiles.sort((a,b)=>a.rank-b.rank)
  const {points,mapping}=weldDepth(xyz)
  const streams={position:new T.BufferAttribute(points,3)}
  const out=new SurveySurface('Soleil / '+side,new T.MeshBasicMaterial({side}),tiles,streams,SUN_LAYER)
  out.matrix.copy(firstSource.matrixWorld)
  out.matrixWorld.copy(out.matrix)
  const a=out.geometry.index.array
  let first=0
  for(const tile of tiles){
    const {indices,offset}=tile
    for(let i=0;i<indices.length;i++)a[first+i]=mapping[offset+indices[i]]
    tile.indices=a.subarray(first,first+indices.length)
    first+=indices.length
  }
  out.runs=new IndexRuns(out)
  return out
}

export function solarSurvey(stage,inspect=false,yieldFrame){
  return surveySteps(solarSteps(stage,inspect),yieldFrame)
}
function* solarSteps(stage,inspect){
  const {survey,surfaces,landmarks}=stage
  const groups=new Map()
  const gather=m=>{
    if(!m.isMesh||!solid(m))return
    // Respect each local frame down to the last matrix element. Converting
    // to world floats before projection shifts fine cable and awning edges.
    const key=m.material.side+' / '+m.matrixWorld.elements.join(',')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(m)
  }
  for(const mesh of surfaces)gather(mesh)
  for(const {high,low} of landmarks){
    for(const root of [high,low])if(root)for(const child of root.children)gather(child)
  }
  const combined=[],detached=[]
  for(const sources of groups.values()){
    if(sources.length<2)continue
    yield
    const batch=assemble(sources)
    combined.push(batch)
    for(const mesh of sources){
      if(inspect)detached.push({mesh,parent:mesh.parent})
      mesh.removeFromParent()
    }
    survey.add(batch)
  }
  stage.surfaces=surfaces.filter(m=>m.parent===survey)
  const res={combined}
  if(inspect)res.enable=enabled=>{
    for(const mesh of combined)mesh.visible=enabled
    for(const {mesh,parent} of detached){
      if(enabled)mesh.removeFromParent()
      else if(mesh.parent!==parent)parent.add(mesh)
    }
  }
  return res
}
