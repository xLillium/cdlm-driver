import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {STEP} from '../src/driving.js'
import {lineSegment} from '../src/math.js'
import {Walk,driverStepZ} from '../src/walk.js'
import {walkerFactory} from '../src/vehicle_walker.js'
import {doorSpecs} from '../src/vehicle_doors.js'

const bytes=await readFile(new URL('../public/assets/vehicle_walker.glb',import.meta.url))
const template=(await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
const idle={gas:0,brake:0,steer:0,lookX:0,lookY:0,moveZ:0}
const forward={...idle,gas:1},reverse={...idle,brake:1},run={...forward,run:true}
function subject(height=()=>0,walls=[]){
  const stage={scene:new Group(),camera:new PerspectiveCamera()}
  const net={height,walls:{at:()=>walls},trees:{at:()=>[]},map:{bounds:[-100,-100,100,100]},
    sample(x,z,y,out){out.y=height(x,z);return out}}
  const car={id:'rive',speed:0,x:20,y:0,z:30,yaw:0}
  const w=new Walk(stage,net,walkerFactory([template]),car,{reset(){},avoid(){},dynamic:true},()=>{})
  Object.assign(w,{x:0,y:0,z:0,yaw:0,heading:0,viewY:0,active:true})
  w.stop()
  return w
}

test('Backpedalling preserves heading. Reversals brake first and stops settle both shoes.',()=>{
  const w=subject()
  for(let i=0;i<180;i++)w.step(reverse,[])
  assert.ok(w.z>1.5&&w.yaw===0&&w.pace<0)
  w.step(forward,[])
  assert.ok(w.pace<0&&w.pace> -1.14)
  for(let i=0;i<95;i++)w.step(forward,[])
  assert.ok(w.pace>1.74)
  for(let i=0;i<200;i++)w.step(idle,[])
  const phase=w.gait.phase
  for(let i=0;i<90;i++)w.step(idle,[])
  assert.equal(w.speed,0)
  assert.equal(w.gait.phase,phase)
  assert.equal(w.gait.left.lift+w.gait.right.lift,0)
})

test('Contact patch stays fixed on a straight, in a turn, at a run and backing up',()=>{
  const w=subject(),ankle=new Vector3()
  for(const input of [forward,{...forward,steer:1},run,reverse,{...idle,steer:-1}]){
    let planted=0,advances=0
    for(let i=0;i<420;i++){
      const last=w.gait.phase
      w.step(input,[])
      w.draw(STEP)
      const delta=(w.gait.phase-last+1)%1
      assert.ok(delta<.021,'no phase jumps')
      if(last>w.gait.phase)advances++
      const feet=[w.gait.left,w.gait.right]
      for(const [j,l] of w.figure.legs.entries()){
        const contact=feet[j]
        l.shoe.getWorldPosition(ankle)
        const local=w.figure.root.worldToLocal(ankle)
        assert.ok(local.distanceTo(l.ankle)<.00001,'both IK chains close')
        if(i<150||contact.swing)continue
        const pt=w.figure.root.localToWorld(l.foot.clone())
        assert.ok(Math.hypot(pt.x-contact.anchorX,pt.z-contact.anchorZ)<.00001,
          'support drift at '+i+' '+JSON.stringify(input))
        // Check the actual rig as well as the planner. Rolling off the
        // toe or heel moves the ankle, but leaves its pivot on the ground.
        const edge=contact.pitch>0?.086:-.178
        const pivot=l.shoe.localToWorld(new Vector3(0,-.083,edge))
        assert.ok(Math.abs(pivot.y-.008)<.00001)
        assert.ok(Math.abs(Math.hypot(pt.x-pivot.x,pt.z-pivot.z)-Math.abs(edge))<.00001)
        planted++
      }
    }
    assert.ok(advances>=2&&planted>=120)
  }
})

test('Feet conform to sloped ground and camera bob respects Steady',()=>{
  const w=subject((x,z)=>.16*x-.13*z)
  w.first=true
  w.rig.dynamic=false
  let rise=0
  for(let i=0;i<320;i++){
    w.step(forward,[])
    w.draw(STEP)
    assert.equal(w.stage.camera.position.y,w.viewY+1.66)
    assert.equal(w.figure.root.visible,false)
    rise=Math.max(rise,Math.abs(w.gait.rise))
    for(const foot of [w.gait.left,w.gait.right]){
      if(foot.swing)continue
      assert.ok(foot.roll>.11&&foot.sole>.09)
      assert.ok(Math.abs(foot.ground+w.y-w.net.height(foot.anchorX,foot.anchorZ))<1e-6)
    }
  }
  assert.ok(rise>.003&&rise<.01)
  w.draw(0,false)
  assert.equal(w.figure.root.visible,true,'photo mode shows the player')
})

test('Timing and foot plants survive a 16 cm step and a quick change of direction across frame rates',()=>{
  const ground=(x,z)=>z< -2?.16:0
  const a=subject(ground),b=subject(ground)
  let maxRise=0,maxY=0
  for(let i=0;i<600;i++){
    const input=i<231?run:i<430?reverse:idle
    a.step(input,[])
    b.step(input,[])
    a.draw(STEP)
    if(i%4===3)b.draw(4*STEP)
    maxRise=Math.max(maxRise,a.gait.left.lift,a.gait.right.lift)
    maxY=Math.max(maxY,a.y)
    assert.ok(a.figure.hips.position.y>.71&&a.figure.hips.position.y<1.09)
    if(i%4===3){
      assert.equal(a.figure.phase,b.figure.phase)
      for(const j of [0,1])assert.ok(a.figure.feet[j].equals(b.figure.feet[j]))
    }
  }
  assert.ok(maxRise>.2&&maxY===.16)
})

test('A wall stops the gait even while holding run. Releasing it leaves no stored push.',()=>{
  const walls=[lineSegment(-3,-1,3,-1,{})]
  const w=subject(()=>0,walls)
  for(let i=0;i<320;i++)w.step(run,[])
  assert.ok(w.speed<.00001)
  assert.equal(w.gait.left.lift+w.gait.right.lift,0)
  const z=w.z
  walls.length=0
  w.step(idle,[])
  assert.equal(w.z,z)
})

test('Stick steering pivots the body under the camera and boarding clears all momentum',()=>{
  const w=subject()
  const stick={...idle,steer:.9,moveZ:-.1,analog:true}
  for(let i=0;i<120;i++)w.step(stick,[])
  assert.ok(w.x<-.8&&w.yaw>1.4&&w.heading===0)
  for(const id of ['clio','rive']){
    w.car.id=id
    assert.equal(w.exit(true),true)
    assert.equal(w.x,w.car.x-1.42)
    assert.equal(w.z,w.car.z+driverStepZ(w.car))
    assert.equal(w.effort,0)
    assert.equal(w.gait.ready,false)
    w.enter(true)
  }
  w.net.walls.at=()=>[lineSegment(18.58,29,18.58,31,{radius:.15})]
  w.car.x+=.04
  assert.equal(w.exit(true),false,'no fallback through the passenger side')
  assert.equal(w.active,false)
})

for(const id of ['rive','clio'])test(id+' · an open passenger door blocks both faces and the tip, leaving the driver clear',()=>{
  const w=subject(),spec=doorSpecs[id]
  w.car.id=id
  for(const yaw of [0,1.18,-2.61]){
    w.car.yaw=yaw
    const c=Math.cos(yaw),s=Math.sin(yaw)
    function approach(x,z,u,v){
      w.stop()
      w.x=w.car.x+c*x+s*z
      w.z=w.car.z-s*x+c*z
      w.heading=w.yaw=yaw+Math.atan2(-u,-v)
      for(let i=0;i<36;i++)w.step(run,[])
      const dx=w.x-w.car.x,dz=w.z-w.car.z
      return {x:c*dx-s*dz,z:s*dx+c*dz}
    }
    for(const open of [.5,1]){
      w.car.passengerDoorOpen=open
      const a=spec.angle*open,u=Math.sin(a),v=Math.cos(a)
      const length=spec.rear-spec.hingeZ
      const x=spec.hingeX+.84*length*u,z=spec.hingeZ+.84*length*v
      const front=approach(x+.69*v,z-.69*u,-v,u)
      assert.ok((front.x-x)*v-(front.z-z)*u>.28)
      const tip=approach(x+.89*u,z+.89*v,-u,-v)
      assert.ok((tip.x-x)*u+(tip.z-z)*v>.16*length+.27)
      if(open===1){
        const rear=approach(x-.64*v,z+.64*u,v,-u)
        assert.ok((rear.x-x)*v-(rear.z-z)*u<-.29)
      }
      assert.equal(w.exit(true),true)
      const start={x:w.x,z:w.z}
      w.step(idle,[])
      assert.ok(Math.hypot(w.x-start.x,w.z-start.z)<1e-7)
      w.enter(true)
    }
    const around=approach(2.55,.18,0,-1)
    assert.ok(around.z<-.27&&Math.abs(around.x-2.55)<1e-6,'clear beyond the latch')
    w.car.y=-3
    const above=approach(1.48,.5,0,-1)
    assert.ok(above.z<.05&&Math.abs(above.x-1.48)<1e-6,'clear on the next level')
    w.car.y=0
    w.car.passengerDoorOpen=0
    const free=approach(1.48,.5,0,-1)
    assert.ok(free.z<.05&&Math.abs(free.x-1.48)<1e-6)
  }
})
