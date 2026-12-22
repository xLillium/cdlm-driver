import {Vector3} from 'three'
import {angle,bearing,clamp,damp,mix,smooth} from './math.js'
import {STEP} from './driving.js'
import {pilot} from './pilot.js'

// Cuts follow the RIVE's distance on the surveyed lane. A traffic stop
// holds the composition until the car moves again, even in heavy rain.
// Travelling shots use right, height, forward, vertical FOV, look height,
// look forward and look right in metres. Crane shots are Lambert offsets
// in absolute X, NGF height, Z, FOV, then their look offsets on the car.
export const shots=[
  [134,'Lignières',[-1.88,.82,5.9,27,.71,-.34,.14],[-.83,1.165,7.63,25,.89,-.62,.21]],
  [199,'Portail sud',[.83,1.23,-5.7,45,1.71,2.1,0],[-.61,1.85,-7.8,53,2.46,3.8,0]],
  [272,'La Loire',[-15,8.05,3,33,1.08,3.81,0],[-43,21,-4,30,3.2,5.2,0]],
  [348,'Les suspentes',[.84,1.1,-5.22,44,1.03,2.43,.04],[.17,1.9,-7.7,39,1.72,5.2,.06]],
  [425,'Travée centrale',[.68,1.31,7.68,28,1.07,-1,.19],[-1.07,.69,4.96,34,.81,-.6,.04]],
  [500,'La rive droite',[1.24,2.73,-8.4,42,1.29,3.4,.09],[-.34,1.41,-5.1,50,1.14,3.24,.23]],
  [580,'La levée',[-236,65,413,37,1.6,2.1,0],[-235,62,384,32,1.3,1.76,0],true],
  [647,'Le coteau',[-.88,1.05,-6.8,34,1.55,3.58,-.19],[.71,2.69,-8.1,39,1.47,5.33,0]],
  [737,'Les quais',[.37,1.18,7.51,30,.82,-1,.19],[-1.41,1,6.35,29,.86,-.38,-.16]],
  [813,'Giratoire',[-13,69,295,37,.8,1.71,0],[-11,65,269,37,1,3.83,0],true],
  [879,'Le passage',[.64,1.48,-6.16,46,1.32,2.42,0],[-.41,1.24,-5.35,47,1.23,1.77,0]],
  [957,'Rue François Villon',[-.34,2.51,-6.5,49,1.33,2.84,.12],[-.95,1.68,-6.86,43,1.26,2.54,.12]],
  [1004,'Rue Pierre de Ronsard',[.47,1.34,7.81,30,.9,-1.23,0],[-1.03,.96,6.48,33,.93,-.42,0]],
  [1066,'La gare',[-.45,1.17,-5.34,44,1.1,2.7,.44],[.91,2.17,-7.34,44,1.27,3.65,.45]],
  [1154,'Rue Falloux',null,null,'interior'],
  [1226,'Le kiosque',[.39,1.73,-5.57,50,1.23,2.2,-.13],[-.64,2.26,-6.34,49,1.67,2.3,-.03]],
  [1290,'Place du 14 Juillet',[271,59,25,36,1.24,3.1,0],[242,56,-23,34,1.4,3.3,0],true],
  [1357,'Hôtel de ville',[-.86,1.55,-6.44,42,1.37,3.75,-.24],[.53,1.08,-5.89,49,1.35,2.3,-.21]],
  [1422,'Rue Gambetta',[-.5,1.16,6.09,33,.91,-.44,-.05],[.79,.94,5.43,36,.85,-.52,.04]],
  [1470,'Les tours',[.68,1.05,-5.85,52,1.75,3.1,-.38],[-.73,1.88,-7.21,56,1.93,4.5,-.35]],
  [1532,'Place Pierre de Brosse',[.31,1.51,-5.63,54,1.7,1.4,-1.12],[-.15,2.63,-7.11,53,2.15,2,-1.2]],
  [1562,'Château de Langeais',[45.2,48.1,-40,47,1.4,0,0],[57,66,-65,72,1.1,0,0],'castle']
]

const speedLimit=s=>s<592?19:s<850?16:s<1270?12.1:9
const point=new Vector3()
const target=new Vector3()
const vector=new Float32Array(7)
const endPause=5.9
const castle=new Vector3(18.6,81.1,-24.3)
const mountInput={lookX:0,lookY:0}

// Check a short camera boom against the actual moving car envelopes.
// If a van or another vehicle closes the gap, stay on board until the
// next authored cut. No vehicles disappear for the shot.
export function occupied(pose,near,ahead,side){
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  const dx=side*c-ahead*s,dz=-side*s-ahead*c
  const inv=1/Math.max(.01,dx*dx+dz*dz)
  for(const other of near){
    if(!other.active||Math.abs(other.y-pose.y)>2.7)continue
    const x=other.x-pose.x,z=other.z-pose.z
    if(Math.abs(x)>14||Math.abs(z)>14)continue
    const u=Math.sin(other.yaw)*1.44,v=Math.cos(other.yaw)*1.44
    for(let i=-1;i<=1;i++){
      const a=x+i*u,b=z+i*v
      const t=clamp((a*dx+b*dz)*inv,0,1.14)
      if((a-t*dx)**2+(b-t*dz)**2<1.46**2)return true
    }
  }
  return false
}

export class Promenade {
  constructor(path,car){
    this.path=path
    this.car=car
    this.active=false
    this.startS=shots[0][0]
    this.guide=pilot(path,car,.82,this.startS,speedLimit)
    this.s=this.startS
    this.cut=-1
  }
  begin(){
    this.car.place(this.path.at(this.startS))
    this.car.signalPath=null
    this.guide.restart()
    this.active=true
    this.s=this.startS
    this.hold=this.last=this.time=0
    this.cut=-1
    this.previousCut=-1
    this.onboard=0
    this.over=false
    this.offset=this.idle=0
  }
  drive(wetness,near){
    const command=this.guide(wetness,near)
    this.s=command.s
    this.offset=command.off
    this.time+=STEP
    if(this.s>this.path.length-2.8&&Math.abs(this.car.speed)<.13){
      this.hold+=STEP
      if(this.hold>=endPause)this.over=true
    }
    // A genuinely blocked lane should hand control back to the driver.
    this.idle=Math.abs(this.car.speed)<.23?this.idle+STEP:0
    if(this.idle>24||this.offset>4.5)this.over=true
    return command
  }
  select(pose,near,rig){
    let cut=0
    while(cut<shots.length-1&&this.s>=shots[cut+1][0])cut++
    const [start,,a,b,world]=shots[cut]
    if(cut!==this.previousCut){
      this.onboard=world==='interior'?2:0
      this.previousCut=cut
      this.cutTime=this.time
    }
    if(!world&&!this.onboard&&Math.abs(a[0])<4){
      const t=smooth(start,shots[cut+1][0],this.s)
      const ahead=mix(a[2],b[2],t),side=mix(a[0],b[0],t)
      if(occupied(pose,near,ahead,side))this.onboard=1
    }
    if(rig.mode!==this.onboard){
      rig.mode=this.onboard
      rig.reset()
    }
    if(this.onboard)this.cut=cut
  }
  // fraction is the frame's time in seconds still waiting for a step, and car
  // the player's car as it is drawn at that moment.
  frame(camera,pose,dt,rig,model,fraction=0,car=this.car){
    const {path}=this
    // Interpolate the same car pose as the driver sees, including body
    // movement over grade changes. Ease the yaw through short road links.
    const s=clamp(this.s+this.car.speed*fraction,this.startS,path.length)
    let cut=0
    while(cut<shots.length-1&&this.s>=shots[cut+1][0])cut++
    const [start,,a,b,world]=shots[cut]
    if(this.onboard||world==='interior'){
      if(rig)rig.driving(dt,pose,car,model,mountInput)
      this.cut=cut
      return
    }
    const end=shots[cut+1]?.[0]??path.length
    const finale=world==='castle'
    const t=finale?clamp((this.time-(STEP-fraction)-(this.cutTime??0))/8.35,0,1):clamp((s-start)/(end-start),0,1)
    const blend=finale?smooth(0,1,t):.33*t+.67*smooth(0,1,t)
    for(let i=0;i<7;i++)vector[i]=mix(a[i],b[i],blend)
    const [side,height,ahead,lens,aim,lead,lateral]=vector
    const left=path.at(s-4),right=path.at(s+5)
    const direction=bearing(right.x-left.x,right.z-left.z)
    const heading=pose.yaw+angle(direction-pose.yaw)*.33
    const snap=cut!==this.cut||Math.abs(this.last-s)>3.4||!Number.isFinite(this.heading)
    this.cut=cut;this.last=s
    this.heading=snap?heading:this.heading+damp(0,angle(heading-this.heading),11,dt)
    this.y=snap?pose.y:damp(this.y,pose.y,15,dt)
    const pitch=(right.y-left.y)/Math.max(1,right.s-left.s)
    const sn=Math.sin(this.heading),cs=Math.cos(this.heading)
    target.set(pose.x+cs*lateral-sn*lead,this.y+aim+lead*pitch,pose.z-sn*lateral-cs*lead)
    if(finale)target.lerp(castle,blend*.391)
    if(world)point.set(side,height,ahead)
    else point.set(pose.x+cs*side-sn*ahead,this.y+height+ahead*pitch,pose.z-sn*side-cs*ahead)
    camera.position.copy(point)
    camera.lookAt(target)
    camera.near=.086
    camera.fov=Math.min(105,Math.atan(Math.tan(lens*Math.PI/360)*Math.max(1,1.43/camera.aspect))*360/Math.PI)
    camera.updateProjectionMatrix()
  }
}
