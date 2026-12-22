import {steadyCockpit} from './vehicle_precision.js'
import {vehicleDepth} from './vehicle-depth.js'
import {siteBindings} from './site-bindings.js'
import {drawReplay} from './draw-replay.js'
import {sceneRoster} from './scene-roster.js'
import {matrixRoster} from './matrix-roster.js'
import {lightKeys} from './light-keys.js'
import {instanceViews} from './instance-view.js'
import {SoundStage} from './sound.js'
import {readLevels} from './sound/mix.js'
import {FrameTimes,presentationLoop} from './pacing.js'
import {DrivingResolution} from './driving-resolution.js'
import {prepareDrive,primeDraw,finishUploads} from './warmup.js'
import {Stage} from './stage.js'
import {EveningDrive,summerMinute} from './weather.js'
import {GOLD} from './daylight.js'
import {RoadNetwork} from './network.js'
import {TreeSurvey} from './tree-survey.js'
import {DEFAULT_CAR,Driver,STEP} from './driving.js'
import {drawnChassis} from './chassis-feel.js'
import {CameraRig} from './camera.js'
import {Promenade} from './promenade.js'
import {compressed,landSurvey,loadModel,worldMap} from './assets.js'
import {loadVehicles,playerSpecs,trafficSpecs} from './vehicles.js'
import {parkOnMap} from './stationnement.js'
import {loadWalker} from './vehicle_walker.js'
import {Walk,Residents} from './walk.js'
import {Controls} from './input.js'
import {Exploration} from './navigation.js'
import {Traffic,TrafficModels} from './traffic.js'
import {Interface,el} from './interface.js'
import {Observation} from './observation.js'
import {Interactions} from './interactions.js'
import {RailTraffic} from './rail.js'
import {addAutoroute,throughTraffic} from './autoroute.js'
const options=new URLSearchParams(location.search)
const player=options.get('car')==='clio'?'clio':DEFAULT_CAR
const other=playerSpecs[player==='clio'?'rive':'clio']
const vehicleName=playerSpecs[player].name
const switchURL=new URL(location.href)
switchURL.searchParams.set('car',other.id)
document.body.dataset.car=player
document.title='Langeais · '+vehicleName
for(const badge of document.querySelectorAll('.brand')){
  const link=badge.querySelector('a')
  link.href=switchURL.href
  link.textContent='Switch to '+other.name
  if(player==='clio'){
    const trim=document.createElement('b')
    trim.textContent='Chipie'
    badge.querySelector('span').replaceChildren('Clio I ',trim)
  }
}
el('otherCar').textContent=other.name
if(player==='clio')el('engineLabel').textContent='Clio engine'

// Each windscreen has its own baked film and projection. Rebuild that graph
// once per choice, keeping just one car resident. Only an explicit change
// from pause carries the drive across, never a later refresh or shared URL.
const exchange='langeais-car-change'
function takeDrive(){
  try{
    const saved=sessionStorage.getItem(exchange)
    if(!saved)return
    sessionStorage.removeItem(exchange)
    const trip=JSON.parse(saved)
    if(trip.url===location.href&&Date.now()-trip.at<30000&&
       [trip.x,trip.y,trip.z,trip.yaw].every(Number.isFinite))return trip
  }catch{}
}
const prefs='langeais-rive37-v1'
const qualities=['high','native','ultra','performance']
const detailPreset=quality=>quality==='native'?'high':quality
function readPreferences(){
  let stored
  try{stored=JSON.parse(localStorage.getItem(prefs)||'{}')}catch{}
  const settings={motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,mute:false,hud:true,gps:true,traffic:true,quality:matchMedia('(pointer:coarse)').matches?'performance':'high',...stored}
  settings.audio=readLevels(stored?.audio)
  if(options.has('quality'))settings.quality=options.get('quality')
  if(!qualities.includes(settings.quality))settings.quality='high'
  return settings
}
function progress(value,title){
  if(el('loader').classList.contains('failed'))return
  const fill=el('loadingFill'),caption=el('loadingText')
  if(fill.style.width!==value+'%'){
    fill.style.width=value+'%'
    fill.parentElement.setAttribute('aria-valuenow',String(value))
  }
  if(caption.textContent!==title)caption.textContent=title
}
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
class Langeais {
  constructor(){
    this.settings=readPreferences()
    if(!(options.has('qa')&&options.has('silent')))this.sound=new SoundStage(this.settings)
    this.stage=new Stage(el('world'),{webgl:options.has('webgl'),quality:detailPreset(this.settings.quality),
      sunSurvey:options.has('qa')?options.get('solar'):null,packIndices:options.has('qa')&&options.has('packed'),logDepth:options.has('qa')&&options.has('logdepth'),
      inspectDetails:options.has('qa')&&options.has('details')?(options.get('details')||'details'):null,
      timings:options.has('qa')&&options.has('timings')})
    this.state='loading';this.weather={rain:0,night:false,dusk:false}
    this.evening=new EveningDrive()
    if(options.has('evening')){
      this.evening.begin(this.weather,GOLD)
    }else if(options.has('night'))this.weather.night=true
    // Shared drives can start in a settled shower. This never changes the
    // player's stored preferences. G still clears the rain normally.
    if(options.has('rain')){
      this.evening.overrideRain(this.weather)
      this.stage.rain=this.stage.wetness=1
    }
    this.trip=takeDrive()
    if(this.trip){
      this.weather=this.trip.weather
      Object.assign(this.evening,this.trip.evening)
      this.stage.rain=this.trip.rain
      this.stage.wetness=this.trip.wetness
    }
    this.stage.resetTime(this.weather)
    this.playTime=0;this.sceneTime=0;this.lightSwitch=null;this.frame=0
    this.drivePose={}
    this.last=0;this.acc=0;this.hold=false;this.stateTime=0
    this.pacing=new FrameTimes(120)
    this.resolution=new DrivingResolution()
    this.notify=s=>this.ui?.notify(s)
    this.controls=new Controls((k,source)=>this.action(k,source))
    this.begin=performance.now()
  }
  async buildWorld(mapJob,early){
    progress(5,'Tracing the river and streets')
    const {stage}=this
    // Measure during downloads, before the first burst of geometry work.
    // Heavy assembly can miss every other tick even on a 120 Hz display.
    if(this.settings.quality==='high'){
      const deadline=performance.now()+10000
      const sample=now=>{
        if(stage.backend&&stage.backend!=='WebGPU')return
        if(stage.backend==='WebGPU')this.resolution.refresh(now)
        if(!this.resolution.fast&&now<deadline)requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }
    const [map,ground,_,factory,walker]=await Promise.all([
      mapJob,compressed('ground.bin'),early.device,loadVehicles({explore:true,player}),loadWalker()
    ])
    progress(12,'Surveying the valley')
    await tick()
    if(stage.backend==='WebGPU')map.trees=new TreeSurvey(map.trees)
    // Device selection can change while the manifest is in flight.
    else if(map.trees instanceof Float64Array)map.trees=Array.from(new TreeSurvey(map.trees))
    const net=this.net=new RoadNetwork(map,ground)
    await tick()
    const car=this.car=new Driver(net,player)
    this.nav=new Exploration(net,car,this.notify)
    if(stage.backend!=='WebGPU')this.nav.places=this.nav.places.filter(p=>p.id!=='marche')
    this.sound?.prepare(net)
    this.cam=new CameraRig(stage.camera,net)
    if(options.has('cockpit'))this.cam.mode=2
    else if(options.has('hood'))this.cam.mode=1
    await tick()
    this.traffic=new Traffic(net)
    this.rail=new RailTraffic(net)
    this.civilians=new TrafficModels(stage,factory)
    this.model=factory(player)
    this.model.batchFinishes()
    if(stage.backend==='WebGPU')await tick()
    this.model.glass?.prepare(!!stage.optics.RainGlass)
    if(stage.optics.RainGlass&&this.model.glass)stage.optics.rainGlass=new stage.optics.RainGlass(this.model)
    stage.player=this.model.root
    this.stage.scene.add(this.model.root)
    this.model.mountBeam(stage.scene)
    this.walk=new Walk(stage,net,walker,car,this.cam,this.notify)
    this.residents=new Residents(stage,net,walker)
    progress(18,'Setting the château and bridge in place')
    const downloadRoad=map.highwayScene?compressed('autoroute.json',true):null
    const [,,express,characters,goods,portraits]=await Promise.all([stage.world(net,early,progress),this.rail.init(stage.scene),
      downloadRoad,stage.backend==='WebGPU'&&import('./character-craft.js'),
      Promise.all([stage.backend==='WebGPU'&&loadModel('market'),loadModel('escale')]),
      stage.rasterJob?.then(r=>r.portraits)])
    await tick()
    if(characters){
      const craft=characters.characterCraft(stage,net,portraits,car)
      walker.installCraft(craft)
      craft.cockpit(this.model.cabin?.inside)
      this.residents.contacts=craft.contacts
    }
    await tick()
    addAutoroute(net,express)
    stage.passing.attach(this.model)
    if(map.parked?.length){
      const rows=parkOnMap(net,map.parked,trafficSpecs)
      stage.parking=factory.parked(rows,{stage})
      stage.scene.add(stage.parking.root)
    }
    await tick()
    stage.cullInstances=instanceViews(stage)
    this.through=throughTraffic(net)
    return goods
  }
  async load(){
    // The two large survey archives are independent of device setup,
    // the car and traffic. Subscribe to failures immediately and hand the
    // same buffers to world assembly as soon as the palette is available.
    const early={device:this.stage.init(),houses:compressed('houses.bin')}
    const map=worldMap(this.stage).then(map=>{
      this.stage.preloadWorld(map,early)
      return map
    })
    early.land=landSurvey(map,early.device.then(()=>this.stage.backend==='WebGPU'))
    const [goods]=await Promise.all([this.buildWorld(map,early),early.land,early.houses])
    const {stage,car,net}=this
    progress(52,'Preparing the '+vehicleName)
    await tick()
    this.observation=new Observation(this)
    this.interactions=new Interactions(this)
    if(!(options.has('qa')&&options.has('medium')))steadyCockpit(this.model,this.observation.mirror.texture)
    if(stage.backend==='WebGPU'&&stage.renderer.reversedDepthBuffer)vehicleDepth(stage,player)
    this.ui=new Interface(this)
    this.tour=net.getIntro(true)
    this.hero=this.tour.at(335)
    this.portraitHero=this.tour.at(288)
    this.cardLight={utc:17.05,rain:0}
    this.promenade=new Promenade(this.tour,car)
    this.lightSwitch=null
    car.event=(type,power)=>{
      this.sound?.hit(type,power)
      if(type==='reset'){
        this.takeWheel()
        this.stage.mist.reset()
        this.stage.tyreTracks?.reset()
        this.traffic.makeSpace(this.car,5.25)
        this.cam.reset()
        this.notify(power==='water'?'Back on dry ground':power==='boundary'?'Edge of mapped area':power==='rail'?'Clear of the railway':'Back on the road')
      }
    }
    await tick()
    progress(56,'Preparing the light over the Loire')
    this.arrange(0,this.controls.poll(),true)
    await tick()
    stage.coach?.update()
    progress(60,'Preparing the town and residents')
    await tick()
    this.residents.districtLife(car,this.traffic,goods)
    if(this.residents.env)this.walk.neighbours=this.residents.live
    this.residents.prepare()
    this.civilians.prepare()
    if(stage.backend==='WebGPU')await tick()
    await Promise.all([prepareDrive(stage,this.model,this.observation,progress),this.sound?.ready])
    if(!(options.has('qa')&&options.has('refresh')))stage.siteBindings=siteBindings(stage)
    if(stage.siteBindings)stage.replay=drawReplay(stage)
    stage.roster=sceneRoster(stage)
    stage.matrices=matrixRoster(stage)
    if(stage.backend==='WebGPU')stage.lightKeys=lightKeys(stage.renderer)
    if(stage.backend==='WebGPU')this.civilians.finishPreparation()
    progress(91,'Focusing the camera')
    // Chromium can defer the first presentation of the dial gradients
    // and blurred notifications by several frames. Overlap rasterisation
    // with the lens and shutter jobs, under the non-interactive loader.
    document.body.classList.add('starting')
    if(stage.backend==='WebGPU'){
      this.ui.state('photo')
      this.observation.openPhoto()
      this.ui.toast.setAttribute('aria-hidden','true')
      this.ui.notify(this.cam.names[this.cam.mode])
    }
    await tick()
    if(stage.optics.craft){
      await primeDraw(stage.renderer,()=>stage.draw())
      stage.optics.taa?.reset()
      await tick()
    }
    stage.draw()
    // Prime the isolated stills pipeline behind the loader. Never pay
    // the first full-screen compilation at the instant a shot is framed.
    if(stage.optics.fx){
      const {lens}=stage.optics
      lens.active=true
      // A perfectly sharp test frame skips all eight diaphragm kernels.
      // Prime their real storage textures alongside the existing still.
      if(lens.bokeh)lens.radius.value=1
      await tick()
      try{stage.draw()}finally{lens.active=false;lens.radius.value=0}
      await tick()
      // Compile without dispatching a shutter pass in the title scene.
      await stage.optics.shutter?.prepare?.()
      await stage.optics.rainGlass?.prepare?.()
    }
    progress(95,'Preparing the south bank')
    // Entering free roam jumps from the bridge portrait to the approach.
    // Prime the real chase view and HUD without moving the world clock.
    const input=this.controls.poll()
    await tick()
    this.ui.state('play')
    // After both lens graphs have attached the live depth texture,
    // refresh the night-only RTT even on a clear-day launch.
    if(stage.optics.nightAir)stage.optics.nightAir.field.textureNeedsUpdate=true
    // Prepare the actual nearby traffic and instrument labels too. Loading
    // stays noninteractive. Neither the simulation nor its audio advances.
    const {traffic}=this,near=traffic.near
    if(this.settings.traffic)traffic.near=traffic.cars.filter(v=>v.active&&Math.hypot(v.x-car.x,v.z-car.z)<225)
    this.render(0,input)
    this.ui.draw(0,'play')
    await finishUploads(stage.renderer)
    // Some drivers defer compilation to the next few presentations. Stop
    // as soon as the chase settles, with a bound on slower devices.
    let last=await tick(),stable=0
    const chase=[]
    const limit=last+300
    const settled=stage.backend==='WebGL2'?12:this.resolution.fast?8:4
    for(let i=0;i<20&&last<limit&&stable<settled;i++){
      this.render(0,input)
      this.ui.draw(0,'play')
      const now=await tick()
      chase.push(now-last)
      stable=now-last<=1000/60?stable+1:0
      last=now
    }
    if(stage.backend==='WebGPU'&&this.settings.quality==='high'){
      this.resolution.prime(chase,stage.canvas.width,stage.canvas.height)
    }
    traffic.near=near
    progress(99,'Preparing the '+vehicleName)
    this.ui.state('title')
    this.render(0,input,true)
    await tick()
    if(stage.backend==='WebGPU'){
      this.ui.message.data=''
      this.ui.toast.removeAttribute('aria-hidden')
    }
    this.render(0,input,true)
    await finishUploads(stage.renderer)
    await tick()
    progress(100,'Ready')
    document.body.classList.remove('starting')
    this.change('title')
    if(this.trip){
      const trip=this.trip
      this.trip=null
      car.place(trip)
      car.odometer=trip.odometer
      this.cam.mode=trip.camera
      this.lightSwitch=trip.lights
      this.residents.market?.set(!!trip.market)
      this.traffic.makeSpace(car)
      const goal=this.nav.places.find(p=>p.id===trip.goal)
      if(goal)this.nav.go(goal)
      this.launch()
    }else if(options.has('tour'))this.beginTour()
    else if(options.has('drive')||options.has('place')){
      this.launch()
      const id=options.get('place')
      const place=this.nav.places.find(p=>p.id===id)??(id==='marche'&&this.nav.places.find(p=>p.id==='halles'))
      if(place)this.travel(place)
      if(id==='marche'&&!this.residents.market)this.notify('Sunday market requires WebGPU')
    }
    this.install()
    this.loadMs=performance.now()-this.begin
    this.last=performance.now()
    console.info('Langeais ready',stage.backend,Math.round(this.loadMs)+' ms')
    await stage.renderer.setAnimationLoop(presentationLoop(this))
  }
  get focus(){return this.walk?.active?this.walk:this.car}
  install(){
    window.addEventListener('resize',()=>{
      this.stage.resize()
      this.resolution.reset()
      if(this.state==='pause')this.ui.refresh()
      if(this.state==='map')this.ui.atlas.resize()
    })
    document.addEventListener('visibilitychange',()=>{
      this.last=performance.now();this.acc=0;this.pacing.resume();this.resolution.resume()
      this.sound?.sync()
      if(document.hidden)this.controls.stopRumble()
      if(document.hidden&&this.state==='play'&&!options.has('qa'))this.change('pause')
    })
    for(const k of ['pointerdown','keydown'])window.addEventListener(k,()=>this.sound?.start(),{capture:true})
    window.addEventListener('pagehide',e=>{if(!e.persisted)this.sound?.dispose()})
    const game=this
    window.__THREE_GAME_DIAGNOSTICS__=()=>game.diagnostics()
    window.__THREE_GAME_TEST_HOOKS__={
      setState:async name=>this.setShot(name),
      setPausedForScreenshot:paused=>{this.hold=!!paused;this.last=performance.now();if(!paused){this.pacing.resume();this.resolution.resume()}},
      getState:()=>this.diagnostics(),getDiagnostics:()=>this.diagnostics()
    }
    if(options.has('qa'))window.langeais=game
    if(this.stage.optics.inspector&&!options.has('bare'))this.stage.optics.inspector.controls()
  }
  diagnostics(){
    const {stage,car,focus,cam}=this
    const image=stage.optics.fx&&(stage.quality!=='performance'||stage.optics.lens.active)?stage.optics.viewport:null
    const output=image||stage.canvas
    return {...stage.stats,graphics:this.settings.quality,scale:image?.scale??1,
      sceneWidth:output.width,sceneHeight:output.height,scaleChanges:this.resolution.changes,
      renderer:stage.backend,residentIndices:stage.resident,depth:stage.renderer.reversedDepthBuffer?'reversed':'logarithmic',frame:this.frame,frames:this.frame,screen:this.state,
      state:this.shot||this.state,paused:this.hold,audio:this.sound?.fault||this.sound?.ctx?.state||'inactive',speed:car.speed*3.6,rpm:car.rpm,gear:car.gear,
      x:focus.x,z:focus.z,y:focus.y,yaw:focus.yaw,street:focus.road?.way.name,car:car.id,
      camera:this.promenade.active?'Tour':this.walk.active?'Walk':cam.names[cam.mode],
      scenic:this.promenade.active?{s:this.promenade.s,shot:this.promenade.cut}:null,fps:this.pacing.fps,pacing:this.pacing.summary(),odometer:car.odometer,collisions:car.collisions,
      overcast:stage.overcast,evening:this.evening.active?(this.evening.held?'held':'running'):'off',
      rain:stage.rain,wetness:stage.wetness,paintWater:stage.paintRain?.amount,night:stage.hour,dusk:stage.dusk,
      utc:stage.daylight.utc,time:this.playTime,route:this.nav.goal?.name||null,quality:stage.quality,loadMs:this.loadMs,
      traffic:this.traffic.near.length,pedestrians:this.residents.live.size,walking:this.walk.active,
      boarding:this.boarding.active,seated:this.seating.active,room:this.visits.room?.id??null,
      ignition:car.ignition,door:car.doorOpen,window:car.windowOpen,passengerDoor:car.passengerDoorOpen,
      passengerWindow:car.passengerWindowOpen,hazards:car.hazards,wipers:car.wipers}
  }
  change(state){
    if(state===this.state)return
    if(state!=='photo'&&this.state!=='photo')this.acc=0
    this.resolution.resume()
    this.state=state;this.stateTime=0
    this.interactions.pointer=null
    this.cabin.open=false
    this.controls.clear()
    this.ui.state(state)
    this.controls.photo=this.stage.optics.lens.active=state==='photo'
    if(state==='photo')this.observation.openPhoto()
    if(state==='play')this.cam.reset()
    this.sound?.enable(state==='play'&&!this.settings.mute)
  }
  launch(){
    this.started=true
    this.cam.reset()
    this.change('play')
  }
  beginTour(){
    const {promenade,nav,cam,car,controls,observation}=this
    if(promenade.active)return
    this.interactions.reset()
    nav.clear()
    this.previousCamera=cam.mode
    cam.mode=0
    this.launch()
    controls.clear()
    // A on the gamepad confirms the menu item and doubles as the
    // handbrake. Require release before treating it as a takeover.
    this.confirmHeld=controls.gamepad
    observation.offsetX=observation.offsetY=0
    this.stage.mist.reset()
    this.stage.tyreTracks?.reset()
    promenade.begin()
    this.traffic.makeSpace(car,55)
    this.ui.timer=0
    this.ui.tour()
    this.acc=0
  }
  takeWheel(){
    if(!this.promenade.active)return
    this.promenade.active=false
    this.cam.mode=this.previousCamera
    this.cam.reset()
    this.ui.tour()
  }
  visit(p){
    const market=this.residents.market
    if(!market||!p)return
    if(p.id==='halles')market.set(false)
    if(p.id!=='marche')return
    if(!market.canOpen(this.car,2.7)||!market.canOpen(this.focus,.44))return
    this.evening.end(this.weather)
    this.weather.dusk=this.weather.night=false
    this.lightSwitch=null
    this.stage.resetTime(this.weather)
    this.stage.optics.taa?.reset()
    market.set(true)
    this.ui.refresh()
  }
  travel(p){
    if(!p)return
    this.takeWheel()
    this.interactions.reset()
    if(!this.nav.travel(p))return
    this.visit(p)
    this.stage.optics.taa?.reset()
    this.stage.mist.reset()
    this.stage.tyreTracks?.reset()
    this.started=true;this.change('play');this.cam.reset()
    this.traffic.makeSpace(this.car)
  }
  saveSettings(){
    try{localStorage.setItem(prefs,JSON.stringify(this.settings))}catch{}
    this.ui.refresh()
  }
  action(k,source='keyboard'){
    if(this.state==='loading')return
    this.shot=null
    const {state,controls,stage,cam,walk,nav,ui,settings,weather,car}=this
    const atlas=ui.atlas
    if(document.activeElement===atlas.query&&source==='keyboard')return
    if(k==='fullscreen'){
      if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
      else document.documentElement.requestFullscreen?.().catch(()=>this.notify('Full screen unavailable'))
      return
    }
    if(k==='mute'){
      settings.mute=!settings.mute;this.saveSettings()
      this.sound?.enable(state==='play'&&!settings.mute)
      this.notify(settings.mute?'Sound off':'Sound on');return
    }
    if(k==='promenade'&&['title','play','pause'].includes(state)){
      if(this.promenade.active){this.takeWheel();this.launch()}
      else this.beginTour()
      return
    }
    if(state==='title'){
      if(k==='accept'||k==='up'){this.launch();return}
      if(k==='map')this.change('map')
      if(k==='pause'||k==='controls')this.change(k)
      return
    }
    if(state==='audio'){
      if(k==='pause'||k==='cancel')this.change('pause')
      else ui.audioInput(k)
      return
    }
    if(state==='controls'){
      if(['pause','cancel','accept','controls'].includes(k))this.change('pause')
      return
    }
    if(state==='map'){
      if(['pause','cancel','map'].includes(k)){atlas.query.blur();this.change(this.started?'play':'title');return}
      if(k==='down'||k==='up')atlas.shift(k==='down'?1:-1)
      if(k==='closer'||k==='right')atlas.zoom(1.42)
      if(k==='farther'||k==='left')atlas.zoom(.70)
      if(k==='centre')atlas.centre()
      if(k==='clear'){nav.clear();this.change(this.started?'play':'title')}
      if(k==='route'||k==='accept'){
        if(nav.go(atlas.selection)){this.visit(atlas.selection);this.takeWheel();this.launch();settings.gps=true;this.notify('GPS · '+nav.goal.name)}
      }
      if(k==='travel'||k==='camera')this.travel(atlas.selection)
      return
    }
    if(state==='photo'){
      if(k==='pause'||k==='cancel'||k==='photo')this.change(this.started?'play':'title')
      else this.observation.viewfinder.action(k)
      return
    }
    if(state==='pause'){
      if(source!=='menu'&&source!=='pointer'&&ui.menuInput(k))return
      if(k==='swap'){
        if(this.started){
          const {x,y,z,yaw,odometer}=car
          const trip={x,y,z,yaw,odometer,url:switchURL.href,at:Date.now(),weather,evening:this.evening,
            camera:this.promenade.active?this.previousCamera:cam.mode,lights:this.lightSwitch,
            rain:stage.rain,wetness:stage.wetness,goal:nav.goal?.id,market:this.residents.market?.active}
          try{sessionStorage.setItem(exchange,JSON.stringify(trip))}catch{}
        }
        location.assign(switchURL.href)
        return
      }
      if(k==='accept'||k==='pause'||k==='cancel'){
        if(!this.started&&k!=='accept')this.change('title');else this.launch()
        return
      }
      if(k==='audio'){this.change(k);return}
      if(k==='motion'){
        settings.motion=!settings.motion
        this.saveSettings()
        this.cam.reset()
        return
      }
      if(k==='traffic'){settings.traffic=!settings.traffic;this.traffic.frame=0;this.saveSettings();return}
      if(k==='quality'){
        stage.optics.taa?.reset()
        settings.quality=qualities[(qualities.indexOf(settings.quality)+1)%qualities.length]
        stage.quality=detailPreset(settings.quality)
        this.resolution.reset()
        stage.resize();stage.woodland.lastX=Infinity;this.saveSettings();return
      }
    }
    if(k==='photo'&&this.visits.active){this.notify('Photo mode is available outside');return}
    if(['pause','map','photo','controls'].includes(k)){this.change(k);return}
    if(k==='evening'){
      this.residents.market?.set(false)
      if(!this.evening.active)this.lightSwitch=null
      this.evening.toggle(weather,stage.daylight.utc)
      ui.refresh()
      this.notify(this.evening.held?'Evening on hold · E to resume':'Evening drive · E to hold')
      return
    }
    if(k==='time'){
      this.residents.market?.set(false)
      stage.optics.taa?.reset()
      this.evening.end(weather)
      const dusk=!weather.dusk&&!weather.night
      weather.night=weather.dusk;weather.dusk=dusk
      this.lightSwitch=null;ui.refresh();this.notify(el('lightSetting').textContent);return
    }
    if(k==='weather'){
      stage.optics.taa?.reset()
      this.evening.overrideRain(weather);ui.refresh();this.notify(el('weatherSetting').textContent);return
    }
    if(state!=='play')return
    if(this.promenade.active&&['reset','camera','walk','cancel'].includes(k))this.takeWheel()
    if(k==='hud'||k==='gps'){settings[k]=!settings[k];this.saveSettings()}
    if(!this.promenade.active&&this.interactions.action(k,source))return
    if(k==='lights'){this.lightSwitch=!car.lights;this.notify(this.lightSwitch?'Headlights on':'Headlights off')}
    if(k==='camera'){
      if(walk.active){walk.first=!walk.first;walk.pitch=walk.first?.04:.16}
      else {
        const view=cam.next()
        this.notify(cam.mode===2&&!controls.gamepad&&!matchMedia('(pointer:coarse)').matches
          ? view+' · Hold I and click a switch':view)
      }
    }
    if(k==='cancel'&&source!=='pad'&&(nav.route||nav.footGoal)){nav.clear();this.notify('GPS cleared')}
  }
  loop(now){
    const raw=Math.max(.00001,(now-this.last)*.001);this.last=now
    const dt=Math.min(.10,raw)
    const input=this.controls.poll()
    if(this.state==='title'&&(input.gas>.1||input.brake>.1)){
      const down=new Set(this.controls.keys)
      this.launch();this.controls.keys=down
    }
    if(this.hold){this.controls.stopRumble();return}
    this.pacing.record(now)
    if(this.state==='play'&&this.settings.quality==='high'&&this.stage.optics.fx){
      const {width,height}=this.stage.canvas
      this.resolution.record(now,width,height)
    }
    this.stateTime+=dt
    if(this.state==='play'){
      const ride=this.promenade
      if(!input.hand)this.confirmHeld=false
      if(ride.active&&(input.gas>.15||input.brake>.15||input.hand&&!this.confirmHeld||Math.abs(input.steer)>.18))this.takeWheel()
      this.acc+=dt
      while(this.acc>=STEP){
        this.rail.step(this.playTime)
        this.traffic.step(this.car,this.stage.wetness,this.settings.traffic)
        if(!this.interactions.step(STEP,input)){
          const command=ride.active?ride.drive(this.stage.wetness,this.traffic.near):input
          this.car.step(command,this.stage.wetness,this.traffic.near)
          if(ride.active&&ride.over)this.takeWheel()
          this.rail.check(this.car)
          this.nav.step(STEP)
        }
        this.playTime+=STEP;this.acc-=STEP
      }
    }
    if(this.state==='play'&&!this.walk.active&&!this.promenade.active&&this.settings.motion&&
        this.controls.gamepad&&!document.hidden&&document.hasFocus())this.controls.rumble(this.car,dt)
    else this.controls.stopRumble()
    if(this.state==='map'||this.state==='controls'||this.state==='audio'){
      this.ui.draw(dt)
      return
    }
    this.render(dt,input)
  }
  render(dt,input,preview=false){
    const deadline=performance.now()+this.pacing.budget
    const driving=this.started&&(this.state==='play'||this.state==='pause')
    const adaptive=driving&&this.settings.quality==='high'
    this.stage.fastDrive=adaptive&&this.resolution.fast
    this.stage.optics.sceneScale=adaptive?this.resolution.scale:1
    if(this.visits.active){
      const sim=this.state==='play'?dt:0
      if(this.evening.active)this.evening.step(this.weather,sim)
      this.stage.advanceWeather(sim,this.weather)
      this.visits.draw(sim,this.acc/STEP)
    }else{
      this.arrange(dt,input,preview)
      this.stage.draw()
    }
    this.frame++
    this.sound?.update(this,dt)
    this.ui.draw(dt)
    // The frame is on its way to the GPU. Plant the ground ahead now.
    this.stage.woodland.cover?.prefetch(deadline)
  }
  arrange(dt,input,preview){
    const {stage,car,cam,walk,model,traffic,weather,observation,state}=this
    const title=preview||state==='title'||!this.started&&state==='pause'
    const live=state==='play'
    const sim=live?dt:0
    if(live&&this.evening.active)this.evening.step(weather,sim)
    // The title is a separate, late-afternoon portrait on the bridge.
    // Hand back the actual drive clock before updating lights or mirrors.
    const card=title&&!weather.dusk&&!weather.night&&!Number.isFinite(weather.utc)
    if(this.cardActive&&!card)stage.resetTime(weather)
    this.cardActive=card
    if(card)this.cardLight.rain=weather.rain
    // Everything is drawn at one moment, between the last two steps.
    const fraction=this.acc/STEP,displayTime=Math.max(0,this.playTime-(STEP-this.acc))
    const pose=title?(cam.portrait?this.portraitHero:this.hero):car.interpolate(fraction,this.drivePose)
    const drawn=title?car:drawnChassis(car,fraction)
    model.root.position.set(pose.x,pose.y+.006,pose.z)
    model.root.rotation.set(title?0:drawn.roadPitch,pose.yaw,title?0:drawn.roadRoll,'YXZ')
    const cut=this.promenade.active?this.promenade.cut:(live&&!walk.active&&cam.snap)
    if(this.promenade.active&&live)this.promenade.select(pose,traffic.near,cam)
    car.cockpit=(live||state==='photo'&&observation.still.locked)&&!walk.active&&cam.mode===2
    car.lights=this.lightSwitch??(car.ignition&&(stage.hour>.24||stage.rain>.48))
    car.rain=stage.rain;car.night=stage.hour
    model.update(drawn,sim,summerMinute(stage.daylight.utc))
    this.cockpit.update(sim)
    model.ground(this.net)
    cam.dynamic=this.settings.motion
    if(walk.active)this.interactions.draw(sim,live||state==='pause',fraction)
    stage.optics.driveFov=null
    if(title)cam.beauty(model,this.sceneTime)
    else if(state==='photo')observation.photo(dt,input)
    else if(this.promenade.active){
      this.promenade.frame(stage.camera,pose,sim,cam,model,this.acc,drawn)
      stage.optics.driveFov=stage.camera.fov
    }
    else if(!walk.active){
      observation.input(input,dt)
      const continuous=!cam.snap&&dt>0
      cam.driving(dt,pose,drawn,model,input,this.settings.traffic?traffic.near:null)
      if(continuous)stage.optics.driveFov=stage.camera.fov
    }
    const focus=walk.active?walk.figure.root.position:model.root.position
    if(title)this.sceneTime+=dt
    stage.update(state==='photo'?0:dt,focus,card?this.cardLight:weather,live&&!this.hold,
      this.promenade.active?cut!==this.promenade.cut:cut,state==='photo'&&dt>0&&!this.hold)
    stage.paintRain?.update(sim,stage,car.speed)
    stage.optics.rainGlass?.update(sim,stage,car,state==='photo')
    stage.mist.update(sim,model,car,this.settings.traffic?traffic.near:null)
    stage.tyreTracks?.update(sim,car,model.wheels,stage.wetness)
    stage.wetStreet.update(model,car)
    this.civilians.update(sim,this.focus,traffic,this.through(displayTime,focus,this.settings.traffic),fraction)
    stage.optics.shutter?.track(stage.camera,pose,car,
      live&&!title&&!walk.active&&!this.promenade.active&&cam.dynamic&&stage.quality!=='performance'&&stage.optics.fx,
      title?'title':walk.active?(walk.first?'first':'walk'):this.promenade.active?'tour'+this.promenade.cut:cam.mode,
      sim,model,this.civilians.active,cam.manualAngular)
    this.rail.draw(focus,stage,sim,this.acc)
    this.residents.update(this.focus,displayTime,sim,!title&&this.settings.traffic,fraction)
    observation.mirrors(dt)
  }
  async setShot(name){
    this.resolution.reset()
    this.residents.market?.set(false)
    this.takeWheel()
    this.hold=true
    this.interactions.reset();this.nav.clear();this.cam.mode=0;this.cam.reset()
    this.car.place(this.net.getStart())
    this.started=true
    const {stage,weather}=this
    stage.mist.reset()
    stage.tyreTracks?.reset()
    this.evening.end(weather)
    weather.rain=stage.rain=stage.wetness=name.includes('rain')?1:0
    stage.paintRain?.reset(stage.rain)
    stage.optics.rainGlass?.reset(stage.rain&&name.includes('cockpit'))
    weather.night=name.includes('night');weather.dusk=name.includes('dusk')
    stage.resetTime(weather)
    this.playTime=14;this.acc=0
    this.rail.step(this.playTime)
    this.change('play')
    if(name==='title'){this.started=false;this.change('title')}
    const place=this.nav.places.find(p=>name.startsWith(p.id))
    if(place)this.travel(place)
    const parts=name.match(/^at(\d+)/)
    if(parts){this.car.place(this.tour.at(+parts[1]));this.traffic.makeSpace(this.car)}
    this.tourShot=name
    if(name.includes('cockpit'))this.cam.mode=2
    if(name.includes('hood'))this.cam.mode=1
    if(name.includes('walk')&&this.walk.exit())this.cabin.ignite(false)
    if(name.includes('photo'))this.change('photo')
    if(['map','pause','controls'].includes(name))this.change(name)
    if(name.includes('gps'))this.nav.go(this.nav.places[0])
    this.settings.hud=!name.includes('clean');this.settings.gps=true
    this.traffic.frame=0;this.traffic.step(this.car,weather.rain,this.settings.traffic)
    this.ui.timer=0;this.shot=name
    for(let i=0;i<5;i++){
      this.render(1/60,{steer:0,lookX:0,lookY:0,brake:0,gas:0},false)
      await tick()
    }
    // A requested photograph must be ready to print immediately, even
    // when several lens settings are applied on the same animation tick.
    // Driving views keep the normal progressive cadence.
    const {taa}=stage.optics
    if(taa&&stage.optics.fx&&stage.optics.lens.active){
      for(let i=0;i<16&&!taa.locked;i++){
        stage.draw()
        await tick()
      }
    }
    return {state:name}
  }
}
function fail(err){
  console.error(err?.stack||err)
  window.loadError=err?.message||String(err)
  progress(100,'Unable to start · '+window.loadError)
  el('loader').classList.add('failed')
  document.body.classList.remove('starting')
  document.body.dataset.state='loading'
  el('retry').hidden=false
  el('retry').onclick=()=>location.reload()
}
try{new Langeais().load().catch(fail)}catch(e){fail(e)}
