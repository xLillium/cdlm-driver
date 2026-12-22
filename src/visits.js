import {PerspectiveCamera,Vector3} from 'three/webgpu'
import {angle,clamp,damp,smooth,TAU} from './math.js'
import {doorways} from './doorways.js'
import {heritageRoom} from './heritage-rooms.js'
import {boutiqueRoom} from './boutique-rooms.js'

export {doorways}

// Each entrance has a front and a back. Never offer a visit from the
// courtyard behind a shop or at street level below the château.
function nearby(walk,door){
  if(Math.abs(walk.y-door.y)>.68)return false
  const dx=walk.x-door.x,dz=walk.z-door.z
  const s=Math.sin(door.yaw),c=Math.cos(door.yaw)
  const distance=1+dx*s+dz*c
  return distance>0&&distance<2.1&&Math.abs(dx*c-dz*s)<1.17
}

// Intersect the door rectangle, including oblique clicks. The exterior
// coordinates are surveyed from one metre away. Indoor doors use the leaf.
function onPanel(eye,door,x,y,ray,offset){
  const h=Math.tan(eye.fov*Math.PI/360)
  ray.set(x*h*eye.aspect,y*h,-1).applyQuaternion(eye.quaternion)
  const s=Math.sin(door.yaw),c=Math.cos(door.yaw)
  const facing=-(ray.x*s+ray.z*c)
  if(facing<=0)return false
  const u=eye.position.x-door.x,v=eye.position.z-door.z
  const front=(offset+u*s+v*c)/facing
  const side=u*c-v*s,across=ray.x*c-ray.z*s
  if(front<=0||Math.abs(side+front*across)>door.width/2)return false
  const t=front+(door.recess??0)/facing
  const height=eye.position.y+t*ray.y-door.y
  return Math.abs(side+t*across)<=door.width/2&&height>=0&&height<=door.height
}

// Sweep a circular footprint against furniture in two passes so pushing
// diagonally along a counter slides along its edge and rounds the corners.
const radius=.26
function sweep(from,to,side,limit,boxes,alongX){
  if(from===to)return from
  const edge=limit*.5-radius
  let result=clamp(to,-edge,edge)
  for(const b of boxes){
    const gap=alongX?Math.abs(side-b.z)-b.d*.5:Math.abs(side-b.x)-b.w*.5
    // At exact contact a subtraction can round a few ulps inside. Do
    // not push the player sideways along the full width of a counter.
    if(gap>=radius-1e-9)continue
    const center=alongX?b.x:b.z
    const half=(alongX?b.w:b.d)*.5+(gap<=0?radius:Math.sqrt(radius*radius-gap*gap))
    if(from<=center-half+1e-8)result=Math.min(result,center-half)
    else if(from>=center+half-1e-8)result=Math.max(result,center+half)
  }
  return result
}

function release(room){
  const resources=new Set()
  room.scene.traverse(node=>{
    if(node.geometry)resources.add(node.geometry)
    if(node.shadow)resources.add(node.shadow)
    if(!node.material)return
    for(const material of Array.isArray(node.material)?node.material:[node.material]){
      if(resources.has(material))continue
      resources.add(material)
      for(const value of Object.values(material))if(value?.isTexture)resources.add(value)
    }
  })
  room.dispose?.()
  for(const resource of resources)resource.dispose()
}

// The street camera and walker remain at their surveyed world coordinates.
// The small rooms have their own camera in metres, centred on the floor,
// facing -Z on arrival. The active renderer, weather and railway are shared.
export class Visits {
  room=null
  position={x:0,z:0}
  camera=new PerspectiveCamera(66,1,.035,50)
  cache=new Map()
  point=new Vector3()
  light={}
  phase=0
  // How far the latest walking step went, for drawing between two of them.
  moved={x:0,z:0,heading:0,pitch:0,speed:0,phase:0}

  constructor(game){
    this.game=game
  }
  get active(){return !!this.room}

  // Only allocate a furnished room if the player actually enters it.
  open(door){
    const {walk}=this.game
    if(this.active||!walk.active||!nearby(walk,door))return
    this.room=door
    this.outside={first:walk.first,heading:walk.heading,pitch:walk.pitch}
    walk.stop()
    walk.first=true;walk.heading=0;walk.pitch=.08
    this.vx=this.vz=this.phase=0
    this.cross(true)
  }
  prepare(){
    const {cache,room:door}=this
    let room=cache.get(door.id)
    if(room)cache.delete(door.id)
    else{
      const build=door.id==='gare'||door.id==='chateau'?heritageRoom:boutiqueRoom
      room=build(door.id)
      room.id=door.id;room.name=door.name
      room.exit={x:0,y:0,z:room.depth*.5-.16,yaw:Math.PI,height:2.37,
        width:door.id==='gare'?1.85:door.id==='chateau'?1.64:1.38}
      if(cache.size>=2){
        const [id,old]=cache.entries().next().value
        release(old)
        cache.delete(id)
      }
    }
    cache.set(door.id,room)
    this.room=room
    this.position.x=0;this.position.z=room.depth*.5-1.08
    this.pose()
  }
  // Only ordinary walking is drawn between steps.
  hold(){
    const d=this.moved
    d.x=d.z=d.heading=d.pitch=d.speed=d.phase=0
  }
  cross(entering){
    const {stage,sound,settings}=this.game
    this.hold()
    this.entering=entering
    this.elapsed=0
    this.duration=settings.motion?.65:.38
    this.game.walk.speed=0
    sound?.hit('threshold',.8)
    // Let the last street frame darken before submitting the room. Reverse
    // on departure. The animation clock follows simulation pause and resume.
    this.fade?.cancel()
    this.fade=stage.canvas.animate?.([
      {opacity:1},{opacity:0,offset:entering?.24:.56},
      {opacity:0,offset:entering?.36:.68},{opacity:1}
    ],{duration:this.duration*1000})
    this.fade?.pause()
  }
  reset(){
    this.fade?.cancel()
    this.fade=null
    if(!this.active)return
    const {walk,stage,cam}=this.game
    for(const object of this.room.objects??[])object.putAway?.()
    this.room=null
    Object.assign(walk,this.outside)
    walk.stop()
    cam.reset()
    stage.invalidate=true
    stage.optics.taa?.reset()
  }
  step(dt,input){
    const {walk}=this.game
    this.hold()
    if(this.elapsed<this.duration){
      this.elapsed=Math.min(this.duration,this.elapsed+dt)
      // Wait until the fade covers the doorway before constructing meshes,
      // merging batches and allocating textures on the first visit.
      if(!this.room.scene&&this.elapsed>=this.duration*.33)this.prepare()
      if(!this.entering&&this.elapsed>=this.duration*.62){
        // Release the street to the normal loop for the fade up.
        const fade=this.fade
        this.fade=null
        this.reset()
        if(fade){
          fade.currentTime=this.elapsed*1000
          fade.play()
          this.fade=fade
        }
      }
      return
    }
    const heading=walk.heading,pitch=walk.pitch,speed=walk.speed,phase=this.phase
    walk.heading=angle(walk.heading+dt*(input.lookX*2.83+(input.analog?0:input.steer*2.34)))
    walk.pitch=clamp(walk.pitch+input.lookY*dt*1.9,-.82,1.18)
    const forward=input.gas-input.brake-input.moveZ,left=input.analog?input.steer:0
    const pace=(input.run?2.45:1.52)/Math.max(1,Math.hypot(forward,left))
    const s=Math.sin(walk.heading),c=Math.cos(walk.heading)
    const x=-(s*forward+c*left)*pace,z=(s*left-c*forward)*pace
    const {room,position:p}=this
    this.vx=damp(this.vx,x,x?11:18,dt)
    this.vz=damp(this.vz,z,z?11:18,dt)
    const u=sweep(p.x,p.x+dt*this.vx,p.z,room.width,room.obstacles,true)
    const v=sweep(p.z,p.z+dt*this.vz,u,room.depth,room.obstacles,false)
    const distance=Math.hypot(u-p.x,v-p.z)
    this.vx=(u-p.x)/dt;this.vz=(v-p.z)/dt
    const d=this.moved
    d.x=u-p.x;d.z=v-p.z
    p.x=u;p.z=v
    walk.speed=distance/dt
    this.phase=(this.phase+distance/(1.14+.15*walk.speed))%1
    d.heading=angle(walk.heading-heading);d.pitch=walk.pitch-pitch
    d.speed=walk.speed-speed;d.phase=(this.phase-phase+1)%1
  }
  // fraction is the share of the next step already due: 1 draws the latest.
  // Only the rest of the last step is taken back, never a turn made since.
  pose(fraction=1){
    const {game,camera,position:p}=this,{stage,walk}=game
    if(camera.aspect!==stage.camera.aspect){
      camera.aspect=stage.camera.aspect
      camera.updateProjectionMatrix()
    }
    const moving=game.settings.motion
    const d=this.moved,k=fraction<1?1-fraction:0
    const x=p.x-d.x*k,z=p.z-d.z*k
    const gait=moving?Math.min(1,walk.speed-d.speed*k)*.011:0
    // A half-step over the sill. The world position and the player's aim
    // remain untouched when camera motion has been turned off.
    const t=this.elapsed/this.duration
    const advance=moving?(this.entering?.54*(1-smooth(.25,1,t)):
      Math.min(.25,this.room.exit.z-z-.08)*smooth(0,.64,t)):0
    camera.position.set(x,1.61-gait*Math.cos((this.phase-d.phase*k)*TAU*2),z+advance)
    camera.rotation.set(-(walk.pitch-d.pitch*k),walk.heading-d.heading*k,0,'YXZ')
    camera.updateMatrixWorld()
  }
  draw(dt,fraction){
    const {room,game,camera,light}=this,{stage,rail}=game
    const t=this.elapsed/this.duration
    if(this.fade){
      this.fade.currentTime=this.elapsed*1000
      if(t>=1){this.fade.cancel();this.fade=null}
    }
    if(!room.scene)return
    this.pose(fraction)
    light.night=stage.hour;light.rain=stage.rain;light.time=game.playTime
    light.utc=stage.daylight.utc;light.train=rail?.ride
    light.door=this.entering?1-smooth(.27,.96,t):smooth(0,.6,t)
    room.update?.(dt,light,camera)
    const {renderer}=stage
    renderer.info.reset()
    const exposure=renderer.toneMappingExposure
    try{
      renderer.toneMappingExposure=1
      renderer.render(room.scene,camera)
    }finally{
      renderer.toneMappingExposure=exposure
    }
  }

  // Test in eye space to make the click radius correspond to a real size
  // in the room. Keyboard/gamepad get a wider cone centred on the view.
  target(ndcX,ndcY){
    const {game,room,camera,point}=this
    if(!game.walk.active)return null
    if(!room){
      const door=doorways.find(d=>nearby(game.walk,d))
      if(!door)return null
      if(ndcX!==undefined&&(!game.walk.first||!onPanel(game.stage.camera,door,ndcX,ndcY,point,1)))return null
      return {label:'Enter '+door.name,use:()=>this.open(door)}
    }
    if(this.elapsed<this.duration)return null
    const pointer=ndcX!==undefined
    const height=Math.tan(camera.fov*Math.PI/360)
    let selection=null,best=Infinity
    for(const o of room.objects){
      if(o.disabled)continue
      point.set(o.x,o.y,o.z).applyMatrix4(camera.matrixWorldInverse)
      const distance=point.length(),depth=-point.z
      if(distance>(o.reach??2.25)||depth<=0)continue
      const h=height*depth,w=h*camera.aspect
      const x=Math.abs(point.x-(ndcX??0)*w),y=Math.abs(point.y-(ndcY??0)*h)
      if(pointer){
        if(Math.hypot(x,y)>(o.radius??.19))continue
      }else if(x>Math.min(w+.05,.19+.26*depth)||y>Math.min(h+.08,.45+.25*depth))continue
      const score=o.held?-1:(x*x+y*y)/(depth*depth)+distance*.02
      if(score<best){best=score;selection=o}
    }
    if(!selection){
      if(Math.hypot(camera.position.x,camera.position.z-room.exit.z)>2.25||
        !onPanel(camera,room.exit,ndcX??0,ndcY??0,point,0))return null
      return {label:'Leave '+room.name,use:()=>this.cross(false)}
    }
    const o=selection
    return {label:typeof o.label==='function'?o.label():o.label,held:o.held,use:()=>{
      const message=o.use()
      game.sound?.hit(o.sound||'switch',.8)
      if(typeof message==='string')game.notify(message)
    }}
  }
}
