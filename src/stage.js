import sites from './landmarks.json'
import * as T from 'three/webgpu'
import {pmremTexture,renderGroup,uniform} from 'three/tsl'
import {compressed,loadModel,materials,readBatches,releaseLandmarkCache,tex} from './assets.js'
import {Daylight} from './daylight.js'
import {damp} from './math.js'
import {roadWater} from './weather.js'
import {Shower} from './shower.js'
import {PaintRain,paintTextures} from './vernis.js'
import {Mist} from './mist.js'
import {ShopLights,houseWindows} from './artisan.js'
import {Planting} from './planting.js'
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
import {reflectionGeometry} from './reflection-geometry.js'
import {solarSurvey} from './solar-survey.js'
import {installRuns} from './ranges.js'
import {WetStreet} from './wet-street.js'
import {Optics} from './optics.js'

const V=T.Vector3
// All vertices of the surveyed layers are already in the map frame.
// Landmark transforms are baked into their world matrices on installation.
// Skip the whole immutable subtree on game, mirror and river renders.
class Survey extends T.Group {
  updateMatrixWorld(){}
}
export class Stage {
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
    this.sunVector=this.daylight.sun.clone()
    this.batches=[];this.landmarks=[]
    this.focus=new V()
    this.sunSurvey=settings.sunSurvey
    this.inspectDetails=settings.inspectDetails
    this.resident=!settings.packIndices
    this.resize()
  }
  async init(){
    const [,sky,volume]=await Promise.all([this.renderer.init(),tex('touraine',true,false),cloudField()])
    this.backend=this.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2'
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
    this.scene.add(this.sun,this.sun.target)
    this.hemisphere=new T.HemisphereLight(0xe4eeff,0xd4b68b,1.08)
    this.scene.add(this.hemisphere)
    this.scene.fog=new T.FogExp2(0xd0d5d6,.0011)
    sky.mapping=T.EquirectangularReflectionMapping
    this.optics=new Optics(this,volume,this.sunVector)
    this.scene.backgroundRotation.y=2.27
    this.scene.environmentRotation.y=2.27
    this.scene.environment=sky
    // Scene environmentIntensity is resolved per material in Three. A
    // changing sky would dirty the property block on every static surface.
    // Instead apply the exposure to the shared prefiltered environment.
    this.ambientGain=uniform(.80).setGroup(renderGroup)
    this.scene.environmentNode=pmremTexture(sky).mul(this.ambientGain)
  }
  async palette(net){
    const [palette,water,field,lamps,paint]=await Promise.all([
      materials(!!net.map.enclosures),waterResources(),lightField(net),streetLights(),
      this.player&&compressed('vernis.bin',false,'textures/')
    ])
    this.mats=palette
    this.water=new Loire(this,net,water)
    this.mats.river=this.water.material
    this.lamps=lamps
    this.passing=new PassingLights(this,net)
    this.mats.facades=houseWindows(this.mats.facades,lamps)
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
    this.shops=new ShopLights()
    const places=[...sites,...(net.map.quarters??[])].filter(q=>!q.requires||net.map[q.requires])
    let assembled=0
    await Promise.all([
      this.plants&&load('enclosures'),this.plants?.init(),
      net.map.highwayScene&&load('autoroute'),
      ...places.map(async q=>{
        await this.landmark(q.asset,q.position,q.yaw??0,q.range)
        progress?.(18+Math.round(++assembled/places.length*14),'Setting the château and bridge in place')
      }),
      load('land'),load('roadwork'),load('houses'),load('valley'),load('railway'),this.woodland.init()
    ])
    await pause(34,'Mapping reflections')
    const proxies=this.resident&&this.player?reflectionGeometry(this):null
    await pause(38,'Joining streets and façades')
    this.surfaces=assembleSurvey(this.survey,this.batches)
    await pause(41,'Fitting windows and stonework')
    this.architecture=assembleArchitecture(this.survey,this.landmarks,this.inspectDetails)
    this.details=assembleDetails(this.survey,this.landmarks,this.inspectDetails==='details')
    releaseLandmarkCache()
    await pause(45,'Tracing sightlines')
    this.visibility=new StreetVisibility(this)
    // Mirror, river and street select different triangles but can all
    // reuse the same surveyed index buffers, including the distant crowns.
    this.views=this.survey.children.filter(o=>o instanceof SurveySurface&&!o.castShadow)
    this.resident=this.resident&&installRuns(this.renderer.backend,this.views)
    await pause(48,'Casting shadows')
    if(this.resident&&this.sunSurvey!=='off')this.solar=solarSurvey(this,this.sunSurvey==='inspect')
    this.region=new SurveyRegion(this.surfaces,this.solar?.combined)
    if(this.resident&&proxies)this.coach=new Coachwork(this,proxies)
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
      if(o.isMesh&&/ \| (Vitrine|Lampes|Nuit|Piece|Type)$/.test(o.material?.name))streetMaterials=true
    })
    if(streetMaterials)this.shops.wire(high)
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
  update(dt,focus,weather){
    // Include the atmosphere, mirrors and reflection passes in frame totals.
    this.renderer.info.reset()
    this.inFrame=true
    this.advanceWeather(dt,weather)
    const {sun,hemisphere,scene,hour,dusk,daylight:sky,rain,overcast:cover,wetness:wet}=this
    const day=1-hour
    this.time+=dt;this.frame++
    this.focus.copy(focus)
    this.sunVector.copy(sky.lunar?sky.moon:sky.sun)
    alignSun(sun,this.sunVector,focus)
    if(sky.lunar){
      sun.intensity=.27*sky.beam*(1-cover*.62)
      sun.color.setRGB(.42,.651,1)
    }else{
      // Normalize the clear beam to the reference morning. Preserve the
      // measured spectral falloff toward the horizon, with a warmer grade.
      const {x,y,z}=sky.direct
      const strength=1.10*x
      const unit=1/Math.max(.0001,strength)
      sun.intensity=3.82*sky.beam*(1-cover*.91)*(1+sky.warm*.38)*strength
      sun.color.setRGB(1,y*(1.074-.206*sky.warm)*unit,z*(1.073-.427*sky.warm)*unit)
    }
    const {fill,blue,red}=sky
    hemisphere.intensity=.173+(.487-.086*dusk+cover*.31)*fill
    hemisphere.color.setRGB(.775-.39*hour-.136*blue,.855-.276*hour-.058*blue,1)
    hemisphere.groundColor.setRGB(.658-.336*hour,.468-.107*hour,.258+.167*hour)
    this.ambientGain.value=.149+(.591-.068*dusk)*fill
    scene.fog.color.setRGB(.545+.261*dusk+.17*red-.282*blue,.65-.162*dusk-.082*red-.17*blue,.79-.395*dusk+.16*blue)
      .multiplyScalar((1-.52*cover)*(.044+.956*fill))
    scene.fog.density=.00063+cover*.00051+rain*.00080+hour*.00063+dusk*.00027
    this.lamps.strength.value=hour+dusk*.29+rain*day*.21
    this.skylight.update()
    this.optics.update()
    this.shower.update(dt)
    this.mats.ground.userData.wet.value=wet
    this.mats.ground.roughness=.963-wet*.238
    this.mats.road.roughness=.97-wet*.62
    this.mats.road.color.setScalar(1-wet*.40)
    this.mats.paving.roughness=.85-wet*.52
    this.mats.paving.color.setScalar(1-wet*.31)
    this.mats.cobbles.roughness=.91-wet*.57
    this.mats.sidewalk.roughness=.91-wet*.48
    this.mats.parking.roughness=.92-wet*.53
    this.mats.stripe.roughness=.89-wet*.55
    this.mats.repair.roughness=.94-wet*.63
    this.mats.repair.color.setScalar(7.85-wet*3.1)
    // Nothing changes membership while stationary or turning in place.
    if(this.lastTileQuality!==this.quality||this.lastTilePosition.distanceToSquared(focus)>.64){
      this.lastTilePosition.copy(focus)
      this.lastTileQuality=this.quality
      this.region.update(focus,this.quality==='performance'?.65:this.quality==='ultra'?1.32:1)
    }
    this.wind.update(this,dt)
    this.woodland.update(focus)
    this.parking?.update(focus,195,this.quality==='performance'?35:58)
    this.plants?.update(focus)
    this.shops.update(this)
    for(const l of this.landmarks){
      const d=l.box.distanceToPoint(focus)
      const range=this.quality==='ultra'?l.distance:l.distance*(this.quality==='performance'?.48:.734)
      const show=!l.low||d<range
      if(show!==l.high.visible)this.visibility.sites++
      l.high.visible=show
      if(l.low)l.low.visible=!l.high.visible && d<2000
    }
  }
  draw(){
    if(!this.inFrame)this.renderer.info.reset()
    this.inFrame=false
    this.coach?.update()
    this.water.update()
    this.visibility?.update(this.camera)
    this.optics.render()
  }
  get stats(){
    const i=this.renderer.info
    return {backend:this.backend,calls:i.render.drawCalls,tris:i.render.triangles,
      geometries:i.memory.geometries,textures:i.memory.textures,programs:i.memory.programs,
      vramMB:Math.round(i.memory.total/1048576)}
  }
}
