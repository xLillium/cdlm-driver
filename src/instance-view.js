import {Box3,Vector3} from 'three'
import {instanceSpans} from './instance-spans.js'

// Trees, hedges and parked cars use individual instance matrices in Lambert
// space and an identity parent. Their visible prefix changes at district
// boundaries. A single sphere for an entire village block usually includes
// the eye, even when every car in the row is behind it.
const middle=new Vector3(),extent=new Vector3()

export class InstanceView {
  constructor(mesh,wind=0){
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    this.c=geometry.boundingBox.getCenter(new Vector3())
    this.h=geometry.boundingBox.getSize(new Vector3()).multiplyScalar(.5)
    this.wind=wind+.006
    this.boxes=[]
    this.version=-1
    this.valid=0
    this.mesh=mesh
  }
  bounds(i,array){
    const {c,h,boxes,wind}=this
    const box=boxes[i]??=new Box3()
    const o=i*16
    for(let j=0;j<3;j++){
      const a=array[o+j],b=array[o+j+4],d=array[o+j+8]
      middle.setComponent(j,c.x*a+c.y*b+c.z*d+array[o+j+12])
      extent.setComponent(j,h.x*Math.abs(a)+h.y*Math.abs(b)+h.z*Math.abs(d)+wind)
    }
    box.min.subVectors(middle,extent)
    box.max.addVectors(middle,extent)
    box.testedAt=-1
    return box
  }
  intersects(frustum){
    const {count,instanceMatrix}=this.mesh
    const sight=this.stage?.visibility
    const walls=sight?.covers(frustum)
    if(this.version!==instanceMatrix.version||this.source!==instanceMatrix){
      this.source=instanceMatrix
      this.version=instanceMatrix.version
      this.valid=0
      this.lastHit=-1
      this.lastWallHit=-1
    }
    // Test the last visible instance first. The shadow camera often sees
    // the opposite end of the planting, so keep its hint independent.
    // A hit is always tested against the current frustum and walls.
    const hint=walls?this.lastWallHit:this.lastHit
    if(hint>=0&&hint<count){
      const box=this.boxes[hint]
      if(frustum.intersectsBox(box)&&(!walls||!sight.hidden(box)))return true
    }
    // Stop at the first positive. Never edit count here. A shadow pass can
    // run between projecting the driver camera and submitting its draws.
    for(let i=0;i<count;i++){
      if(i===hint)continue
      if(i===this.valid){
        this.bounds(i,instanceMatrix.array)
        this.valid++
      }
      const box=this.boxes[i]
      if(frustum.intersectsBox(box)&&(!walls||!sight.hidden(box))){
        if(walls)this.lastWallHit=i
        else this.lastHit=i
        return true
      }
    }
    return false
  }
}

function seen(frustum){
  return this.view.intersects(frustum)
}

export function instanceViews(stage){
  const entries=[]
  const add=(mesh,street=false)=>{
    if(!mesh.isInstancedMesh||mesh.frustumCulled&&!street)return
    // Largest bend of the tree crowns at full wind is below 0.62 m in
    // either axis. Reserve a margin for the leaf flutter in every view.
    mesh.view=new InstanceView(mesh,mesh.material.positionNode?.isNode ? .76 : 0)
    if(stage.backend==='WebGPU')mesh.view.stage=stage
    mesh.intersectsFrustum=seen
    mesh.frustumCulled=true
    entries.push(mesh)
  }
  for(const mesh of stage.woodland.parts)add(mesh)
  for(const mesh of stage.plants?.meshes??[])add(mesh)
  stage.parking?.root.traverse(add)
  // The aggregate spheres for window boxes and flower beds can span
  // several buildings. Test each static instance before drawing a block.
  if(stage.backend==='WebGPU')for(const mesh of stage.streetscape?.meshes??[])add(mesh,true)
  if(import.meta.env?.PROD&&stage.backend==='WebGPU')instanceSpans(stage)
  return enabled=>{for(const mesh of entries)mesh.frustumCulled=enabled}
}
