import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {CARS,DEFAULT_CAR,Driver,STEP} from '../src/driving.js'
import {resetChassis,suspension,wheelMotion} from '../src/chassis-feel.js'
import {kerbContact} from '../src/kerb-contact.js'
import {approach} from '../src/priority.js'
import {Walk} from '../src/walk.js'
import {Grid,lineSegment,track} from '../src/math.js'
import {ClioMotor} from '../src/sound/clio-motor.js'
import {Motor} from '../src/sound/motor.js'
import {Horn} from '../src/sound/horn.js'
import {Strikes} from '../src/sound/strikes.js'
import {DriveSynth} from '../src/sound/synth.js'
import {db} from '../qa/audio-utils.mjs'

function flatMap(){
  const sampled=[]
  const walls=new Grid(12),trees=new Grid(20)
  return {
    sampled,walls,trees,
    map:{bounds:[-500,-500,500,500]},
    getStart:()=>({x:0,z:0,y:40,yaw:0}),
    height:()=>40,
    nearest:()=>({d:0,edge:-2,s:0,x:0,z:0,y:40,yaw:0,way:{one:true,route:{at:()=>({x:0,z:0,y:40,yaw:0})}}}),
    sample(x,z,y,out){
      sampled.push([x,z])
      const r=out??{}
      r.y=40;r.asphalt=true;r.curb=false;r.gravel=false;r.wet=false;r.bridge=false;r.cobbles=false;r.road=null
      return r
    }
  }
}

test('Driver keeps rive default, supports opt-in clio 1.2 FWD 5-speed spec, asymmetric tracks, overhang and smooth cockpit rig signals',()=>{
  assert.equal(DEFAULT_CAR,'rive')
  const map=flatMap()
  const rive=new Driver(map)
  assert.equal(rive.id,'rive')

  map.sampled.length=0
  const clio=new Driver(map,'clio')
  assert.equal(clio.id,'clio')
  assert.equal(clio.car.drive,1)
  assert.equal(clio.car.ratios.length,5)
  assert.equal(clio.car.red,6100)
  assert.equal(clio.car.base,2.472)
  assert.equal(clio.car.track,1.358)
  assert.equal(clio.car.rearTrack,1.324)
  assert.equal(clio.car.offset,.1145)
  assert.equal(clio.rpm,810)

  // Verify scan() uses front track (1.358) and rear track (1.324) separately
  const last4=map.sampled.slice(-4)
  const frontSpan=Math.abs(last4[0][0]-last4[1][0])
  const rearSpan=Math.abs(last4[2][0]-last4[3][0])
  assert.ok(Math.abs(frontSpan-1.358)<1e-6,`front track span ${frontSpan}`)
  assert.ok(Math.abs(rearSpan-1.324)<1e-6,`rear track span ${rearSpan}`)

  // Standstill in gear holds clutch depressed; pulling away releases clutch and accelerates through 5 gears
  for(let i=0;i<30;i++)clio.step({gas:0,brake:0,hand:0,steer:0})
  assert.ok(clio.clutch>.75,'clutch should hold depressed while stationary in gear')

  const shifts=[]
  clio.event=(kind,p)=>{if(kind==='shift')shifts.push(p)}
  let maxGear=1
  for(let i=0;i<2400;i++){
    clio.step({gas:1,brake:0,hand:0,steer:0})
    if(clio.gear>maxGear)maxGear=clio.gear
  }
  assert.ok(maxGear>=3&&maxGear<=5,`clio should climb gears up to 5, got maxGear=${maxGear}`)
  assert.ok(clio.gear<=5,'clio has 5 forward gears')
  assert.ok(clio.clutch<.05,'clutch should be released at steady speed')
  assert.ok(shifts.length>=2,'expected upshift events')

  // Braking smoothly ramps pedalBrake while keeping live physics brake immediate
  clio.step({gas:0,brake:1,hand:0,steer:0})
  assert.equal(clio.brake,1)
  assert.ok(clio.pedalBrake>0&&clio.pedalBrake<.5,'pedalBrake should ramp smoothly on keyboard tap')
  for(let i=0;i<35;i++)clio.step({gas:0,brake:1,hand:1,steer:0})
  assert.ok(clio.pedalBrake>.95&&clio.hand>.95)

  // Stop and engage reverse: sets gear=-1 and shift=.135 with shiftDir=-1
  clio.place({x:0,z:0,yaw:0})
  for(let i=0;i<35;i++)clio.step({gas:0,brake:1,hand:0,steer:0})
  assert.equal(clio.gear,-1,'holding brake from rest must engage reverse')
  assert.ok(clio.shift>0&&clio.shiftDir===-1,'engaging reverse should drive shift timing and shiftDir')

  // Front overhang offset (+0.1145 m) extends front bumper to z=-1.969 m (vs -1.8545 without offset)
  const wallMap=flatMap()
  wallMap.walls.segment(lineSegment(-5,-1.92,5,-1.92,{base:39,top:45}),3.8)
  const hitCar=new Driver(wallMap,'clio')
  hitCar.place({x:0,z:0,yaw:0})
  hitCar.speed=3
  hitCar.collide([])
  assert.ok(hitCar.z>.04,'forward offset (+0.1145 m) must contact wall at z=-1.92 m')
})

test('Clio chassis uses rearTrack, softer springs, 120 mm floor clearance, and 155/70 R13 kerb contact',()=>{
  const d={
    id:'clio',car:CARS.clio,speed:14,v:0,omega:.3,steer:.1,hand:0,
    ax:-8,ay:5,y:40,roadPitch:0,roadRoll:.04,shift:0,
    wheels:[{y:40},{y:40},{y:40},{y:40}]
  }
  resetChassis(d)
  wheelMotion(d)
  assert.ok(d.wheelSpeeds[0]!==d.wheelSpeeds[1])
  for(let i=0;i<60;i++)suspension(d,STEP)
  assert.ok(d.pitch<0&&d.roll!==0)
  // Floor clearance floor check: lowest point cannot sink below measured 120 mm clearance
  const pitch=Math.abs(d.pitch),roll=Math.abs(d.roll)
  const minClear=(CARS.clio.half+(d.pitch<0?CARS.clio.offset:-CARS.clio.offset))*pitch+CARS.clio.width*.5*roll-.120
  assert.ok(d.heave>=minClear-1e-6)

  // Kerb contact with Clio 155/70 R13 tyre lifts wheel cleanly onto a 110 mm kerb step
  const parent=new T.Group()
  parent.updateMatrixWorld(true)
  const makeWheel=(x,z)=>({
    link:{position:new T.Vector3(x,.274,z),parent},
    mountX:x,mountZ:z,radius:.274,restRadius:.274,tread:.05,gap:0,
    contact:new T.Vector3(),poseY:.274,steer:null
  })
  const wheels=[makeWheel(-.679,-.679),makeWheel(-.679,.679),makeWheel(.679,-.662),makeWheel(.679,.662)]
  const solve=kerbContact(wheels,()=>wheels.map(()=>({hub:new T.Vector3(),point:new T.Vector3()})),'clio')
  const kerbNet={height:(x,z)=>x<-.80?.11:0}
  const rows=solve(kerbNet,true)
  assert.ok(wheels[0].link.position.y>.274+.04,'Clio front outer shoulder should climb kerb edge cleanly')
  assert.equal(rows.length,4)
})

test('priority stop waits for crossing traffic coming around a bend within 3.2 s and walk uses car-generic prompt + Clio idle',()=>{
  const stop={x:0,y:0,z:0,s:20,yaw:0,kind:'stop'}
  const path={controls:[stop]}
  const actor={signalPath:path,stopControl:stop,stopTime:1,speed:0}
  const route=track([{x:-18,z:8,y:0},{x:-12,z:8,y:0},{x:0,z:0,y:0},{x:8,z:0,y:0}])
  const car={...route.at(0),route,active:true,speed:7}
  const target=()=>approach(path,16.7,actor,[car],0,STEP,12)
  assert.equal(target(),0,'must yield to traffic rounding bend within 3.2 s')
  car.speed=6
  assert.ok(target()>0,'beyond 3.2 s horizon should proceed')
  car.speed=7;car.y=4
  assert.ok(target()>0,'elevated crossing traffic must stay independent')

  // Walk enter/exit with Clio
  const map=flatMap()
  const driver=new Driver(map,'clio')
  const notices=[]
  const walk=new Walk({scene:{add(){}}},map,{root:{visible:true}},driver,{reset(){}},s=>notices.push(s))
  assert.equal(walk.exit(),true)
  assert.equal(driver.clutch,0)
  assert.equal(driver.pedalBrake,0)
  walk.x+=10
  walk.enter()
  assert.ok(notices.at(-1).includes('Move closer to the car'),'walk prompt should not hardcode RIVE')
  walk.x=driver.x;walk.z=driver.z
  walk.enter()
  assert.equal(driver.rpm,810,'re-entering Clio restores 1.2L idle rpm')
})

test('Clio 1.2L inline-4 produces 2 pulses/rev, restrained tone across sample rates, distinct single-disc horn, and bit-identical quanta',()=>{
  const clioFrame={type:'drive',car:'clio',throttle:.5,rpm:3000,speed:14,cabin:0,hood:0,park:false,
    reverse:false,horn:false,rough:0,skid:0,cobbles:0,bridge:0,wet:0,rain:0,night:0,canopy:.2,sweep:0,cover:0}
  const runMotor=(voice,n,opts={})=>{
    const l=new Float32Array(n),r=new Float32Array(n)
    voice.set({...clioFrame,...opts})
    voice.render(l,r)
    const ld=db(l,Math.floor(n/4)),rd=db(r,Math.floor(n/4))
    for(const x of [ld,rd]){
      assert.ok(x.peak<-1&&x.delta<.55,JSON.stringify(x))
      assert.ok(Math.abs(x.dc)<.0035,JSON.stringify(x))
    }
    return {l,r,...ld}
  }

  // 1. Two exhaust pulses per crank revolution across device sample rates
  for(const rate of [32000,44100,48000,96000]){
    const m=new ClioMotor(rate)
    for(const rpm of [810,3000,5800]){
      runMotor(m,rate>>2,{rpm})
      const before=m.pulses
      const sound=runMotor(m,rate,{rpm})
      assert.ok(Math.abs(m.pulses-before-rpm/30)<=1.5,`${rate}Hz @${rpm}: got ${m.pulses-before} vs ${rpm/30}`)
      assert.ok(sound.rms>-44&&sound.rms<-17,`${rate}Hz @${rpm}: rms=${sound.rms}`)
    }
  }

  // 2. Restrained response: load increases volume, quieter than RIVE V8 at full throttle, shifts cleanly, parks silent
  const cm=new ClioMotor(48000),vm=new Motor(48000)
  const idle=runMotor(cm,30000,{rpm:810,throttle:0,speed:0})
  const full=runMotor(cm,30000,{rpm:5600,throttle:1,speed:28})
  const riveFull=runMotor(vm,30000,{car:'rive',rpm:6280,throttle:1,speed:35})
  assert.ok(full.rms-idle.rms>6,`expected clear throttle rise (idle=${idle.rms}, full=${full.rms})`)
  assert.ok(full.rms<riveFull.rms,'1.2L Clio should remain more restrained than V8 RIVE')
  cm.shift(1)
  runMotor(cm,3200,{rpm:4200,throttle:1})
  assert.ok(cm.load<.08,'upshift must lift throttle cleanly')
  cm.shift(-1)
  runMotor(cm,2400,{rpm:4400,throttle:0})
  assert.ok(cm.load>.32&&cm.load<.55,'downshift rev-match should stay modest')
  runMotor(cm,26000,{park:true,throttle:0,rpm:0,speed:0})
  assert.ok(runMotor(cm,4800,{park:true,throttle:0,rpm:0,speed:0}).rms<-120)

  // 3. Single-disc 435 Hz Clio horn differs from RIVE dual-tone horn, attenuates in cabin, respects ceiling
  const hClio=new Horn(48000),hRive=new Horn(48000),hCab=new Horn(48000)
  const lc=new Float32Array(12000),rc=new Float32Array(12000)
  const lr=new Float32Array(12000),rr=new Float32Array(12000)
  const lcb=new Float32Array(12000),rcb=new Float32Array(12000)
  hClio.set({...clioFrame,horn:true,cabin:0});hClio.add(lc,rc)
  hRive.set({...clioFrame,car:'rive',horn:true,cabin:0});hRive.add(lr,rr)
  hCab.set({...clioFrame,horn:true,cabin:1});hCab.add(lcb,rcb)
  assert.ok(db(lc,2000).peak<-1&&db(lc,2000).rms>-26)
  assert.ok(db(lcb,2000).rms<db(lc,2000).rms-3,'cabin should attenuate Clio horn')
  let diff=0
  for(let i=2000;i<6000;i++)diff+=Math.abs(lc[i]-lr[i])
  assert.ok(diff>100,'Clio horn must be acoustically distinct from RIVE GT dual-tone horn')

  // 4. clioShift strike renders cleanly
  const strikes=new Strikes(48000)
  const sl=new Float32Array(4096),sr=new Float32Array(4096)
  assert.equal(strikes.hit('clioShift',1,.1),true)
  strikes.add(sl,sr)
  assert.ok(db(sl).rms>-60&&db(sl).peak<-1)

  // 5. DriveSynth determinism across 128/307 quanta for Clio + shift + horn, AND RIVE bit-identity preserved
  const chunk=(size,car)=>{
    const s=new DriveSynth(48000)
    const f={...clioFrame,car,rpm:5600,throttle:1,horn:true}
    s.message(f)
    s.message({type:'hit',kind:'shift',power:1})
    const len=16000,split=8000
    const data=Array.from({length:3},()=>[new Float32Array(len),new Float32Array(len)])
    for(let i=0;i<len;){
      if(i===split)s.message({...f,horn:false})
      const end=i<split?Math.min(i+size,split):Math.min(i+size,len)
      s.render(data.map(pair=>pair.map(a=>a.subarray(i,end))))
      i=end
    }
    return data
  }
  const c128=chunk(128,'clio'),c307=chunk(307,'clio')
  for(let b=0;b<3;b++)for(let ch=0;ch<2;ch++){
    for(let i=0;i<c128[b][ch].length;i++){
      if(c128[b][ch][i]!==c307[b][ch][i])assert.fail(`Clio mismatch bus ${b} ch ${ch} sample ${i}`)
    }
  }
  assert.ok(db(c128[0][0],1000).peak<-1,'combined Clio engine + horn must stay below -1 dB')
  const rDefault=chunk(128,undefined),rExplicit=chunk(128,'rive')
  for(let i=0;i<rDefault[0][0].length;i++){
    if(rDefault[0][0][i]!==rExplicit[0][0][i])assert.fail(`RIVE default/explicit mismatch at ${i}`)
  }
})
