import {Vector3,Euler} from 'three'
import {clamp,damp,mix,smooth} from './math.js'
import {boomReach} from './boom.js'

const pos=new Vector3(),target=new Vector3(),forward=new Vector3(),right=new Vector3()
const base=new Vector3(),euler=new Euler()
const ahead=new Vector3(),behind=new Vector3()
const neutral={}

// Exact critically damped step for a held target. Frequency is in rad/s.
class Spring {
  x=0
  v=0
  follow(goal,frequency,dt,snap){
    if(snap){this.v=0;return this.x=goal}
    const decay=Math.exp(-frequency*dt),offset=this.x-goal
    const slope=this.v+offset*frequency
    this.v=(this.v-slope*frequency*dt)*decay
    return this.x=goal+(offset+slope*dt)*decay
  }
}

// Continuous, repeatable pressure fluctuations along the travelled path.
function sample(i){
  let x=Math.imul(i^0x2d9317,0x45d9f3b)
  x=Math.imul(x^(x>>>16),0x45d9f3b)
  return (x^(x>>>16))/2147483648
}
function noise(x){
  const i=Math.floor(x)
  return mix(sample(i),sample(i+1),smooth(0,1,x-i))
}

export class CameraRig {
  constructor(camera,network){
    this.deckHit={}
    this.lastBase=new Vector3();this.lastEye=new Vector3()
    this.boom=new Spring();this.swing=new Spring();this.gaze=new Spring()
    this.cam=camera
    this.net=network
    this.mode=0;this.orbit=0;this.look=0
    this.dynamic=true
    this.names=['Chase','Hood','Cockpit','Wide chase']
    this.reset()
  }
  reset(){
    this.surge=this.flow=this.bank=this.nod=this.manualAngular=0
    this.boom.x=this.boom.v=this.swing.x=this.swing.v=this.gaze.x=this.gaze.v=0
    this.snap=true;this.history=false;this.reach=1;this.shake=0;this.orbit=0;this.look=0;this.pitch=0
  }
  get springLag(){return this.boom.x}
  get springVel(){return this.boom.v}
  get latSwing(){return this.swing.x}
  get lookAhead(){return this.gaze.x}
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
        // A swinging wide boom can graze and then clear a corner entirely
        // within the preview window. Check both the approach and the exit.
        const span=Math.max(.001,to.distanceTo(this.lastEye),from.distanceTo(this.lastBase))
        const swinging=!walking&&Math.abs(this.latSwing)>.07
        const lead=Math.min((swinging?.18:.11)/dt,1.3/span)
        ahead.subVectors(from,this.lastBase).multiplyScalar(lead).add(from)
        behind.subVectors(to,this.lastEye).multiplyScalar(lead).add(to)
        let next=boomReach(this.net,ahead,behind,walking?.19:.33,traffic)
        if(swinging){
          next=Math.min(next,boomReach(this.net,ahead.lerp(from,.56),behind.lerp(to,.56),.36,traffic))
        }
        let predicted=next<this.reach?damp(this.reach,next,17.4,dt):1
        if(swinging)predicted=Math.max(this.reach-1.13*dt,predicted)
        arm=Math.min(limit,predicted,damp(this.reach,limit,6.6,dt))
      }
      this.lastBase.copy(from);this.lastEye.copy(to)
      this.history=true;this.reach=arm
    }
    const range=Math.hypot(to.x-from.x,to.z-from.z)*arm
    // A brake dive can also shorten the proposed boom. Only obstruction
    // retraction needs the overhead safety shot.
    const tight=!follow||walking?0:(1-smooth(1.95,5.75,range))*smooth(0,.1,1-arm)
    if(arm<1)to.lerp(from,1-arm)
    // See the rear deck instead of looking through the glass if the RIVE
    // reverses up to a wall. Stay below the railway and bridge soffits.
    if(tight>0)to.y=mix(to.y,from.y+2.86,tight)
    const floor=this.net.deckAt(to.x,to.z,from.y,this.deckHit)?.y??this.net.height(to.x,to.z,from.y)
    this.roof=this.net.headroom(to.x,to.z,from.y)
    this.floor=Math.min(this.roof,Math.max(floor+.37,tight>.25?from.y+tight*1.52:-Infinity))
    to.y=clamp(to.y,this.floor,this.roof)
    return tight
  }
  driving(dt,pose,d,model,input=neutral,traffic=null){
    const {cam,mode}=this
    const cockpit=mode===2,onboard=cockpit||mode===1,wide=mode===3
    const chipie=cockpit&&model.spec?.id==='clio'
    const speed=Math.abs(d.speed||0),ax=d.ax||0,ay=d.ay||0,steer=d.steer||0
    const omega=d.omega||0,slip=d.slip||0
    const live=this.dynamic&&!!(speed||ax||ay)
    const snap=this.snap||!live
    const moving=live?smooth(.5,4.5,speed):0
    const flow=moving*(.74*smooth(2,20,speed)+.26*smooth(17,44,speed))
    const surge=live?clamp(ax*.119,-1,1)*(d.speed<0?-1:1):0
    this.flow=snap?flow:damp(this.flow,flow,6,dt)
    this.surge=snap?surge:damp(this.surge,surge,10,dt)
    const force=this.surge,push=this.flow
    const lastOrbit=this.orbit,lastLook=this.look
    // Keep the road steady during a shift. A deliberate glance can reach
    // the console via keyboard, a downward drag, or the right stick.
    const glance=cockpit&&input.consoleView&&!input.lookBack
    const down=input.lookY||0
    this.orbit=damp(this.orbit,input.lookBack?Math.PI:glance?(chipie?-.89:-.75):(input.lookX||0)*2.12,glance?9:12,dt)
    this.look=damp(this.look,glance?(chipie?2.32:1.55):cockpit&&down>0?down*2.32:down,glance?9:14,dt)
    const lean=cockpit?smooth(.26,chipie?2.32:1.55,this.look)*smooth(.05,chipie?.81:.72,-this.orbit):0
    const leftLean=cockpit?smooth(.26,1.56,this.look)*smooth(.18,1.05,this.orbit):0
    // Measure only the player's damped pan, including its return to centre.
    // Heading, apex anticipation and suspension remain part of reprojection.
    this.manualAngular=dt>0?Math.hypot(this.orbit-lastOrbit,(this.look-lastLook)*(onboard?.44:.15))/dt:0
    const handsFree=1-smooth(.04,1.12,Math.abs(this.orbit))

    // The torque cut loads the boom forward before the clutch bites again.
    // The same impulse reaches the belt and headrest in the cabin.
    const shift=live?d.shiftImpulse||0:0
    const tug=shift*((d.shift||0)>.055?-.86:.58)
    const lag=this.boom.follow(surge*(surge>0?.49:.84)+tug,15-3*smooth(.08,.75,-surge),dt,snap)
    const corner=moving*handsFree
    const outside=clamp(ay*.096+omega*.91-slip*.84,-.95,.95)
    const swing=this.swing.follow(corner*outside,10.8,dt,snap)
    const angleLimit=cockpit?.162:wide?.177:.19
    const intent=Math.tanh(steer*1.94+omega*1.21+ay*.109+slip*.83)
    const lead=this.gaze.follow(corner*angleLimit*intent,16,dt,snap)

    // Common-mode translations keep the aim steady through a steel seam.
    // The fast band follows the four tyres, the slower one follows the body.
    const hubs=live&&d.hub
    const road=hubs?(hubs[0]+hubs[1]+hubs[2]+hubs[3])*.25:0
    const grit=live?d.grit||0:0
    const metre=d.odometer||0
    const air=live?smooth(21,62,speed):0
    const joint=live?d.jointImpulse||0:0,kerb=live?d.curbImpulse||0:0
    const damage=live?d.damagePulse||0:0
    this.shake=Math.max(damage,kerb*.71,shift*.46)
    const trauma=this.shake*this.shake
    const vertical=.58*road+.023*joint*joint+.038*kerb*kerb+
      air*.004*noise(metre*.27)+trauma*(.041+.047*noise(metre*1.7))
    const side=grit*.009*noise(metre*.68)+air*.003*noise(metre*.19)+
      trauma*.052*noise(metre*1.42+17)
    const heave=live?d.heave||0:0,pitch=live?d.pitch||0:0,roll=live?d.roll||0:0
    const grade=d.roadPitch||0
    let fov
    if(onboard){
      const anchor=cockpit?model.cockpit:model.hood
      if(!this.dynamic&&model.spec)pos.fromArray(cockpit?model.spec.cockpit:model.spec.hood)
      else pos.copy(anchor)
      // Bounds in the car's local frame, before yaw/grade. Include the
      // complete surface and impact signal inside the eye clearance box.
      if(cockpit){
        // Brace against the seat as the driver turns to the apex. Limit
        // forward belt travel here so the wheel badge stays in frame even
        // under trail braking, without changing the horizontal sightline.
        const left=smooth(.018,.112,lead)
        const brace=Math.max(left,smooth(.035,.158,Math.abs(lead)))
        const drop=vertical*.39-.27*heave+pitch*.13
        pos.x+=clamp(swing*.029+side*.36+.009*left,-.03,.03)
        pos.y+=clamp(drop-Math.min(0,drop)*brace*.42-.011*left,-.023,.017)
        pos.z+=clamp(mix(lag*.054,.031,brace*.94)+shift*.009,-.045,.032)
        // Lean over the tunnel or towards the latch to look past the
        // driver's sleeve. Keep the normal driving view in the seat box.
        pos.x+=lean*.154-leftLean*.142
        pos.z-=lean*.145+leftLean*.067
      }else{
        pos.x+=clamp(side*.48,-.018,.018)
        pos.y+=clamp(vertical*.52,-.018,.025)
      }
      model.root.updateWorldMatrix(true,false)
      cam.position.copy(pos.applyMatrix4(model.root.matrixWorld))
      fov=cockpit?73+push*6+force*.95:65+push*9+force*1.6
      // The fuel bezel is only 46 cm ahead of the eye. At the left apex
      // even a fully braced eye runs out of horizontal field at 16:9.
      // Ease into the wider sightline with the gaze, before full lock.
      if(cockpit)fov=mix(fov,Math.max(fov,80.5),smooth(.03,.147,lead))
      if(lean)fov=mix(fov,78,lean)
      // Isolate head rotation from the high-frequency travel of the seat.
      // Below shutter opening speed keep this pair below .12 rad/s combined.
      const limit=dt*(.081+.51*smooth(11.12,19,speed))
      const nod=grade+pitch*(cockpit?.46:.61)+force*.008
      const bank=(d.roadRoll||0)*.73+roll*.48-swing*(cockpit?.028:.012)
      this.nod=snap?nod:this.nod+clamp(damp(this.nod,nod,12,dt)-this.nod,-limit,limit)
      this.bank=snap?bank:this.bank+clamp(damp(this.bank,bank,12,dt)-this.bank,-limit,limit)
      cam.quaternion.setFromEuler(euler.set(this.nod-(chipie?.121:cockpit?.055:.038)-this.look*.44,
        pose.yaw+this.orbit+lead,this.bank,'YXZ'))
      cam.near=.023
    }else{
      const distance=(wide?8.95:6.63)-push*(wide?.52:1.04)+lag
      const height=(wide?3.5:2.24)-push*(wide?.38:.63)-lag*.28
      this.pitch=snap?grade:damp(this.pitch,grade,6,dt)
      const yaw=pose.yaw+this.orbit
      forward.set(-Math.sin(yaw),0,-Math.cos(yaw))
      right.set(Math.cos(yaw),0,-Math.sin(yaw))
      base.set(pose.x,pose.y+.97,pose.z)
      const level=pose.y+height-this.pitch*distance+this.look*1.65
      this.level=snap?level:damp(this.level,level,13,dt)
      const bob=vertical+heave*.42-pitch*.25
      const reach=4.35+push*2.35
      pos.set(pose.x,this.level+bob,pose.z).addScaledVector(forward,-distance)
      pos.addScaledVector(right,swing+side)
      target.set(pose.x,pose.y+1.03+this.pitch*4.4+push*.145+bob,pose.z).addScaledVector(forward,reach)
      target.addScaledVector(right,swing+side-(distance+reach)*Math.tan(lead))
      // All three components of the final proposed eye go through the sweep.
      const tight=this.avoid(base,pos,dt,traffic)
      target.lerp(base,tight*.87)
      // Entering full brakes from a launch reverses both boom springs.
      // Keep that vertical reframe below the scenery shutter threshold.
      // A manual tilt or a safety lift against a wall takes precedence.
      const span=Math.hypot(target.x-pos.x,target.z-pos.z)
      const nod=Math.atan2(target.y-pos.y,span)
      const bank=(swing*.029-roll*.14)*(1-tight)
      if(!snap&&speed<18&&tight===0&&Math.abs(this.look)<.01){
        const rate=dt*(.096+.72*smooth(11.12,18,speed))
        this.nod+=clamp(nod-this.nod,-rate,rate)
        this.bank+=clamp(bank-this.bank,-rate*.57,rate*.57)
        target.y=pos.y+span*Math.tan(this.nod)
      }else{
        this.nod=nod;this.bank=bank
      }
      cam.position.copy(pos)
      cam.lookAt(target)
      cam.rotateZ(this.bank)
      fov=(wide?61:54)+(push*(wide?9:14.5)+force*2.83)*(1-tight)+tight*12
      cam.near=.13
    }
    fov+=shift*shift*(cockpit?1.7:3.2)
    const next=snap?fov:damp(cam.fov,fov,shift>.1?11:6,dt)
    cam.fov=this.snap||!this.dynamic?next:cam.fov+clamp(next-cam.fov,-.89,.89)
    if(Math.abs(cam.fov-fov)<.001)cam.fov=fov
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
