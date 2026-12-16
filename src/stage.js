import {FrameBudget,REGION} from './frame-budget.js'
import sites from './landmarks.json'
import * as T from 'three/webgpu'
import {sunSplits} from './sun-splits.js'
import {groundRoofFixtures,repairRoofSeams} from './roof-seams.js'
import {fitHedges} from './foliage-craft.js'
import {clearEntrance} from './gateway.js'
import {transportOptions} from './transport.js'
import {pmremTexture,renderGroup,uniform} from 'three/tsl'
import {compressed,loadModel,materials,readBatches,releaseLandmarkCache,tex} from './assets.js'
import {Daylight} from './daylight.js'
import {ColourScript} from './colour-script.js'
import {ValleyLight,valleyFog} from './valley.js'
import {damp} from './math.js'
import {roadWater} from './weather.js'
import {Shower} from './shower.js'
import {PaintRain,paintTextures} from './vernis.js'
import {Mist} from './mist.js'
import {ShopLights,houseWindows} from './artisan.js'
import {Planting,stationCedars} from './planting.js'
import {Loire,waterResources} from './loire.js'
import {Wind} from './wind.js'
import {Woodland} from './woodland.js'
import {cloudField} from './atmosphere.js'
import {SUN_LAYER,alignSun,prepareLandmark,solarCasters} from './shadows.js'
import {STREET_LAYER,SurveySurface,SurveyRegion,assembleSurvey} from './survey.js'
import {assembleArchitecture,assembleDetails} from './architecture.js'
import {renderStorage} from './render-storage.js'
import {PassingLights} from './passing-lights.js'
import {streetLights} from './lamplight.js'
import {lightField,Skylight} from './skylight.js'
import {StreetVisibility} from './visibility.js'
import {Coachwork} from './coachwork.js'
import {windscreenReflection} from './dash-reflection.js'
import {reflectionOptions} from './vehicle-reflections.js'
import {reflectionGeometry} from './reflection-geometry.js'
import {solarSurvey} from './solar-survey.js'
import {installRuns} from './ranges.js'
import {WetStreet} from './wet-street.js'
import {heritageCraft} from './heritage-craft.js'
import {surveyCommerce,tailorCanvas} from './commerce-craft.js'
import {kioskDisplay,surveyCivic,trainFinish} from './civic-craft.js'
import {Optics} from './optics.js'

const V=T.Vector3
// All vertices of the surveyed layers are already in the map frame.
// Landmark transforms are baked into their world matrices on installation.
// Skip the whole immutable subtree on game, mirror and river renders.
class Survey extends T.Group {
  updateMatrixWorld(){}
}
export class Stage {
  budget=new FrameBudget()
  previousEye=new V()
  previousLook=new T.Quaternion()
  constructor(canvas,settings={}){
    this.canvas=canvas
    this.scene=new T.Scene()
    this.scene.matrixAutoUpdate=false
    this.survey=new Survey()
    this.survey.name='Langeais · survey'
    this.scene.add(this.survey)
    solarCasters(this.scene)
    solarCasters(this.survey)
    this.lastTilePosition=new V(Infinity,Infinity,Infinity)
    this.camera=new T.PerspectiveCamera(58,1,.12,3800)
    this.camera.layers.enable(STREET_LAYER)
    this.scene.add(this.camera)
    this.renderer=new T.WebGPURenderer({canvas,antialias:true,alpha:false,
      forceWebGL:settings.webgl||false,reversedDepthBuffer:!settings.logDepth,trackTimestamp:settings.timings===true})
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=1.04
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.info.autoReset=false
    this.quality=settings.quality??'high'
    this.rain=0;this.overcast=0;this.wetness=0;this.hour=0;this.dusk=0;this.time=0;this.frame=0
    this.daylight=new Daylight()
    this.colour=new ColourScript().at(this.daylight,0)
    this.sunVector=this.daylight.sun.clone()
    this.batches=[];this.landmarks=[]
    this.focus=new V()
    this.sunSurvey=settings.sunSurvey
    this.inspectDetails=settings.inspectDetails
    this.resident=!settings.packIndices
    this.resize()
  }
  async init(){
    const [,volume]=await Promise.all([this.renderer.init(),cloudField()])
    this.backend=this.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2'
    this.transport=transportOptions(this.backend,this.renderer)
    this.reflections=reflectionOptions(this.backend)
    renderStorage(this.renderer.backend)
    // Keep shader-written log depth on implementations without clip control.
    // Reversed 32-bit floating depth lets the GPU reject hidden fragments
    // before shading, even with the near cockpit glass and distant hills.
    this.renderer.logarithmicDepthBuffer=!this.renderer.reversedDepthBuffer
    this.resize()
    this.sun=new T.DirectionalLight(0xffe6c6,3.55)
    this.sun.castShadow=true
    this.sun.shadow.mapSize.setScalar(this.quality==='ultra'?4096:2048)
    Object.assign(this.sun.shadow.camera,{near:3,far:300,left:-64,right:64,bottom:-64,top:64})
    this.sun.shadow.camera.layers.set(SUN_LAYER)
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.bias=-.00022
    this.sun.shadow.normalBias=.027
    this.sun.shadow.radius=2
    this.splits=sunSplits(this)
    this.scene.add(this.sun,this.sun.target)
    this.hemisphere=new T.HemisphereLight(0xe4eeff,0xd4b68b,1.08)
    this.air=new ValleyLight(volume.lut)
    this.scene.fogNode=valleyFog(this,this.air)
    this.optics=new Optics(this,volume,this.sunVector)
    this.ambientGain=uniform(.80).setGroup(renderGroup)
    if(this.backend==='WebGPU'){
      const [{SkyIBL}]=await Promise.all([import('./sky-ibl.js'),this.optics.prepare()])
      // The colour script still meters the bounce and small proxy captures.
      // The live probe owns the entire sky contribution on the main scene.
      this.skyIBL=new SkyIBL(this)
      this.scene.environmentNode=this.skyIBL.environment
    }else{
      const sky=await tex('touraine',true,false)
      sky.mapping=T.EquirectangularReflectionMapping
      this.scene.add(this.hemisphere)
      this.scene.backgroundRotation.y=2.27
      this.scene.environmentRotation.y=2.27
      this.scene.environment=sky
      this.scene.environmentNode=pmremTexture(sky).mul(this.ambientGain)
    }
  }
  async palette(net){
    const [palette,water,field,lamps,paint]=await Promise.all([
      materials(!!net.map.enclosures),waterResources(),lightField(net),streetLights(this.backend==='WebGPU'?this.optics.night:null),
      this.player&&compressed('vernis.bin',false,'textures/')
    ])
    this.mats=palette
    this.water=new Loire(this,net,water)
    this.mats.river=this.water.material
    this.lamps=lamps
    this.passing=new PassingLights(this,net)
    if(this.backend!=='WebGPU')this.mats.facades=houseWindows(this.mats.facades,lamps)
    this.skylight=new Skylight(this,field)
    this.wetStreet=new WetStreet(this)
    this.shower=new Shower(this,net)
    if(paint){
      this.paintRain=new PaintRain(paintTextures(paint))
      this.paintRain.reset(this.rain)
    }
    this.mist=new Mist(this)
    return this.mats
  }
  async world(net,early={},progress){
    const pause=async(value,what)=>{
      if(!progress)return
      progress(value,what)
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
    }
    const palette=this.palette(net)
    const load=async file=>this.batches.push(...await readBatches(file,palette,net,early[file]))
    this.wind=new Wind()
    this.woodland=new Woodland(this,net)
    if(net.map.enclosures)this.plants=new Planting(this)
    if(this.backend==='WebGPU'){
      const {Practicals}=await import('./night-craft.js')
      this.practicals=new Practicals(this,net.map)
    }
    this.shops=new ShopLights(this.practicals)
    const places=[...sites,...(net.map.quarters??[])].filter(q=>!q.requires||net.map[q.requires])
    let assembled=0
    // Load the WebGPU surface shaders alongside their survey archives.
    // The fallback never constructs these receivers or the live probe.
    const [surfaces]=await Promise.all([
      this.skyIBL?Promise.all([
        import('./streetscape-craft.js'),import('./road-craft.js'),import('./plaza-craft.js'),
        import('./town-craft.js'),import('./residential-craft.js'),import('./landscape-craft.js')
      ]):null,
      this.plants&&load('enclosures'),this.plants?.init(),
      net.map.highwayScene&&load('autoroute'),
      ...places.map(async q=>{
        await this.landmark(q.asset,q.position,q.yaw??0,q.range)
        progress?.(18+Math.round(++assembled/places.length*14),'Setting the château and bridge in place')
      }),
      load('land'),load('roadwork'),load('houses'),load('valley'),load('railway'),this.woodland.init()
    ])
    // Both the ground material and the tree batches now exist. Register
    // the grass before the river, mirrors and site bindings take their lists.
    let commerce
    if(surfaces){
      const [{dressStreetscape},{dressStreets},{dressPlazas},{dressTown},{dressResidential},{dressLandscape}]=surfaces
      repairRoofSeams(this.batches)
      const seams=[]
      const roofs=groundRoofFixtures(this.batches,(a,b,grade)=>seams.push([a,b,grade]))
      const hedges=fitHedges(this)
      for(const site of this.landmarks)this.practicals.survey(site)
      await this.practicals.install(net)
      commerce=surveyCommerce(this)
      this.streetscape=dressStreetscape(this,net)
      const streets=dressStreets(this,net)
      this.plazas=dressPlazas(this,net,streets)
      await dressTown(this,net)
      this.residential=dressResidential(this,net,seams)
      Object.assign(this.residential,{roofs,hedges})
      this.landscape=dressLandscape(this,net,streets)
      this.water.inlandSurvey()
      this.woodland.groundCover()
    }
    await pause(34,'Mapping reflections')
    const proxies=this.resident&&this.player?reflectionGeometry(this):null
    await pause(38,'Joining streets and façades')
    this.surfaces=assembleSurvey(this.survey,this.batches)
    await pause(41,'Fitting windows and stonework')
    if(commerce){
      commerce.civic=surveyCivic(this,net)
      this.railTraffic=net.railTraffic
    }
    const heritage=this.backend==='WebGPU'?heritageCraft(this,net,commerce):null
    this.architecture=assembleArchitecture(this.survey,this.landmarks,this.inspectDetails,heritage?.dress,commerce?.civic.names)
    this.details=assembleDetails(this.survey,this.landmarks,this.inspectDetails==='details',commerce)
    this.practicals?.dress(this)
    heritage?.bake()
    releaseLandmarkCache()
    await pause(45,'Tracing sightlines')
    this.visibility=new StreetVisibility(this)
    // Mirror, river and street select different triangles but can all
    // reuse the same surveyed index buffers, including the distant crowns.
    this.views=this.survey.children.filter(o=>o instanceof SurveySurface&&!o.castShadow)
    // The small inland index is dynamic. Keep it off the static material
    // binding path so each draw sees the latest planar camera and current.
    const resident=this.views.filter(mesh=>mesh.material!==this.water.inland)
    this.resident=this.resident&&installRuns(this.renderer.backend,resident)
    if(this.resident)this.practicals?.clustered.occluders(resident)
    await pause(48,'Casting shadows')
    if(this.resident&&this.sunSurvey!=='off')this.solar=solarSurvey(this,this.sunSurvey==='inspect')
    this.region=new SurveyRegion(this.surfaces,this.solar?.combined)
    if(this.resident&&proxies)this.coach=new Coachwork(this,proxies)
    if(this.coach&&this.reflections.dash)this.screenReflection=windscreenReflection(this)
    if(this.backend==='WebGPU')this.player?.installRiveCraft?.(this)
    this.paintRain?.install(this)
    this.water.ready()
  }
  async landmark(name,position,yaw=0,distance=450){
    const [high,low]=await Promise.all([
      loadModel('landmark_'+name),distance>0?loadModel('landmark_'+name+'_lod'):null
    ])
    for(const obj of [high,low]){
      if(!obj)continue
      obj.rotation.y=yaw
      obj.position.set(...position)
      obj.updateMatrixWorld(true)
    }
    // Resolve display glass and the globe lanterns by material, including
    // newly authored neighbourhoods registered by the map generator.
    let streetMaterials=false
    high.traverse(o=>{
      if(o.isMesh&&/ \| (Vitrine|Lampes|Nuit|Piece|Type|Veille|Logis)$/.test(o.material?.name))streetMaterials=true
    })
    if(streetMaterials)await this.shops.wire(high)
    if(this.backend==='WebGPU'){
      if(name==='parvis'){
        kioskDisplay(high)
        this.cedarPads=stationCedars(high)
        if(low)stationCedars(low,true)
      }
      tailorCanvas(name,high)
      if(name==='office')clearEntrance(high)
    }
    const box=new T.Box3().setFromObject(high)
    for(const obj of [high,low]){
      if(!obj)continue
      prepareLandmark(obj)
      this.survey.add(obj)
    }
    this.landmarks.push({name,high,low,distance,box})
  }
  resize(){
    const w=innerWidth,h=innerHeight
    const scale=this.quality==='ultra'?1.5:this.quality==='high'?1:.76
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,scale))
    this.renderer.setSize(w,h,false)
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
  }
  resetTime(weather){
    this.invalidate=true
    this.optics?.taa?.reset()
    if(this.skyIBL)this.optics.atmosphere.progress=-1
    this.overcast=weather.overcast??weather.rain??0
    const sky=this.daylight.reset(weather)
    this.hour=sky.hour;this.dusk=sky.dusk
  }
  advanceWeather(dt,weather){
    this.rain=damp(this.rain,weather.rain,1.4,dt)
    this.overcast=damp(this.overcast,weather.overcast??weather.rain,1.4,dt)
    const sky=this.daylight.step(dt,weather)
    this.hour=sky.hour;this.dusk=sky.dusk
    this.wetness=roadWater(this.wetness,this.rain,this.hour,this.dusk,dt)
  }
  update(dt,focus,weather,driving=true,cut=false){
    // The railway loads concurrently with the town. Both are present
    // before the first simulation tick, even on a cold download.
    if(this.railTraffic?.train){
      this.railTraffic.train.installCivic(this,trainFinish)
      this.railTraffic=null
    }
    // Include the atmosphere, mirrors and reflection passes in frame totals.
    this.renderer.info.reset()
    this.inFrame=true
    this.advanceWeather(dt,weather)
    const {sun,hemisphere,hour,dusk,daylight:sky,rain,overcast:cover,wetness:wet}=this
    const day=1-hour
    this.time+=dt;this.frame++
    const {camera,budget}=this
    const light=sky.lunar?sky.moon:sky.sun
    const stream=driving&&dt>0&&this.backend==='WebGPU'
    // Cuts require a coherent set of maps before the new view is shown.
    // Stationary prints and replayed draws retain their normal exact cadence.
    const jumped=this.invalidate||cut||this.focus.distanceToSquared(focus)>8**2||
      this.previousEye.distanceToSquared(camera.position)>12**2||
      Math.abs(this.previousLook.dot(camera.quaternion))<.96||
      this.sunVector.distanceToSquared(light)>.064**2||
      Math.abs(this.lastRain-rain)>.24||Math.abs(this.lastCover-cover)>.24
    budget.begin(stream&&this.transport.reuse,this.backend==='WebGPU'&&(jumped||!!this.streaming&&!stream))
    this.streaming=stream;this.invalidate=false
    this.lastRain=rain;this.lastCover=cover
    this.previousEye.copy(camera.position);this.previousLook.copy(camera.quaternion)
    this.focus.copy(focus)
    this.sunVector.copy(light)
    alignSun(sun,this.sunVector,focus)
    if(!budget.live&&!this.transport.stagger)this.splits?.update(this.sunVector,focus)
    this.colour.at(sky,cover).apply(sun,hemisphere,this.ambientGain)
    this.air.update(sky,cover,rain,this.skylight.access,this.camera.position)
    this.lamps.strength.value=hour+dusk*.29+rain*day*.21
    this.skylight.update()
    this.optics.update()
    this.shower.update(dt)
    if(wet!==this.lastWet){
      this.lastWet=wet
      this.mats.ground.userData.wet.value=wet
      this.mats.ground.roughness=.963-wet*.238
      this.mats.road.roughness=.97-wet*.62
      this.mats.road.color.setScalar(1-wet*.40)
      this.mats.paving.roughness=.85-wet*.52
      this.mats.paving.color.setScalar(1-wet*.31)
      this.mats.calade.roughness=.91-wet*.56
      this.mats.calade.color.setScalar(1-wet*.34)
      this.mats.ruban.roughness=.96-wet*.61
      this.mats.ruban.color.setScalar(1-wet*.39)
      this.mats.fonte.roughness=.91-wet*.53
      this.mats.fonte.color.setScalar(1-wet*.27)
      this.mats.cobbles.roughness=.91-wet*.57
      this.mats.sidewalk.roughness=.91-wet*.48
      this.mats.parking.roughness=.92-wet*.53
      this.mats.stripe.roughness=.89-wet*.55
      this.mats.repair.roughness=.94-wet*.63
      this.mats.repair.color.setScalar(7.85-wet*3.1)
    }
    // Nothing changes membership while stationary or turning in place.
    if((this.lastTileQuality!==this.quality||this.lastTilePosition.distanceToSquared(focus)>.64)&&budget.claim(REGION)){
      this.lastTilePosition.copy(focus)
      this.lastTileQuality=this.quality
      this.region.update(focus,this.quality==='performance'?.65:this.quality==='ultra'?1.32:1)
    }
    this.wind.update(this,dt)
    this.woodland.update(focus,stream)
    this.parking?.update(focus,195,this.quality==='performance'?35:58)
    this.plants?.update(focus)
    if(this.backend==='WebGPU'){
      this.streetscape.update(this.camera.position)
      this.plazas.update(this.camera.position)
      this.landscape.update(this.camera.position)
      this.residential.update(this.camera.position)
    }
    this.shops.update(this)
    this.practicals?.update(this.camera.position)
    for(const l of this.landmarks){
      const d=l.box.distanceToPoint(focus)
      const range=this.quality==='ultra'?l.distance:l.distance*(this.quality==='performance'?.48:.734)
      const show=!l.low||d<range
      if(show!==l.high.visible)this.visibility.sites++
      l.high.visible=show
      if(l.low)l.low.visible=!l.high.visible && d<2000
    }
    this.tableService?.(this.camera.position)
  }
  draw(){
    if(!this.inFrame){
      this.renderer.info.reset()
      // A caller replaying a completed simulation sample owns the full
      // graph, including forced reflection captures for timestamp queries.
      this.budget.begin(false)
    }
    this.inFrame=false
    this.coach?.update()
    this.water.update()
    if(this.budget.live||this.transport.stagger)this.splits?.update(this.sunVector,this.focus,
      this.mirrorFrame===this.frame||this.water.image.frame===this.frame||this.coach?.captureFrame===this.frame)
    this.visibility?.update(this.camera)
    this.practicals?.clustered.update()
    this.optics.render()
  }
  get stats(){
    const i=this.renderer.info
    return {backend:this.backend,calls:i.render.drawCalls,tris:i.render.triangles,
      geometries:i.memory.geometries,textures:i.memory.textures,programs:i.memory.programs,
      vramMB:Math.round(i.memory.total/1048576)}
  }
}
