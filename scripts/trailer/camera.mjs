// Executed inside the capture device. Coordinates are metres, local +Z forward.
// Rig keys [right,height,forward,aimX,aimY,aimZ,mm,rollDegrees,focusMetres].
// World and roadside rigs use XYZ and road-local metres respectively.
export async function capture({take:t,mode,samples}){
  const g=window.langeais,{stage,cam,model,car,weather,tour,rail,sound}=g
  const {camera,canvas,optics}=stage,{lens}=optics
  const clamp=x=>Math.max(0,Math.min(x,1)), ease=x=>x*x*(3-2*x)
  const mix=(a,b,u)=>a+(b-a)*u
  // Hermite interpolation in shot time. Specify intermediate rig keys as
  // [time, ...pose]. Clamp tangents at extrema to keep a crane above ground.
  const spline=(keys,t)=>{
    const j=Math.max(1,keys.findIndex(row=>row[0]>=t))
    const a=keys[j-1],b=keys[j],l=keys[j-2]||a,r=keys[j+1]||b
    const h=b[0]-a[0],u=clamp((t-a[0])/h)
    return a.slice(1).map((v,i)=>{
      i++
      const d=b[i]-v
      function slope(p,q){
        const m=(q[i]-p[i])*h/(q[0]-p[0])
        return d*m<=0?0:Math.sign(m)*Math.min(Math.abs(m),Math.abs(d)*2.1)
      }
      const lead=l!==a&&(v-l[i])*d<=0?0:slope(l,b)
      const exit=r!==b&&(r[i]-b[i])*d<=0?0:slope(a,r)
      return v+ease(u)*d+u*(1-u)*((1-u)*lead-u*exit)
    })
  }
  const ramp=(v,x,d=0)=>Array.isArray(v)?mix(v[0],v[1],ease(clamp((x-(v[2]??0))/((v[3]??1)-(v[2]??0))))):v??d
  const input={lookX:0,lookY:0,steer:0,brake:0,gas:0,hand:0,analog:true}
  const dt=1/60, n=t.n, master=mode==='master'||mode==='heads', warm=15
  const keep=new Set(master?[]:Array.from({length:samples||3},(_,i)=>Math.round(i*(n-1)/((samples||3)-1))))
  const {s=300,v=0,speed=v,utc=17.7,rain=0,wet=rain,overcast=rain}=t
  const traffic=g.traffic=t.traffic?new g.traffic.constructor(g.net,t.seed??37130):g.traffic
  g.settings.traffic=!!t.traffic;g.settings.hud=false;g.settings.motion=true
  car.elapsed=0; car.collisions=0; car.odometer=0;car.parked=!!t.parked
  let path=g.tour
  if(t.road){
    // Each signed road ID is a surveyed way. Negative traverses it in reverse.
    const list=[t.road].flat().flatMap(id=>{
      const way=g.net.byId.get(Math.abs(id)),road=way.route
      const pts=road.pts.map(pt=>road.at(pt.s,Math.sign(id)*(t.lane??window.roadPilot.laneOffset(way))))
      return id>0?pts:pts.reverse()
    })
    path=window.roadPilot.track(list)
  }
  let initial=path.at(s,t.offset??(t.reverse?-2.96:0))
  if(t.reverse)initial.yaw+=Math.PI
  if(t.place){g.travel(g.nav.places.find(p=>p.id===t.place));initial={x:car.x,y:car.y,z:car.z,yaw:car.yaw}}
  if(t.start){const [x,y,z,yaw]=t.start;initial={x,y,z,yaw}}
  car.place(initial)
  car.speed=v; car.gear=t.gear||(v>31?3:v>18?2:1)
  car.rpm=Math.max(960,v*car.car.ratios[car.gear-1]*car.car.diff*60/(2*Math.PI*car.car.radius))
  car.throttle=t.gas??0
  g.acc=0
  g.playTime=t.time??28
  rail.step(g.playTime)
  if(t.traffic)traffic.makeSpace(car,t.space??20)
  traffic.frame=0
  traffic.step(car,ramp(wet,0),!!t.traffic)
  const run=window.roadPilot.pilot(path,car,t.pace??1.48,s,()=>speed)
  cam.reset();cam.mode=t.cabin?2:t.hood?1:0
  g.lightSwitch=t.lights??null
  g.evening.end(weather)
  function climate(x){
    weather.utc=ramp(utc,x); weather.rain=ramp(rain,x);weather.overcast=ramp(overcast,x)
    weather.night=weather.utc>=19.62;weather.dusk=weather.utc>=16.5&&!weather.night
    if(t.lightAt!==undefined)g.lightSwitch=x>=t.lightAt
  }
  climate(0)
  stage.time=t.clock??12
  stage.resetTime(weather)
  stage.rain=weather.rain;stage.wetness=ramp(wet,0)
  stage.paintRain?.reset(stage.rain)
  optics.rainGlass?.reset(!!(stage.rain&&t.cabin))
  stage.mist.reset();stage.coach.last=-Infinity;optics.atmosphere.progress=-1
  optics.taa?.reset();optics.shutter.valid=false
  lens.active=!!t.stop
  model.root.visible=!t.hidden
  for(const w of model.wheels)w.wheel.rotation.z=0
  sound.acoustics.reset()
  const V=camera.position.constructor
  const local=(x,y,z,at,heading,grade=0)=>{
    const c=Math.cos(heading),ss=Math.sin(heading)
    return new V(at.x+x*c-z*ss,at.y+y+z*grade,at.z-x*ss-z*c)
  }
  let x=0,guide={},eyeDist=0,side=0,focal=0,frame=0
  const heading=t.anchor!=null?path.at(t.anchor):null
  const railFollow=t.align!=null?path.at(t.align).yaw:null
  const key=(a,b,f)=>a.map((v,i)=>mix(v,b[i],f))
  cam.driving=(...args)=>{
    const pose=args[1]
    let k=x
    if(t.ease==='out')k=1-(1-x)**2.4
    else if(t.ease==='in')k=x**2.5
    else k=mix(x,ease(x),t.ease??.36)
    const p=model.root.position
    if(t.game){
      g.direct(...args)
      if(t.fov)camera.fov=ramp(t.fov,x)
    }else{
      const data=t.keys?spline([[0,...t.a],...t.keys,[1,...t.b]],x):key(t.a,t.b??t.a,k)
      let [ex,ey,ez,ax,ay,az,mm,roll=0,focus]=data
      if(t.orbit){
        const theta=ex*Math.PI/180
        ex=ez*Math.sin(theta);ez*=Math.cos(theta)
      }
      const transform=(xx,yy,zz,aim)=>{
        if(t.world&&(!aim||!t.track))return new V(xx,yy,zz)
        if(heading&&(!aim||!t.track))return local(xx,yy,zz,heading,heading.yaw,t.grade??0)
        if(t.body){
          model.body.updateWorldMatrix(true,false)
          return new V(xx,yy,-zz).applyMatrix4(model.body.matrixWorld)
        }
        if(t.train)return local(xx,yy,zz,rail.point,rail.point.yaw)
        return local(xx,yy,zz,p,(railFollow??pose.yaw)+(t.yaw||0),car.roadPitch)
      }
      const eye=transform(ex,ey,ez,false),target=transform(ax,ay,az,true)
      if(t.pin)target.lerp(new V(...t.pin),ramp(t.mix,x,1))
      if(t.follow)target.lerp(local(...t.follow,p,pose.yaw,car.roadPitch),ramp(t.weight,x,1))
      if(t.boom)eye.lerp(new V(...t.boom),ramp(t.lift,x,1))
      if(t.railAim)target.lerp(local(...t.railAim,rail.point,rail.point.yaw),ramp(t.railWeight,x,1))
      if(t.sun){
        const dist=target.distanceTo(eye)
        const sky=eye.clone().addScaledVector(stage.sunVector,dist)
        target.lerp(sky,ramp(t.sun,x,1))
      }
      if(t.lockSize)mm*=eye.distanceTo(target)/t.lockSize
      camera.position.copy(eye)
      camera.lookAt(target)
      if(roll)camera.rotateZ(roll*Math.PI/180)
      if(t.noise){
        const u=(frame+17)/60,gain=ramp(t.noise,x)
        camera.rotateZ(gain*.0045*(Math.sin(u*19.1)+Math.cos(u*11.7)*.61))
        camera.rotateY(gain*.0018*(Math.cos(u*24.2)+Math.sin(u*15.3)))
        camera.rotateX(gain*.0026*(Math.sin(u*19.5)+Math.cos(u*28.6)))
      }
      camera.fov=Math.atan(18/(mm*camera.aspect))*360/Math.PI
      camera.near=t.near??(t.body?.018:.065)
      if(lens.active){
        focal=t.focus?ramp(t.focus,x):focus||target.distanceTo(eye)
        lens.set(stage,{focus:focal,mm,stop:t.stop,kelvin:t.kelvin||5500,ev:t.ev||0},focal)
      }
      cam.snap=false
    }
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
    const point=p.clone();point.y+=.67
    eyeDist=point.distanceTo(camera.position);side=point.project(camera).x
    optics.driveFov=camera.fov
  }
  const output=[], pending=[]
  const record=async i=>{
    // Snapshot synchronously, compress asynchronously, limiting pending work.
    const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',master?1:.969))
    const b64=await new Promise((ok,fail)=>{
      const reader=new FileReader()
      reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail
      reader.readAsDataURL(blob)
    })
    await window.storeFrame(String(i).padStart(4,'0'),b64)
  }
  const tick=()=>new Promise(r=>requestAnimationFrame(r))
  let blade=0,fraction=0
  for(frame=-warm;frame<n;frame++){
    x=clamp(frame/(n-1));climate(x)
    const rate=t.rate?spline(t.rate,x)[0]:1
    fraction+=2*rate
    const steps=Math.floor(fraction),step=1/120
    fraction-=steps;g.acc=fraction*step
    for(let sub=0;sub<steps;sub++){
      rail.step(g.playTime)
      if(t.traffic)traffic.step(car,stage.wetness,true)
      if(v||speed||t.gas!=null){
        guide=run(t.guideWet??0,t.traffic?traffic.near:[])
        const cmd={...guide}
        if(t.reverse){cmd.gas=.28;cmd.brake=0;cmd.steer=0}
        if(t.gas!=null){cmd.gas=ramp(t.gas,x);cmd.brake=0}
        if(t.brake!=null){cmd.brake=ramp(t.brake,x);if(cmd.brake>.03)cmd.gas=0}
        if(t.steer!=null)cmd.steer=ramp(t.steer,x)
        if(t.hand!=null)cmd.hand=ramp(t.hand,x)
        if(t.slide)cmd.hand=x>=t.slide[0]&&x<t.slide[1]?t.slide[2]:0
        car.step(cmd,stage.wetness,t.traffic?traffic.near:[])
      }else car.elapsed+=step
      if(t.rev)car.rpm=ramp(t.rev,x)
      g.playTime+=step
    }
    if(t.rate)rail.step(g.playTime+g.acc)
    const save=frame>=0&&(master||keep.has(frame))
    if(!master&&((frame>=0&&!save)||(frame< -5&&!t.traffic)))continue
    g.observation.mirrorClock=1
    g.arrange(dt*rate,input)
    if(t.shutter)optics.shutter.travel.value.w=t.shutter
    stage.draw()
    if(!optics.fx||lens.fault)throw Error(lens.fault||'Missing finishing pipeline')
    if(save){
      const f={type:'drive',speed:Math.abs(car.speed),throttle:car.throttle,gear:car.gear,rpm:car.rpm,reverse:false,
        cabin:+!!car.cockpit,hood:+!!t.hood,park:!!car.parked,skid:car.skid,rough:car.rough,cobbles:0,bridge:0,
        rain:stage.rain,night:stage.hour,wet:stage.wetness,cover:stage.shower.shelter,wheelbase:car.car.base,
        blade:model.glass?.swept||0,dist:eyeDist,pan:side,s:guide.s??s,off:guide.off||0,hits:car.collisions,
        i:frame,focus:focal,streetName:car.road?.way?.name,xyz:[car.x,car.y,car.z],yaw:car.yaw,slip:car.slip}
      f.sweep=Math.min(1,Math.abs(f.blade-blade)/(dt*3.64));blade=f.blade
      for(const wheel of car.wheels){if(wheel?.bridge)f.bridge+=.25;if(wheel?.cobbles)f.cobbles+=.25}
      sound.acoustics.update(g,f,dt)
      output.push(structuredClone(f))
      pending.push(record(frame))
      if(pending.length>=3)await pending.shift()
    }
    // A WebGPU swapchain presents once per RAF. Never let adjacent film
    // samples refer to the same compositor texture.
    if(save||frame===-1||frame%4===0)await tick()
    if(mode==='heads'&&frame===1)break
  }
  await Promise.all(pending)
  return output
}
