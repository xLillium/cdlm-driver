import {Matrix4,Quaternion,Vector3,Vector4} from 'three'
import {smooth} from './math.js'

const capacity=13 // RIVE, then the twelve closest circulating cars
const rows=(n,Type)=>Array.from({length:n},()=>new Type())

// Only pixels inside a recorded vehicle box can receive its motion.
// Enclose that box with a sphere, with room for MSAA and temporal jitter.
// Keep recording the whole fleet for TAA and for vehicles entering view.
export function inShutter(camera,centre,box){
  const m=camera.projectionMatrix.elements
  const r=Math.hypot(box.x,box.y,box.z)+.5
  const z=-centre.z
  return z+r>=camera.near&&z-r<=camera.far&&
    Math.abs(m[0]*centre.x-m[8]*z)<=z+r*Math.hypot(1,m[0])&&
    Math.abs(m[5]*centre.y-m[9]*z)<=z+r*Math.hypot(1,m[5])
}

// Subtract the current projection in double precision before upload. The
// temporal shader can then project the small clip-space displacement
// without subtracting two rounded screen positions near the edge of frame.
function clipDelta(previous,current){
  for(let i=0;i<16;i++)previous.elements[i]-=current.elements[i]
}

// Precompose the two camera-relative transforms in double precision. This
// matters most at the dials, centimetres from the eye and kilometres from
// the map origin. No subtraction of large world positions in the shader.
export class RoadShutter {
  // Signed metres per exposure (XYZ) and shutter time / frame time (W).
  travel={value:new Vector4(0,0,0,0)}
  previousVP=new Matrix4()
  worldClip=new Matrix4()
  // The shutter can synthesize travel for a posed moving car. Temporal
  // reconstruction uses only the observed change in clip coordinates.
  temporalWorld=new Matrix4()
  temporalClip=rows(capacity,Matrix4)
  objectExposure=0
  viewToBody=rows(capacity,Matrix4)
  previousClip=rows(capacity,Matrix4)
  bounds=rows(capacity,Vector4)
  hubs=rows(capacity*4,Vector4)
  axles=rows(capacity*4,Vector4)
  fleet=[]
  history=new WeakMap()
  position=new Vector3()
  rotation=new Quaternion()
  lastCentre=new Vector3()
  centre=new Vector3()
  previous=new Matrix4()
  trafficCentre=new Vector3()
  velocity=new Vector3()
  offset=new Vector3()
  count=0
  frame=0

  track(camera,pose,d,enabled,mode,dt=1/60,model,active,manualAngular){
    // Sample the pose and FOV on the same tick, independent of wet-street
    // or mirror updates. Three's Camera also rebuilds matrixWorldInverse.
    camera.updateMatrixWorld()
    const t=this.travel.value.set(0,0,0,0)
    this.count=0
    this.inView=false
    const expose=enabled&&dt>0&&dt<.25
    const turn=this.rotation.angleTo(camera.quaternion)
    const cut=!this.valid||mode!==this.mode||turn>.54||dt>=.25||this.aspect!==camera.aspect||
      this.position.distanceToSquared(camera.position)>25||Math.abs(this.fov-camera.fov)>5
    const speed=Math.abs(d.speed)
    const angular=cut||!expose?0:Math.min(turn/dt,manualAngular??Infinity)
    // A held pose (also used for fixed exposures) has no two distinct
    // positions. Reconstruct the translation from the signed body velocity.
    const held=cut||this.centre.set(pose.x,pose.y,pose.z).equals(this.lastCentre)
    // Keep town turns clear through 44 km/h, then reach full exposure at
    // 50. Only a deliberate pan opens early. Uninstrumented cameras retain
    // the original speed ramp and use their measured rotation as pan rate.
    const moving=smooth((manualAngular==null?40:45)/3.6,50/3.6,speed)
    const opening=Math.max(moving,smooth(.16,.6,angular))
    // Fixed virtual shutter, near 180 degrees at 48 fps. Keep the same
    // exposure in seconds across different display refresh rates.
    const duration=this.duration=expose ? .0095+.002*smooth(12,32,speed) : 0
    const exposure=opening*duration
    this.offset.setScalar(0)
    if(cut)this.previousVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    this.temporalWorld.multiplyMatrices(this.previousVP,camera.matrixWorld)
    if(duration>0){
      const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw),u=d.speed,v=d.v||0
      this.velocity.set(-s*u-c*v,u*(d.roadPitch||0),-c*u+s*v)
      t.set(this.velocity.x*exposure,this.velocity.y*exposure,this.velocity.z*exposure,exposure/dt)
      // Advance the virtual camera and player by identical amounts in a
      // held exposure. They cancel for the car, but not for static scenery.
      this.offset.copy(this.velocity).multiplyScalar(held?dt:0)
      this.worldClip.makeTranslation(this.offset).multiply(camera.matrixWorld).premultiply(this.previousVP)
    }else this.worldClip.copy(this.temporalWorld)
    clipDelta(this.temporalWorld,camera.projectionMatrix)
    if(model){
      this.record(camera,model,d,dt,cut,0)
      const list=this.fleet
      list.length=0
      if(active)for(const entry of active){
        const [agent,car]=entry
        if(agent.active!==false&&Math.abs(agent.speed)>.01&&car.root.visible)list.push(entry)
      }
      const distance=entry=>entry[1].root.position.distanceToSquared(camera.position)
      list.sort((a,b)=>distance(a)-distance(b))
      this.count=Math.min(capacity-1,list.length)
      for(let i=0;i<this.count;i++){
        const [agent,car]=list[i]
        this.record(camera,car,agent,dt,cut,i+1)
      }
    }
    this.objectExposure=duration&&(this.inView||speed>5)?duration/dt:0
    this.valid=true
    this.mode=mode
    this.aspect=camera.aspect
    this.fov=camera.fov
    this.position.copy(camera.position)
    this.rotation.copy(camera.quaternion)
    this.lastCentre.set(pose.x,pose.y,pose.z)
    this.previousVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    this.frame++
  }

  record(camera,model,agent,dt,cut,index){
    const {body,wheels,width,length}=model
    body.updateWorldMatrix(true,false)
    const current=body.matrixWorld
    const local=this.viewToBody[index].copy(current).invert().multiply(camera.matrixWorld)
    let last=this.history.get(agent)
    if(!last){
      last={matrix:new Matrix4()}
      this.history.set(agent,last)
    }
    const previous=this.previous
    const delta=this.centre.setFromMatrixPosition(current).sub(this.velocity.setFromMatrixPosition(last.matrix))
    const fresh=cut||last.frame!==this.frame||delta.lengthSq()>25
    previous.copy(fresh?current:last.matrix)
    const real=this.temporalClip[index].multiplyMatrices(this.previousVP,previous).multiply(local)
    if(index&&this.duration&&(fresh||!delta.lengthSq()||this.offset.lengthSq())){
      if(fresh||!delta.lengthSq()){
        // New / held traffic still has a lane velocity along local -Z.
        this.velocity.setFromMatrixColumn(current,2).multiplyScalar(agent.speed*dt)
        previous.setPosition(this.centre.setFromMatrixPosition(current).add(this.velocity))
      }
      previous.setPosition(this.centre.setFromMatrixPosition(previous).add(this.offset))
      this.previousClip[index].multiplyMatrices(this.previousVP,previous).multiply(local)
    }else this.previousClip[index].copy(real)
    clipDelta(real,camera.projectionMatrix)
    // W distinguishes an invalid history from a moving or stopped axle.
    const rolling=wheels.some(w=>Math.abs(w.omega)*w.radius>.15)
    this.bounds[index].set(width*.5+.09,model.spec.id==='van'?2.55:1.92,length*.5+.09,fresh?1:rolling?-1:0)
    if(index&&!this.inView&&this.duration){
      const centre=this.trafficCentre.setFromMatrixPosition(current).applyMatrix4(camera.matrixWorldInverse)
      this.inView=inShutter(camera,centre,this.bounds[index])
    }
    last.matrix.copy(current)
    last.frame=this.frame+1

    if(!this.duration)return
    for(let i=0;i<4;i++){
      const {wheel,radius,omega}=wheels[i]
      wheel.updateWorldMatrix(true,false)
      const j=index*4+i
      const hub=this.centre.setFromMatrixPosition(wheel.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      this.hubs[j].set(hub.x,hub.y,hub.z,radius)
      const axis=this.velocity.setFromMatrixColumn(wheel.matrixWorld,2).transformDirection(camera.matrixWorldInverse)
      const sweep=omega*this.duration*smooth(5,10,Math.abs(omega)*radius)
      this.axles[j].set(axis.x,axis.y,axis.z,Math.max(-1.6,Math.min(1.6,sweep)))
    }
  }
}
