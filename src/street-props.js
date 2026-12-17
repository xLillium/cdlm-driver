import * as T from 'three'

// Blender spreads the catalogue out for inspection. Use the local meshes
// at their own origins for the grip sockets and the market counters.
export function propShapes(models){
  const parts={}
  models.traverse(o=>{if(o.isMesh)parts[o.name]=o.geometry})
  return parts
}

// Merge the small opaque details of one prop at load time. All dimensions
// are in metres, with Y up. A common vertex palette avoids a draw per colour.
export class StreetProps {
  positions=[]
  normals=[]
  colors=[]
  indices=[]
  transform=new T.Matrix4()
  rotation=new T.Matrix4()
  normal=new T.Matrix3()
  angle=new T.Euler()
  point=new T.Vector3()
  tint=new T.Color()
  box=new T.BoxGeometry()
  fruit=new T.SphereGeometry(.5,7,5)
  rod=new T.CylinderGeometry(.5,.5,1,10)
  hoop=new T.TorusGeometry(.48,.02,6,36)

  // Set a local frame for a stand or fixture.
  at(x,y,z,yaw=0){
    this.transform.makeRotationY(yaw).setPosition(x,y,z)
  }
  put(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const {position,normal,color:paint}=shape.attributes
    const base=this.positions.length/3, p=this.point
    const m=this.rotation.makeRotationFromEuler(this.angle.set(rx,ry,rz,'YXZ'))
    m.scale(p.set(w,h,d)).setPosition(x,y,z).premultiply(this.transform)
    this.normal.getNormalMatrix(m)
    const c=this.tint.set(color)
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(m)
      this.positions.push(p.x,p.y,p.z)
      p.fromBufferAttribute(normal,i).applyNormalMatrix(this.normal)
      this.normals.push(p.x,p.y,p.z)
      if(paint)this.colors.push(c.r*paint.getX(i),c.g*paint.getY(i),c.b*paint.getZ(i))
      else this.colors.push(c.r,c.g,c.b)
    }
    const ids=shape.index.array
    for(let i=0;i<ids.length;i++)this.indices.push(base+ids[i])
  }
  block(...args){this.put(this.box,...args)}
  round(...args){this.put(this.fruit,...args)}
  tube(...args){this.put(this.rod,...args)}
  mesh(name,material){
    const geometry=new T.BufferGeometry()
    const attr=values=>new T.Float32BufferAttribute(values,3)
    geometry.setAttribute('position',attr(this.positions))
    geometry.setAttribute('normal',attr(this.normals))
    geometry.setAttribute('color',attr(this.colors))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    const m=new T.Mesh(geometry,material)
    m.name=name
    m.castShadow=m.receiveShadow=true
    return m
  }
}
