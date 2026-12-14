import {Vector3,Euler} from 'three'
import {angle,clamp,damp,mix,smooth} from './math.js'
import {boomReach} from './boom.js'

const pos=new Vector3(),target=new Vector3(),forward=new Vector3(),right=new Vector3()
const base=new Vector3(),euler=new Euler()
const ahead=new Vector3(),behind=new Vector3()
export class CameraRig {
  constructor(camera,network){
    this.lastBase=new Vector3();this.lastEye=new Vector3()
    this.cam=camera
    this.net=network
    this.mode=0;this.orbit=0;this.look=0
    this.dynamic=true
    this.names=['Chase','Hood','Cockpit','Wide chase']
    this.reset()
  }
  reset(){
    this.surge=this.turn=this.flow=0
    this.snap=true;this.history=false;this.reach=1;this.shake=0;this.orbit=0;this.look=0;this.pitch=0
  }
  next(){
    this.mode=(this.mode+1)%this.names.length
    this.reset()
    return this.names[this.mode]
  }
  avoid(from,to,dt,traffic=null,walking=false){
    const follow=dt!==undefined
    const limit=boomReach(this.net,from,to,walking?.19:follow?.33:.21,traffic)
    // Compress immediately. Release over time so alternating doorways and
    // garden gates do not whip the lens between a close and a wide shot.
    let arm=limit
    if(follow){
      if(this.history&&dt>0){
        // Preview the next tenth of a second of the boom's motion. Pull
        // in early on a bend. Clamp prediction during a fast look-around.
        const span=Math.max(.001,to.distanceTo(this.lastEye),from.distanceTo(this.lastBase))
        const lead=Math.min(.11/dt,1.3/span)
        ahead.subVectors(from,this.lastBase).multiplyScalar(lead).add(from)
        behind.subVectors(to,this.lastEye).multiplyScalar(lead).add(to)
        const next=boomReach(this.net,ahead,behind,walking?.19:.33,traffic)
        const predicted=next<this.reach?damp(this.reach,next,17.4,dt):1
        arm=Math.min(limit,predicted,damp(this.reach,limit,6.6,dt))
      }
      this.lastBase.copy(from);this.lastEye.copy(to)
      this.history=true;this.reach=arm
    }
    const range=Math.hypot(to.x-from.x,to.z-from.z)*arm
    const tight=!follow||walking?0:1-smooth(1.95,5.75,range)
    if(arm<1)to.lerp(from,1-arm)
    // See the rear deck instead of looking through the glass if the RIVE
    // reverses up to a wall. Stay below the railway and bridge soffits.
    if(tight>0)to.y=mix(to.y,from.y+2.86,tight)
    const floor=this.net.deckAt(to.x,to.z,from.y)?.y??this.net.height(to.x,to.z,from.y)
    this.roof=this.net.headroom(to.x,to.z,from.y)
    this.floor=Math.min(this.roof,Math.max(floor+.37,tight>.25?from.y+tight*1.52:-Infinity))
    to.y=clamp(to.y,this.floor,this.roof)
    return tight
  }
  driving(dt,pose,d,model,input={},traffic=null){
    const {cam,mode}=this
    const v=Math.abs(d.speed),boost=smooth(7,51,v)
    // Settle into a low follow shot at ordinary road speeds. The pedal
    // response decays independently of speed, including between shifts.
    const moving=this.dynamic?smooth(1.6,6,v):0
    const flow=moving*(.74*smooth(2,20,v)+.26*smooth(17,44,v))
    const surge=moving*clamp((d.ax||0)*.119,-1,1)*Math.sign(d.speed)
    const turn=moving*clamp(d.omega*.95+d.ay*.03,-1,1)
    this.flow=this.snap?flow:damp(this.flow,flow,6,dt)
    this.surge=this.snap?surge:damp(this.surge,surge,10,dt)
    this.turn=this.snap?turn:damp(this.turn,turn,8,dt)
    const force=this.dynamic?this.surge:0
    const push=this.dynamic?this.flow:0
    const bend=this.dynamic?this.turn:0
    this.orbit=damp(this.orbit,input.lookBack?Math.PI:(input.lookX||0)*2.12,12,dt)
    this.look=damp(this.look,input.lookY||0,14,dt)
    const heading=pose.yaw+(mode===2||mode===1?0:clamp(d.slip*.33,-.39,.39))
    this.yaw=this.snap?heading:this.yaw+angle(heading-this.yaw)*(1-Math.exp(-dt*(mode===0?8.3:10.1)))
    this.shake=Math.max(this.shake*Math.exp(-dt*11),d.damagePulse)
    const shake=this.dynamic?this.shake*.115+boost*.0025+d.rough*.007*smooth(0,7,v):0
    const time=d.elapsed
    let fov=56
    if(mode===2||mode===1){
      pos.copy(mode===2?model.cockpit:model.hood)
      if(mode===2)pos.y+=clamp(d.pitch*.27,-.036,.036)
      model.root.updateMatrixWorld(true)
      pos.applyMatrix4(model.root.matrixWorld)
      fov=mode===2?73+push*6+force*.95:65+push*9+force*1.6
      const pitch=d.roadPitch+(mode===2?-.055:-.038)+d.pitch*.6-this.look*.44+force*.009
      const roll=d.roadRoll*.73+d.roll*.56
      cam.quaternion.setFromEuler(euler.set(pitch,pose.yaw+this.orbit+bend*(mode===2?.091:.056),roll-bend*.016,'YXZ'))
      cam.position.copy(pos)
      cam.position.y+=shake*Math.sin(time*47)*.44
      cam.near=.023
    }else{
      const wide=mode===3
      const distance=(wide?8.95:6.63)-push*(wide?.52:1.04)+force*.32
      const height=(wide?3.5:2.24)-push*(wide?.38:.63)-force*.173
      this.pitch=damp(this.pitch,d.roadPitch,6,dt)
      const yaw=this.yaw+this.orbit
      forward.set(-Math.sin(yaw),0,-Math.cos(yaw))
      right.set(Math.cos(yaw),0,-Math.sin(yaw))
      base.set(pose.x,pose.y+.97,pose.z)
      pos.set(pose.x,pose.y+height-this.pitch*distance+this.look*1.65,pose.z)
      pos.addScaledVector(forward,-distance)
      target.set(pose.x,pose.y+1.03+this.pitch*4.4+push*.145,pose.z).addScaledVector(forward,4.35+push*2.35)
      target.addScaledVector(right,clamp(-d.omega*.52,-.65,.65)-bend*1.24)
      const tight=this.avoid(base,pos,dt,traffic)
      target.lerp(base,tight*.87)
      if(this.snap)cam.position.copy(pos)
      else{
        const y=damp(cam.position.y,pos.y,13,dt)
        cam.position.copy(pos);cam.position.y=clamp(y,this.floor,this.roof)
      }
      cam.position.y+=shake*Math.sin(time*53)
      cam.position.x+=shake*.68*Math.sin(time*72)
      cam.lookAt(target)
      cam.rotateZ(clamp(-d.ay*.00165,-.027,.027)-bend*.026*(1-tight))
      fov=(wide?61:54)+(push*(wide?9:14.5)+force*2.83)*(1-tight)+tight*12
      cam.near=.13
    }
    cam.fov=this.snap?fov:damp(cam.fov,fov,6,dt)
    cam.updateProjectionMatrix();this.snap=false
  }
  get portrait(){return this.cam.aspect<=1.2}
  beauty(model,seconds=0,mode=0){
    const {cam}=this
    model.root.updateMatrixWorld(true)
    const a=seconds*.08
    if(mode===0&&this.portrait){
      // A low angle beneath the arch. Keep the nose and both wheels in
      // frame, with room for the title underneath on shorter screens.
      pos.set(-2.24+Math.sin(a)*.18,.71+Math.sin(a*.67)*.059,-6.57-Math.cos(a)*.13)
      target.set(.3,clamp(1.05-(cam.aspect-.46)*2.12,.15,1.14),0)
      cam.fov=Math.max(37,Math.atan(Math.tan(32.4*Math.PI/360)/cam.aspect)*360/Math.PI)
    }else if(mode===0){
      pos.set(-4.42+Math.sin(a)*.28,1.08+Math.sin(a*.67)*.09,-6.67-Math.cos(a)*.37)
      target.set(-1.7,.79,-.08)
      cam.fov=Math.max(31,Math.atan(Math.tan(35.5*Math.PI/360)*16/9/cam.aspect)*360/Math.PI)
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
