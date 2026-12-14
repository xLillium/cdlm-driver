import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import * as T from 'three/webgpu'
import {Fn,uniform,cameraPosition,cameraViewMatrix,texture,texture3DLevel,vec2,vec3,vec4,
  dot,positionWorld,mix,smoothstep,pow,abs} from 'three/tsl'
import {compressed,tex} from './assets.js'
import {WaterView,channelBounds} from './water-view.js'
import {PlanarImage} from './planar.js'

export async function waterResources(){
  const [chop,banks,drops]=await Promise.all([
    tex('clapot',false),tex('greves',false,false),compressed('averses.bin',false,'textures/')
  ])
  const rings=new T.Data3DTexture(new Uint8Array(drops),192,192,32)
  rings.name='Ondes · averses'
  rings.format=T.RGFormat
  rings.minFilter=rings.magFilter=T.LinearFilter
  rings.wrapS=rings.wrapT=rings.wrapR=T.RepeatWrapping
  rings.needsUpdate=true
  chop.anisotropy=4
  return {chop,banks,rings}
}

const forward=new T.Vector3()
const normal=new T.Vector3(-RIVER_SLOPE,1,0).normalize()
const Y=new T.Vector3(0,1,0)
const planeOffset=-RIVER_LEVEL*normal.y

export class Loire {
  constructor(stage,net,kit){
    this.stage=stage;this.net=net
    this.image=new PlanarImage(stage,'Loire · reflet')
    this.time=uniform(0)
    this.level=uniform(new T.Vector2(RIVER_LEVEL,RIVER_SLOPE))
    this.kit=kit
    this.material=this.surface()
    this.stations=this.samples()
    this.view=new WaterView(net)
    this.lastWeather=-3
  }
  samples(){
    const net=this.net
    const list=[]
    // Sample the hydrographic envelope in 28 m cells. An approach on the
    // bank can see the river even if there is dry land beneath the camera.
    for(let j=0;j<net.depth;j+=14)for(let i=0;i<net.width;i+=14){
      if(net.water[i+j*net.width]!==1)continue
      const x=net.ox+i*2,z=net.oz+j*2
      list.push({x,z,h:RIVER_LEVEL,d:238,r:24,main:true})
    }
    for(const row of net.map.waters){
      if(row.name==='La Loire')continue
      if(row.openChannel){
        // A 300 m bank can be just around the corner but hidden. Use
        // small, overlapping clusters with their own exact water bounds.
        const boxes=channelBounds(row)
        const area=new T.Box3()
        for(const line of row.openChannel){
          for(let i=1;i<line.length;i++){
            const [a,b]=line[i-1],[u,v]=line[i]
            const count=Math.ceil(Math.hypot(u-a,v-b)/8)
            for(let j=0;j<count;j++){
              const x=a+(u-a)*(j+.5)/count,z=b+(v-b)*(j+.5)/count
              area.min.set(x-6,row.h-1,z-6)
              area.max.set(x+6,row.h+1,z+6)
              const bounds=boxes.filter(box=>area.intersectsBox(box)).map(box=>box.clone().intersect(area))
              if(bounds.length)list.push({x,z,h:row.h,d:17,r:9,bounds})
            }
          }
        }
        continue
      }
      const bounds=row.name==='La Roumer'?channelBounds(row):null
      for(const [x,z] of row.outer)list.push({x,z,h:row.h,d:bounds?14:81,r:9,bounds})
    }
    return list
  }
  surface(){
    const {chop,banks,rings}=this.kit
    const {image,time:t,level}=this
    const {rain,overcast,dusk,night}=this.stage.optics
    const surface=new T.MeshStandardNodeMaterial({side:T.DoubleSide,name:'Loire · eaux courantes'})
    const p=positionWorld.xz
    const depth=texture(banks,p.sub(vec2(-3500,1700)).div(vec2(6300,-1800))).rgb
    const onRiver=smoothstep(.03,.24,abs(positionWorld.y.sub(positionWorld.x.mul(RIVER_SLOPE).add(RIVER_LEVEL)))).oneMinus()
    const delta=cameraPosition.sub(positionWorld)
    const view=delta.normalize(),distance=delta.length()
    const current=Fn(()=>{
      const advect=p.add(vec2(t.mul(.656),t.mul(-.205)))
      const gust=texture(chop,advect.div(92)).b
      const drift=texture(chop,advect.div(vec2(24,18)).add(vec2(.127,t.mul(.017)))).rg.sub(.5)
      const swells=texture(chop,vec2(advect.x.add(advect.y.mul(.54)),advect.y.sub(advect.x.mul(.54))).div(9.56)
        .add(vec2(t.mul(.019),t.mul(.047)))).rg.sub(.5)
      const wave=texture(chop,p.div(3.42).add(vec2(t.mul(.076),t.mul(-.11)))).rg.sub(.5)
      const impact=texture3DLevel(rings,vec3(p.mul(.582),t.mul(1.405)),0).rg.sub(.502)
      const ripples=drift.mul(.224).add(swells.mul(.151)).add(wave.mul(.127))
      const force=gust.mul(.66).add(.656).mul(rain.mul(.72).add(1))
      const amplitude=force.mul(onRiver.mul(.51).add(.52))
      const fine=smoothstep(14,79,distance).oneMinus()
      return ripples.mul(amplitude).add(impact.mul(rain).mul(.319).mul(fine))
    })()
    const n=vec3(current.x.sub(RIVER_SLOPE),1,current.y).normalize()
    const facing=dot(n,view).clamp(0,1)
    const fresnel=pow(facing.oneMinus(),4.69).mul(.843).add(.045)
    surface.normalNode=cameraViewMatrix.mul(vec4(n,0)).xyz.normalize()
    surface.roughnessNode=rain.mul(.09).add(.179)
    // Reflected radiance is calculated from local scenery. Retain the
    // directional and sky lights for direct highlights and the deck shadow.
    surface.envNode=vec3(0)
    surface.colorNode=Fn(()=>{
      const shore=depth.r.mul(.68).add(depth.b.mul(.57)).clamp(0,1).mul(onRiver)
      const mud=mix(vec3(.016,.047,.05),vec3(.195,.146,.069),shore.mul(shore))
      const stream=mix(vec3(.024,.068,.052),mud,onRiver)
      return stream.mul(fresnel.mul(.89).oneMinus()).mul(.973)
    })()
    surface.emissiveNode=Fn(()=>{
      const h=level.x.add(level.y.mul(positionWorld.x))
      const ok=smoothstep(.103,.668,abs(h.sub(positionWorld.y))).oneMinus()
      const pearl=mix(vec3(.324,.44,.605),vec3(.815,.416,.20),dusk)
      const sky=pearl.mul(night.mul(.967).oneMinus()).mul(overcast.mul(.661).oneMinus())
      const d=distance.max(1.78)
      const slope=vec2(dot(current,vec2(view.z,view.x.negate())),dot(current,view.xz))
      const distortion=slope.mul(vec2(.205,.567)).mul(d.reciprocal().mul(4).add(.86))
      const rough=rain.mul(.835).add(.57)
      const reflected=image.sample(positionWorld,distortion,rough,sky)
      return mix(sky,reflected,ok).mul(fresnel).mul(vec3(.83,.907,.912))
    })()
    return surface
  }
  ready(){
    const {stage}=this
    const omit=this.omit=[]
    const far=this.vista=[]
    // Small rail equipment, paint, flower pots and individual blades cannot
    // resolve in a half-height ripple. Keep the deck and the terrain.
    for(const b of stage.batches){
      const o=b.obj
      if(b.bounds){
        if(b.layer==='vista')far.push(b)
        else omit.push(o)
      }else if(o.material===this.material||b.layer==='moulding'||b.layer==='hero'||b.layer==='edge'||b.layer==='decal'||
         b.layer==='street'||b.layer==='house'||o.name.startsWith('railway')||o.name.startsWith('enclosures'))omit.push(o)
    }
    for(const m of stage.woodland.parts)omit.push(m)
    for(const m of stage.plants?.meshes??[])omit.push(m)
    if(stage.player)omit.push(stage.player)
  }
  update(){
    const {stage,image}=this
    const {camera,quality}=stage
    this.time.value=stage.time
    const eye=camera.position
    camera.getWorldDirection(forward)
    let target=null,nearest=Infinity
    const c=Math.cos(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.max(camera.aspect,1))+.23)
    for(const row of this.stations){
      const dx=row.x-eye.x,dz=row.z-eye.z
      if(Math.abs(dx)>row.d||Math.abs(dz)>row.d||eye.y<=row.h+.017)continue
      const d=dx*dx+dz*dz
      if(d>nearest||d>row.d*row.d)continue
      const along=forward.x*dx+forward.z*dz+forward.y*(row.h-eye.y)
      if(along+row.r<c*Math.sqrt(d))continue
      if(!this.view.visible(camera,stage.frame,row))continue
      nearest=d;target=row
    }
    if(!target){image.strength.value=0;return}
    const h=target.h
    const main=target.main
    const low=quality==='performance',high=quality==='ultra'
    // Do not pay for both auxiliary cameras in one frame unless the view
    // changes abruptly (a cut, teleport, changed water level or weather).
    const interval=(low?6:high?2:3)+(stage.mirrorFrame===stage.frame?1:0)
    const weather=stage.dusk+stage.rain+stage.overcast+stage.hour*3
    const force=Math.abs(weather-this.lastWeather)>.156||this.level.value.x!==h||
      Math.abs(this.lastSun-stage.daylight.utc)>.125
    if(!force&&stage.frame-image.frame<interval&&image.strength.value&&
       !image.moved(3.4,.986))return
    this.level.value.set(h,main?RIVER_SLOPE:0)
    this.lastWeather=weather;this.lastSun=stage.daylight.utc
    image.render(main?normal:Y,main?planeOffset:-h,low?448:high?1024:736,pass=>{
      for(const obj of this.omit)pass.hide(obj)
      for(const b of this.vista){
        if(!b.obj.visible&&b.c.distanceToSquared(eye)<(b.r+1400)**2){
          pass.standIns.push(b.obj);b.obj.visible=true
        }
      }
      for(const l of stage.landmarks)pass.silhouette(l)
      const near=stage.woodland.far.near,prior=near.value
      near.value=0
      return ()=>{near.value=prior}
    })
  }
}
