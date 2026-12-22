import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Group,Object3D,PerspectiveCamera} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {loadMap} from '../qa/map.mjs'
import {throughTraffic} from '../src/autoroute.js'
import {drawnChassis} from '../src/chassis-feel.js'
import {Driver,STEP} from '../src/driving.js'
import {angle,mix,smooth} from '../src/math.js'
import {Promenade,shots} from '../src/promenade.js'
import {RailTraffic} from '../src/rail.js'
import {Traffic,TrafficModels} from '../src/traffic.js'
import {doorways,Visits} from '../src/visits.js'
import {walkerFactory} from '../src/vehicle_walker.js'
import {Residents,Walk} from '../src/walk.js'

const net=loadMap()
const load=async key=>{
  const bytes=await readFile(new URL('../public/assets/vehicle_'+key+'.glb',import.meta.url))
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
}
const people=walkerFactory([await load('walker'),await load('local_a')])
const rates=[144,240]
const idle={gas:0,brake:0,steer:0,lookX:0,lookY:0,moveZ:0}

// The frame loop of main.js. draw() gets the share of a step which is due and
// the display time. "raw" is the old behaviour: whatever the last step left.
function play(hz,seconds,step,draw,raw=false,start=0){
  let acc=0,playTime=start,last=-Infinity
  for(let i=0;i<Math.round(seconds*hz);i++){
    acc+=1/hz
    while(acc>=STEP){step?.(playTime);playTime+=STEP;acc-=STEP}
    const shown=raw?playTime:playTime-(STEP-acc)
    if(!raw){assert.ok(shown>last,'display time never runs backwards');last=shown}
    draw(raw?STEP:acc,shown,i)
  }
}
// How far the drawn speed of each frame is from the average around it, as a
// share of that average. 0 is perfectly even, a held frame counts fully.
function unevenness(samples,skip=24){
  const speed=[]
  for(let i=skip+1;i<samples.length;i++)speed.push(Math.hypot(...samples[i].map((v,k)=>v-samples[i-1][k])))
  let error=0,total=0
  for(let i=6;i<speed.length-6;i++){
    let mean=0
    for(let j=i-6;j<i+6;j++)mean+=speed[j]/12
    error+=(speed[i]-mean)**2;total+=mean
  }
  const n=speed.length-12
  assert.ok(total/n>1e-7,'the object must be moving')
  return Math.sqrt(error/n)/(total/n)
}
function compare(name,run,limit=.04){
  for(const hz of rates){
    const before=unevenness(run(hz,true)),after=unevenness(run(hz,false))
    console.log(`${name} @${hz} Hz: ${(before*100).toFixed(1)}% -> ${(after*100).toFixed(2)}%`)
    assert.ok(before>.3,name+' used to judder: '+before)
    assert.ok(after<limit,name+' is even: '+after)
  }
}

const models=()=>new TrafficModels({backend:'WebGL',scene:new Group(),hour:0,rain:0},
  ()=>({native:new Object3D(),root:new Object3D(),update(){},setPaint(){}}))
function fleet(){
  const traffic=new Traffic(net),view=models()
  const car=traffic.cars.find(c=>c.active)
  const player={id:'rive',x:car.x+90,y:car.y,z:car.z,yaw:0,speed:0,doorOpen:0,passengerDoorOpen:0}
  traffic.near=[car]
  const draw=(fraction)=>{view.update(1/144,player,traffic,null,fraction);return view.active.get(car)?.root}
  return {traffic,view,car,player,draw}
}

test('other cars move evenly and their headings turn with them',()=>{
  compare('traffic car',(hz,raw)=>{
    const {traffic,car,player,draw}=fleet(),out=[]
    for(let i=0;i<600;i++)traffic.step(player)
    traffic.near=[car]
    play(hz,1.5,()=>{traffic.step(player);traffic.near=[car]},acc=>{
      const root=draw(acc/STEP);out.push([root.position.x,root.position.z])
    },raw)
    assert.ok(car.speed>3)
    return out
  },.08)
})

test('a full step draws the raw pose, and nothing slides after a spawn or a jump',()=>{
  const {traffic,car,player,draw}=fleet()
  for(let i=0;i<400;i++)traffic.step(player)
  traffic.near=[car]
  const raw=()=>[car.x,car.y+.014,car.z,car.pitch||0,car.yaw]
  const drawn=f=>{const r=draw(f);return [r.position.x,r.position.y,r.position.z,r.rotation.x,r.rotation.y]}
  assert.deepStrictEqual(drawn(STEP/STEP),raw())
  const half=drawn(.5)
  assert.ok(Math.hypot(half[0]-car.x,half[2]-car.z)>.01)
  // A respawn, then a map jump into the car itself.
  const elsewhere={...player,x:car.x+600}
  for(const move of [()=>traffic.spawn(car,elsewhere),()=>traffic.makeSpace({...player,x:car.x,z:car.z,y:car.y})]){
    const from={x:car.x,z:car.z}
    move()
    assert.ok(car.active&&Math.hypot(car.x-from.x,car.z-from.z)>20)
    traffic.near=[car];player.x=car.x+50;player.z=car.z
    for(const f of [0,.2,.9]){
      const pose=drawn(f);pose[3]=car.pitch||0
      assert.deepStrictEqual(pose,raw())
    }
  }
  // A parked extra has no previous pose.
  const parked={id:'van',x:car.x+4,y:car.y,z:car.z,yaw:1,speed:0,brake:0,active:true}
  const view=models()
  view.update(.01,player,{near:[]},[parked],.3)
  assert.equal(view.active.get(parked).root.position.x,parked.x)
})

test('a car pulling up never passes its stopping point and never backs up',()=>{
  const {traffic,car,player,draw}=fleet()
  for(let i=0;i<400;i++)traffic.step(player)
  car.speed=6
  // Hold the brakes on from the car's own stop timer.
  const before={},out=[]
  for(const hz of rates){
    car.speed=6
    play(hz,9,()=>{before.x=car.x;before.z=car.z;car.stop=2;traffic.step(player);traffic.near=[car]},acc=>{
      const {x,z}=draw(acc/STEP).position
      if(before.x!==undefined){
        const step=Math.hypot(car.x-before.x,car.z-before.z)
        assert.ok(Math.hypot(x-before.x,z-before.z)<=step+1e-9&&Math.hypot(car.x-x,car.z-z)<=step+1e-9)
      }
      out.push([x,z])
    })
    assert.ok(car.speed<1e-4)
    assert.ok(Math.hypot(out.at(-1)[0]-car.x,out.at(-1)[1]-car.z)<1e-6)
  }
})

test('through traffic on the motorway follows the display time',()=>{
  const through=throughTraffic(net)
  const lane=net.express[0].at(net.express[0].length/2)
  const focus={x:lane.x,y:lane.y,z:Math.min(lane.z,-700)}
  const first=through(0,focus,true)[0]??null
  assert.ok(first,'a motorway vehicle near the focus')
  compare('motorway car',(hz,raw)=>{
    const out=[]
    play(hz,1,null,(acc,time)=>{through(time,focus,true);out.push([first.x,first.z])},raw)
    return out
  })
})

test('the train and the barriers are drawn between steps without touching the ride',()=>{
  const rail=new RailTraffic(net)
  rail.train={root:new Group(),update(state){this.s=state.s}}
  const gate={o:new Group(),arm:new Group(),mat:{emissiveIntensity:0,color:{setScalar(){}}}}
  rail.gates=[gate]
  const draw=acc=>{
    const focus=rail.point
    rail.draw(focus,{hour:0},.01,acc);gate.o.visible=true
    return rail.train.s
  }
  // Find the cruise and the moment the arm is halfway down.
  const at=test=>{for(let t=0;t<600;t+=.25){rail.step(t);if(test(rail.ride))return t}assert.fail('not found')}
  const cruise=at(r=>r.speed===32),closing=at(r=>r.barrier>.2&&r.barrier<.4)
  compare('train',(hz,raw)=>{
    const out=[]
    play(hz,1,t=>rail.step(t),acc=>{const s=draw(acc);assert.ok(rail.train.root.visible);out.push([s])},raw,cruise)
    return out
  })
  compare('barrier arm',(hz,raw)=>{
    const out=[]
    play(hz,1,t=>rail.step(t),acc=>{rail.draw(rail.crossing,{hour:0},.01,acc);out.push([gate.arm.rotation.z])},raw,closing)
    return out
  },.08)
  rail.step(cruise)
  const ride={...rail.ride},point={...rail.point},hinges=rail.hinges.map(h=>h.feature.base)
  draw(STEP*.25)
  assert.deepStrictEqual({...rail.ride},ride)
  assert.deepStrictEqual({...rail.point},point)
  assert.deepStrictEqual(rail.hinges.map(h=>h.feature.base),hinges)
  assert.ok(rail.shown.s!==ride.s)
  draw(STEP)
  assert.ok(Object.is(rail.trainState.s,ride.s))
})

function walker(){
  const stage={scene:new Group(),camera:new PerspectiveCamera()}
  const flat={height:()=>0,walls:{at:()=>[]},trees:{at:()=>[]},map:{bounds:[-500,-500,500,500]},
    sample(x,z,y,out){out.y=0;return out}}
  const car={id:'rive',speed:0,x:200,y:0,z:300,yaw:0}
  const w=new Walk(stage,flat,people.createLocal(3),car,{reset(){},avoid(){},dynamic:true},()=>{})
  Object.assign(w,{x:0,y:0,z:0,yaw:0,heading:0,viewY:0,active:true})
  w.stop()
  return w
}

test('on foot the figure and both cameras move evenly',()=>{
  for(const first of [true,false])for(const [name,input] of [['walking',{...idle,gas:1}],['running a curve',{...idle,gas:1,run:true,lookX:.3}]]){
    const run=pick=>(hz,raw)=>{
      const w=walker(),out=[];w.first=first
      for(let i=0;i<240;i++)w.step(input,[])
      play(hz,1.2,()=>w.step(input,[]),acc=>{w.draw(1/hz,true,acc/STEP);out.push(pick(w))},raw)
      return out
    }
    compare(`${name}, figure`,run(w=>[w.figure.root.position.x,w.figure.root.position.z]),.08)
    compare(`${name}, ${first?'first':'third'} person camera`,run(w=>[w.stage.camera.position.x,w.stage.camera.position.z]),.08)
  }
})

test('planted shoes stay put, the mouse is not delayed and jumps do not slide',()=>{
  const w=walker(),input={...idle,gas:1}
  for(let i=0;i<240;i++)w.step(input,[])
  const slide={raw:0,drawn:0}
  play(144,3,()=>w.step(input,[]),acc=>{
    for(const [mode,f] of [['raw',1],['drawn',acc/STEP]]){
      const p=w.shown(f),foot=w.gait.left
      if(foot.swing||Math.abs(foot.x)>=.31)continue
      const q=p.gait.left,s=Math.sin(p.yaw),c=Math.cos(p.yaw)
      const x=p.x+q.x*c+q.z*s,z=p.z-q.x*s+q.z*c
      // Only frames with both ends of the step on the ground.
      if(w.was.gait.left.lift===0&&Math.hypot(w.x-w.was.x,w.z-w.was.z)>0&&Math.abs(foot.anchorZ-z)<.1)
        slide[mode]=Math.max(slide[mode],Math.hypot(foot.anchorX-x,foot.anchorZ-z))
    }
  })
  console.log('planted shoe off its anchor, m',JSON.stringify(slide))
  assert.ok(slide.drawn<slide.raw+.002,JSON.stringify(slide))
  // Full step: the walker itself, so today's numbers.
  assert.equal(w.shown(STEP/STEP),w)
  const view=()=>{w.first=true;w.draw(0,true,.3);return [w.stage.camera.rotation.y,w.stage.camera.rotation.x]}
  const before=view()
  w.look(100,30)
  const after=view()
  assert.ok(Math.abs(angle(after[0]-before[0])+.5)<1e-12)
  assert.ok(Math.abs(after[1]-before[1]+.12)<1e-12)
  Object.assign(w,{x:w.x+40})
  assert.equal(w.shown(.3),w)
  // Stopping: never past the walker, never behind where the step began.
  for(let i=0;i<400;i++){
    w.step(idle,[])
    const p=w.shown(.5),span=Math.hypot(w.x-w.was.x,w.z-w.was.z)
    assert.ok(Math.hypot(p.x-w.x,p.z-w.z)<=span+1e-12&&Math.hypot(p.x-w.was.x,p.z-w.was.z)<=span+1e-12)
  }
})

test('residents and the pedestrian on the zebra walk evenly',()=>{
  const stage={scene:new Group(),quality:'high',hour:0,rain:0,wetness:0,dusk:0}
  const residents=new Residents(stage,net,people)
  const route=residents.routes.find(r=>r.path.length>30)
  const traffic=new Traffic(net),zebra=traffic.crosswalk
  assert.ok(zebra.ready)
  const only=row=>{
    residents.routes=[row];residents.guests=[];residents.live.clear();residents.pool=[people.createLocal(121)]
  }
  const actor=()=>[...residents.live.values()][0].root.position
  compare('resident',(hz,raw)=>{
    only(route)
    const out=[],start=100*2*(route.path.length/route.speed+2.7)-route.delay+4
    play(hz,1,null,(acc,time)=>{
      residents.update(route.mid,time,1/hz)
      out.push([actor().x,actor().z])
    },raw,start)
    return out
  })
  const far={id:'rive',x:zebra.cx+500,y:zebra.cy,z:zebra.cz+500,yaw:0,speed:0,doorOpen:0,passengerDoorOpen:0}
  compare('zebra pedestrian',(hz,raw)=>{
    zebra.state='idle';zebra.timer=0;zebra.dir=1;zebra.clock=0
    for(let i=0;i<600;i++)zebra.step(far,[])
    assert.equal(zebra.state,'cross')
    only(zebra.route)
    const out=[]
    play(hz,1,()=>traffic.step(far),(acc,time)=>{
      residents.update(zebra.route.pose,time,1/hz,true,acc/STEP)
      out.push([actor().x,actor().z])
    },raw)
    return out
  })
  residents.update(zebra.route.pose,0,.01,true,STEP/STEP)
  assert.deepStrictEqual([actor().x,actor().z],[zebra.route.pose.x,zebra.route.pose.z])
})

test('the player\'s body, road angles and steering are drawn between steps',()=>{
  const car=new Driver(net,'rive'),tour=net.getIntro(true)
  // A wheel turned steadily from rest, as an analogue stick does.
  const turn=(steps,t)=>car.step({...idle,analog:true,steer:Math.min(1,t*.6)},0,[])
  compare('steering wheel',(hz,raw)=>{
    car.place(tour.at(335));car.elapsed=0
    let time=0
    const out=[]
    for(let i=0;i<30;i++)turn(i,time+=STEP)
    play(hz,1,()=>turn(0,time+=STEP),acc=>out.push([drawnChassis(car,acc/STEP).steer]),raw)
    return out
  },.08)
  const sim=['x','y','z','yaw','steer','roadPitch','roadRoll','heave','pitch','roll'].map(k=>car[k])
  const view=drawnChassis(car,.5)
  assert.notEqual(view,car)
  assert.notEqual(view.steer,car.steer)
  assert.equal(view.speed,car.speed)
  assert.deepStrictEqual(['x','y','z','yaw','steer','roadPitch','roadRoll','heave','pitch','roll'].map(k=>car[k]),sim)
  assert.equal(drawnChassis(car,STEP/STEP),car)
  car.place(tour.at(100))
  assert.equal(drawnChassis(car,.5),car)
  assert.deepStrictEqual(car.interpolate(.5),{x:car.x,y:car.y,z:car.z,yaw:car.yaw})
})

test('a terrace guest sets the cup down once per sip, paused or not',()=>{
  const stage={scene:new Group(),quality:'high',hour:0,rain:0,wetness:0,dusk:0}
  const residents=new Residents(stage,net,people)
  const guest=residents.guests[0]
  residents.routes=[];residents.guests=[guest]
  guest.actor=people.createLocal(guest.seat.seed);guest.item=new Group()
  const count=(hz,raw,pauses)=>{
    guest.sip=0
    const from=residents.sounds.serial
    let last=0
    play(hz,60,null,(acc,time,i)=>{
      residents.update(guest.seat,time,1/hz)
      // A pause redraws at the previous step with no time passing.
      if(pauses&&i%3===0)residents.update(guest.seat,Math.max(0,time-STEP),0)
      last=time
    },raw)
    assert.ok(last>59)
    return residents.sounds.serial-from
  }
  for(const hz of rates){
    const sounds=count(hz,true,false)
    assert.ok(sounds>=3)
    assert.equal(count(hz,false,false),sounds)
    assert.equal(count(hz,false,true),sounds)
  }
})

// A walker inside the first shop, past the doorway and its fade.
function indoors(){
  const stage={renderer:{toneMappingExposure:1,info:{reset(){}},render(){}},canvas:{},
    camera:new PerspectiveCamera(71,16/9),hour:0,rain:0,daylight:{utc:16},optics:{}}
  const walk={active:true,heading:0,pitch:0,first:true,speed:0,stop(){this.speed=0}}
  const visits=new Visits({settings:{motion:true},walk,stage,cam:{reset(){}},playTime:0,notify(){}})
  Object.assign(walk,doorways[0])
  visits.target().use()
  for(let i=0;i<120;i++)visits.step(STEP,idle)
  assert.ok(visits.room.scene)
  return {visits,walk,camera:visits.camera}
}

test('walking in a room moves the camera evenly, with its bob and keyboard turn',()=>{
  const input={...idle,gas:1,lookX:.2}
  compare('interior camera',(hz,raw)=>{
    const {visits,camera}=indoors(),out=[]
    for(let i=0;i<40;i++)visits.step(STEP,input)
    play(hz,.8,()=>visits.step(STEP,input),acc=>{
      visits.draw(1/hz,acc/STEP);out.push([camera.position.x,camera.position.y,camera.position.z])
    },raw)
    assert.ok(visits.moved.z<0,'still walking')
    return out
  },.08)
})

test('in a room a full step is the raw pose, the mouse is not delayed and the doorway holds',()=>{
  const {visits,walk,camera}=indoors()
  const pose=f=>{visits.pose(f);return [...camera.position.toArray(),camera.rotation.x,camera.rotation.y]}
  for(let i=0;i<40;i++)visits.step(STEP,{...idle,gas:1,lookX:.5,lookY:.3})
  const p=visits.position,gait=Math.min(1,walk.speed)*.011
  assert.deepStrictEqual(pose(STEP/STEP),
    [p.x,1.61-gait*Math.cos(visits.phase*Math.PI*4),p.z,-walk.pitch,walk.heading])
  const before=pose(.3)
  assert.notDeepStrictEqual(before,pose(1))
  pose(.3);walk.heading-=.5;walk.pitch+=.1
  const after=pose(.3)
  assert.ok(Math.abs(after[4]-before[4]+.5)<1e-12&&Math.abs(after[3]-before[3]+.1)<1e-12)
  visits.cross(false)
  assert.deepStrictEqual(pose(.3),pose(1))
})

test('the tour\'s castle shot is even and its cameras read the drawn car',()=>{
  const car=new Driver(net,'rive'),path=net.getIntro(true)
  const camera=new PerspectiveCamera(50,16/9),finale=shots.at(-1)
  assert.equal(finale[4],'castle')
  const tour=()=>{
    const ride=new Promenade(path,car)
    car.place(path.at(finale[0]+3))
    Object.assign(ride,{s:finale[0]+3,time:100,cutTime:96,onboard:0})
    return ride
  }
  const pose=()=>car.interpolate(1)
  compare('castle camera',(hz,raw)=>{
    const ride=tour(),out=[]
    play(hz,1,()=>{ride.time+=STEP},acc=>{
      ride.frame(camera,pose(),1/hz,null,null,acc);out.push(camera.position.toArray())
    },raw)
    return out
  },.08)
  // At a full step the shot sits exactly on the ride's own clock.
  const ride=tour()
  ride.frame(camera,pose(),.01,null,null,STEP)
  const blend=smooth(0,1,(ride.time-ride.cutTime)/8.35)
  assert.deepStrictEqual(camera.position.toArray(),[0,1,2].map(i=>Math.fround(mix(finale[2][i],finale[3][i],blend))))
  const seen=[],rig={driving:(dt,p,d)=>seen.push(d)},drawn={}
  ride.onboard=1
  ride.frame(camera,pose(),.01,rig,null,STEP,drawn)
  ride.frame(camera,pose(),.01,rig,null,STEP)
  assert.deepStrictEqual([seen[0]===drawn,seen[1]===car],[true,true])
})
