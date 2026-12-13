import {Vector3, Euler, Quaternion} from 'three'
import {angle,clamp,damp,mix,project,smooth} from './math.js'

const up=new Vector3(0,1,0)
const yawQ=new Quaternion()
const pos=new Vector3(),target=new Vector3(),forward=new Vector3(),right=new Vector3()
const base=new Vector3(),euler=new Euler()
export class CameraRig {
  constructor(camera,network){
    this.cam=camera
    this.net=network
    this.mode=0;this.orbit=0;this.look=0
    this.names=['Chase','Hood','Cockpit','Wide chase']
    this.reset()
  }
  reset(){
    this.snap=true;this.shake=0;this.orbit=0;this.look=0;this.pitch=0
  }
  next(){
    this.mode=(this.mode+1)%this.names.length
    this.reset()
    return this.names[this.mode]
  }
  avoid(from,to){
    const steps=Math.ceil(from.distanceTo(to)/.45)
    for(let i=1;i<=steps;i++){
      const t=i/steps,x=mix(from.x,to.x,t),z=mix(from.z,to.z,t)
      for(const s of this.net.walls.at(x,z)){
        if(s.feature.id==='bridge')continue
        if(s.feature.top!=null&&(mix(from.y,to.y,t)>s.feature.top||mix(from.y,to.y,t)<s.feature.base))continue
        const k=project(s,x,z)
        if((s.x+s.dx*k-x)**2+(s.z+s.dz*k-z)**2<.44**2){
          to.lerp(from,1-Math.max(.21,t-.08))
          return
        }
      }
    }
    const floor=this.net.deckAt(to.x,to.z,from.y)?.y??this.net.height(to.x,to.z,from.y)
    to.y=Math.max(to.y,floor+.37)
    to.y=Math.min(to.y,this.net.headroom(to.x,to.z,from.y))
  }
  driving(dt,pose,d,model,input={}){
    const {cam,mode}=this
    const v=Math.abs(d.speed),boost=smooth(7,51,v)
    this.orbit=damp(this.orbit,input.lookBack?Math.PI:(input.lookX||0)*2.12,12,dt)
    this.look=damp(this.look,input.lookY||0,14,dt)
    const heading=pose.yaw+(mode===2||mode===1?0:clamp(d.slip*.33,-.39,.39))
    this.yaw=this.snap?heading:this.yaw+angle(heading-this.yaw)*(1-Math.exp(-dt*(mode===0?8.3:10.1)))
    this.shake=Math.max(this.shake*Math.exp(-dt*11),d.damagePulse)
    const shake=this.shake*.115+boost*.0025+d.rough*.007*smooth(0,7,v)
    const time=d.elapsed
    let fov=56
    if(mode===2||mode===1){
      pos.copy(mode===2?model.cockpit:model.hood)
      if(mode===2)pos.y+=clamp(d.pitch*.27,-.036,.036)
      model.root.updateMatrixWorld(true)
      pos.applyMatrix4(model.root.matrixWorld)
      fov=mode===2?73+boost*4:65+boost*6
      const pitch=d.roadPitch+(mode===2?-.055:-.038)+d.pitch*.6-this.look*.44
      const roll=d.roadRoll*.73+d.roll*.56
      cam.quaternion.setFromEuler(euler.set(pitch,pose.yaw+this.orbit,roll,'YXZ'))
      cam.position.copy(pos)
      cam.position.y+=shake*Math.sin(time*47)*.44
      cam.near=.023
    }else{
      const wide=mode===3
      const distance=(wide?8.95:6.63)+boost*.65
      const height=(wide?3.5:2.24)+boost*.22
      this.pitch=damp(this.pitch,d.roadPitch,6,dt)
      const yaw=this.yaw+this.orbit
      forward.set(-Math.sin(yaw),0,-Math.cos(yaw))
      right.set(Math.cos(yaw),0,-Math.sin(yaw))
      base.set(pose.x,pose.y+.97,pose.z)
      pos.set(pose.x,pose.y+height-this.pitch*distance+this.look*1.65,pose.z)
      pos.addScaledVector(forward,-distance)
      target.set(pose.x,pose.y+1.03+this.pitch*4.4,pose.z).addScaledVector(forward,4.35+boost*1.3)
      target.addScaledVector(right,clamp(-d.omega*.52,-.65,.65))
      this.avoid(base,pos)
      if(this.snap)cam.position.copy(pos)
      else{
        const y=damp(cam.position.y,pos.y,13,dt)
        cam.position.copy(pos);cam.position.y=Math.min(y,this.net.headroom(pos.x,pos.z,base.y))
      }
      cam.position.y+=shake*Math.sin(time*53)
      cam.position.x+=shake*.68*Math.sin(time*72)
      cam.lookAt(target)
      cam.rotateZ(clamp(-d.ay*.00165,-.027,.027))
      fov=(wide?61:54)+boost*10
      cam.near=.13
    }
    cam.fov=this.snap?fov:damp(cam.fov,fov,6,dt)
    cam.updateProjectionMatrix();this.snap=false
  }
  beauty(model,seconds=0,mode=0){
    const {cam}=this
    model.root.updateMatrixWorld(true)
    const narrow=cam.aspect<1.17
    const a=seconds*.08
    if(mode===0){
      pos.set(-4.42+Math.sin(a)*.28,1.08+Math.sin(a*.67)*.09,-6.67-Math.cos(a)*.37)
      target.set(narrow?-.16:-1.7,.79,-.08)
      cam.fov=narrow?52:35.5
    }else if(mode===1){
      pos.set(3.83,1.12,6.17)
      target.set(.3,.81,-.79)
      cam.fov=38.7
    }else{
      pos.set(Math.sin(a)*6.45,1.35+Math.sin(.61*a)*.83,Math.cos(a)*6.45)
      target.set(0,.71,0)
      cam.fov=39
    }
    cam.near=.06
    cam.position.copy(pos.applyMatrix4(model.root.matrixWorld))
    cam.lookAt(target.applyMatrix4(model.root.matrixWorld))
    cam.updateProjectionMatrix()
    this.snap=true
  }
}
