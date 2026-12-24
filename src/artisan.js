import * as T from 'three/webgpu'
import {tex} from './assets.js'
import {Upstairs,roomTint} from './interiors.js'
import {shellHit} from './vehicle-reflections.js'
import {SKY_PEAK} from './sky-craft.js'
import {Fn,If,vec2,vec3,vec4,texture,uniformArray,normalMap,dFdx,dFdy,fwidth,positionWorld,cameraPosition,normalWorldGeometry,
  dot,uv,attribute,diffuseColor,smoothstep,mix,normalWorld,reflect,equirectUV,cubeTexture} from 'three/tsl'

// PBR glazing looks into modelled rooms. Only purpose-built bulbs and a
// subset of the upstairs windows light up, leaving the shutters opaque.
export class ShopLights {
  sources = []
  constructor(practicals){
    this.upstairs=new Upstairs(practicals?.night)
    this.optical=!!practicals
  }
  async wire(model) {
    const panes=[]
    model.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      const key=m.name.split(' | ').at(-1)
      m.side=T.DoubleSide
      if(key==='Logis'||key==='Veille')panes.push(o)
      if(key==='Patine')o.material=limestone(m)
      if(key==='Vitrine'){
        m.transparent=true
        m.opacity=.235
        m.depthWrite=false
        m.metalness=.29
        m.roughness=.08
        m.envMapIntensity=1.84
        // Survey vitrines are single sheets. Avoid submitting both the
        // back and front pass for the same two-sided transparent draw.
        if(this.optical)m.forceSinglePass=true
        o.castShadow=false
        o.renderOrder=2
      }
      if(key==='Type'){
        m.alphaTest=.39
        m.map.anisotropy=12
        o.castShadow=false
        m.side=T.DoubleSide
      }
      if(['Tuffeau','Enduit','Mineral'].includes(key))m.color.multiplyScalar(1.23)
      if(['Lampes','Nuit','Piece'].includes(key)){
        m.emissive.setHex(key==='Lampes'?0xffd096:key==='Nuit'?0xffb86a:0xe8934d)
        this.sources.push([m,key==='Lampes'?3.45:key==='Nuit'?.358:.131,key==='Lampes'?.37:.007])
      }
      if(key==='Iron')m.side=T.DoubleSide
    })
    if(panes.length){
      const [atlas,reflection]=await Promise.all([tex('logis',true,false),tex('reflets',false,false)])
      atlas.anisotropy=reflection.anisotropy=1
      for(const pane of panes)this.upstairs.paint(pane,atlas,reflection)
    }
  }
  update(stage) {
    const t=Math.min(1,stage.hour+.36*stage.dusk+.28*stage.rain)
    this.upstairs.update(stage,t)
    for(const [m,p,base] of this.sources)m.emissiveIntensity=base+p*t
  }
}

// The long cuts and rain marks are unique to each elevation. Reuse the
// red and green channels of the small roughness tile for close-range
// pigment and grain, so this stays at the usual three surface samples.
function limestone(source){
  const m=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,source)
  m.map=m.normalMap=m.metalnessMap=m.roughnessMap=null
  m.color.setScalar(1.16)
  const q=uv()
  const grit=texture(source.roughnessMap,q.mul(vec2(38,19)))
  // Grain breaks the edge of fresh lime at arm’s length. Take derivatives
  // on the continuous wall to avoid blurring it or shimmering when moving.
  const grain=grit.rg.sub(vec2(.487,.785))
  const st=q.add(grain.mul(vec2(2.4/4096,2.4/2048)))
  const base=texture(source.map,st).grad(dFdx(q),dFdy(q))
  const finish=texture(source.normalMap,q)
  // Honey blocks beside grey-ivory ones. The bake supplies the block tone,
  // two long world waves decide which way each part of a wall leans.
  const tone=base.g.sub(.5).mul(2.1).clamp(-.5,.5)
  const lean=dot(positionWorld,vec3(.431,.273,-.529)).sin().mul(.55)
    .add(dot(positionWorld,vec3(-.117,.683,.171)).sin().mul(.45))
  const hue=vec3(.105,.03,-.12).mul(lean.add(tone.mul(.8))).add(tone.mul(.34))
  const crevice=smoothstep(.035,.21,finish.rg.sub(.5).length())
  m.colorNode=vec4(base.rgb.mul(grain.x.mul(.89).add(1)).mul(hue.add(1))
    .mul(crevice.mul(-.3).add(1)).mul(m.color.r),1)
  m.aoNode=crevice.mul(-.42).add(1)
  m.roughnessNode=grit.g
  m.metalness=0
  const porous=vec3(finish.rg.sub(.5).mul(1.24).add(.5).add(grain.mul(.397)),finish.b)
  m.normalNode=normalMap(porous,vec2(source.normalScale.x,source.normalScale.y))
  return m
}

function joineryMap(pixels){
  const w=1024,h=1536
  const map=new T.DataTexture(pixels,w,h)
  map.name='Langeais · menuiserie'
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// Intersect a single box across all the lights of a sash. The five
// interior faces and the three transparent planes use the same metre
// frame and day/night exposures as the modelled upstairs apartments.
function throughGlass(stage,atlas,joinery,local,size,row,seed,style,eye){
  const door=row.equal(1),shop=row.greaterThanEqual(3)
  const n=normalWorldGeometry
  const inward=vec2(dot(eye.xz,vec2(n.z,n.x.negate())),eye.y).negate()
  const slope=inward.div(dot(n,eye).abs().max(.025))
  const half=vec2(shop.select(size.x.mul(.5).add(.38),1.88),shop.select(2,1.57))
  const aperture=vec2(local.x,local.y.oneMinus()).sub(.5).mul(size)
  const origin=aperture.add(vec2(0,door.select(-.35,shop.select(-.24,.06))))
  const travel=half.sub(origin.mul(slope.sign())).div(slope.abs().max(.0001))
  const depth=travel.x.min(travel.y).min(3.12).max(0)
  const project=z=>origin.add(slope.mul(z)).div(half.mul(2)).add(.5)
  const end=project(depth),z=depth.div(3.12)
  const back=depth.greaterThanEqual(3.12),side=travel.x.lessThan(travel.y)
  const page=back.select(0,side.select(slope.x.lessThan(0).select(1,2),slope.y.greaterThan(0).select(3,4)))
  const hit=back.select(end,side.select(vec2(z,end.y),vec2(end.x,z)))
  const {night,dusk,rain}=stage.optics
  const day=night.oneMinus().mul(dusk.mul(-.40).add(1)).mul(rain.mul(-.32).add(1))
  const lit=seed.lessThan(.305).select(seed.mul(1.78).add(.63),0)
  const glow=stage.lamps.strength.mul(shop.select(1.24,lit))
  const tint=mix(vec3(1),shop.select(mix(vec3(1,1.1,1.14),vec3(.93,1.29,1.62),seed),
    roomTint(seed.mul(17.37).fract())),night)
  const room=shop.select(seed.mul(3).floor(),seed.mul(37.13).fract().mul(8).floor())
  const read=(index,xy,continuous)=>{
    const dx=dFdx(continuous),dy=dFdy(continuous)
    const mip=dot(dx,dx).max(dot(dy,dy)).mul(240**2).max(1).log2().mul(.5).min(3)
    const at=vec2(index,room.negate().add(7)).add(xy.clamp(0,1).mul(240/256).add(8/256)).div(vec2(16,8))
    const sun=texture(atlas,at).level(mip)
    const lamp=texture(atlas,at.add(vec2(.5,0))).level(mip)
    return vec4(sun.rgb.mul(day.mul(.26).add(.006)).add(lamp.rgb.mul(glow).mul(tint)),sun.a)
  }
  const roomLight=read(page,hit,vec3(end,z)).rgb.toVar()
  function layer(index,d,xy,amount){
    const sample=read(index,xy,xy)
    const edge=xy.sub(.5).abs()
    const mask=smoothstep(.49,.5,edge.x.max(edge.y)).oneMinus().mul(depth.greaterThan(d).select(amount,0))
    roomLight.assign(mix(roomLight,sample.rgb,mask.mul(sample.a)))
  }
  layer(5,1.9,project(1.9),1)
  layer(6,.904,project(.904),1)
  const drapes=aperture.add(slope.mul(.115)).div(size.mul(.86)).add(.5)
  layer(7,.115,drapes,shop.or(door).or(style.mod(5).equal(0)).select(0,1))
  If(shop,()=>{
    const id=row.sub(3).mul(4).add(style)
    const delta=slope.mul(vec2(1,-1)).div(size)
    const q=local.add(delta.mul(.48))
    const xy=vec2(q.x.sub(.5).abs().sub(.118).div(.344),q.y.sub(.405).div(.412))
    const kind=id.equal(5).select(1,id.equal(7).or(id.equal(14)).select(0,id.mod(3).mul(1.5).round()))
    const page=vec2(kind,q.x.lessThan(.5).select(0,1))
    const address=page.add(xy.clamp(0,1)).mul(vec2(.25,.125)).add(vec2(0,.75))
    const card=texture(joinery,address).grad(dFdx(q).mul(vec2(.727,.303)),dFdy(q).mul(vec2(.727,.303)))
    const edge=xy.sub(.5).abs()
    const inside=smoothstep(.486,.5,edge.x.max(edge.y)).oneMinus()
    const office=id.equal(16).or(id.equal(20)).or(id.equal(27))
    const mask=depth.greaterThan(.48).and(office.not()).select(inside.mul(card.a).mul(.48),0)
    const warm=vec3(1,.74,.46).mul(glow.mul(.56).add(.24)).mul(tint)
    const drop=q.y.sub(.317).max(0)
    const axis=q.x.mul(6).fract().sub(.5).div(drop.mul(1.23).add(.21))
    const wash=axis.pow2().add(1).reciprocal().mul(smoothstep(.03,.54,drop).oneMinus())
    const display=warm.mul(mix(1,wash.mul(1.35).add(.58),night))
    roomLight.assign(mix(roomLight.mul(.69),card.rgb.pow2().mul(display),mask))
    // Pendant lamps hang deeper than the counter, below the transom.
    const lamp=local.add(delta.mul(.89))
    const spot=vec2(lamp.x.mul(6).fract().sub(.5),lamp.y.sub(.317).mul(15))
    const lit=smoothstep(.09,.17,spot.length()).oneMinus().add(dot(spot,spot).mul(-14).exp().mul(.36))
    const visible=depth.greaterThan(.89).and(lamp.x.sub(.5).abs().lessThan(.49))
    roomLight.addAssign(warm.mul(visible.select(lit,0)).mul(1.75))
  })
  const clear=shop.select(vec2(.47,.278),vec2(.401,.447))
  const edge=clear.sub(local.sub(vec2(.5,shop.select(.505,.5))).abs()).mul(size)
  const reveal=smoothstep(0,.134,edge.x.min(edge.y)).mul(.69).add(.31)
  return roomLight.mul(reveal)
}

// The opposite frontage, on a plane across a 7.5 m street. Storeys and
// bays give a pane something to reflect other than a flat tone. Filter by
// the analytic footprint of the whole folded path, fading to the mean.
// X scales the stone. Y is the share of lamplit rooms and shop bays.
function frontageRhythm(ray,n,facing){
  const run=facing.reciprocal().mul(7.5)
  const hit=positionWorld.add(ray.mul(run))
  const width=positionWorld.sub(cameraPosition).length().add(run).mul(.0012).div(facing)
  const q=vec2(dot(hit.xz,vec2(n.z,n.x.negate())).div(2.7),hit.y.div(3.1))
  const lot=dot(q.floor(),vec2(.7549,.5698)).fract()
  const cell=q.fract().sub(.5).abs(),soft=width.mul(.36).add(.012)
  const opening=smoothstep(soft.negate(),soft,vec2(.19,.29).sub(cell))
  const course=smoothstep(.455,.475,cell.y)
  const tone=opening.x.mul(opening.y).mul(-.68).add(course.mul(.16)).add(1.04)
  const blur=smoothstep(.3,1.1,width)
  // Lamplight pools below the lintel, split by the meeting stile.
  const stile=smoothstep(soft.negate(),soft,cell.x.sub(.018)),fall=q.y.fract().mul(1.5).sub(.2).clamp(.12,1)
  const lit=opening.x.mul(opening.y).mul(stile).mul(fall).mul(smoothstep(.44,.5,lot)).mul(lot.mul(.9).add(.35))
  return vec2(mix(tone,.88,blur),mix(lit,.045,blur))
}

// Sine of the skyline seen in a flat pane. The far eaves stand 6 m above
// it across the street, uneven from one house to the next. A raking ray
// runs further along the street and meets them lower down.
export function eavesLine(facing,along){
  const crown=along.mul(.37).sin().mul(.09).add(along.mul(.131).add(1.7).sin().mul(.12)).add(1)
  return facing.max(.05).mul(.8).mul(crown)
}

// Hue-preserving rolloff for mirrored light. Unit slope up to the knee,
// then an asymptote at the peak, so a cloud keeps its stops over a wall
// and one solar texel can never flood the bloom.
export function highlight(rgb,knee,peak){
  const light=rgb.max(0),room=peak-knee
  const top=light.r.max(light.g).max(light.b).max(knee)
  const excess=top.sub(knee)
  return light.mul(excess.mul(room).div(excess.add(room)).add(knee).div(top))
}

// The palette of physicalSky, without its scattering tables. The cloud
// buffers are premultiplied. Squared energy separates sunlit crests from
// their grey bases and the forward lobe lights the rims towards the sun.
export function streetSky(cloud,ray,sunDir,{dusk,overcast},cover){
  const high=smoothstep(.02,.48,ray.y)
  const forward=dot(sunDir,ray).clamp(0,1).pow(8).mul(.72).add(.09)
  const sunward=smoothstep(-.35,.85,dot(ray.xz,sunDir.xz))
  const clear=mix(vec3(.91,1.31,1.72),vec3(.118,.53,1.27),high)
  const golden=mix(mix(vec3(.5,.36,.4),vec3(2.1,1.05,.42),sunward),vec3(.13,.21,.46),high)
  const vault=mix(clear,golden,dusk.mul(.86))
  const energy=mix(cloud.g,cloud.b,dusk).max(0)
  const crest=energy.mul(energy).mul(dusk.mul(-.8).add(2.5)).mul(forward.mul(2.3).add(.86))
  const lit=mix(vec3(1.23,1.19,1.078),vec3(1.74,.93,.281),dusk).mul(crest)
    .add(mix(vec3(.3,.352,.435),vec3(.19,.17,.23),dusk).mul(cloud.r))
  const opacity=cover.mul(smoothstep(.03,.20,ray.y))
  const dome=vault.mul(cloud.r.mul(opacity).oneMinus()).add(lit.mul(opacity))
  const storm=vec3(.56,.68,.85).mul(mix(vec3(1),vec3(.87,.64,.59),dusk)).mul(cloud.a.mul(.68).add(.33))
  return mix(dome,storm,overcast)
}

// Mirror the live cloud hemisphere above the local sky line. Below it,
// a second irradiance probe estimates how much sunlight the opposite
// frontage receives. All terms are scene linear, before the camera pass.
export function reflectedStreet(stage,ray,n,localCapture=true,pane=false){
  const {sunDir,atmosphere}=stage.optics
  const {openness,at,sky,sun}=stage.skylight
  const far=at(positionWorld.add(ray.mul(7.5)))
  const open=openness.mul(.58).add(far.r.mul(.42))
  let horizon=open.oneMinus().mul(.48).sub(.09)
  // Flat glass holds a hard eaves line, 6 m above the pane in a closed
  // street. Curved paint wants the soft, purely radiometric one.
  const facing=dot(ray,n).abs().max(.16)
  if(pane){
    const sine=dot(ray,n).abs()
    const reach=positionWorld.add(ray.mul(facing.reciprocal().mul(7.5)))
    const eaves=eavesLine(sine,dot(reach.xz,vec2(n.z,n.x.negate())))
    horizon=mix(eaves,horizon,smoothstep(.45,.85,open))
  }
  const visible=smoothstep(horizon.sub(pane?.06:.165),horizon.add(pane?.05:.14),ray.y)
  const beam=dot(n,sunDir).negate().max(0).mul(atmosphere.clouds.light)
  const bounce=sky.mul(.42).add(sun.mul(beam).mul(far.r.mul(.73).add(.19)))
  let limestone=bounce.mul(vec3(.79,.63,.45)).mul(smoothstep(-.4,.15,ray.y).mul(.64).add(.36))
  if(pane){
    const front=frontageRhythm(ray,n,facing).toVar()
    limestone=limestone.mul(front.x).add(vec3(1,.49,.18).mul(stage.lamps.strength.min(.35)).mul(front.y).mul(3.4))
  }
  // Only the two live hemisphere buffers are needed here. Leave the
  // stars, cirrus volume and full scattering LUT to the background pass.
  const q=equirectUV(ray)
  const st=vec2(q.x,q.y.oneMinus().mul(2).clamp(0,1))
  const {older,newer,phase,cover}=atmosphere
  const cloud=mix(older.sample(st).level(0),newer.sample(st).level(0),phase)
  const day=stage.optics.night.oneMinus()
  const dome=streetSky(cloud,ray,sunDir,stage.optics,cover)
  const glare=dot(sunDir,ray).clamp(0,1).pow(192).mul(cloud.r.oneMinus())
  const air=highlight(dome.mul(day).add(sun.mul(glare)).add(sky.mul(.15)),.9,SKY_PEAK)
  const reflection=mix(limestone,air,visible).toVar()
  // Near the car the existing radial captures resolve actual trees,
  // windows and cornices. Reproject both exposures from the glass and
  // fade to the irradiance probes beyond their useful parallax range.
  if(localCapture&&stage.coach){
    const {gain,origins,maps,phase}=stage.coach
    const range=positionWorld.sub(cameraPosition).length()
    If(gain.greaterThan(0).and(range.lessThan(24)),()=>{
      const read=i=>{
        const sample=q=>cubeTexture(maps[i].texture,q).level(0)
        const offset=positionWorld.sub(origins[i])
        const dir=shellHit(ray,offset,sample(ray).a.mul(256))
        const hit=sample(dir)
        const valid=smoothstep(.35,.85,hit.a).oneMinus()
        return mix(reflection,hit.rgb,valid)
      }
      const local=mix(read(0),read(1),phase)
      // At one metre per texel the capture smears across a flat pane.
      const weight=smoothstep(7,24,range).oneMinus().mul(pane?.3:.79)
      reflection.assign(mix(reflection,local,weight))
    })
  }
  return reflection
}

// The explicit two-interface reflection replaces the static environment
// on glass only. Keep the shadowed direct GGX response and all the wood
// and brass lighting from the standard model.
class WindowLight extends T.PhysicalLightingModel {
  constructor(glass){super();this.glass=glass}
  indirectSpecular(builder){
    super.indirectSpecular(builder)
    builder.context.reflectedLight.indirectSpecular.mulAssign(this.glass.oneMinus())
  }
}

// shopfronts.py / decals, in atlas order. Open sign centre/top, hours
// and CB top left in local pixels. Pack each pair into one exact float
// so dark ink and light paper have identical coverage, even at dusk.
const notices=[
  [348,177,0,0,0,0], [411,193,0,0,388,256], [0,0,681,219,321,276], [],
  [411,195,0,0,321,278], [411,186,494,213,0,0], [0,0,0,0,321,266], [0,0,0,0,416,281],
  [348,177,681,207,0,0], [348,184,0,0,416,276], [], [0,0,241,213,321,274],
  [348,181,0,0,321,273], [348,191,0,0,0,0], [0,0,241,225,388,280], [],
  [411,199,241,213,388,265], [348,182,681,212,321,261], [0,0,681,224,0,0], [0,0,0,0,321,266],
  [411,191,241,215,0,0], [348,189,0,0,388,255], [0,0,0,0,388,274], [0,0,494,235,0,0],
  [411,198,0,0,388,269], [348,176,0,0,0,0], [0,0,241,224,388,281], [0,0,40,219,388,280]
].map(([x=0,y=0,u=0,v=0,a=0,b=0])=>new T.Vector3(x+y*1024,u+v*1024,a+b*1024))

function windowDressings(row,style,xy,ink,pixels){
  const shop=row.greaterThanEqual(3)
  const index=row.sub(3).mul(4).add(style).clamp(0,notices.length-1).toInt()
  const stamp=uniformArray(notices,'vec3').element(index)
  const pixel=fwidth(pixels).max(.65)
  const near=smoothstep(3,14,pixel.x.max(pixel.y)).oneMinus()
  const paper=(code,x,y,w,h)=>{
    const origin=vec2(code.mod(1024),code.div(1024).floor())
    const d=xy.sub(origin).sub(vec2(x,y)).abs().sub(vec2(w,h)).div(pixel)
    return smoothstep(-.5,.5,d.x.max(d.y)).oneMinus()
  }
  const plaque=paper(stamp.x,.5,9,25.5,9).max(paper(stamp.y,18.5,24,18.5,24))
    .max(paper(stamp.z,9,6,9,6))
  const decal=shop.select(plaque.mul(near),0)
  // The atlas is sRGB decoded by the colour sampler. Preserve coloured
  // stock, light lettering and flowers while leaving the dark aisle open.
  const peak=ink.r.max(ink.g).max(ink.b),chroma=peak.sub(ink.r.min(ink.g).min(ink.b))
  const side=xy.x.sub(384).abs().greaterThan(80)
  const stock=smoothstep(.095,.32,peak).max(smoothstep(.053,.21,chroma))
  const display=stock.mul(side.select(.81,.42)).mul(smoothstep(89,159,xy.y))
  const pot=style.equal(0).select(79,170)
  const planted=style.equal(0).or(style.equal(2)).or(style.equal(5)).or(style.equal(9)).or(style.equal(11))
  const leaf=xy.sub(vec2(pot,318)).div(vec2(37,49)).length()
  const plant=row.equal(0).and(planted).select(smoothstep(.84,1.08,leaf).oneMinus().mul(stock),0)
  return {decal,front:shop.select(display,plant).max(decal)}
}

export function townhouseWindows(material,stage,atlas,size){
  const m=new T.MeshStandardNodeMaterial({map:material.map,vertexColors:true})
  m.name='Langeais · vitrines et croisées'
  const pixels=vec2(uv().x,uv().y.oneMinus()).mul(vec2(3072,4096))
  const row=pixels.y.div(384).floor()
  const door=row.equal(1),shop=row.greaterThanEqual(3),shutter=row.equal(2)
  const pitch=vec2(shop.select(768,256),384)
  const local=pixels.div(pitch).fract()
  const style=pixels.x.div(pitch.x).floor()
  const solid=style.mod(3).equal(0)
  const cut=shop.select(9,shutter.select(style.mod(4).equal(0).select(4,3),
    door.select(solid.select(5,7).add(style.mod(2)),style.equal(6).select(2,solid.select(1,0)))))
  const page=vec2(cut.mod(4).mul(256),cut.div(4).floor().mul(384))
  const joinery=joineryMap(stage.rasters.joinery),scale=vec2(1/1024,1/1536)
  const surface=texture(joinery,page.add(local.mul(pitch)).mul(scale))
    .grad(dFdx(pixels).mul(scale),dFdy(pixels).mul(scale))
  const glass=surface.b,metal=surface.a
  m.setupLightingModel=()=>new WindowLight(glass)
  const key=attribute('color','vec4').r.mul(255).round()
  const seed=key.mul(.618034).add(style.mul(.39857)).add(shop.select(row.mul(.173),0)).fract()
  // Reset the slight crown of each hand-blown light under a real bar.
  // The shop bays have independent origins and a single transom.
  const xy=local.mul(pitch)
  const bay=xy.x.lessThan(300).select(20,xy.x.lessThan(467).select(307,471))
  const shopPane=vec2(xy.x.sub(bay).sub(70).div(68),xy.y.lessThan(151)
    .select(xy.y.sub(86).div(65),xy.y.sub(151).div(151)))
  const doorPane=vec2(xy.x.sub(31).mod(98).div(46),xy.y.sub(33).div(42))
  const sash=vec2(local.x.mul(2),xy.y.sub(18).mul(solid.select(4,3)).div(345))
  const prismatic=shop.select(shopPane,door.select(doorPane,sash)).fract().sub(.5)
  const wave=vec2(pixels.y.mul(.041).add(seed.mul(9)),pixels.x.mul(.036)).sin()
  const blown=prismatic.mul(.029).add(wave.mul(.0015))
  const relief=surface.rg.sub(128/255).mul(1.42)
  const slope=mix(relief,blown,glass)
  m.normalNode=normalMap(vec3(slope.mul(.5).add(.5),1))
  const ink=texture(material.map).rgb
  const {decal,front}=windowDressings(row,style,xy,ink,pixels)
  const handle=shop.select(vec2(441,230),vec2(style.mod(2).equal(0).select(215,39),215))
  const palm=xy.sub(handle).div(shop.select(vec2(18,46),vec2(21,27)))
  const smudge=shop.or(door).select(smoothstep(.22,1.28,palm.length()).oneMinus(),0)
  const ledge=shop.select(302,door.select(204,365)).sub(xy.y)
  const sill=smoothstep(0,27,ledge).oneMinus().pow2()
  const dust=smoothstep(.4,.5,prismatic.abs().x.max(prismatic.abs().y))
    .mul(.052).add(sill.mul(stage.optics.wetness.mul(.14).add(.113)))
    .mul(relief.x.mul(1.7).add(.87).clamp(.42,1.25))
  const satin=shutter.select(.66,door.select(.38,.47)).add(relief.x.clamp(-.1,.1).mul(.43))
  const pane=shop.select(.076,.097).add(dust).add(smudge.mul(.102))
  m.roughnessNode=mix(mix(satin.sub(smudge.mul(.081)),door.select(.26,.235),metal),mix(pane,.41,decal),glass)
  m.metalnessNode=metal.mul(door.select(.69,.89))
  const rim=local.min(local.oneMinus()).mul(size)
  const lip=smoothstep(0,.045,rim.x.min(rim.y))
  const inset=mix(shutter.select(.61,.43),1,lip)
  const brass=door.select(metal,0)
  const pigment=mix(ink,vec3(1,.70,.26),brass)
  m.colorNode=mix(pigment.mul(inset),vec3(.003,.005,.006).add(vec3(.067,.058,.043).mul(dust)),glass)
  m.aoNode=mix(inset,1,glass)
  m.emissiveNode=Fn(()=>{
    const eye=cameraPosition.sub(positionWorld).normalize()
    const result=vec3(0).toVar()
    If(glass.greaterThan(.002),()=>{
      const interior=throughGlass(stage,atlas,joinery,local,size,row,seed,style,eye)
      const ray=reflect(eye.negate(),normalWorld)
      const f=dot(eye,normalWorld).clamp(0,1).oneMinus().pow(5).mul(.958).add(.042)
      // Front and rear air/glass interfaces, including internal returns.
      const fresnel=f.mul(2).div(f.add(1))
      const reflected=reflectedStreet(stage,ray,normalWorldGeometry,true,true)
      const day=stage.optics.night.oneMinus()
      const lamps=vec3(1,.773,.509).mul(stage.lamps.strength).mul(shop.select(.64,.092))
      const light=stage.skylight.sky.mul(.39).add(day.mul(.36)).add(lamps)
      // Iron oxide in the plate takes more red over a longer slant path.
      // Daylight only, so the lamplit rooms keep their colour at night.
      const path=dot(eye,normalWorld).abs().max(.34).reciprocal()
      const body=mix(vec3(1),vec3(.9,.965,.935).pow(vec3(path)),day)
      // The eye exposes for the street at noon and for the room at dusk.
      const shade=day.mul(stage.optics.dusk.mul(-.19).add(.34))
      const display=mix(interior.mul(shade.oneMinus()),ink.mul(light),front).mul(body)
      const haze=dust.add(smudge.mul(.073)).add(decal.mul(.17))
      const street=mix(reflected,stage.skylight.sky.mul(.48),haze)
      result.assign(mix(display,street,fresnel).mul(glass))
    })
    return result
  })()
  return m
}

// The generated house atlas starts with twelve 256 × 384 window panels.
// Only glazing responds. Doors, metal shutters, mullions and roller blinds
// are masked. One tint value per complete quad provides a stable room seed.
export function houseWindows(material,lights){
  const m=new T.MeshStandardNodeMaterial({
    map:material.map,roughness:material.roughness,metalness:material.metalness,vertexColors:true
  })
  m.name='Langeais · fenêtres habitées'
  m.emissiveNode=Fn(()=>{
    const result=vec3(0).toVar()
    const st=vec2(uv().x.mul(12),uv().y.oneMinus().mul(4096/384))
    If(lights.strength.greaterThan(.0001).and(st.y.lessThan(1)),()=>{
      const style=st.x.floor()
      const key=attribute('color','vec4').r.mul(255).round()
      const seed=key.mul(.618034).add(style.mul(.39857)).fract()
      const x=st.x.fract(),y=st.y
      const pane=x.sub(.5).abs()
      const jamb=smoothstep(.021,.034,pane).mul(smoothstep(.388,.415,pane).oneMinus())
      const rows=style.mod(3).equal(0).select(4,3)
      const bar=y.sub(18/384).mul(384/345).mul(rows).fract()
      const opening=jamb.mul(smoothstep(.032,.068,bar)).mul(smoothstep(.913,.958,bar).oneMinus())
        .mul(smoothstep(.036,.054,y)).mul(smoothstep(.924,.949,y).oneMinus())
      const blinds=style.equal(6).and(y.lessThan(.675)).select(.016,1)
      // Recess the room light behind the glass. The frame stays still
      // while the interior pool slides beneath it as the car passes by.
      const eye=cameraPosition.sub(positionWorld).normalize()
      const n=normalWorldGeometry
      const tangent=vec2(n.z,n.x.negate())
      const shift=vec2(dot(tangent,eye.xz).negate(),eye.y.mul(.61))
        .mul(.29).div(dot(n,eye).abs().add(.42))
      const q=vec2(x,y).add(shift).sub(vec2(seed.mul(1.52).add(.29),.28))
      const core=smoothstep(.015,.399,dot(q,q)).oneMinus()
      const curtain=smoothstep(.017,.168,diffuseColor.g)
      const radiance=core.mul(.34).add(.19).mul(curtain.mul(-.65).add(1))
      const strength=seed.lessThan(.305).select(seed.mul(1.78).add(.63),0)
      const tone=mix(vec3(1,.443,.16),vec3(.967,.79,.579),key.mul(.1467).fract())
      result.assign(tone.mul(strength).mul(radiance).mul(opening).mul(blinds).mul(lights.strength))
    })
    return result
  })()
  return m
}
