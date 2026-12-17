import {angle,bearing,clamp,damp,random,track} from './math.js'

// Physical constants & ITF regulation court dimensions matching
// blender_src/parc_lac.py (Tennis du lac, Allée du Lac) and
// blender_src/landmarks_sports.py (Tennis · Clos Christophe).
const GRAVITY=9.81
const DRAG=.14           // horizontal air drag (s^-1) for a felt tennis ball
const BALL_RADIUS=.0335  // 6.7 cm ITF regulation ball
const RESTITUTION_V=.72  // court vertical bounce restitution
const RESTITUTION_H=.80  // court horizontal friction retention
const SINGLES_HALF=4.115 // 8.23 m singles court width
const BASELINE=11.885    // 23.77 m court length
const ACTIVE_RANGE=135   // active simulation radius around camera/focus (m)
const SPRINT_SPEED=5.6   // athletic court dash speed (m/s)
const JOG_SPEED=2.8      // recovery / between-points jog speed (m/s)

// Rig parameters calibrated to src/vehicle_walker.js (upper arm 0.30 m,
// forearm 0.262 m, scale 0.914..1.05, racquet sweet-spot ~0.48 m past grip):
//   - Player pose (x, y, z) is foot contact on court surface
//     (y = 40.214 m at Tennis du lac, 89.185 m at Clos Christophe).
//   - Player yaw follows -Z bearing: forward = (-sin(yaw), 0, -cos(yaw)),
//     right = (cos(yaw), 0, -sin(yaw)).
//   - Forehand (side = +1): lateral = +0.92 m, forward = 0.56 m, height ~0.68..1.36 m.
//   - Backhand (side = -1): lateral = -0.78 m, forward = 0.56 m, height ~0.68..1.36 m.
//   - Overhead serve (serve > 0): lateral = +0.26 m, forward = 0.34 m, height = 2.18 m
//     (comfortably reachable even at minimum 0.914 resident scale).
//   - pose.swing ramps 0 -> 1 over 0.84 s; swing === 0.5 is exact ball contact.
//   - pose.racketX/Y/Z is the continuous world-space racquet sweet-spot target
//     (equals contactX/Y/Z and ball.x/y/z at swing === 0.5).
export const RIG_PARAMS={
  ballRadius:BALL_RADIUS,
  forehandLateral:.92,
  backhandLateral:.78,
  groundstrokeForward:.56,
  serveLateral:.26,
  serveForward:.34,
  serveHeight:2.18,
  readyForward:.44,
  readyLateral:.08,
  readyHeight:.96,
  swingWindow:.42,
  contactSwing:.5
}

// Net cord sag profile: parc_lac.py:77 uses exponent 2.0 (posts at ±6.399 m),
// landmarks_sports.py:110 uses exponent 1.39 (posts at ±6.398 m).
export function netHeightAt(u,netHalf=6.399,netExp=2){
  const frac=Math.min(1,Math.abs(u)/netHalf)
  return .914+.156*(frac**netExp)
}

function dragSpan(t){
  return (1-Math.exp(-DRAG*t))/DRAG
}

function smoothstep(x){
  x=clamp(x,0,1)
  return x*x*(3-2*x)
}

function buildCourtFromNet(id,solid,floors,floorName,netHalf,netExp,fenceU,fenceV,net){
  const ring=solid.ring
  let cx=0,cz=0
  for(const p of ring){cx+=p[0];cz+=p[1]}
  cx/=ring.length;cz/=ring.length
  let maxLen=0,ux=1,uz=0
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    const len=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(len>maxLen){maxLen=len;ux=(b[0]-a[0])/len;uz=(b[1]-a[1])/len}
  }
  // Perpendicular court play axis V (baseline to baseline).
  const vx=-uz,vz=ux
  // Match the floor whose center is closest to this net solid.
  let surfaceY=solid.base
  if(floors?.length){
    let bestD=Infinity,bestFloor=null
    for(const f of floors){
      if(f.name!==floorName||!f.plane||!f.ring?.length)continue
      let fx=0,fz=0
      for(const p of f.ring){fx+=p[0];fz+=p[1]}
      fx/=f.ring.length;fz/=f.ring.length
      const d=(fx-cx)**2+(fz-cz)**2
      if(d<bestD){bestD=d;bestFloor=f}
    }
    if(bestFloor)surfaceY=bestFloor.plane[0]*cx+bestFloor.plane[1]*cz+bestFloor.plane[2]
  }
  if(!Number.isFinite(surfaceY)){
    surfaceY=net.floorAt?.(cx,cz,0)||net.groundAt?.(cx,cz)||40.214
  }
  return {id,cx,cz,surfaceY,ux,uz,vx,vz,netHalf,netExp,fenceU,fenceV}
}

// Discover all playable tennis courts, prioritising Tennis du lac (parc_lac)
// foremost and also supporting Clos Christophe when the player visits it.
// Only one court is ever simulated at a time (they are ~950 m apart).
function findCourts(net){
  const courts=[]
  const lac=net?.map?.quarters?.find(q=>q.asset==='parc_lac')
  if(lac?.solids?.length){
    const lacNets=lac.solids.filter(s=>s.name==='Filet'&&s.ring?.length>=4)
    if(lacNets.length){
      // Pick Court 1 (closest to public gate 'Seuil des tennis' / smallest cx ~998.3).
      let chosen=null,bestX=Infinity
      for(const s of lacNets){
        let cx=0
        for(const p of s.ring)cx+=p[0]
        cx/=s.ring.length
        if(cx<bestX){bestX=cx;chosen=s}
      }
      // parc_lac.py:42-88: gate fence at -9.24 m, bench inner face at +8.43 m, back fences ±19.19 m.
      courts.push(buildCourtFromNet('lac',chosen,lac.floors,'Court de tennis',6.399,2,7.8,16.8,net))
    }
  }
  const solids=net?.map?.grounds?.solids
  if(solids?.length){
    const closNets=solids.filter(s=>s.name==='Tennis · filet'&&s.ring?.length>=4)
    if(closNets.length){
      // Pick eastern court (closest to Allée du Clos Christophe / largest cx ~153.7).
      let chosen=null,bestX=-Infinity
      for(const s of closNets){
        let cx=0
        for(const p of s.ring)cx+=p[0]
        cx/=s.ring.length
        if(cx>bestX){bestX=cx;chosen=s}
      }
      // landmarks_sports.py: side fences ±8.73 m (bench +8.30 m), back fences ±18.0 m.
      courts.push(buildCourtFromNet('clos',chosen,net?.map?.grounds?.floors,'Tennis · courts',6.398,1.39,7.8,16.8,net))
    }
  }
  return courts
}

function makeBaselinePath(court,sign){
  const v0=sign*(BASELINE+.35)
  const samples=[]
  for(let k=-4;k<=4;k++){
    const u=k*1.15
    samples.push({x:court.cx+court.ux*u+court.vx*v0,y:court.surfaceY,z:court.cz+court.uz*u+court.vz*v0})
  }
  return track(samples,true)
}

function makePose(x,y,z,yaw){
  return {
    x,y,z,yaw,speed:0,look:0,swing:0,side:1,serve:0,
    contactX:x,contactY:y+RIG_PARAMS.readyHeight,contactZ:z,
    racketX:x,racketY:y+RIG_PARAMS.readyHeight,racketZ:z
  }
}

export class Tennis {
  constructor(net,seed=44091){
    this.net=net
    this.rng=random(seed)
    this.ready=false
    this.ball={x:0,y:0,z:0,visible:false}
    this.rows=[]
    this.courts=findCourts(net)
    if(!this.courts.length)return

    // Precompute Residents-compatible baseline tracks once per court (zero per-frame allocs).
    for(const c of this.courts){
      c.yaws=[bearing(c.vx,c.vz),bearing(-c.vx,-c.vz)]
      c.paths=[makeBaselinePath(c,-1),makeBaselinePath(c,1)]
      c.mids=[c.paths[0].at(c.paths[0].length/2),c.paths[1].at(c.paths[1].length/2)]
    }

    this.court=this.courts[0] // Tennis du lac foremost when present
    this.ready=true
    this.yaw=this.court.yaws

    this.players=[0,1].map(i=>{
      const sign=i===0?-1:1
      const v0=sign*(BASELINE+.35)
      const x=this.court.cx+this.court.vx*v0,z=this.court.cz+this.court.vz*v0
      const pose=makePose(x,this.court.surfaceY,z,this.yaw[i])
      const row={visit:'tennis',path:this.court.paths[i],mid:this.court.mids[i],speed:SPRINT_SPEED,delay:0,active:false,pose}
      this.rows.push(row)
      return {
        row,sign,
        u:0,v:v0,tu:0,tv:v0,
        velU:0,velV:0,
        yaw:this.yaw[i],
        swingTimer:-1,side:1,serveSwing:false,
        contactU:0,contactV:v0,contactH:RIG_PARAMS.readyHeight
      }
    })

    // Rally & shot state (zero allocations during update).
    this.phase='pause' // 'pause' | 'toss' | 'fly' | 'rise' | 'finish'
    this.phaseTime=0
    this.pauseDur=.8
    this.tossDur=.82
    this.server=0
    this.hitter=0
    this.receiver=1
    this.shotsLeft=0
    this.shot={
      u0:0,v0:0,h0:1,
      ub:0,vb:0,
      u1:0,v1:0,h1:1,
      vu0:0,vv0:0,vh0:0,gEff:GRAVITY,
      vuOut:0,vvOut:0,vhOut:0,
      tFly:1,tRise:.45,tFinish:.8,
      serve:false,winner:false,power:.85
    }
    this._feetU=0
    this._feetV=0
    this.bindCourt(this.court)
  }

  bindCourt(court){
    this.court=court
    this.yaw=court.yaws
    for(let i=0;i<2;i++){
      const p=this.players[i]
      p.row.path=court.paths[i]
      p.row.mid=court.mids[i]
      p.velU=0;p.velV=0;p.swingTimer=-1;p.serveSwing=false
      p.yaw=this.yaw[i]
    }
    this.initRally()
    // Snap players to initial serve/return marks on this court.
    for(let i=0;i<2;i++){
      const p=this.players[i]
      p.u=p.tu;p.v=p.tv
      const px=this.toWorldX(p.u,p.v),pz=this.toWorldZ(p.u,p.v),py=court.surfaceY
      const pose=p.row.pose
      pose.x=px;pose.y=py;pose.z=pz;pose.yaw=p.yaw;pose.speed=0;pose.look=0;pose.swing=0;pose.serve=0
      pose.contactX=px;pose.contactY=py+RIG_PARAMS.readyHeight;pose.contactZ=pz
      pose.racketX=px;pose.racketY=py+RIG_PARAMS.readyHeight;pose.racketZ=pz
      this.updatePlayer(i,1/60,Infinity,false)
    }
  }

  toWorldX(u,v){return this.court.cx+this.court.ux*u+this.court.vx*v}
  toWorldZ(u,v){return this.court.cz+this.court.uz*u+this.court.vz*v}

  // Compute exact foot position (stored in _feetU/_feetV, zero allocations)
  // so outstretched racquet sweet-spot meets (cu, cv).
  computeFeet(playerIndex,cu,cv,side,serve){
    const sign=playerIndex===0?-1:1
    // Forward is -sign * V; Three.js right = (-fz, fx) = sign * U.
    const rSign=sign
    const lat=serve?RIG_PARAMS.serveLateral:(side>0?RIG_PARAMS.forehandLateral:RIG_PARAMS.backhandLateral)
    const fwd=serve?RIG_PARAMS.serveForward:RIG_PARAMS.groundstrokeForward
    this._feetU=clamp(cu-rSign*side*lat,-this.court.fenceU,this.court.fenceU)
    this._feetV=clamp(cv-(-sign)*fwd,-this.court.fenceV,this.court.fenceV)
  }

  // Solve a physically grounded parabolic+drag shot from (u0,v0,h0) bouncing at (ub,vb)
  // that clears the real net cord sag curve and lands at a reachable receiver contact.
  planShot(hitter,u0,v0,h0,isServe,isWinner=false){
    const receiver=1-hitter
    const rec=this.players[receiver]
    const rSign=receiver===0?-1:1
    const s=this.shot
    const c=this.court
    const spinG=isServe?1.4:1.8+this.rng()*1.4
    const gEff=GRAVITY+spinG

    let ub,vb,tFly
    if(isServe){
      // Serve into diagonal service box (opposite lateral half, 4.35..5.90 m past net).
      const boxSign=u0>=0?-1:1
      ub=boxSign*(.85+this.rng()*2.35)
      vb=rSign*(4.35+this.rng()*1.50)
      tFly=.54+this.rng()*.08
    }else if(isWinner){
      // Clean rally-ending placement into open corner inside singles lines.
      const openSign=rec.u>=0?-1:1
      ub=openSign*(2.4+this.rng()*1.35)
      vb=rSign*(8.2+this.rng()*2.6)
      tFly=.72+this.rng()*.18
    }else{
      // Rally groundstroke: alternate crosscourt & down-the-line inside singles lines.
      const cross=this.rng()<.65
      const sideSign=cross?(u0>=0?-1:1):(this.rng()<.5?-1:1)
      ub=sideSign*(.55+this.rng()*(SINGLES_HALF-1.05))
      vb=rSign*(6.2+this.rng()*4.1) // 6.2..10.3 m deep inside 11.885 m baseline
      tFly=.78+this.rng()*.24
    }

    // Solve pre-bounce trajectory and ensure receiver can physically reach the stroke.
    const minClear=isServe?.22:.36+this.rng()*.34
    let vu0=0,vv0=0,vh0=0,vuOut=0,vvOut=0,vhOut=0
    let tRise=.42,u1=0,v1=0,h1=1,side=1

    for(let attempt=0;attempt<10;attempt++){
      // Ensure net clearance above actual surveyed net sag profile.
      for(let nTry=0;nTry<8;nTry++){
        const dTot=dragSpan(tFly)
        const fNet=-v0/(vb-v0)
        const dNet=fNet*dTot
        const tNet=-Math.log(Math.max(1e-4,1-DRAG*dNet))/DRAG
        const uNet=u0+(ub-u0)*fNet
        const needH=netHeightAt(uNet,c.netHalf,c.netExp)+minClear
        vh0=(BALL_RADIUS-h0+.5*gEff*tFly*tFly)/tFly
        const hNet=h0+vh0*tNet-.5*gEff*tNet*tNet
        if(hNet>=needH)break
        tFly+=.08
      }

      const dTot=dragSpan(tFly)
      vu0=(ub-u0)/dTot
      vv0=(vb-v0)/dTot
      vh0=(BALL_RADIUS-h0+.5*gEff*tFly*tFly)/tFly

      const expFly=Math.exp(-DRAG*tFly)
      const vuIn=vu0*expFly
      const vvIn=vv0*expFly
      const vhIn=vh0-gEff*tFly
      vuOut=vuIn*RESTITUTION_H
      vvOut=vvIn*RESTITUTION_H
      vhOut=Math.max(3.8,-vhIn*RESTITUTION_V)

      // Choose realistic post-bounce strike instant along the exact post-bounce parabola.
      const tApex=vhOut/GRAVITY
      tRise=clamp(tApex*(.82+this.rng()*.32),.30,.56)
      u1=ub+vuOut*dragSpan(tRise)
      v1=vb+vvOut*dragSpan(tRise)
      h1=BALL_RADIUS+vhOut*tRise-.5*GRAVITY*tRise*tRise
      while(tRise>.22&&(Math.abs(u1)>5.6||Math.abs(v1)>14.6||h1>1.36)){
        tRise-=.03
        u1=ub+vuOut*dragSpan(tRise)
        v1=vb+vvOut*dragSpan(tRise)
        h1=BALL_RADIUS+vhOut*tRise-.5*GRAVITY*tRise*tRise
      }

      const deltaU=(u1-rec.u)*rec.sign
      side=deltaU>=-.25?1:-1
      this.computeFeet(receiver,u1,v1,side,false)
      if(isWinner)break

      // Verify receiver can sprint cleanly to (_feetU, _feetV) before contact.
      const runDist=Math.hypot(this._feetU-rec.u,this._feetV-rec.v)
      const availTime=Math.max(.2,tFly+tRise-.20)
      if(runDist<=SPRINT_SPEED*.86*availTime&&h1>=.62)break

      // Give wider angles slightly more arc/flight time and moderate extreme width.
      tFly+=.10
      if(!isServe)ub=ub*.82+rec.u*.18
    }

    // Time until natural second bounce for rally-ending winners.
    const tFinish=Math.min(1.15,(2*vhOut)/GRAVITY)

    s.u0=u0;s.v0=v0;s.h0=h0
    s.ub=ub;s.vb=vb
    s.u1=u1;s.v1=v1;s.h1=h1
    s.vu0=vu0;s.vv0=vv0;s.vh0=vh0;s.gEff=gEff
    s.vuOut=vuOut;s.vvOut=vvOut;s.vhOut=vhOut
    s.tFly=tFly;s.tRise=tRise;s.tFinish=tFinish
    s.serve=isServe;s.winner=isWinner
    s.power=isServe?.95:clamp(.62+.32*(Math.hypot(vu0,vv0)/24),.55,.95)

    // Assign receiver footwork target (on a winner, jog partway toward ball without swinging).
    rec.side=side
    rec.contactU=u1;rec.contactV=v1;rec.contactH=h1
    rec.serveSwing=false
    if(isWinner){
      rec.tu=clamp(rec.u+(this._feetU-rec.u)*.45,-c.fenceU,c.fenceU)
      rec.tv=clamp(rec.v+(this._feetV-rec.v)*.35,-c.fenceV,c.fenceV)
    }else{
      rec.tu=this._feetU
      rec.tv=this._feetV
    }

    // Hitter recovers smoothly toward center baseline after stroke.
    const hit=this.players[hitter]
    hit.tu=clamp(hit.u*.25,-1.1,1.1)
    hit.tv=hit.sign*(BASELINE+.35)
  }

  initRally(){
    this.phase='pause'
    this.phaseTime=0
    this.pauseDur=1.35+this.rng()*.75
    this.hitter=this.server
    this.receiver=1-this.server
    this.shotsLeft=5+Math.floor(this.rng()*5) // 5..9 strokes per rally

    // Position server near center hash (deuce/ad alternation) and returner opposite.
    const srv=this.players[this.server]
    const rec=this.players[this.receiver]
    const deuce=this.rng()<.5?1:-1
    const serveU=srv.sign*deuce*(.85+this.rng()*.65)
    srv.tu=serveU
    srv.tv=srv.sign*(BASELINE+.22)
    srv.side=1
    rec.tu=-serveU*.85
    rec.tv=rec.sign*(BASELINE+.65)
    rec.side=1
    this.ball.visible=false
  }

  emitSound(sounds,kind,u,v,h,power){
    if(!sounds)return
    sounds.kind=kind
    sounds.x=this.toWorldX(u,v)
    sounds.y=this.court.surfaceY+h
    sounds.z=this.toWorldZ(u,v)
    sounds.power=power
    sounds.serial=(sounds.serial|0)+1
  }

  updatePlayer(i,dt,timeToContact,isIncomingReceiver){
    const p=this.players[i],c=this.court
    const du=p.tu-p.u,dv=p.tv-p.v
    const distToTarget=Math.hypot(du,dv)
    const maxSpd=isIncomingReceiver?SPRINT_SPEED:JOG_SPEED
    const desiredSpd=distToTarget>.025?Math.min(maxSpd,distToTarget*6.2):0
    const ux=distToTarget>1e-5?du/distToTarget:0
    const uz=distToTarget>1e-5?dv/distToTarget:0
    const rate=desiredSpd>Math.hypot(p.velU,p.velV)?16:12
    p.velU=damp(p.velU,ux*desiredSpd,rate,dt)
    p.velV=damp(p.velV,uz*desiredSpd,rate,dt)
    p.u=clamp(p.u+p.velU*dt,-c.fenceU,c.fenceU)
    p.v=clamp(p.v+p.velV*dt,-c.fenceV,c.fenceV)
    const spd=Math.hypot(p.velU,p.velV)

    // Trigger swing preparation RIG_PARAMS.swingWindow (0.42 s) before contact.
    const W=RIG_PARAMS.swingWindow
    if(isIncomingReceiver&&timeToContact<=W&&timeToContact>=0){
      p.swingTimer=W-timeToContact // reaches W (swing=0.5) at exact contact
    }else if(p.swingTimer>=0){
      p.swingTimer+=dt
      if(p.swingTimer>=2*W){p.swingTimer=-1;p.serveSwing=false}
    }

    const swing=p.swingTimer>=0?clamp(p.swingTimer/(2*W),0,1):0
    const servePhase=p.serveSwing?swing:0
    const baseYaw=this.yaw[i]
    const swingTurn=swing>0?Math.sin(swing*Math.PI)*p.side*.26:0
    const targetYaw=baseYaw+swingTurn
    p.yaw+=angle(targetYaw-p.yaw)*(1-Math.exp(-10*dt))

    const px=this.toWorldX(p.u,p.v),pz=this.toWorldZ(p.u,p.v),py=c.surfaceY
    let look=0
    if(this.ball.visible){
      const ballYaw=bearing(this.ball.x-px,this.ball.z-pz)
      look=clamp(angle(ballYaw-p.yaw),-.65,.65)
    }

    // Compute continuous world-space racquet sweet-spot target (racketX/Y/Z).
    const fx=-Math.sin(baseYaw),fz=-Math.cos(baseYaw)
    const rx=Math.cos(baseYaw),rz=-Math.sin(baseYaw)
    const readyX=px+fx*RIG_PARAMS.readyForward+rx*RIG_PARAMS.readyLateral
    const readyY=py+RIG_PARAMS.readyHeight
    const readyZ=pz+fz*RIG_PARAMS.readyForward+rz*RIG_PARAMS.readyLateral

    const cx=this.toWorldX(p.contactU,p.contactV)
    const cy=py+p.contactH
    const cz=this.toWorldZ(p.contactU,p.contactV)

    let rkX=readyX,rkY=readyY,rkZ=readyZ
    if(swing>0){
      if(p.serveSwing){
        if(swing<=.5){
          const f=smoothstep(swing*2)
          rkX=readyX+(cx-readyX)*f
          rkY=readyY+(cy-readyY)*f
          rkZ=readyZ+(cz-readyZ)*f
        }else{
          const f=smoothstep((swing-.5)*2)
          const endX=px+fx*.55-rx*.35,endY=py+1.02,endZ=pz+fz*.55-rz*.35
          rkX=cx+(endX-cx)*f
          rkY=cy+(endY-cy)*f
          rkZ=cz+(endZ-cz)*f
        }
      }else if(swing<=.5){
        const backLat=p.side>0?.96:-.82
        const backX=px+rx*backLat-fx*.28,backY=Math.max(py+.64,cy-.12),backZ=pz+rz*backLat-fz*.28
        if(swing<.22){
          const f=smoothstep(swing/.22)
          rkX=readyX+(backX-readyX)*f
          rkY=readyY+(backY-readyY)*f
          rkZ=readyZ+(backZ-readyZ)*f
        }else{
          const f=smoothstep((swing-.22)/.28)
          rkX=backX+(cx-backX)*f
          rkY=backY+(cy-backY)*f
          rkZ=backZ+(cz-backZ)*f
        }
      }else{
        const endX=px+fx*.52-rx*(p.side*.32),endY=py+1.46,endZ=pz+fz*.52-rz*(p.side*.32)
        if(swing<.78){
          const f=smoothstep((swing-.5)/.28)
          rkX=cx+(endX-cx)*f
          rkY=cy+(endY-cy)*f
          rkZ=cz+(endZ-cz)*f
        }else{
          const f=smoothstep((swing-.78)/.22)
          rkX=endX+(readyX-endX)*f
          rkY=endY+(readyY-endY)*f
          rkZ=endZ+(readyZ-endZ)*f
        }
      }
    }

    const pose=p.row.pose
    pose.x=px;pose.y=py;pose.z=pz
    pose.yaw=p.yaw
    pose.speed=spd<.06?0:spd
    pose.look=damp(pose.look,look,9,dt)
    pose.swing=swing
    pose.side=p.side
    pose.serve=servePhase
    pose.contactX=cx;pose.contactY=cy;pose.contactZ=cz
    pose.racketX=rkX;pose.racketY=rkY;pose.racketZ=rkZ
  }

  update(focus,dt,enabled=true,sounds=null,range=ACTIVE_RANGE){
    if(!this.ready)return
    let activeCourt=null
    if(enabled){
      if(!focus){
        activeCourt=this.court
      }else{
        const range2=range*range
        for(let i=0;i<this.courts.length;i++){
          const c=this.courts[i]
          const dx=focus.x-c.cx,dz=focus.z-c.cz
          if(dx*dx+dz*dz<range2){activeCourt=c;break}
        }
      }
    }
    if(!activeCourt){
      this.rows[0].active=false
      this.rows[1].active=false
      this.ball.visible=false
      return
    }
    if(activeCourt!==this.court)this.bindCourt(activeCourt)

    this.rows[0].active=true
    this.rows[1].active=true
    const step=clamp(dt||0,0,.05)
    // A held frame must preserve the exact reach, feet and ball contact.
    if(step<=0)return

    const s=this.shot,c=this.court
    let bu=0,bv=0,bh=0
    let receiverIdx=-1,timeToContact=Infinity

    if(this.phase==='pause'){
      this.phaseTime+=step
      this.ball.visible=false
      const srv=this.players[this.server]
      const rec=this.players[this.receiver]
      const settled=Math.hypot(srv.tu-srv.u,srv.tv-srv.v)<.16&&Math.hypot(rec.tu-rec.u,rec.tv-rec.v)<.25
      if((this.phaseTime>=this.pauseDur&&settled)||this.phaseTime>=this.pauseDur+2.4){
        srv.tu=srv.u;srv.tv=srv.v // plant feet for toss & serve
        const cu=srv.u+srv.sign*RIG_PARAMS.serveLateral
        const cv=srv.v+(-srv.sign)*RIG_PARAMS.serveForward
        srv.contactU=cu;srv.contactV=cv;srv.contactH=RIG_PARAMS.serveHeight
        srv.side=1;srv.serveSwing=true
        this.phase='toss'
        this.phaseTime=0
      }
    }else if(this.phase==='toss'){
      this.phaseTime+=step
      const srv=this.players[this.server]
      const cu=srv.contactU,cv=srv.contactV
      const rem=this.tossDur-this.phaseTime
      receiverIdx=this.server
      timeToContact=Math.max(0,rem)
      const T=this.tossDur,t=Math.min(this.phaseTime,T)
      const hStart=1.22,hEnd=RIG_PARAMS.serveHeight
      const v0=(hEnd-hStart+.5*GRAVITY*T*T)/T
      bu=cu;bv=cv;bh=hStart+v0*t-.5*GRAVITY*t*t
      this.ball.visible=true
      if(this.phaseTime>=this.tossDur){
        this.hitter=this.server
        this.receiver=1-this.server
        this.planShot(this.hitter,cu,cv,hEnd,true,false)
        this.emitSound(sounds,'racket',cu,cv,hEnd,s.power)
        this.phase='fly'
        this.phaseTime=0
        bu=s.u0;bv=s.v0;bh=s.h0
      }
    }else if(this.phase==='fly'){
      this.phaseTime+=step
      receiverIdx=s.winner?-1:this.receiver
      timeToContact=s.winner?Infinity:Math.max(0,(s.tFly-this.phaseTime)+s.tRise)
      const t=Math.min(this.phaseTime,s.tFly)
      const d=dragSpan(t)
      bu=s.u0+s.vu0*d
      bv=s.v0+s.vv0*d
      bh=Math.max(BALL_RADIUS,s.h0+s.vh0*t-.5*s.gEff*t*t)
      this.ball.visible=true
      if(this.phaseTime>=s.tFly){
        this.emitSound(sounds,'bounce',s.ub,s.vb,BALL_RADIUS,clamp(s.power*.82,.45,.88))
        this.phase=s.winner?'finish':'rise'
        this.phaseTime-=s.tFly
        const d2=dragSpan(Math.min(this.phaseTime,s.winner?s.tFinish:s.tRise))
        bu=s.ub+s.vuOut*d2
        bv=s.vb+s.vvOut*d2
        bh=Math.max(BALL_RADIUS,BALL_RADIUS+s.vhOut*this.phaseTime-.5*GRAVITY*this.phaseTime*this.phaseTime)
      }
    }else if(this.phase==='rise'){
      // Post-bounce flight up to receiver contact.
      this.phaseTime+=step
      receiverIdx=this.receiver
      timeToContact=Math.max(0,s.tRise-this.phaseTime)
      const t=Math.min(this.phaseTime,s.tRise)
      const d=dragSpan(t)
      bu=s.ub+s.vuOut*d
      bv=s.vb+s.vvOut*d
      bh=Math.max(BALL_RADIUS,BALL_RADIUS+s.vhOut*t-.5*GRAVITY*t*t)
      this.ball.visible=true
      if(this.phaseTime>=s.tRise){
        const nextHitter=this.receiver
        const uHit=s.u1,vHit=s.v1,hHit=s.h1
        const isWinner=--this.shotsLeft<=0
        this.hitter=nextHitter
        this.receiver=1-nextHitter
        this.planShot(this.hitter,uHit,vHit,hHit,false,isWinner)
        this.emitSound(sounds,'racket',uHit,vHit,hHit,s.power)
        this.phase='fly'
        this.phaseTime=0
        bu=s.u0;bv=s.v0;bh=s.h0
      }
    }else{
      // phase === 'finish': natural post-bounce arc to second bounce or back fence at rally end.
      this.phaseTime+=step
      const t=Math.min(this.phaseTime,s.tFinish)
      const d=dragSpan(t)
      bu=s.ub+s.vuOut*d
      bv=s.vb+s.vvOut*d
      bh=Math.max(BALL_RADIUS,BALL_RADIUS+s.vhOut*t-.5*GRAVITY*t*t)
      this.ball.visible=Math.abs(bu)<c.fenceU+.8&&Math.abs(bv)<c.fenceV+1.2
      if(this.phaseTime>=s.tFinish||!this.ball.visible){
        if(this.ball.visible){
          this.emitSound(sounds,'bounce',bu,bv,BALL_RADIUS,.42)
        }
        this.server=1-this.server
        this.initRally()
      }
    }

    if(this.ball.visible){
      this.ball.x=this.toWorldX(bu,bv)
      this.ball.y=c.surfaceY+bh
      this.ball.z=this.toWorldZ(bu,bv)
    }

    this.updatePlayer(0,step,receiverIdx===0?timeToContact:Infinity,receiverIdx===0)
    this.updatePlayer(1,step,receiverIdx===1?timeToContact:Infinity,receiverIdx===1)
  }
}
