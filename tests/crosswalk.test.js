import test from 'node:test'
import assert from 'node:assert/strict'
import {loadMap} from '../qa/map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {Traffic} from '../src/traffic.js'
import {Crosswalk,CROSSWALK_ID} from '../src/crosswalk.js'
import {bearing} from '../src/math.js'

const net=loadMap()

test('crosswalk resolves real Rue Thiers zebra 3524341581 with valid sidewalks, exact contract and zero pose reallocation',()=>{
  const traffic=new Traffic(net,37130)
  const cw=traffic.crosswalk
  assert.ok(cw instanceof Crosswalk)
  assert.equal(cw.controlId,CROSSWALK_ID)
  assert.equal(cw.ready,true)

  const {route}=cw
  assert.equal(route.visit,'crossing')
  assert.equal(route.delay,0)
  assert.ok(route.speed>1&&route.speed<1.6)
  assert.ok(route.path&&route.path.length>6.5&&route.path.length<8.5)
  assert.ok(Math.hypot(route.mid.x-cw.cx,route.mid.z-cw.cz)<.05)

  // Both sidewalk waiting ends must sit on dry curb, clear of walls/buildings/parked cars/seats.
  for(const s of [0,route.path.length]){
    const p=route.path.at(s)
    const sample=net.sample(p.x,p.z,p.y)
    assert.equal(sample.curb,true,`wait point s=${s} must sit on curb`)
    assert.equal(!!sample.wet,false,`wait point s=${s} must stay dry`)
    for(const parked of net.map.parked??[]){
      assert.ok(Math.hypot(parked.x-p.x,parked.z-p.z)>8,'no parked car near crossing')
    }
    for(const seat of net.map.terraces?.seats??[]){
      assert.ok(Math.hypot(seat.x-p.x,seat.z-p.z)>8,'no café seat near crossing')
    }
  }

  // Verify -Z yaw convention matches bearing(dx, dz) along crossing direction.
  const a=route.path.at(0),b=route.path.at(route.path.length)
  const expectedYaw=bearing(b.x-a.x,b.z-a.z)
  assert.ok(Math.abs(cw.yawPos-expectedYaw)<1e-6,'yawPos must follow -Z bearing')

  // Pose object must be mutated in place across ticks and deactivate cleanly when disabled.
  const poseRef=route.pose
  const farPlayer={x:-900,y:40,z:900,yaw:0,speed:0}
  for(let i=0;i<600;i++){
    traffic.step(farPlayer,0,true)
    assert.equal(route.pose,poseRef,'pose object must never reallocate')
    assert.equal(route.active,true)
    assert.ok(Number.isFinite(poseRef.x)&&Number.isFinite(poseRef.y)&&Number.isFinite(poseRef.z))
    assert.ok(Number.isFinite(poseRef.yaw)&&Number.isFinite(poseRef.speed)&&Number.isFinite(poseRef.look))
  }
  traffic.step(farPlayer,0,false)
  assert.equal(route.active,false)
  assert.equal(route.pose.speed,0)

  // Inert fallback when map has no matching control.
  const inert=new Crosswalk({map:{controls:[]}})
  assert.equal(inert.ready,false)
  assert.equal(inert.route.active,false)
  inert.step(farPlayer,[],true)
  assert.equal(inert.route.active,false)
  assert.equal(inert.limit({},10),10)
})

test('both-way Rue Thiers traffic yields progressively with brake lights before the zebra and resumes after crossing',()=>{
  const traffic=new Traffic(net,37130)
  const cw=traffic.crosswalk
  const farPlayer={x:-900,y:40,z:900,yaw:0,speed:0}

  // Locate southbound (dirDot > 0) and northbound (dirDot < 0) initial routes over 3524341581.
  let southRoute=null,southS=0,northRoute=null,northS=0
  for(const r of traffic.routes){
    const n=r.nearest(cw.cx,cw.cz)
    if(n.dist>2.5)continue
    const p=r.at(n.s)
    const dot=(-Math.sin(p.yaw))*cw.rx+(-Math.cos(p.yaw))*cw.rz
    if(dot>.5&&!southRoute){southRoute=r;southS=n.s}
    if(dot<-.5&&!northRoute){northRoute=r;northS=n.s}
  }
  assert.ok(southRoute&&northRoute,'both-way initial Traffic routes must traverse 3524341581')

  // Deactivate other cars and place one southbound + one northbound car approaching at ~8 m/s.
  for(const c of traffic.cars)c.active=false
  const placeCar=(car,route,s,speed)=>{
    const p=route.at(s)
    Object.assign(car,p)
    car.route=route;car.s=s;car.speed=speed;car.accel=0;car.brake=0;car.stop=0;car.waiting=0;car.active=true
  }
  const south=traffic.cars[0],north=traffic.cars[1]
  placeCar(south,southRoute,southS-26,8.0)
  placeCar(north,northRoute,northS-29,8.0)

  // Trigger pedestrian wait right away so both oncoming cars see the yield request at ~26-29 m.
  cw.state='wait';cw.timer=.2;cw.dir=1;cw.s=0

  let southBraked=false,northBraked=false
  let southStopped=false,northStopped=false
  let crossed=false,resumedSouth=false,resumedNorth=false
  let minClearanceWhileCrossing=Infinity
  let minStopMarginSouth=Infinity,minStopMarginNorth=Infinity

  for(let i=0;i<2400;i++){
    traffic.step(farPlayer,0,true)
    if(south.brake>0&&south.s<southS)southBraked=true
    if(north.brake>0&&north.s<northS)northBraked=true
    if(cw.state==='cross'){
      crossed=true
      const p=cw.route.pose
      const ds=Math.hypot(south.x-p.x,south.z-p.z)
      const dn=Math.hypot(north.x-p.x,north.z-p.z)
      minClearanceWhileCrossing=Math.min(minClearanceWhileCrossing,ds,dn)
      if(south.s<southS)minStopMarginSouth=Math.min(minStopMarginSouth,southS-south.s)
      if(north.s<northS)minStopMarginNorth=Math.min(minStopMarginNorth,northS-north.s)
      if(south.speed<.4&&south.s<southS){
        southStopped=true
        assert.equal(south.brake,1,'stopped southbound car must keep brake lights lit')
      }
      if(north.speed<.4&&north.s<northS){
        northStopped=true
        assert.equal(north.brake,1,'stopped northbound car must keep brake lights lit')
      }
    }
    if(crossed&&cw.state!=='cross'){
      if(south.s>southS+5&&south.speed>3)resumedSouth=true
      if(north.s>northS+5&&north.speed>3)resumedNorth=true
    }
  }

  assert.equal(crossed,true,'pedestrian must complete crossing')
  assert.equal(southBraked,true,'southbound car must brake progressively')
  assert.equal(northBraked,true,'northbound car must brake progressively')
  assert.equal(southStopped,true,'southbound car must stop before zebra')
  assert.equal(northStopped,true,'northbound car must stop before zebra')
  assert.ok(minStopMarginSouth>4.2,`southbound car must stop clear of zebra stripes (centre margin=${minStopMarginSouth.toFixed(2)}m)`)
  assert.ok(minStopMarginNorth>4.2,`northbound car must stop clear of zebra stripes (centre margin=${minStopMarginNorth.toFixed(2)}m)`)
  assert.ok(minClearanceWhileCrossing>3.5,`vehicles must stay safely clear of crossing pedestrian (min=${minClearanceWhileCrossing.toFixed(2)}m)`)
  assert.equal(resumedSouth,true,'southbound car must resume cleanly after crossing')
  assert.equal(resumedNorth,true,'northbound car must resume cleanly after crossing')
})

test('pedestrian waits for moving player, crosses when player stops before zebra, and avoids deadlock when zebra is blocked',()=>{
  const traffic=new Traffic(net,37130)
  for(const c of traffic.cars)c.active=false
  const cw=traffic.crosswalk

  // Scenario A: Real Driver approaching at ~8 m/s — pedestrian must wait until player passes.
  const driver=new Driver(net,'rive')
  const approachRoute=traffic.routes.find(r=>r.nearest(cw.cx,cw.cz).dist<2.5)
  const crossS=approachRoute.nearest(cw.cx,cw.cz).s
  const startPose=approachRoute.at(crossS-20)
  driver.place(startPose)
  driver.speed=8.0
  cw.state='wait';cw.timer=1.0;cw.dir=1;cw.s=0

  let steppedWhilePlayerApproaching=false
  let crossedAfterPass=false
  for(let i=0;i<1500;i++){
    const along=(driver.x-cw.cx)*cw.rx+(driver.z-cw.cz)*cw.rz
    const beforeOrOn=along<4.5
    // Keep player rolling through at ~7-8 m/s without braking.
    const throttle=driver.speed<7.8?.45:0
    driver.step({gas:throttle,brake:0,steer:0,hand:false},0,[])
    traffic.step(driver,0,true)
    if(beforeOrOn&&cw.s>.3)steppedWhilePlayerApproaching=true
    if(!beforeOrOn&&cw.state==='cross')crossedAfterPass=true
  }
  assert.equal(steppedWhilePlayerApproaching,false,'pedestrian must never step in front of moving player')
  assert.equal(crossedAfterPass,true,'pedestrian should cross once moving player has passed')

  // Scenario B: Player stopped cleanly before zebra (8 m ahead) -> pedestrian crosses promptly.
  const stopPose=approachRoute.at(crossS-8.5)
  driver.place(stopPose)
  driver.speed=0
  cw.state='wait';cw.timer=.5;cw.dir=1;cw.s=0
  let completedInFrontOfStoppedPlayer=false
  for(let i=0;i<1200;i++){
    traffic.step(driver,0,true)
    if(cw.state==='turn'||cw.s>=cw.length-.05){completedInFrontOfStoppedPlayer=true;break}
  }
  assert.equal(completedInFrontOfStoppedPlayer,true,'pedestrian must cross when player yields and stops before zebra')

  // Scenario C: Player parked directly ON TOP of the painted zebra -> no unsafe step, backs down (no deadlock).
  driver.place({x:cw.cx,y:cw.cy,z:cw.cz,yaw:startPose.yaw})
  driver.speed=0
  cw.state='wait';cw.timer=0;cw.dir=1;cw.s=0
  let backedDown=false,steppedIntoParked=false
  for(let i=0;i<1800;i++){
    traffic.step(driver,0,true)
    if(cw.s>.2)steppedIntoParked=true
    if(cw.state==='idle'&&cw.yielding===false){backedDown=true;break}
  }
  assert.equal(steppedIntoParked,false,'pedestrian must never step into a vehicle parked on the zebra')
  assert.equal(backedDown,true,'pedestrian must back down and release yield after MAX_WAIT to prevent deadlock')
})

test('60-second live multi-crossing traffic soak runs cleanly with both-way completions and zero collisions',()=>{
  const traffic=new Traffic(net,37130)
  const cw=traffic.crosswalk
  const farPlayer={x:-900,y:40,z:900,yaw:0,speed:0}
  const poseRef=cw.route.pose
  let completions=0,prevState=cw.state,minDistOnRoad=Infinity

  for(let i=0;i<7200;i++){
    traffic.step(farPlayer,0,true)
    assert.equal(cw.route.pose,poseRef)
    if(prevState==='cross'&&cw.state==='turn')completions++
    prevState=cw.state
    if(cw.state==='cross'&&cw.s>.9&&cw.s<cw.length-.9){
      const p=cw.route.pose
      for(const c of traffic.cars){
        if(!c.active)continue
        const d=Math.hypot(c.x-p.x,c.z-p.z)
        if(d<minDistOnRoad)minDistOnRoad=d
      }
    }
  }
  assert.ok(completions>=4,`expected >=4 full crossings in 60s soak, got ${completions}`)
  assert.ok(minDistOnRoad>2.8,`no traffic car may encroach on crossing pedestrian (min=${minDistOnRoad.toFixed(2)}m)`)
})
