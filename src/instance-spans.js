import {Box3,Frustum,Matrix4,Vector3} from 'three'

// Several plantings have hundreds of thousands of triangles per species.
// The underlying matrix order is spatial. Keep the instance streams and
// their IDs unchanged and draw the visible intervals with firstInstance.
// Recompute world-space bounds only when the instance stream changes.
export class InstanceSpans {
  boxes=[]
  version=-1
  constructor(mesh,grass=false){
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    this.center=geometry.boundingBox.getCenter(new Vector3())
    this.half=geometry.boundingBox.getSize(new Vector3()).multiplyScalar(.5)
    this.padding=mesh.material.positionNode?1:.02
    this.grass=grass
    if(grass){
      this.low=Math.min(0,geometry.boundingBox.min.y)
      this.high=Math.max(0,geometry.boundingBox.max.y)
    }
    // A wide interval reduces command count for low-poly plants.
    this.step=Math.max(1,Math.min(32,Math.ceil(9600/(geometry.index??geometry.attributes.position).count)))
    // At most one transition per group plus the end of the final run.
    this.ranges=new Uint32Array(1+Math.ceil(mesh.instanceMatrix.count/this.step))
  }
  fit(mesh){
    const {center:c,half:h,step,boxes,padding}=this
    const {count,instanceMatrix}=mesh,a=instanceMatrix.array
    const roots=this.grass&&mesh.geometry.attributes.collar
    if(this.version===instanceMatrix.version&&this.count===count&&this.source===instanceMatrix&&
       (!roots||this.roots===roots&&this.rootVersion===roots.version))return
    this.viewId=-1
    const capacity=1+Math.ceil(instanceMatrix.count/step)
    if(capacity>this.ranges.length)this.ranges=new Uint32Array(capacity)
    this.source=instanceMatrix
    this.version=instanceMatrix.version
    this.count=count
    if(roots){
      this.roots=roots
      this.rootVersion=roots.version
      this.fitGrass(roots.array,count)
      return
    }
    for(let i=0,k=0;i<count;i+=step,k++){
      const box=boxes[k]??=new Box3()
      box.makeEmpty()
      const end=Math.min(count,i+step)
      for(let j=i*16;j<end*16;j+=16){
        for(let d=0;d<3;d++){
          const x=a[j+d],y=a[j+d+4],z=a[j+d+8]
          const p=x*c.x+y*c.y+z*c.z+a[j+d+12]
          const r=Math.abs(x)*h.x+Math.abs(y)*h.y+Math.abs(z)*h.z+padding
          if(p-r<box.min.getComponent(d))box.min.setComponent(d,p-r)
          if(p+r>box.max.getComponent(d))box.max.setComponent(d,p+r)
        }
      }
    }
  }
  // The grass shader pins each stem to its collar, including when a
  // wheel flattens it. Wind and contact stay inside a 22.8 cm diamond.
  // Bound the complete growth interval and the 3.2 cm root inset.
  // Reading four floats per root saves scanning tens of thousands of
  // matrices every time the visible cells change.
  // The uploader clears the ranges before draw(). Read them while the
  // producer still owns them. Every changed root invalidates its complete
  // group, including the old and new last groups when the prefix resizes.
  updateRoots(mesh){
    const roots=mesh.geometry.attributes.collar
    const {count,instanceMatrix}=mesh
    if(!this.grass||!count||this.roots!==roots||this.source!==instanceMatrix||
       this.version+1!==instanceMatrix.version||this.rootVersion+1!==roots.version||
       !roots.updateRanges.length)return
    const a=roots.array,step=this.step
    const common=Math.min(this.count,count)
    const unchanged=this.count===count?count:common-common%step
    if(unchanged<count)this.fitGrass(a,count,unchanged)
    for(let i=0;i<roots.updateRanges.length;i++){
      const {start,count:n}=roots.updateRanges[i]
      const first=Math.floor(start/(4*step))*step
      const stop=Math.min(unchanged,(start+n)/4)
      if(first<stop)this.fitGrass(a,count,first,stop)
    }
    this.viewId=-1
    this.version=instanceMatrix.version
    this.rootVersion=roots.version
    this.count=count
  }
  fitGrass(a,count,first=0,stop=count){
    const {boxes,step,low,high}=this
    for(let i=first,k=first/step;i<stop;i+=step,k++){
      const box=boxes[k]??=new Box3()
      let west=Infinity,east=-Infinity,bottom=Infinity,top=-Infinity,north=Infinity,south=-Infinity
      const end=Math.min(count,i+step)*4
      for(let j=i*4;j<end;j+=4){
        const x=a[j],y=a[j+1],z=a[j+2],h=a[j+3]
        west=Math.min(west,x);east=Math.max(east,x)
        north=Math.min(north,z);south=Math.max(south,z)
        bottom=Math.min(bottom,y+h*low);top=Math.max(top,y+h*high)
      }
      box.min.set(west-.25,bottom-.05,north-.25)
      box.max.set(east+.25,top+.02,south+.25)
    }
  }
  draw(pass,info,ro,size,count,first,indexed=true){
    const {object:mesh,camera}=ro
    if(count*size<75000||count<=this.step||camera.isArrayCamera)return false
    this.fit(mesh)
    const frustum=view(camera)
    // The canopy depth and colour draws share bounds. Reuse exactly the
    // same intervals only under the same projection, including TAA jitter.
    const {ranges,step,boxes}=this
    if(this.viewId!==viewId||this.rangeCount!==count){
      this.viewId=viewId
      this.rangeCount=count
      let n=0,inside=false
      for(let i=0,j=0;i<count;i+=step,j++){
        const visible=frustum.intersectsBox(boxes[j])
        if(visible!==inside){ranges[n++]=i;inside=visible}
      }
      if(inside)ranges[n++]=count
      this.used=n
    }
    for(let i=0;i<this.used;i+=2){
      const from=ranges[i],n=ranges[i+1]-from
      if(indexed)pass.drawIndexed(size,n,first,0,from)
      else pass.draw(size,n,first,from)
      info.update(mesh,size,n)
    }
    return true
  }
}

// Do this at submission. A shadow pass can project the very same objects
// after the colour list was built. Work with the actual jittered projection.
const frustum=new Frustum(),projection=new Matrix4(),eye=new Matrix4(),combined=new Matrix4()
let coordinates,reverse,viewId=0
function view(camera){
  if(coordinates!==camera.coordinateSystem||reverse!==camera.reversedDepth||
    !projection.equals(camera.projectionMatrix)||!eye.equals(camera.matrixWorldInverse)){
    viewId++
    coordinates=camera.coordinateSystem
    reverse=camera.reversedDepth
    projection.copy(camera.projectionMatrix)
    eye.copy(camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(combined.multiplyMatrices(projection,eye),coordinates,reverse)
  }
  return frustum
}

export function instanceSpans(stage){
  // These batches use world coordinates and an identity parent. Never
  // apply that assumption to actors or the car's local rig.
  for(const list of [stage.landscape?.meshes,stage.plants?.meshes,stage.woodland.parts,stage.residential?.meshes]){
    for(const mesh of list??[]){
      if(!mesh.isInstancedMesh)continue
      const source=mesh.geometry.index??mesh.geometry.attributes.position
      if(!source||mesh.instanceMatrix.count*source.count<75000)continue
      const spans=mesh.instanceSpans=new InstanceSpans(mesh,stage.woodland.cover?.parts.includes(mesh))
      if(mesh.canopyDepth)mesh.canopyDepth.instanceSpans=spans
    }
  }
}
