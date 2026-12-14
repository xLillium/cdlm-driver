import {Vector3,Quaternion} from 'three'
import {angle,clamp} from './math.js'
import {lensLength,lensAngle} from './photography.js'

const point=new Vector3(),aim=new Vector3(),source=new Vector3(),forward=new Vector3()
const rad=Math.PI/180

// Photograph a frame from the tour unchanged, or move a second camera on
// a boom around the car. Never write into the chase or cockpit rig.
export class StillCamera {
  origin=new Vector3()
  pose=new Quaternion()
  constructor(game){
    this.game=game
  }
  open(){
    const {stage:{camera},promenade}=this.game
    this.origin.copy(camera.position)
    this.pose.copy(camera.quaternion)
    this.originalFov=camera.fov
    this.originalNear=camera.near
    this.canRestore=!!this.game.started
    this.reset(this.canRestore&&promenade.active)
  }
  reset(locked=false){
    this.roll=this.ev=this.stop=this.focus=0
    this.kelvin=5500
    this.grid=false
    this.orbit()
    this.locked=locked
    this.fit()
  }
  orbit(){
    const {walk,focus}=this.game
    this.locked=false
    this.theta=walk.active?.12:.082
    this.phi=focus.yaw+Math.PI+.63
    this.distance=walk.active?4.7:7.8
    this.aimY=walk.active?1.09:.8
    this.panX=this.panY=0
  }
  fit(){
    const {stage:{camera,canvas},walk}=this.game
    const height=canvas.clientHeight
    const room=clamp((590-height)/210,0,1)
    this.bias=this.locked?0:-.13*room
    // Keep the entire front and rear inside the gate in portrait.
    this.mm=this.locked?lensLength(this.originalFov,camera.aspect):
      Math.min(walk.active?30.3:28.6,(walk.active?57:32)*camera.aspect,(51-6*room)/camera.aspect)
    this.automatic=true
    this.aspect=camera.aspect
    this.height=height
  }
  switchView(){
    if(!this.canRestore)return
    if(this.locked)this.orbit()
    else{this.locked=true;this.panX=this.panY=0}
    this.fit()
  }
  pan(x,y){
    this.panX=clamp(this.panX+x,-1,1)
    this.panY=clamp(this.panY+y,-1,1)
  }
  drag(x,y){
    if(this.locked){this.pan(-2*x/innerWidth,-2*y/innerHeight);return}
    const speed=Math.min(1,38/this.mm)
    this.phi=angle(this.phi-x*.006*speed)
    this.theta=clamp(this.theta+y*.004*speed,-.68,1.48)
  }
  zoom(amount,lens=false){
    if(this.locked||lens){
      this.mm=clamp(this.mm*Math.exp(-amount),9,180)
      this.automatic=false
    }else this.distance=clamp(this.distance*Math.exp(amount),1.25,56)
  }
  update(dt,input){
    const {stage,focus,cam}=this.game
    const {camera}=stage
    if(this.automatic&&(this.aspect!==camera.aspect||this.height!==stage.canvas.clientHeight))this.fit()
    const {steer=0,lookX=0,lookY=0,gas=0,brake=0}=input
    this.drag(-(steer+lookX)*dt*275,lookY*dt*325)
    if(brake!==gas)this.zoom(dt*(brake-gas))
    aim.set(focus.x,focus.y+this.aimY,focus.z)
    if(this.locked){
      camera.position.copy(this.origin)
      camera.quaternion.copy(this.pose)
      camera.near=this.originalNear
    }else{
      const v=Math.cos(this.theta)*this.distance
      point.set(focus.x+Math.sin(this.phi)*v,aim.y+this.distance*Math.sin(this.theta),focus.z+Math.cos(this.phi)*v)
      cam.avoid(aim,point)
      camera.position.copy(point)
      camera.lookAt(aim)
      camera.near=.04
    }
    camera.fov=lensAngle(this.mm,camera.aspect)
    const extent=Math.tan(camera.fov*rad*.5)
    camera.rotateZ(this.roll*rad)
    if(this.panX)camera.rotateY(Math.atan(this.panX*extent*camera.aspect))
    if(this.panY+this.bias)camera.rotateX(Math.atan((this.panY+this.bias)*extent))
    camera.updateProjectionMatrix()
    camera.getWorldDirection(forward)
    const z=source.subVectors(aim,camera.position).dot(forward)
    const target=this.locked&&z<1.6?18:Math.max(.5,z-.68)
    stage.optics.lens.set(stage,this,target)
  }
}
