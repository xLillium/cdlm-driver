import {clamp,damp,mix,smooth} from './math.js'

const views=new WeakMap()
// The car as it looks between its last two steps, for the model and camera.
// Anything not set here reads through to the car itself, which is returned
// whole at a full step or when it did not take the latest one.
export function drawnChassis(d,f){
  const p=d.prev
  if(!(f<1)||!p.live)return d
  let v=views.get(d)
  if(!v){v=Object.create(d);v.hub=[0,0,0,0];views.set(d,v)}
  v.roadPitch=mix(p.roadPitch,d.roadPitch,f);v.roadRoll=mix(p.roadRoll,d.roadRoll,f)
  v.steer=mix(p.steer,d.steer,f);v.rimKick=mix(p.rimKick,d.rimKick,f)
  v.heave=mix(p.heave,d.heave,f);v.sway=mix(p.sway,d.sway,f);v.odometer=mix(p.odometer,d.odometer,f)
  v.pitch=mix(p.pitch,d.pitch||0,f);v.roll=mix(p.roll,d.roll||0,f)
  for(let i=0;i<4;i++)v.hub[i]=mix(p.hub[i],d.hub[i],f)
  return v
}

// FL, FR, RL, RR. Positive deflection is body down, positive hub travel
// is wheel up. Only their sum compresses a spring. All lengths are metres.
export function resetChassis(d){
  d.deflection=[0,0,0,0];d.vel=[0,0,0,0]
  d.compression=[0,0,0,0];d.hub=[0,0,0,0];d.hubVel=[0,0,0,0]
  d.roadInput=[0,0,0,0];d.bay=[NaN,NaN,NaN,NaN]
  d.wheelSpeeds=[0,0,0,0];d.spin=[0,0,0,0]
  d.wheelspin=d.absPulse=d.shiftImpulse=d.jointImpulse=d.curbImpulse=d.curbSide=0
  d.heave=d.sway=d.grit=d.stone=d.rimKick=d.rimVel=d.torqueRoll=0
}

// The same contact patch always samples the same stone, even after a
// teleport or a change of speed. Oblique rows break up left/right coherence.
function setts(x,z){
  return .008*Math.sin(16*x+6*z)+.005*Math.sin(9*x-21*z)+.003*Math.sin(26*x-15*z)
}
function washboard(x,z){
  return .011*Math.sin(4*x-5*z)+.006*Math.sin(8*x+7*z)+.003*Math.sin(17*x-11*z)
}

export function tyreInput(d,i,w,x,z,gate,speed){
  let height=0
  if(w.bridge){
    // Project the wheel, not the car centre. Use the same abutment and
    // 24 m bays as the road audio. A swept crossing cannot skip a seam.
    const b=d.map.deck
    const s=b?((x-b.x)*b.dx+(z-b.z)*b.dz)/b.len:NaN
    const onDeck=s>=0&&s<=b.len&&Math.abs((z-b.z)*b.dx-(x-b.x)*b.dz)<4.4*b.len
    const station=onDeck?s:!b?w.road?.s:null
    const bay=station==null?NaN:Math.floor(station/24)
    if(gate&&Number.isFinite(d.bay[i])&&Number.isFinite(bay)&&bay!==d.bay[i]){
      const kick=gate*(.38+.62*smooth(1,23,speed))
      d.hubVel[i]+=2.65*kick
      d.vel[i]-=.23*kick
      d.rimVel+=(i<2?.92:-.32)*kick
      d.jointImpulse=Math.max(d.jointImpulse,kick)
    }
    d.bay[i]=bay
  }else{
    d.bay[i]=NaN
    if(gate&&w.cobbles){
      height=setts(x,z)*gate
      d.stone+=gate*.25
    }else if(gate&&!w.curb&&(w.gravel||!w.asphalt)){
      height=washboard(x,z)*gate*(w.gravel?1:1.28)
      d.grit+=gate*.25
    }
  }
  d.roadInput[i]=height
  if(d.lastCurb[i]===w.curb||speed<=1.1)return 0
  const power=clamp(speed*.034,.14,.95),strike=w.curb?power:-power*.53
  d.hubVel[i]+=3.8*strike
  d.vel[i]-=.73*strike
  d.rimVel+=(i%2?-1:1)*(i<2?8.2:1.9)*strike
  d.curbImpulse=Math.max(d.curbImpulse,Math.abs(strike))
  d.curbSide=i%2?1:-1
  return power
}

// Tyre slip is a readout of the existing friction budget. Feed no extra
// drive or brake force into the integrator. Spin is excess tread speed (m/s).
export function tyreSlip(d,i,request,capacity,along,lock,dt){
  const speed=Math.abs(along),ratio=Math.abs(request)/Math.max(.05,capacity)
  let slip=0
  if(lock>.02||d.brake>.01&&request*along<0){
    // Pressure release at incipient lock. Stagger the four ABS channels.
    const pulse=smooth(.82,1.08,ratio)*smooth(1,4,speed)*(.5+.5*Math.sin(d.elapsed*84+i*1.7))
    d.absPulse=Math.max(d.absPulse,pulse*(1-lock))
    slip=-along*(.105*Math.min(1,ratio)-.052*pulse)
  }else if(request&&d.throttle>.01){
    const surplus=Math.max(0,ratio-1)
    const flare=surplus/(.54+surplus)*(6.1+speed*.16)*(1-smooth(5,19,speed))
    slip=Math.sign(request)*(.036*Math.min(speed,18)*Math.min(1,ratio)+flare)
    d.wheelspin=Math.max(d.wheelspin,flare*.16)
  }
  d.spin[i]=damp(d.spin[i],slip,lock>.02?48:32,dt)
}

// Use the measured GLB rolling radii and half tracks, independently of
// the effective rolling radius used to calibrate the gearbox.
export function wheelMotion(d){
  const c=d.car,rive=d.id==='rive',s=Math.sin(d.steer),co=Math.cos(d.steer)
  for(let i=0;i<4;i++){
    const front=i<2,half=rive?(front?.797:.82):(front?c.track:(c.rearTrack??c.track))*.5
    const radius=rive?(front?.345:.361):c.radius
    const u=d.speed+d.omega*(i%2?half:-half)
    const along=front?u*co+(d.v+d.omega*c.base*.5)*s:u
    const free=front?1:1-smooth(.02,.91,d.hand)
    if(!d.speed)d.spin[i]=0
    d.wheelSpeeds[i]=d.speed?(along+d.spin[i])*free/radius:0
  }
}

export function suspension(d,dt){
  const c=d.car,clio=d.id==='clio',k=clio?136:d.id==='hatch'?158:211
  const rearTrack=c.rearTrack??c.track
  const slope=c.base*.5*Math.tan(d.roadPitch),crossfall=.5*Math.tan(d.roadRoll)
  const {hub,hubVel,deflection,compression,vel}=d
  if(!d.speed&&!d.ax&&!d.ay){
    for(let i=0;i<4;i++)compression[i]=deflection[i]=vel[i]=hub[i]=hubVel[i]=0
    d.pitch=d.roll=d.heave=d.sway=d.rimKick=d.rimVel=d.torqueRoll=0
    d.shiftImpulse=d.jointImpulse=d.curbImpulse=d.wheelspin=d.absPulse=0
    return
  }
  // Fast tyre mode filters the contact footprint before the sprung mass
  // sees it. Keep the two axle pairs simultaneous for the anti-roll bars.
  for(let i=0;i<4;i++){
    const bank=(i<2?c.track:rearTrack)*crossfall
    const plane=d.y+(i<2?slope:-slope)+(i%2?bank:-bank)
    const contour=clamp(d.wheels[i].y-plane,-.095,.095)
    hubVel[i]+=(5700*(d.roadInput[i]-hub[i])-74*hubVel[i])*dt
    hub[i]=clamp(hub[i]+hubVel[i]*dt,-.032,.04)
    compression[i]=deflection[i]+hub[i]+contour
  }
  // Load release during the torque cut, followed by driveline take-up.
  const cut=d.shiftImpulse*(d.shift>.055?-.029:.032)
  // Front anti-dive geometry takes part of the braking load through the
  // links. Preserve acceleration squat and the driveline cut independently.
  const compliance=d.id==='rive'&&d.ax<0?.00655:.0081
  const longitudinal=clamp(d.ax*compliance+cut,-.103,.086)
  const lateral=.072*Math.tanh(d.ay*.174)+d.torqueRoll
  for(let i=0;i<4;i++){
    const load=(i<2?-longitudinal:longitudinal)+(i%2?lateral:-lateral)
    const x=compression[i],arb=i<2?51:38
    const bar=arb*(x-compression[i^1])
    // Rising-rate elastomer over the last 30 mm. A faster bump stroke
    // takes the edge off a kerb, rebound arrests the returning mass.
    const end=Math.max(0,Math.abs(x)-.078)
    const stop=Math.sign(x)*end*end*10900
    const damper=2*Math.sqrt(k)*(vel[i]>0?.46:.68)
    vel[i]+=(k*(load-x)-bar-stop-damper*vel[i])*dt
    deflection[i]=clamp(deflection[i]+vel[i]*dt,-.116,.122)
  }
  const fl=deflection[0],fr=deflection[1],rl=deflection[2],rr=deflection[3]
  d.pitch=clamp((rl+rr-fl-fr)*.5/c.base,-.078,.065)
  d.roll=clamp((fl+rl-fr-rr)/(c.track+rearTrack),-.073,.073)
  // As one end packs onto its stops, pitch about that axle. The lowest
  // trim on the RIVE sits 107 mm above the ground at rest.
  const pitch=Math.abs(d.pitch),roll=Math.abs(d.roll)
  // The Clio’s axle centre lies aft of the body centre. Select the lower
  // end of its envelope and retain the measured 120 mm floor clearance.
  const clearance=clio?(c.half+(d.pitch<0?c.offset:-c.offset))*pitch+c.width*.5*roll-.120:
    Math.max(2.22*pitch+.65*roll-(d.pitch<0?.108:.098),2.03*pitch+.85*roll-.108)
  const heave=-(fl+fr+rl+rr)*.25
  const blend=Math.max(0,.018-Math.abs(heave-clearance))
  d.heave=Math.max(clearance,heave)+blend*blend/.072
  d.sway=damp(d.sway,d.grit*(hub[0]+hub[2]-hub[1]-hub[3])*.34,18,dt)
  const rack=(hub[0]-hub[1])*1.9+(hub[0]+hub[1])*.38
  d.rimVel+=(1510*(rack-d.rimKick)-37*d.rimVel)*dt
  d.rimKick=clamp(d.rimKick+d.rimVel*dt,-.092,.092)
}
