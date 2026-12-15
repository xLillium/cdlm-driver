import * as T from 'three/webgpu'
import {tex} from './assets.js'
import {Upstairs,roomTint} from './interiors.js'
import {shellHit} from './vehicle-reflections.js'
import {random} from './math.js'
import {Fn,If,vec2,vec3,vec4,texture,normalMap,dFdx,dFdy,positionWorld,cameraPosition,normalWorldGeometry,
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
  m.colorNode=vec4(base.rgb.mul(grain.x.mul(.89).add(1)).mul(m.color.r),1)
  m.roughnessNode=grit.g
  m.metalness=0
  const porous=vec3(finish.rg.add(grain.mul(.397)),finish.b)
  m.normalNode=normalMap(porous,vec2(source.normalScale.x,source.normalScale.y))
  return m
}

// Four paired counter displays below the joinery cuts, in the same GPU
// allocation. Transparent between products so that a second, deeper
// layer of furniture can slide past them. Keep the centre door clear.
function counters(pixels,rand){
  const ctx=new OffscreenCanvas(1024,384).getContext('2d')
  const box=(x,y,w,h,paint)=>{
    ctx.fillStyle=paint
    ctx.fillRect(x,y,w,h)
  }
  const colours=['#605b3d','#ab753b','#395744','#853c32','#ddd1ae','#3a5055']
  for(let i=0;i<8;i++){
    const kind=i%4
    ctx.setTransform(1,0,0,1,256*kind,192*Math.floor(i/4))
    const levels=kind===1?[92,164]:kind===2?[103,160]:[65,114,163]
    box(6,164,244,28,'#39271f')
    for(const y of levels){
      for(let x=14;x<225;){
        const loaf=kind===1
        const w=Math.round(loaf?25+rand()*13:10+rand()*10)
        const h=Math.round(loaf?(y===92?21:44)+rand()*13:19+rand()*14)
        const c=colours[Math.floor(rand()*colours.length)]
        if(loaf){
          ctx.save()
          ctx.translate(x+w*.48,y-h*.49)
          ctx.rotate((rand()-.5)*.49)
          const crust=ctx.createRadialGradient(-w*.1,-h*.23,0,0,0,h*.59)
          crust.addColorStop(0,'#e2af6f')
          crust.addColorStop(.64,'#ba6b29')
          crust.addColorStop(1,'#552311')
          ctx.fillStyle=crust
          ctx.beginPath()
          ctx.ellipse(0,0,w*.5,h*.52,0,0,Math.PI*2)
          ctx.fill()
          ctx.clip()
          ctx.rotate(-.43)
          for(let j=-1;j<=1;j++){
            ctx.fillStyle='#ffdc94'
            ctx.beginPath()
            ctx.ellipse(-1,h*j*.20,w*.32,1.3,0,0,Math.PI*2)
            ctx.fill()
          }
          ctx.restore()
        }else{
          const shade=ctx.createLinearGradient(x,0,x+w,0)
          shade.addColorStop(0,'#2d201a')
          shade.addColorStop(.26,c)
          shade.addColorStop(1,'#271d19')
          if(kind===0){
            box(x+w*.31,y-h-10,w*.38,12,c)
            box(x+w*.29,y-h-12,w*.42,4,'#c6a463')
          }
          box(x,y-h,w,h,shade)
          box(x+2,y-h+3,1,h-6,'#ffffff50')
          box(x+1,y-h*.67,w-2,h*.37,'#d7c597')
          box(x+3,y-h*.54,w-6,1.7,'#785a38')
          if(kind===3)box(x,y-h-2,w,3,'#b99e72')
        }
        x+=w+2+Math.floor(rand()*5)
      }
      box(6,y,244,7,'#4a2d21')
      box(6,y,244,2,'#cd995e')
      box(6,y+6,244,2,'#1e1612')
    }
    for(const x of [6,246])box(x,42,4,126,'#6d5640')
  }
  pixels.set(ctx.getImageData(0,0,1024,384).data,1024*1152*4)
}

// The painted atlas uses just nine cuts of joinery and one three-bay
// shop. Keep one copy of each cut. RG hold tangent slopes, B the clear
// opening, A the metal fittings. Filter coverage and relief together so
// even the four-pixel glazing bars survive down the length of the street.
function joineryMap(){
  const w=1024,h=1536
  const pixels=new Uint8ClampedArray(w*h*4)
  const relief=new Float32Array(w*1152)
  let origin
  function rect(x,y,r,b,level,bevel=0,glass=0,metal=0){
    for(let j=y;j<=b;j++)for(let i=x;i<=r;i++){
      const k=origin+j*w+i
      const d=Math.min(i-x,r-i,j-y,b-j)
      relief[k]=bevel?level*Math.min(1,(d+.5)/bevel):level
      pixels[4*k+2]=glass
      pixels[4*k+3]=metal
    }
  }
  for(let cut=0;cut<10;cut++){
    origin=cut%4*256+Math.floor(cut/4)*384*w
    if(cut<3){
      const rows=cut===0?3:4
      rect(5,6,250,378,2,4)
      rect(13,14,242,371,1.3,5)
      rect(19,20,236,364,0,0,255)
      for(const x of [20,128,235])rect(x-5,16,x+5,366,1.6,2)
      for(let j=1;j<rows;j++){
        const y=Math.floor(18+345*j/rows)
        rect(19,y-4,236,y+3,1.4,2)
      }
      if(cut===2)for(let y=19;y<258;y+=8)rect(18,y,237,y+7,1.1,2)
    }else if(cut<5){
      for(const x of [0,128]){
        rect(x+1,1,x+126,382,1.6,3)
        if(cut===3){
          for(const y of [14,202])for(let j=y;j<y+166;j+=6){
            for(let k=0;k<6;k++)rect(x+13,j+k,x+114,j+k,.15+k*.36)
          }
        }else{
          for(let i=x+12;i<x+121;i+=21)rect(i,1,i+1,382,.6)
          for(const y of [54,298])rect(x+4,y,x+122,y+17,2,2)
        }
        for(const y of [28,349])rect(x+95,y,x+127,y+5,2,1,0,167)
      }
    }else if(cut<9){
      rect(6,3,250,383,1.5,4)
      rect(15,12,241,383,1.1,4)
      for(const x of [31,129]){
        if(cut<7){
          rect(x,32,x+91,211,-2.8,9)
        }else{
          rect(x+4,37,x+87,203,-.6,0,255)
          for(let j=1;j<4;j++)rect(x,32+j*42,x+91,35+j*42,1.2,1)
          rect(x+43,32,x+46,208,1.2,1)
        }
        rect(x,232,x+91,354,-2.6,8)
      }
      rect(86,214,167,225,2.1,2,0,255)
      rect(89,217,164,222,-.8)
      rect(20,365,236,380,1.8,2,0,224)
      const x=cut%2?215:39
      for(let j=-7;j<=7;j++)for(let i=-8;i<8;i++){
        const z=1-((i+.5)**2+j*j)/64
        if(z>0)rect(x+i,214+j,x+i,214+j,1+5*Math.sqrt(z),0,0,255)
      }
    }else{
      rect(1,1,766,382,1.6,5)
      rect(6,4,761,66,2.2,4)
      for(const [x,r] of [[20,296],[307,460],[471,746]]){
        rect(x,74,r,377,2.3,5)
        rect(x+10,86,r-10,301,0,0,255)
        rect(x+9,149,r-9,154,1.3,1)
        for(let i=x+70;i<r-15;i+=68)rect(i-1,82,i+2,304,1.2,1)
        rect(x+10,312,r-10,366,1.7,5)
      }
      rect(439,205,444,263,2.8,2,0,255)
    }
  }
  // Fine vertical grain under the paint shares the relief mip chain.
  // Source Y points down the bitmap, tangent V points up the building.
  const rand=random(37791),fibres=new Float32Array(w)
  for(let i=0;i<relief.length;i++){
    const grain=fibres[i%w]=fibres[i%w]*.94+6*(rand()-.5)
    pixels[4*i]=128+grain+56*((relief[i-1]??0)-(relief[i+1]??0))
    pixels[4*i+1]=128+4*(rand()-.5)+56*((relief[i+w]??0)-(relief[i-w]??0))
  }
  counters(pixels,rand)
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),w,h)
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
    const mask=depth.greaterThan(.48).and(office.not()).select(inside.mul(card.a),0)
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

// Mirror the live cloud hemisphere above the local sky line. Below it,
// a second irradiance probe estimates how much sunlight the opposite
// frontage receives. All terms are scene linear, before the camera pass.
export function reflectedStreet(stage,ray,n,localCapture=true){
  const {sunDir,atmosphere}=stage.optics
  const {openness,at,sky,sun}=stage.skylight
  const far=at(positionWorld.add(ray.mul(7.5)))
  const open=openness.mul(.58).add(far.r.mul(.42))
  const horizon=open.oneMinus().mul(.48).sub(.09)
  const visible=smoothstep(horizon.sub(.165),horizon.add(.14),ray.y)
  const beam=dot(n,sunDir).negate().max(0).mul(atmosphere.clouds.light)
  const bounce=sky.mul(.42).add(sun.mul(beam).mul(far.r.mul(.73).add(.19)))
  const limestone=bounce.mul(vec3(.79,.63,.45)).mul(smoothstep(-.4,.15,ray.y).mul(.64).add(.36))
  // Only the two live hemisphere buffers are needed here. Leave the
  // stars, cirrus volume and full scattering LUT to the background pass.
  const q=equirectUV(ray)
  const st=vec2(q.x,q.y.oneMinus().mul(2).clamp(0,1))
  const {older,newer,phase,cover}=atmosphere
  const cloud=mix(older.sample(st).level(0),newer.sample(st).level(0),phase)
  const {night,dusk,overcast}=stage.optics
  const day=night.oneMinus()
  const high=smoothstep(.02,.48,ray.y)
  const zenith=mix(vec3(.91,1.31,1.72),vec3(.118,.53,1.27),high)
  const vault=mix(zenith,vec3(1,.52,.36),dusk.mul(high.oneMinus()).mul(.78))
  const cloudLight=mix(cloud.g,cloud.b,dusk).mul(1.86)
  const opacity=cover.mul(smoothstep(.03,.20,ray.y))
  const dome=vault.mul(cloud.r.mul(opacity).oneMinus()).add(cloudLight.mul(opacity))
  const glare=dot(sunDir,ray).clamp(0,1).pow(192).mul(cloud.r.oneMinus())
  const storm=vec3(.56,.68,.85).mul(cloud.a.mul(.68).add(.33))
  const air=mix(dome,storm,overcast).mul(day).add(sun.mul(glare)).add(sky.mul(.15))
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
      const weight=smoothstep(7,24,range).oneMinus().mul(.79)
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
  const joinery=joineryMap(),scale=vec2(1/1024,1/1536)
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
  const blown=prismatic.mul(.029).add(wave.mul(.0045))
  const relief=surface.rg.sub(128/255).mul(1.42)
  const slope=mix(relief,blown,glass)
  m.normalNode=normalMap(vec3(slope.mul(.5).add(.5),1))
  const satin=shutter.select(.66,door.select(.38,.47)).add(relief.x.clamp(-.1,.1).mul(.43))
  m.roughnessNode=mix(mix(satin,door.select(.26,.235),metal),shop.select(.076,.097),glass)
  m.metalnessNode=metal.mul(door.select(.69,.89))
  const rim=local.min(local.oneMinus()).mul(size)
  const lip=smoothstep(0,.045,rim.x.min(rim.y))
  const inset=mix(shutter.select(.61,.43),1,lip)
  const brass=door.select(metal,0)
  const pigment=mix(texture(material.map).rgb,vec3(1,.70,.26),brass)
  m.colorNode=mix(pigment.mul(inset),vec3(.003,.005,.006),glass)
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
      const reflected=reflectedStreet(stage,ray,normalWorldGeometry)
      result.assign(mix(interior,reflected,fresnel).mul(glass))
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
