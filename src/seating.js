import {Euler,Quaternion,Vector3} from 'three'
import {angle,clamp,damp,dist,mix,project,smooth} from './math.js'
import {riverChairs} from './escale.js'
import {boomReach} from './boom.js'

// Seat board centres measured from the exported Banc collision strips.
// Key is the strip length in mm. Values are floor above base, sitting
// height, and board centre towards the front from the strip midpoint.
const benchProfiles={
  1866:[.135,.493,.057], // gymnasium courtyard
  1788:[.210,.467,.009], // place Léon Boyer
  1700:[.113,.532,.005], // bus shelter
  1914:[.164,.476,.043], // place du 14 Juillet
  1920:[.180,.475,0],    // courts and lakeside path
  1834:[.217,.475,.017], // station forecourt
}
function seatMap(map){
  const seats=[]
  for(const q of map.quarters??[])for(const {name,ring,base,top} of q.solids){
    if(name!=='Banc')continue
    const [[a,b],[c,d],[e,f]]=ring
    const length=Math.hypot(c-a,d-b)
    const profile=benchProfiles[Math.round(1000*length)]
    if(!profile)continue
    // The exported first edge runs along the front. The backrest lies
    // towards the last pair of vertices in each Blender footprint.
    const [rise,height,advance]=profile,yaw=Math.atan2(d-b,a-c)
    seats.push({x:(a+e)/2-advance*Math.sin(yaw),z:(b+f)/2-advance*Math.cos(yaw),
      y:base+rise,height,yaw,half:length*.5,back:top-base-rise,label:'Sit on the bench'})
  }
  const patrons=map.terraces?.seats??[]
  for(const {name,ring,base} of map.terraces?.solids??[]){
    if(name!=='Guéridon et chaises')continue
    const [[a,b],[c,d],[e,f]]=ring
    // terrasses.py places a pair of chairs 517–550 mm off the pedestal,
    // individually bedded in the pavement. Keep both regulars' places
    // reserved even when traffic is off, or the weather keeps them home.
    const axis=Math.atan2(c-a,d-b)
    for(const side of [-1,1]){
      const yaw=angle(axis+(side<0?Math.PI:0))
      const x=(a+e)/2+.534*Math.sin(yaw),z=(b+f)/2+.534*Math.cos(yaw)
      if(patrons.some(p=>Math.hypot(p.x-x,p.z-z)<.35))continue
      seats.push({x,z,y:base+.083,height:.46,table:.74,yaw,label:'Sit at the café'})
    }
  }
  for(const chair of riverChairs)if(!chair.seed){
    seats.push({...chair,height:.46,table:.74,label:chair.pontoon?'Sit by the Loire':'Sit at the guinguette'})
  }
  return seats
}

function nearVehicle(p,v){
  if(!v||Math.abs(p.y-v.y)>1.85)return false
  const dx=p.x-v.x,dz=p.z-v.z,s=Math.sin(v.yaw),c=Math.cos(v.yaw)
  const half=v.id==='van'?1.68:1.34
  return Math.hypot(dx*c-dz*s,Math.max(0,Math.abs(dx*s+dz*c)-half))<1.26
}

// The final foot position is intentionally outside the furniture proxy.
// Recheck the whole approach on leaving, since a passer-by can arrive
// between sitting down and getting back up.
function clear(game,p){
  const {net,walk,traffic,car}=game
  const {x,y,z}=p
  for(const s of net.walls.at(x,z)){
    const f=s.feature
    if(f.top<y+.08||f.base>y+1.68)continue
    const t=project(s,x,z)
    if(Math.hypot(x-s.x-s.dx*t,z-s.z-s.dz*t)<.275+(f.radius||0))return false
  }
  for(const t of net.trees.at(x,z))if(Math.abs(y-t.y)<2.7&&dist(p,t)<t.r+.276)return false
  if(nearVehicle(p,car))return false
  for(const v of traffic.near)if(v.active&&nearVehicle(p,v))return false
  if(walk.neighbours)for(const {root} of walk.neighbours.values()){
    if(root.visible&&Math.abs(root.position.y-y)<1.65&&dist(p,root.position)<.52)return false
  }
  return true
}

function point(seat,yaw,range,offset=0){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return {x:seat.x-range*s+offset*c,y:seat.y,z:seat.z-range*c-offset*s,yaw}
}
function valid(game,seat,end){
  const ground=game.net.sample(end.x,end.z,seat.y)
  if(ground.wet||Math.abs(ground.y-seat.y)>.19)return false
  end.y=ground.y
  return clear(game,end)
}
function approach(game,seat){
  const {walk}=game
  const dx=walk.x-seat.x,dz=walk.z-seat.z
  const c=Math.cos(seat.yaw),s=Math.sin(seat.yaw)
  const side=dx*c-dz*s,front=-dx*s-dz*c
  // At a table sit sideways, then swivel the legs underneath. A direct
  // approach would put our feet through the central column or chair back.
  if(seat.table?Math.abs(side)<.43||Math.abs(front)>.47:front<.45||Math.abs(side)>.79)return
  const yaw=angle(seat.yaw-(seat.table?Math.sign(side)*Math.PI/2:0))
  const landing=point(seat,yaw,seat.table?.76:.68)
  if(!valid(game,seat,landing))return
  const mid={x:(walk.x+landing.x)/2,z:(walk.z+landing.z)/2}
  if(!valid(game,seat,mid))return
  return yaw
}

// Intersect the actual seat plane or the back slats from first person.
// The table and an occupied chair share a collision hull, so testing
// against that hull would also accept clicks on the opposite patron.
const ray=new Vector3()
function onChair(camera,seat,x,y){
  const h=Math.tan(camera.fov*Math.PI/360)
  ray.set(x*h*camera.aspect,y*h,-1).applyQuaternion(camera.quaternion)
  const s=Math.sin(seat.yaw),c=Math.cos(seat.yaw)
  const dx=camera.position.x-seat.x,dz=camera.position.z-seat.z
  const height=camera.position.y-seat.y,half=seat.half??.235
  const across=dx*c-dz*s,depth=dx*s+dz*c
  const u=ray.x*c-ray.z*s,v=ray.x*s+ray.z*c
  const t=(seat.height-height)/ray.y
  if(t>0&&Math.abs(across+t*u)<half&&Math.abs(depth+t*v)<.23)return true
  const d=(.218-depth)/v
  return d>0&&Math.abs(across+d*u)<half&&height+d*ray.y>seat.height+.06&&height+d*ray.y<(seat.back??.875)
}

const focus=new Vector3(),eye=new Vector3()
// Look across the table to the river. At the town cafés use the free
// aisle instead of putting the camera through a wall or parasol pole.
function view(game,seat,side){
  if(!seat.table)return seat.yaw
  const river=seat.riverView
  if(game.walk.first)return river==null?seat.yaw:seat.yaw+.70*Math.sign(angle(river-seat.yaw))
  const ideal=river??(side+Math.PI)
  let best=-Infinity,heading=ideal
  focus.set(seat.x,seat.y+1.08,seat.z)
  for(const a of [0,.38,-.38,.83,-.83,1.52,-1.52,Math.PI]){
    const yaw=ideal+a,c=Math.cos(yaw),s=Math.sin(yaw)
    eye.set(seat.x+2.52*s+c*.35,seat.y+1.48,seat.z+2.52*c-s*.35)
    const score=boomReach(game.net,focus,eye,.19)-Math.abs(a)*.12
    if(score>best){best=score;heading=yaw}
    if(best===1)break
  }
  return heading
}
// The racing suit has a thicker seat than the residents' clothing. Keep
// a little compression, set the pelvis back towards the chair slats and
// keep the boots grounded. The extra height doesn't move the tabletop.
const sittingTime=1.86,standingTime=1.54,seatPad=.045
const shoulder=new Vector3(),armAxis=new Vector3(),down=new Vector3(0,-1,0)
const parent=new Quaternion(),upper=new Quaternion(),fore=new Quaternion(),rotation=new Euler()
function restGloves(figure,table,weight){
  // At a two-person table the resident's fingers reach past the centre.
  // Keep the elbows beside the ribs, with the forearms resting on the
  // near edge. Solve from the animated shoulder as the player looks around.
  for(let i=0;i<2;i++){
    const arm=figure.arms[i],s=i?1:-1
    shoulder.copy(arm.upper.position)
    parent.identity()
    for(let b=arm.upper.parent;b&&b!==figure.root;b=b.parent){
      shoulder.applyQuaternion(b.quaternion).add(b.position)
      parent.premultiply(b.quaternion)
    }
    const dx=.042*s,dz=.006-shoulder.z
    const dy=-Math.sqrt(Math.max(0,.30**2-dx*dx-dz*dz))
    upper.setFromUnitVectors(down,armAxis.set(dx,dy,dz).normalize())
    const reach=Math.acos(clamp((shoulder.y+dy-table-.023)/.262,-1,1))
    fore.setFromEuler(rotation.set(reach,.35*s,0,'YXZ'))
    arm.upper.quaternion.slerp(parent.invert().multiply(upper),weight)
    arm.fore.quaternion.slerp(upper.invert().multiply(fore),weight)
    arm.hand.quaternion.slerp(parent.setFromEuler(rotation.set(1.59-reach,1.452*s,-.033*s,'XYZ')),weight)
  }
}
export class Seating {
  constructor(game){
    this.game=game
    this.seats=seatMap(game.net.map)
    this.stand={label:'Stand up',use:()=>this.rise()}
    this.rest={pose:'seated'}
  }
  get active(){return !!this.seat}
  target(x,y){
    const {walk}=this.game
    if(!walk.active)return null
    const pointer=x!==undefined
    if(pointer&&(!walk.first||this.active))return null
    if(this.active)return this.motion===0?this.stand:null
    let best=1.18
    let nearest=null
    for(const seat of this.seats){
      const dx=walk.x-seat.x,dz=walk.z-seat.z
      if(Math.abs(dx)>best||Math.abs(dz)>best||Math.abs(walk.y-seat.y)>.26)continue
      const d=Math.hypot(dx,dz)
      if(d<best&&(!pointer||onChair(this.game.stage.camera,seat,x,y))&&approach(this.game,seat)!=null){
        nearest=seat
        best=d
      }
    }
    if(!nearest)return null
    return nearest.prompt??={label:nearest.label,use:()=>this.sit(nearest)}
  }
  sit(seat){
    const {walk,net}=this.game
    if(this.active||!walk.active||dist(seat,walk)>=1.18||Math.abs(walk.y-seat.y)>.26)return false
    this.side=approach(this.game,seat)
    if(this.side==null)return false
    this.seat=seat
    this.end={x:walk.x,y:walk.y,z:walk.z,yaw:walk.yaw}
    this.autoLook=angle(view(this.game,seat,this.side)-walk.heading)
    this.first=walk.first
    this.otherHeading=null
    this.progress=this.time=0
    this.motion=1
    this.rest.seatHeight=seat.height+seatPad
    this.rest.tableHeight=seat.table
    this.rest.look=0
    const foot=i=>{
      const p=point(seat,seat.yaw,seat.table?.211:.421,i*.115)
      return clamp(net.height(p.x,p.z,p.y)-p.y,-.13,.13)
    }
    this.rest.groundL=foot(-1)
    this.rest.groundR=foot(1)
    walk.stop()
    return true
  }
  rise(){
    if(!this.active||this.motion)return false
    const {game,seat,side}=this
    for(const [yaw,offset] of [[side,0],[side,.25],[side,-.25],[angle(side+Math.PI),0]]){
      if(!seat.table&&yaw!==side)continue
      const end=point(seat,yaw,seat.table?.76:.68,offset)
      if(!valid(game,seat,end))continue
      this.side=yaw
      this.end=end
      this.motion=-1
      this.autoLook=angle(game.walk.heading-yaw)
      this.game.sound?.hit('seat',.5)
      return true
    }
    game.notify('Wait for room to stand')
    return false
  }
  reset(){
    if(!this.active)return
    this.seat=null
    this.game.walk.stop()
  }
  step(dt,input){
    const {game,seat,side,end}=this,{walk}=game
    if(this.motion<0&&this.progress<.68&&!clear(game,end)){
      this.motion=1
      this.autoLook=0
      game.notify('Wait for room to stand')
    }
    this.time+=dt
    const prev=this.progress
    const p=this.progress=clamp(prev+dt*this.motion/(this.motion<0?standingTime:sittingTime),0,1)
    if(prev<.76&&p>=.76)game.sound?.hit('seat',.85)
    if(p===1)this.motion=0
    const enter=smooth(0,.35,p),sink=smooth(.32,.79,p)
    const pivot=smooth(.65,1,p)
    // Stop with the heels under the knees before moving the hips back.
    // Once the seat takes the weight, the legs can swing under the table.
    const back=.383*(1-sink)
    walk.x=mix(end.x,seat.x-back*Math.sin(side),enter)
    walk.z=mix(end.z,seat.z-back*Math.cos(side),enter)
    walk.y=walk.viewY=mix(end.y,seat.y,enter)
    walk.yaw=angle(end.yaw+angle(side-end.yaw)*enter+angle(seat.yaw-side)*pivot)
    const steer=input.analog?0:input.steer
    const turn=this.autoLook*(smooth(.05,.94,p)-smooth(.05,.94,prev))
    if(walk.first!==this.first){
      this.first=walk.first
      if(p===1){
        // The scenic profile shot looks across the deck. Looking from
        // the chair, keep some of the tabletop and the opposite guest
        // in frame. Remember both views if the player switches again.
        const old=walk.heading
        walk.heading=this.otherHeading??view(game,seat,side)
        this.otherHeading=old
      }
    }
    walk.heading=angle(walk.heading+turn+dt*(input.lookX*2.83+steer*2.34))
    if(walk.first&&p===1)walk.heading=angle(seat.yaw+clamp(angle(walk.heading-seat.yaw),-1.58,1.58))
    walk.pitch=clamp(walk.pitch+dt*input.lookY*1.9,-.82,1.18)
    if(!p){
      const surface=game.net.sample(walk.x,walk.z,walk.y,walk.surface)
      walk.road=surface.road&&Object.assign(walk.roadHit,surface.road)
      this.reset()
    }
  }
  draw(dt,moveCamera=true){
    const {game,rest,seat,time,progress:p}=this
    const {walk}=game,{figure,rig}=walk
    const root=figure.root
    root.visible=!walk.first||!moveCamera
    const sink=smooth(.32,.79,p)
    const back=seat.table?.044*smooth(.65,.94,p):0
    root.position.set(walk.x+back*Math.sin(seat.yaw),walk.y+.008,walk.z+back*Math.cos(seat.yaw))
    root.rotation.y=walk.yaw
    const gaze=angle(walk.heading-walk.yaw)
    const glance=.063*Math.sin(time*.49)+.034*Math.sin(time*1.41)
    rest.look=damp(rest.look,clamp(gaze,-.64,.64)+glance,5,dt)
    if(p===1){
      figure.update(rest,dt)
      if(seat.table)restGloves(figure,seat.table,1)
    }
    else this.transition(figure,dt,p,sink)
    if(!moveCamera)return
    const cam=game.stage.camera,yaw=walk.heading
    const drop=(.919-rest.seatHeight-.081)*sink
    if(walk.first){
      cam.position.set(walk.x,walk.viewY+1.66-drop,walk.z)
      cam.rotation.set(-walk.pitch,yaw,0,'YXZ')
      cam.near=.04;cam.fov=71
    }else{
      const s=Math.sin(yaw),c=Math.cos(yaw)
      const reach=mix(cam.aspect<1?5:3.64,cam.aspect<1?3.9:2.52,sink)
      focus.set(walk.x,walk.viewY+1.39-drop*.83,walk.z)
      eye.set(s*Math.cos(walk.pitch),Math.sin(walk.pitch),c*Math.cos(walk.pitch)).multiplyScalar(reach).add(focus)
      eye.x+=c*.35;eye.z-=s*.35
      rig.avoid(focus,eye,dt,null,true)
      cam.position.copy(eye)
      const aim=1-.5*sink
      cam.lookAt(focus.x-s*aim,focus.y-Math.sin(walk.pitch)*aim,focus.z-c*aim)
      cam.fov=57-5*sink;cam.near=.07
    }
    cam.updateProjectionMatrix()
  }
  transition(figure,dt,p,sink){
    const {hips,spine,neck,legs,arms}=figure
    if(!this.bones){
      this.bones=[hips,spine,figure.chest,neck,figure.head,...arms.flatMap(a=>[a.clavicle,a.upper,a.fore,a.hand])]
      this.standing=this.bones.map(()=>new Quaternion())
      this.hip=new Vector3()
      this.ankles=legs.map(()=>new Vector3())
    }
    const stride=smooth(0,.095,p)*(1-smooth(.106,.195,p))
    figure.update({speed:stride,turn:angle(this.side-this.end.yaw)*stride},dt)
    if(p<.30)return
    this.hip.copy(hips.position)
    for(let i=0;i<legs.length;i++)this.ankles[i].copy(legs[i].ankle)
    for(let i=0;i<this.bones.length;i++)this.standing[i].copy(this.bones[i].quaternion)
    figure.update(this.rest,0)
    hips.position.lerp(this.hip,1-sink)
    const lean=smooth(.3,.52,p)*(1-smooth(.54,.91,p))
    const hands=smooth(.3,this.seat.table?.97:.82,p)
    for(let i=0;i<this.bones.length;i++)this.bones[i].quaternion.slerp(this.standing[i],1-(i<5?sink:hands))
    spine.rotation.x-=.33*lean
    neck.rotation.x+=.17*lean
    if(this.seat.table){
      // Bring the forearms up first, clearing the rim before pivoting
      // the shoulders over the table. Let the gloves settle last.
      const lift=smooth(.31,.6,p)*(1-smooth(.75,.97,p))
      restGloves(figure,this.seat.table,smooth(.6,.95,p))
      for(const arm of arms){
        arm.upper.rotateX(.25*lift)
        arm.fore.rotateX(.93*lift)
      }
    }
    // Lock each sole in world space while the pelvis moves backwards.
    // Stagger the heels during the turn, then let the existing seated IK
    // settle the boots on the surveyed gradient.
    for(let i=0;i<legs.length;i++){
      const leg=legs[i],plant=this.ankles[i]
      const f=smooth(.62+i*.05,.95+i*.04,p)
      plant.z-=.383*sink
      leg.ankle.lerp(plant,1-f)
      leg.ankle.y+=.045*Math.sin(f*Math.PI)
      leg.foot.set(leg.ankle.x,leg.ankle.y-.083,leg.ankle.z)
      hips.position.y=Math.min(hips.position.y,leg.ceiling(hips))
    }
    for(const leg of legs)leg.solve(hips,0,0)
  }
}
