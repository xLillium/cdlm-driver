import {Vector3,Quaternion} from 'three'
import {angle,clamp,dist,mix,smooth} from './math.js'
import {boomReach} from './boom.js'
import {BoardingPose} from './boarding-pose.js'
import {driverStepZ} from './walk.js'
import {doorSpecs} from './vehicle_doors.js'

const start=new Vector3(),end=new Vector3(),eye=new Vector3(),aim=new Vector3()
const enteringTime=2.48,exitingTime=2.64
const stepX=-1.42

// Finish a short approach with both boots at the stance the transfer
// starts from. A partial stride otherwise leaves one foot a half step away.
function settleFoot(contact,side,t){
  contact.x=mix(contact.x,.123*side,t)
  contact.z=mix(contact.z,.032*side,t)
  contact.yaw=mix(contact.yaw,-.122*side,t)
  contact.pitch*=1-t
  contact.lift=contact.lift*(1-t)+.058*Math.sin(t*Math.PI)
}

function place(v,car,x,y,z){
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  return v.set(car.x+c*x+s*z,car.y+y,car.z+c*z-s*x)
}

// Keep one continuous simulation clock for door angle, rig, camera and
// sound. There is only one occupant: the seated driver is omitted by
// model.update while the parked walker performs the whole transfer.
export class Boarding {
  phase=0
  entering=false
  duration=0
  eye=new Vector3()
  orientation=new Quaternion()
  outside=new Vector3()
  origin=new Vector3()
  constructor(game){
    this.game=game
    this.pose=new BoardingPose(game)
  }
  get active(){return this.duration>0}
  nearDoor(){
    const {car,walk}=this.game
    if(!walk.active||Math.abs(walk.y-car.y)>.54)return false
    place(end,car,stepX,0,driverStepZ(car))
    const x=walk.x-car.x,z=walk.z-car.z
    return dist(end,walk)<1.17&&x*Math.cos(car.yaw)-z*Math.sin(car.yaw)<-1
  }
  clearDoor(passenger=false){
    const {car,net,traffic,walk}=this.game
    const side=passenger?1:-1,spec=doorSpecs[car.id]
    // Sample the fan swept between the B pillar and the fully open latch.
    // The ~14 cm separation of adjacent tips is smaller than the clearance.
    const x=side*spec.hingeX,z=spec.hingeZ,length=spec.rear-z
    const offset=spec.handle[0]-spec.hingeX
    place(start,car,x,.66,z)
    for(let i=0;i<=10;i++){
      const a=i*spec.angle/10
      place(end,car,x+side*(length*Math.sin(a)+offset*Math.cos(a)),.66,
        z+length*Math.cos(a)-offset*Math.sin(a))
      if(boomReach(net,start,end,.096,traffic.near)<1)return false
      if(walk.neighbours)for(const actor of walk.neighbours.values()){
        if(!actor.root.visible)continue
        const p=actor.root.position
        if(Math.abs(p.y-car.y)>1.65)continue
        const u=end.x-start.x,v=end.z-start.z
        const dx=p.x-start.x,dz=p.z-start.z
        const t=clamp((dx*u+dz*v)/(u*u+v*v),0,1)
        if((dx-t*u)**2+(dz-t*v)**2<.1)return false
      }
    }
    return true
  }
  start(entering){
    const {game}=this
    const {car,walk,stage,cam,net}=game
    if(this.active||entering!==walk.active)return false
    if(!entering&&Math.abs(car.speed)>.75){
      game.notify('Stop to get out')
      return false
    }
    if(entering&&!this.nearDoor()){
      game.notify('Move to the driver’s door')
      return false
    }
    if(!this.clearDoor()){
      game.notify('The driver’s door is blocked')
      return false
    }
    this.approach=0
    if(entering){
      place(this.outside,car,stepX,0,driverStepZ(car))
      const p=net.sample(this.outside.x,this.outside.z,car.y)
      this.outside.y=p.y
      this.origin.copy(walk)
      this.yaw=walk.yaw
      start.copy(this.origin);start.y+=.76
      end.copy(this.outside);end.y+=.76
      if(p.wet||Math.abs(p.y-car.y)>.54||boomReach(net,start,end,.27,game.traffic.near)<1){
        game.notify('Clear the space beside the driver’s door')
        return false
      }
      const gap=dist(this.origin,this.outside),turn=Math.abs(angle(this.yaw-car.yaw))
      if(gap>.015||turn>.025)this.approach=Math.max(.31,gap/1.26,turn/4.2)
    }else{
      if(!walk.exit(true))return false
      this.outside.copy(walk)
      car.park()
      // The fixed step no longer updates car.prev while the driver is out.
      // Keep the parked car from vibrating between its last two samples.
      Object.assign(car.prev,{x:car.x,y:car.y,z:car.z,yaw:car.yaw})
    }
    const camera=stage.camera
    this.eye.copy(camera.position)
    this.orientation.copy(camera.quaternion)
    this.fov=camera.fov
    this.walkCamera=entering&&walk.first
    this.carCamera=cam.mode===1||cam.mode===2
    this.initialDoor=car.doorOpen||0
    this.entering=entering
    this.phase=entering?1:0
    this.elapsed=0
    this.duration=(entering?enteringTime:exitingTime)+this.approach
    this.pose.prepare(driverStepZ(car))
    if(!this.approach)walk.stop()
    cam.reset()
    return true
  }
  step(dt){
    if(!this.active)return
    const {car,walk}=this.game
    this.elapsed+=dt
    if(this.elapsed<this.approach){
      // Walk the last step back to the pull, including a pivot for anyone
      // approaching from the nose, rather than snapping onto a marker.
      const t=this.elapsed/this.approach,r=smooth(0,1,t)
      const {origin,outside}=this
      walk.x=mix(origin.x,outside.x,r);walk.z=mix(origin.z,outside.z,r)
      walk.viewY=walk.y=this.game.net.height(walk.x,walk.z,walk.y)
      const yaw=this.yaw+angle(car.yaw-this.yaw)*r
      walk.turn=angle(yaw-walk.yaw)/Math.max(dt,.001)
      walk.yaw=walk.heading=yaw
      walk.speed=dist(origin,outside)*6*t*(1-t)/this.approach
      const facing=(origin.x-outside.x)*Math.sin(yaw)+(origin.z-outside.z)*Math.cos(yaw)
      walk.pace=facing*6*t*(1-t)/this.approach
      const gait=walk.gait
      gait.step(walk,dt)
      const settle=smooth(.63,1,t)
      settleFoot(gait.left,-1,smooth(.40,.83,t))
      settleFoot(gait.right,1,settle)
      gait.activity*=1-settle;gait.lean*=1-settle;gait.run*=1-settle
      return
    }
    if(this.approach&&this.phase===1){
      const {x,y,z}=this.outside
      walk.x=x;walk.viewY=walk.y=y;walk.z=z;walk.yaw=walk.heading=car.yaw
      walk.stop()
    }
    const r=clamp((this.elapsed-this.approach)/(this.duration-this.approach),0,1)
    const t=this.phase=this.entering?1-r:r
    const opening=smooth(.109,.35,t),closing=1-smooth(.77,.94,t)
    car.doorOpen=opening*closing+this.initialDoor*(this.entering?1-closing:1-opening)
    if(this.elapsed>=this.duration){
      this.reset()
      if(this.entering)walk.enter(true)
      else{
        walk.heading=walk.yaw=car.yaw
        walk.first=false;walk.pitch=.16
        walk.stop()
      }
    }
  }
  reset(){
    this.duration=0
    this.game.car.doorOpen=0
  }
  draw(dt,moveCamera=true){
    if(!this.active)return
    const {walk}=this.game
    if(this.elapsed<this.approach)walk.draw(dt,false)
    else this.pose.draw(this.phase,dt)
    if(moveCamera)this.frame(dt)
  }
  frame(dt){
    const {car,cam,stage,traffic,model,settings}=this.game
    const camera=stage.camera,t=this.phase
    const lift=smooth(.27,.75,t)
    // From chase, push in behind the driver's shoulder. An onboard lens
    // cuts on the latch instead of travelling through the driver or roof.
    const steady=settings.motion===false
    let blend=0
    if(!steady){
      if(!this.carCamera&&t<.35)blend=1-smooth(0,.35,t)
      else if(!this.walkCamera&&t>.68){
        const travel=this.entering?(this.duration-this.elapsed)/enteringTime:t
        blend=smooth(.68,1+this.approach/enteringTime,travel)
      }
    }
    if(blend>0){
      if(this.entering===(t>.68)){
        camera.position.copy(this.eye)
        camera.quaternion.copy(this.orientation)
        camera.fov=this.fov
      }else if(this.entering){
        cam.snap=true
        cam.driving(0,car,car,model,{},traffic.near)
      }else{
        const d=camera.aspect<1?5:3.64
        const stepZ=driverStepZ(car)
        place(aim,car,stepX,this.outside.y-car.y+1.39,stepZ)
        place(camera.position,car,stepX+.35,this.outside.y-car.y+1.39+d*Math.sin(.16),stepZ+d*Math.cos(.16))
        camera.lookAt(aim.x-Math.sin(car.yaw),aim.y-Math.sin(.16),aim.z-Math.cos(car.yaw))
        camera.fov=57
      }
      this.endpoint.copy(camera.quaternion)
    }
    const aspect=clamp(1.05/camera.aspect,1,1.52)
    place(aim,car,mix(-.69,-1.34,lift),mix(.74,.97,lift)+this.pose.base*lift,.24)
    place(eye,car,-1-2.57*aspect,1.47+.25*lift,.24+2.01*aspect)
    if(blend>0){
      // Orbit around the player when approaching from the opposite side.
      // Lerping the two eye positions here would pass through the helmet.
      const u=camera.position.x-aim.x,v=camera.position.z-aim.z
      const x=eye.x-aim.x,z=eye.z-aim.z
      const a=Math.atan2(x,z)
      const yaw=a+angle(Math.atan2(u,v)-a)*blend
      const span=Math.hypot(u,v)
      const radius=mix(Math.hypot(x,z),span,blend)
      eye.set(aim.x+radius*Math.sin(yaw),mix(eye.y,camera.position.y,blend),aim.z+radius*Math.cos(yaw))
      end.set(0,0,-1).applyQuaternion(this.endpoint).multiplyScalar(camera.position.distanceTo(aim)).add(camera.position)
      aim.lerp(end,blend)
    }
    cam.avoid(aim,eye,dt,traffic.near,true)
    camera.position.copy(eye)
    camera.lookAt(aim)
    if(blend>.96)camera.quaternion.slerp(this.endpoint,smooth(.96,1,blend))
    camera.fov=mix(45,camera.fov,blend)
    camera.near=.055
    camera.updateProjectionMatrix()
  }
  endpoint=new Quaternion()
}
