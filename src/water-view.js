import {RIVER_SLOPE} from './river-plane.js'
import * as T from 'three'

// For the narrow channel, a radius around every bank vertex spills into
// the parallel streets. Test the volume occupied by the water itself.
export function channelBounds(row){
  const ring=row.outer.map(([x,z])=>new T.Vector2(x,z))
  return T.ShapeUtils.triangulateShape(ring,[]).map(indices=>{
    const box=new T.Box3()
    for(const i of indices){
      const p=ring[i]
      box.expandByPoint(new T.Vector3(p.x,row.h,p.y))
    }
    return box.expandByScalar(.18)
  })
}

// The upstream Roumer follows a grade rather than a single map level.
// Build short local reflection planes from exposed cross sections only.
// Never elect a virtual camera for the buried part of a culvert.
export function reachStations(net,part){
  const {pos:p}=part,stations=[],hit={}
  let last
  for(let i=0;i<p.length;i+=12){
    const x=(p[i]+p[i+3])*.5,z=(p[i+2]+p[i+5])*.5,h=p[i+1]
    if(last&&Math.abs(h-last.h)<.12&&(x-last.x)**2+(z-last.z)**2<25)continue
    const floor=net.contact.lookup(x,z,null,hit)
    if(!floor||floor.code!==1||floor.y>=h-.01)continue
    const bounds=[new T.Box3(new T.Vector3(x-4,h-.2,z-4),new T.Vector3(x+4,h+.2,z+4))]
    last={x,z,h,d:16,r:5,bounds}
    stations.push(last)
  }
  return stations
}

// A line to a cell centre can disappear behind the levee while the edge
// of the river remains visible. Reject the cell only if a full transverse
// section of terrain rises above all the rays reaching its 24 m envelope.
// Only use this for distant Loire cells, far from the bridge and slipways.
// The railway and the lower bank can be much closer to the driver than
// the far cells of the Loire. Include transverse sections along the near
// quarter. Off-axis views through Rue Falloux can otherwise miss both.
const cuts=[.53,.67,.40,.73,.32,.2,.28,.48,.17,.34]
// A narrow embankment can fall between the coarse sections, especially
// at the far end of a long view. Fill the gaps at roughly 10 m intervals
// using the same full-width, height-padded test.
const closeCuts=[...cuts,.45,.57,.62,.77,.81,.85,.24,.37]
export function behindLevee(net,eye,row,sections=cuts){
  const dx=row.x-eye.x,dz=row.z-eye.z
  const dd=dx*dx+dz*dz
  if(dd<86*86)return false
  const distance=Math.sqrt(dd),r=row.r
  const dxStep=-dz/distance,dzStep=dx/distance
  const waterTop=row.h+RIVER_SLOPE*row.x+.16
  const height=eye.y-waterTop
  if(height<1.6)return false
  const cone=distance*r/Math.sqrt(dd-r*r)
  for(const k of sections){
    if(k*distance>distance-r-4)continue
    const limit=100*(eye.y-height*k*distance/(distance+r)+.84)
    const x=eye.x+k*dx,z=eye.z+k*dz
    if(net.ground[net.index(x,z)]<limit)continue
    let blocked=true
    const width=Math.ceil(k*cone+2)
    for(let i=-width;i<=width;i++){
      const index=net.index(x+dxStep*i,z+dzStep*i)
      if(net.water[index]||net.ground[index]<limit){
        blocked=false
        break
      }
    }
    if(blocked)return true
  }
  return false
}

export class WaterView {
  constructor(net,precise=false){
    this.net=net
    this.precise=precise
    this.cell=new T.Sphere()
    this.frustum=new T.Frustum()
    this.projection=new T.Matrix4()
    this.frame=-1
  }
  visible(camera,frame,row){
    if(row.main&&!this.precise)return !behindLevee(this.net,camera.position,row)
    if(!row.main&&!row.bounds)return true
    if(this.frame!==frame){
      camera.updateMatrixWorld()
      this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.projection,camera.coordinateSystem,camera.reversedDepth)
      this.frame=frame
    }
    if(row.main){
      this.cell.center.set(row.x,row.h+RIVER_SLOPE*row.x,row.z)
      this.cell.radius=row.r+.5
      return this.frustum.intersectsSphere(this.cell)&&!behindLevee(this.net,camera.position,row,closeCuts)
    }
    for(const box of row.bounds)if(this.frustum.intersectsBox(box))return true
    return false
  }
}
