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
  }
  fit(mesh){
    const {center:c,half:h,step,boxes,padding}=this
    const {count,instanceMatrix}=mesh,a=instanceMatrix.array
    const roots=this.grass&&mesh.geometry.attributes.collar
    if(this.version===instanceMatrix.version&&this.count===count&&this.source===instanceMatrix&&
       (!roots||this.roots===roots&&this.rootVersion===roots.version))return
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
  fitGrass(a,count){
    const {boxes,step,low,high}=this
    for(let i=0,k=0;i<count;i+=step,k++){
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
    let start=-1
    for(let i=0,j=0;i<count;i+=this.step,j++){
      if(frustum.intersectsBox(this.boxes[j])){
        if(start<0)start=i
      }else if(start>=0){
        if(indexed)pass.drawIndexed(size,i-start,first,0,start)
        else pass.draw(size,i-start,first,start)
        info.update(mesh,size,i-start)
        start=-1
      }
    }
    if(start>=0){
      if(indexed)pass.drawIndexed(size,count-start,first,0,start)
      else pass.draw(size,count-start,first,start)
      info.update(mesh,size,count-start)
    }
    return true
  }
}

// Do this at submission. A shadow pass can project the very same objects
// after the colour list was built. Work with the actual jittered projection.
const frustum=new Frustum(),projection=new Matrix4(),eye=new Matrix4(),combined=new Matrix4()
let coordinates,reverse
function view(camera){
  if(coordinates!==camera.coordinateSystem||reverse!==camera.reversedDepth||
    !projection.equals(camera.projectionMatrix)||!eye.equals(camera.matrixWorldInverse)){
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
