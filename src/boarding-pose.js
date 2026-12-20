import {Euler,Quaternion,Vector3} from 'three'
import {clamp,mix,smooth} from './math.js'

// Coordinates in metres, relative to the parked car, with -Z forward. Animate
// the pelvis, feet and hands independently. Holding a foot in this frame keeps
// it planted while the driver shifts weight and pivots over the threshold.
// time, pelvis X/Y/Z, twist, forward fold, shoulder twist, neck turn
const body=[
  [0,   -.337,.337,.178, 0,    .22,  0,   0],
  [.09, -.35, .338,.175, .04,  .14, .14, .52],
  [.20, -.39, .341,.17,  .22, -.04, .29, .75],
  [.31, -.46, .35, .16,  .62, -.37, .34, .52],
  [.40, -.57, .365,.18,  .99, -.64, .29, .28],
  [.48, -.73, .40, .20, 1.24, -.82, .18, .07],
  [.54, -.91, .46, .22, 1.27, -.77, .05,-.21],
  [.63,-1.16, .654,.24, 1.12, -.65,-.27,-.55],
  [.71,-1.30, .83, .26,  .66, -.4, -.45,-.66],
  [.78,-1.36, .855,.30,  .04, -.24,-.26,-.37],
  [.87,-1.45, .844,.445,-.48, -.48,-.36,-.33],
  [.93,-1.39, .835,.48, -.62, -.55,-.38,-.14],
  [1,  -1.42, .925,.48, 0,   -.01, 0,    0],
]
// time, ankle X/Y/Z, toe yaw, pitch. Clear the sill toe first, then lower
// the heel. The inside boot crosses only after the outside leg takes weight.
const boots=[
  [
    [0,   -.47,.255,-.55, .07,.38],
    [.16, -.47,.255,-.55, .07,.38],
    [.25, -.59,.331,-.36, .46,.17],
    [.32, -.78,.423,-.15,1.02,.08],
    [.38,-1.03,.389, .14,1.47,-.15],
    [.46,-1.39,.085, .34,1.12,0],
    [.69,-1.39,.085, .34,1.12,0],
    [.76,-1.48,.152, .41, .32,-.12],
    [.81,-1.543,.085,.448,.12,0],
    [1, -1.543,.085,.448,.12,0],
  ],[
    [0,  -.235,.251,-.55,-.06,.38],
    [.28,-.235,.251,-.55,-.06,.38],
    [.41,-.321,.283,-.41, .28,.21],
    [.49,-.56, .364,-.26, .77,.08],
    [.56,-.88, .407,-.14,1.12,.05],
    [.61,-1.12,.317,-.035,.74,-.23],
    [.67,-1.28,.085, .109,.29,0],
    [.79,-1.28,.085, .109,.29,0],
    [.85,-1.27,.152, .321,-.26,-.19],
    [.90,-1.297,.085,.512,-.12,0],
    [1, -1.297,.085,.512,-.12,0],
  ],
]

// Shape-preserving cubic tangents. In particular a pair of identical keys
// is an exact hold, even between very fast arcs over the door sill.
function curve(keys){
  const result=new Array(keys[0].length-1)
  const slopes=keys.map((p,i)=>p.map((x,j)=>{
    if(!i||i===keys.length-1)return 0
    const a=keys[i-1],b=keys[i+1]
    const u=(x-a[j])/(p[0]-a[0]),v=(b[j]-x)/(b[0]-p[0])
    return u*v<=0?0:2*u*v/(u+v)
  }))
  return time=>{
    let i=0
    while(i<keys.length-2&&keys[i+1][0]<time)i++
    const a=keys[i],b=keys[i+1],span=b[0]-a[0],t=clamp((time-a[0])/span,0,1)
    const h=t*t*(3-2*t),v=span*t*(1-t)
    for(let j=1;j<a.length;j++){
      result[j-1]=mix(a[j],b[j],h)+v*((1-t)*slopes[i][j]-t*slopes[i+1][j])
    }
    return result
  }
}

const down=new Vector3(0,-1,0)
const dir=new Vector3(),link=new Vector3(),pole=new Vector3(),joint=new Vector3()
const first=new Quaternion(),second=new Quaternion()

// Two-link analytic IK. All four chains in the supplied walker have a -Y
// rest axis. Keep the elbow/knee on a prescribed side of the reach vector.
function solve(parent,upper,lower,start,end,a,b,weight=1,soften=false){
  dir.subVectors(end,start)
  const length=Math.max(dir.length(),.001)
  dir.multiplyScalar(1/length)
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
  // Soften the last centimetres of extension. Exact full lock gives an
  // infinite angular velocity when the wrist target crosses maximum reach.
  const limit=a+b-.024
  const reach=!soften||length<=limit?length:limit+.024*(1-Math.exp((limit-length)/.024))
  const run=clamp((reach*reach+a*a-b*b)/(2*reach),-a,a)
  joint.copy(start).addScaledVector(dir,run).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-run*run)))
  first.setFromUnitVectors(down,link.subVectors(joint,start).normalize())
  second.setFromUnitVectors(down,link.copy(start).addScaledVector(dir,reach).sub(joint).normalize())
  upper.quaternion.slerp(parent.invert().multiply(first),weight)
  lower.quaternion.slerp(first.invert().multiply(second),weight)
}

const local=new Vector3(),target=new Vector3(),shoulder=new Vector3()
const orient=new Quaternion(),rotation=new Quaternion()
const euler=new Euler()

function armContact(actor,i,point,weight){
  if(weight<=0)return
  const arm=actor.arms[i],side=i?1:-1
  // The walker is a skinned character. Work above the wrist, with the
  // fingers another 8 cm along the forearm, so the palm meets the grip.
  shoulder.set(0,0,0)
  orient.identity()
  for(const node of [actor.hips,actor.spine,actor.chest,arm.clavicle]){
    shoulder.add(local.copy(node.position).applyQuaternion(orient))
    orient.multiply(node.quaternion)
  }
  shoulder.add(local.copy(arm.upper.position).applyQuaternion(orient))
  pole.set(side*.58,-1,.37)
  solve(orient,arm.upper,arm.fore,shoulder,point,.30,.342,weight,true)
  arm.hand.quaternion.slerp(rotation.setFromEuler(euler.set(.01,.17*side,-.04*side)),weight)
}

export class BoardingPose {
  pelvis=curve(body)
  shoes=boots.map(curve)
  feet=[new Vector3(),new Vector3()]
  inverse=new Quaternion()
  constructor(game){
    this.game=game
  }
  prepare(stepZ){
    const {car,net}=this.game
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    const floor=(x,z)=>net.height(car.x+c*x+s*z,car.z+c*z-s*x,car.y)-car.y
    // Sample both stances independently: a wheel may be at the kerb.
    this.landing=boots.map((keys,i)=>floor(keys[i?6:5][1],keys[i?6:5][3]))
    this.back=stepZ-.48
    this.standing=boots.map(keys=>floor(keys.at(-1)[1],keys.at(-1)[3]+this.back))
    this.base=floor(-1.42,stepZ)
    this.chipie=car.id==='clio'
    this.inverse.setFromAxisAngle(local.set(0,1,0),-car.yaw)
  }
  draw(t,dt){
    const {car,walk,model}=this.game
    const actor=walk.figure,{root,hips,spine,chest,neck,head,legs}=actor
    const [x,y,z,twist,fold,turn,look]=this.pelvis(t)
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    const inside=1-smooth(.30,.66,t)
    const rise=smooth(.41,.70,t)
    const aft=z-(this.chipie?.043*inside:0)+this.back*smooth(.70,.87,t)
    const grade=(u,v)=>u*car.roadRoll-v*car.roadPitch
    const ground=mix(grade(x,aft),this.base,rise)
    root.position.set(car.x+x*c+aft*s,car.y+ground+.008,car.z-x*s+aft*c)
    root.rotation.y=car.yaw
    root.visible=true
    const weight=1-smooth(.94,1,t)
    actor.update({speed:0,turn:0,groundL:this.standing[0]-this.base,groundR:this.standing[1]-this.base},dt)
    if(!weight)return
    function bend(bone,pitch,yaw,roll){
      bone.quaternion.slerp(rotation.setFromEuler(euler.set(pitch,yaw,roll,'YXZ')),weight)
    }
    bend(hips,fold*.26,twist,0)
    bend(spine,fold*.52,turn*.58,.07*Math.sin(t*Math.PI*2))
    bend(chest,fold*.22,turn*.42,-.036)
    bend(neck,-fold*.25,look*.28,.018)
    bend(head,-fold*.46-.08,look*.72,-.03)
    const dip=smooth(.82,.92,t)*(1-smooth(.93,.99,t))
    const tuck=smooth(.18,.31,t)*(1-smooth(.34,.43,t))
    const kerb=clamp(this.base-grade(x,aft),0,.12)
    let lift=y+(this.chipie?.037*inside-.019*dip:-.106*dip-.026*tuck)-kerb*dip
    for(let i=0;i<2;i++){
      const [u,h,v,yaw,pitch]=this.shoes[i](t)
      const leg=legs[i],floor=mix(this.landing[i],this.standing[i],i?smooth(.79,.90,t):smooth(.69,.81,t))
      const drop=i?smooth(.55,.67,t):smooth(.34,.46,t)
      const rear=v+this.back*(i?smooth(.79,.90,t):smooth(.69,.81,t))
      const ankle=this.feet[i].set(u-x,h-ground+mix(grade(u,v),floor,drop),rear-aft)
      leg.hip.copy(leg.upper.position).applyQuaternion(hips.quaternion)
      // Lower the pelvis on uneven ground before solving. No joint scaling.
      const span=(ankle.x-leg.hip.x)**2+(ankle.z-leg.hip.z)**2
      lift=Math.min(lift,ankle.y+Math.sqrt(Math.max(0,.8337**2-span))-leg.hip.y)
      rotation.setFromEuler(euler.set(pitch,yaw,0,'YXZ'))
      leg.orientation.slerp(rotation,weight)
    }
    hips.position.lerp(local.set(0,lift,0),weight)
    for(let i=0;i<2;i++){
      const leg=legs[i],yaw=this.shoes[i](t)[3]
      leg.hip.add(hips.position)
      const direction=mix(twist,yaw,.48)-leg.side*.13
      // Above the sill a nearly horizontal hip-to-boot line would cross
      // the forward pole. Lead with the knee all the way over the lip.
      const high=smooth(.15,.55,Math.hypot(leg.hip.x-this.feet[i].x,leg.hip.z-this.feet[i].z))
      pole.set(-Math.sin(direction),.12+1.35*high,-Math.cos(direction))
      leg.ankle.lerp(this.feet[i],weight)
      solve(orient.copy(hips.quaternion),leg.upper,leg.lower,leg.hip,leg.ankle,.42,.414)
      leg.knee.copy(joint)
      leg.shoe.quaternion.copy(second).invert().multiply(leg.orientation)
    }
    // Rim to interior pull, then use the sill for leverage. Outside, push
    // at the window edge first and follow the closing latch with the right.
    const spec=model.spec
    for(let i=0;i<2;i++){
      target.fromArray(spec.wheel)
      target.x+=(i?1:-1)*spec.radius
      target.y+=grade(target.x,target.z)
      target.sub(local.set(x,ground,aft))
      let strength
      if(i===0){
        const pull=model.driverDoor.handleWorld(local,true)
        pull.lerp(model.driverDoor.pullWorld(link),smooth(.11,.18,t))
        pull.sub(root.position).applyQuaternion(this.inverse)
        target.lerp(pull,smooth(0,.109,t))
        target.lerp(local.set((this.chipie?-.77:-.88)-x,.35-ground,.35-aft),smooth(.21,.41,t))
        const edge=model.driverDoor.handleWorld(local,false).sub(root.position).applyQuaternion(this.inverse)
        edge.y+=.31
        edge.z+=.08
        target.lerp(edge,smooth(.53,.754,t))
        strength=1-smooth(.53,.652,t)+smooth(.64,.768,t)*(1-smooth(.83,.91,t))
      }else{
        const grip=model.driverDoor.pullWorld(local)
        grip.lerp(model.driverDoor.handleWorld(link,false),smooth(.73,.88,t))
        grip.sub(root.position).applyQuaternion(this.inverse)
        target.lerp(grip,smooth(.35,.61,t))
        strength=1-smooth(.36,.51,t)+smooth(.5,.63,t)*(1-smooth(.66,.79,t))+smooth(.8,.898,t)
      }
      armContact(actor,i,target,weight*strength)
    }
  }
}
