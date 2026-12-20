import * as T from 'three'
import {surveySteps} from './survey-steps.js'
import {SUN_LAYER} from './shadows.js'
import {SurveySurface} from './survey.js'
import {IndexRuns} from './ranges.js'
import {weldDepth} from './depth-weld.js'
export {weldDepth}

// Static depth depends on position and face orientation. The shutter colour,
// roof normal map and glazing finish do not contribute. Keep cut-outs, open
// screens, moving branches and skinned actors with their own depth programs.
function solid(mesh){
  const m=mesh.material
  return mesh.castShadow&&mesh.layers.mask===1<<SUN_LAYER&&mesh.geometry.index&&
    !m.transparent&&!m.alphaTest&&!m.alphaHash&&!m.alphaMap&&!m.displacementMap&&
    !m.positionNode&&m.shadowSide==null&&!mesh.customDepthMaterial
}

const rank=c=>Math.floor(c.x/56)+65536*Math.floor(c.z/56)
function positions(sources){
  const capacity=sources.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0)
  const xyz=new Float32Array(3*capacity)
  let start=0
  for(const {geometry} of sources){
    const p=geometry.attributes.position.array
    xyz.set(p,start)
    start+=p.length
  }
  return xyz
}

function assemble(sources,prepared){
  const firstSource=sources[0],side=firstSource.material.side
  const tiles=[]
  let offset=0
  for(const mesh of sources){
    const {index,attributes:{position}}=mesh.geometry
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
  const {points,mapping}=prepared??weldDepth(positions(sources))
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

function casters({surfaces,landmarks}){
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
  return Array.from(groups.values()).filter(group=>group.length>1)
}

// After the architecture is fitted, the caster transforms and vertex
// streams are immutable. Weld their copies while the main thread builds
// street sightlines. Keep the originals for inspection and local fallback.
export function prepareSolar(stage){
  if(typeof Worker==='undefined')return
  const groups=casters(stage)
  return new Promise(resolve=>{
    const worker=new Worker(new URL('./solar-worker.js',import.meta.url),{type:'module',name:'solar-worker'})
    const finish=batches=>{worker.terminate();resolve({groups,batches})}
    worker.onerror=e=>{e.preventDefault();finish()}
    worker.onmessageerror=()=>finish()
    worker.onmessage=({data})=>finish(data)
    try{
      const positionsByGroup=groups.map(positions)
      worker.postMessage(positionsByGroup,positionsByGroup.map(a=>a.buffer))
    }catch{finish()}
  }).catch(()=>({groups}))
}

export function solarSurvey(stage,inspect=false,yieldFrame,prepared){
  return surveySteps(solarSteps(stage,inspect,prepared),yieldFrame)
}
function* solarSteps(stage,inspect,prepared){
  const {survey,surfaces}=stage
  const groups=prepared?.groups??casters(stage)
  const combined=[],detached=[]
  for(const sources of groups){
    yield
    const batch=assemble(sources,prepared?.batches?.[combined.length])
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
