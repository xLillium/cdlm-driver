import test from 'node:test'
import assert from 'node:assert/strict'
import {loadMap} from '../qa/map.mjs'
import {Tennis,RIG_PARAMS,netHeightAt} from '../src/tennis.js'

let cachedNet=null
function getNet(){
  if(!cachedNet)cachedNet=loadMap()
  return cachedNet
}

function verifyRallyOnCourt(t,courtId,expectedCx,expectedCz,expectedY,seconds=90){
  const focus={x:expectedCx,y:expectedY+1.5,z:expectedCz}
  const sounds={serial:0,kind:'',x:0,y:0,z:0,power:1}
  const pose0Ref=t.rows[0].pose,pose1Ref=t.rows[1].pose,ballRef=t.ball

  const dt=1/60
  let lastSerial=0,rackets=0,bounces=0,serves=0
  let crossPos=0,crossNeg=0
  let prevV=null,prevVisible=false
  let minNetMargin=Infinity,maxRacketBallErr=0,maxFootErrAtHit=0,maxBallJump=0
  let prevBX=0,prevBY=0,prevBZ=0

  t.update(focus,dt,true,sounds)
  assert.equal(t.court.id,courtId,`expected active court ${courtId}, got ${t.court.id}`)
  assert.ok(Math.abs(t.court.cx-expectedCx)<.2,`expected ${courtId} cx ~${expectedCx}, got ${t.court.cx}`)
  assert.ok(Math.abs(t.court.cz-expectedCz)<.2,`expected ${courtId} cz ~${expectedCz}, got ${t.court.cz}`)
  assert.ok(Math.abs(t.court.surfaceY-expectedY)<.05,`expected ${courtId} surfaceY ~${expectedY}, got ${t.court.surfaceY}`)

  // Verify handedness on this court's exact orientation.
  for(let i=0;i<2;i++){
    const sign=i===0?-1:1
    const yaw=t.yaw[i]
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw)
    const rx=Math.cos(yaw),rz=-Math.sin(yaw)
    assert.ok(fx*(-sign*t.court.vx)+fz*(-sign*t.court.vz)>.9999)
    assert.ok(rx*(sign*t.court.ux)+rz*(sign*t.court.uz)>.9999)
  }

  const toLocal=(wx,wz)=>{
    const dx=wx-t.court.cx,dz=wz-t.court.cz
    return [dx*t.court.ux+dz*t.court.uz,dx*t.court.vx+dz*t.court.vz]
  }

  const steps=Math.round(seconds/dt)
  for(let f=0;f<steps;f++){
    t.update(focus,dt,true,sounds)
    assert.equal(t.rows[0].pose,pose0Ref)
    assert.equal(t.rows[1].pose,pose1Ref)
    assert.equal(t.ball,ballRef)
    assert.equal(t.rows[0].active,true)
    assert.equal(t.rows[1].active,true)

    for(let i=0;i<2;i++){
      const p=t.rows[i].pose
      assert.equal(p.y,t.court.surfaceY)
      const [pu,pv]=toLocal(p.x,p.z)
      assert.ok(Math.abs(pu)<=t.court.fenceU+.05,`${courtId} player ${i} u=${pu} outside fence/bench`)
      assert.ok(Math.abs(pv)<=t.court.fenceV+.05,`${courtId} player ${i} v=${pv} outside back fence`)
      assert.ok(p.swing>=0&&p.swing<=1)
    }

    if(t.ball.visible){
      const bh=t.ball.y-t.court.surfaceY
      assert.ok(bh>=RIG_PARAMS.ballRadius-1e-4,`${courtId} ball below surface: h=${bh}`)
      const [bu,bv]=toLocal(t.ball.x,t.ball.z)
      if(prevVisible){
        const stepJump=Math.hypot(t.ball.x-prevBX,t.ball.y-prevBY,t.ball.z-prevBZ)
        if(stepJump>maxBallJump)maxBallJump=stepJump
        if(prevV!==null&&prevV*bv<=0&&prevV!==bv){
          const frac=Math.abs(prevV)/(Math.abs(prevV)+Math.abs(bv))
          const hCross=(prevBY-t.court.surfaceY)+(bh-(prevBY-t.court.surfaceY))*frac
          const [prevU]=toLocal(prevBX,prevBZ)
          const uCross=prevU+(bu-prevU)*frac
          const margin=hCross-netHeightAt(uCross,t.court.netHalf,t.court.netExp)
          if(margin<minNetMargin)minNetMargin=margin
          assert.ok(margin>=.14,`${courtId} ball too close to net: margin=${margin.toFixed(3)} m`)
          if(bv>prevV)crossPos++;else crossNeg++
        }
      }
      prevV=bv;prevBX=t.ball.x;prevBY=t.ball.y;prevBZ=t.ball.z;prevVisible=true
    }else{
      prevVisible=false;prevV=null
    }

    if(sounds.serial!==lastSerial){
      assert.equal(sounds.serial,lastSerial+1)
      lastSerial=sounds.serial
      const [su,sv]=toLocal(sounds.x,sounds.z)
      const sh=sounds.y-t.court.surfaceY
      if(sounds.kind==='racket'){
        rackets++
        const hp=t.rows[t.hitter].pose
        if(hp.serve>0)serves++
        const rkErr=Math.hypot(hp.racketX-t.ball.x,hp.racketY-t.ball.y,hp.racketZ-t.ball.z)
        if(rkErr>maxRacketBallErr)maxRacketBallErr=rkErr
        assert.ok(rkErr<.05,`${courtId} racket-ball err=${rkErr.toFixed(4)} m`)
        assert.ok(Math.abs(hp.swing-RIG_PARAMS.contactSwing)<.02)
        const dF=Math.hypot(hp.contactX-hp.x,hp.contactZ-hp.z)
        const lat=hp.serve>0?RIG_PARAMS.serveLateral:(hp.side>0?RIG_PARAMS.forehandLateral:RIG_PARAMS.backhandLateral)
        const fwd=hp.serve>0?RIG_PARAMS.serveForward:RIG_PARAMS.groundstrokeForward
        const footErr=Math.abs(dF-Math.hypot(lat,fwd))
        if(footErr>maxFootErrAtHit)maxFootErrAtHit=footErr
        assert.ok(footErr<.35,`${courtId} foot err=${footErr.toFixed(3)} m`)
      }else if(sounds.kind==='bounce'){
        bounces++
        assert.ok(Math.abs(sh-RIG_PARAMS.ballRadius)<.01)
        if(t.phase==='rise'){
          assert.ok(Math.abs(su)<=4.115+1e-3,`${courtId} bounce u=${su} outside singles`)
          assert.ok(Math.abs(sv)<=11.885+1e-3,`${courtId} bounce v=${sv} outside baseline`)
          if(t.shot.serve)assert.ok(Math.abs(sv)<=6.40+1e-3,`${courtId} serve v=${sv} past service line`)
        }
      }else{
        assert.fail(`unexpected sound kind: ${sounds.kind}`)
      }
    }
  }

  assert.ok(serves>=4&&rackets>=35&&bounces>=35,`${courtId} rallies too sparse: srv=${serves} rk=${rackets} bnc=${bounces}`)
  assert.ok(crossPos>=15&&crossNeg>=15,`${courtId} expected crossings both ways (+${crossPos}/-${crossNeg})`)
  assert.ok(maxBallJump<.95)
  assert.ok(minNetMargin>=.14)
  assert.ok(maxRacketBallErr<.05)
  assert.ok(maxFootErrAtHit<.35)
  return {serves,rackets,bounces,crossPos,crossNeg,minNetMargin,maxRacketBallErr,maxFootErrAtHit}
}

test('Tennis prioritises Tennis du lac (parc_lac) foremost, discovers both locations, and is inert when absent',()=>{
  const inert=new Tennis({map:{quarters:[],grounds:{solids:[],floors:[]}}})
  assert.equal(inert.ready,false)
  assert.equal(inert.rows.length,0)
  assert.equal(inert.ball.visible,false)
  const silent={serial:0,kind:'',x:0,y:0,z:0,power:1}
  inert.update({x:998,y:41,z:-575},1/60,true,silent)
  assert.equal(silent.serial,0)

  const net=getNet()
  const t=new Tennis(net)
  assert.equal(t.ready,true)
  assert.equal(t.rows.length,2)
  assert.equal(t.courts.length,2)
  assert.equal(t.court.id,'lac')
  assert.ok(Math.abs(t.court.cx-998.302)<.2)
  assert.ok(Math.abs(t.court.cz-(-574.603))<.2)
  assert.ok(Math.abs(t.court.surfaceY-40.214)<.05)

  for(const row of t.rows){
    assert.equal(row.visit,'tennis')
    assert.equal(row.delay,0)
    assert.equal(typeof row.speed,'number')
    assert.equal(typeof row.active,'boolean')
    assert.ok(row.path&&row.path.length>5)
    assert.ok(row.mid&&Number.isFinite(row.mid.x)&&Number.isFinite(row.mid.z))
    for(const key of ['x','y','z','yaw','speed','look','swing','side','serve','contactX','contactY','contactZ','racketX','racketY','racketZ']){
      assert.equal(typeof row.pose[key],'number')
      assert.ok(Number.isFinite(row.pose[key]))
    }
  }
})

test('Tennis plays full physical rallies at Tennis du lac and switches seamlessly to Clos Christophe with same 2 rows',()=>{
  const net=getNet()
  const t=new Tennis(net,44091)
  const lacStats=verifyRallyOnCourt(t,'lac',998.302,-574.603,40.214,90)

  // Verify moving out of range deactivates cleanly between locations.
  const mid={x:550,y:60,z:-800}
  const sounds={serial:0,kind:'',x:0,y:0,z:0,power:1}
  t.update(mid,1/60,true,sounds)
  assert.equal(t.rows[0].active,false)
  assert.equal(t.rows[1].active,false)
  assert.equal(t.ball.visible,false)
  assert.equal(sounds.serial,0)

  // Seamless switch to Clos Christophe reusing exact same 2 rows & poses!
  const closStats=verifyRallyOnCourt(t,'clos',153.691,-1010.485,89.185,90)

  // Switch back to Tennis du lac seamlessly.
  t.update({x:998.3,y:41.5,z:-574.6},1/60,true,sounds)
  assert.equal(t.court.id,'lac')
  assert.equal(t.rows[0].active,true)
  assert.equal(t.rows[1].active,true)
})

test('Tennis suspends out of range, in rain and at night without replaying old impacts',()=>{
  const net=getNet()
  const t=new Tennis(net,44091)
  const nearLac={x:998.3,y:41.5,z:-574.6}
  const far={x:0,y:42,z:0}
  const sounds={serial:0,kind:'',x:0,y:0,z:0,power:1}

  for(let i=0;i<600;i++)t.update(nearLac,1/60,false,sounds)
  assert.equal(t.rows[0].active,false)
  assert.equal(t.rows[1].active,false)
  assert.equal(t.ball.visible,false)
  assert.equal(sounds.serial,0)

  for(let i=0;i<600;i++)t.update(far,1/60,true,sounds)
  assert.equal(t.rows[0].active,false)
  assert.equal(t.rows[1].active,false)
  assert.equal(t.ball.visible,false)
  assert.equal(sounds.serial,0)

  for(let i=0;i<3600;i++)t.update(nearLac,1/60,true,sounds)
  assert.ok(sounds.serial>20)
  const {serial}=sounds
  for(let i=0;i<3600;i++)t.update(far,1/60,true,sounds)
  assert.equal(sounds.serial,serial)
  assert.ok(t.rows.every(r=>!r.active))
  assert.equal(t.ball.visible,false)
})

test('Holding a frame freezes both tennis poses, the ball and contact sound',()=>{
  const game=new Tennis(getNet())
  const {cx:x,cz:z}=game.court, sounds={serial:0}
  const frame=()=>[...game.rows.map(row=>row.pose),game.ball,sounds]
  for(let i=0;i<720;i++){
    game.update({x,z},1/60,true,sounds)
    if(!game.ball.visible||!game.rows.some(r=>r.pose.swing>.12))continue
    const frozen=structuredClone(frame())
    for(let k=0;k<40;k++)game.update({x,z},0,true,sounds)
    assert.deepEqual(frame(),frozen)
    return
  }
  assert.fail('Expected a visible stroke')
})
