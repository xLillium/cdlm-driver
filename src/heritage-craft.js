import * as T from 'three/webgpu'
import {Fn,If,Loop,Break,Return,attribute,globalId,storageTexture,texture,textureLoad,uv,float,vec2,vec3,vec4,
  smoothstep,mix,dot,cross,dFdx,dFdy,fwidth,normalMap,normalWorld,normalWorldGeometry,
  normalView,normalViewGeometry,positionViewDirection,cameraViewMatrix,cameraPosition,positionWorld,faceDirection,
  diffuseColor,reflect,materialReference} from 'three/tsl'
import {reflectedStreet} from './artisan.js'
import {markCommerce,shopGrade,commercialFinish,satinLimit} from './commerce-craft.js'
import {markCivic,civicFinish,masts} from './civic-craft.js'
import {Grid} from './math.js'
import {lanternLight,stoneLight} from './stone-light.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import {inQuad,sampleIf} from './shader-demand.js'

// Peak-to-trough relief in metres. The UV Jacobian supplies the actual
// scale of the cut, including the stretched blocks around tapered piers.
const relief={
  Tuffeau:.017,Soubassement:.016,Moellon:.018,Brique:.006,Enduit:.005,
  Mineral:.003,Chene:.0025,Ardoise:.008,Tuile:.017,Crepi:.002,Muret:.003
}
const finishes=['Matte','Iron','Paint','Bronze','Tissu','Glass']
const kindOf=m=>m.name.split(' | ').at(-1)
const p=positionWorld,n=normalWorldGeometry
const view=cameraPosition.sub(p),distance=view.length(),eye=view.normalize()
const rim=dot(n,eye).abs().clamp().oneMinus()
const sample=(t,st,layer)=>layer?texture(t,st).depth(layer):texture(t,st)

function mask(kinds,layer,key){
  const i=kinds.indexOf(key)
  return i<0?float(0):layer?layer.equal(i).select(1,0):float(1)
}

// Integrate pairs of inward slopes on each side of the texel. The normal
// bake uses +V up, while glTF images run down the page. A second, wider
// stencil catches the flanks of broad rubble joints. Local colour contrast
// recovers the centre of a flat-bottomed groove without treating a dark
// block (or the castle's baked tide line) as a hole.
//
// Dispatch once per shared map set, across all array slices. Keep G/B
// verbatim and filter depth (R) and cavity coverage (A) with the response.
// No canvas readback, duplicate height sampler or CPU walk over the images.
function reliefField({color,detail,response,kinds}){
  const {width:w,height:h,depth}=color.image
  const dst=depth?new T.StorageArrayTexture(w,h,depth):new T.StorageTexture(w,h)
  dst.name='Langeais · relief '+kinds.join('/')
  dst.wrapS=dst.wrapT=T.RepeatWrapping
  dst.flipY=false
  dst.minFilter=T.LinearMipmapLinearFilter
  dst.generateMipmaps=dst.mipmapsAutoUpdate=true
  const kernel=Fn(()=>{
    const layer=depth?globalId.z.toInt():null
    const size=vec2(w,h)
    const st=vec2(globalId.xy).add(.5).div(size)
    const pixel=t=>layer?textureLoad(t,globalId.xy).depth(layer):textureLoad(t,globalId.xy)
    const orm=pixel(response)
    const target=layer?storageTexture(dst).depth(layer):storageTexture(dst)
    // Whole workgroups take the same path. Leave the unrelated layers
    // (meadow, gravel, cladding) in a mixed atlas untouched.
    let skip
    for(const [i,key] of kinds.entries())if(!relief[key]){
      skip=skip?skip.or(layer.equal(i)):layer.equal(i)
    }
    if(skip)If(skip,()=>{
      target.store(globalId.xy,orm)
      Return()
    })
    const slope=(x,y,lod)=>sample(detail,st.add(vec2(x,y).div(size)),layer).level(lod)
    const cut=(s,l)=>slope(-s,0,l).r.sub(slope(s,0,l).r)
      .add(slope(0,s,l).g).sub(slope(0,-s,l).g)
    const basin=cut(1.5,0).mul(1.32).add(cut(4.35,1).mul(1.26))
    const local=sample(color,st,layer).level(3).g
    const contrast=local.sub(pixel(color).g).div(local.add(.078)).clamp(-.45,.65)
    const groove=basin.add(contrast.mul(.62))
    let cavity=smoothstep(.15,.83,groove)
    let recess=basin.mul(.57).add(contrast.mul(.43)).add(.18)
    // The overlap is a ramp, not a symmetric groove. Preserve the butt
    // shadow independently of the cleft so its area survives minification.
    for(const [key,rows] of [['Ardoise',31],['Tuile',18]]){
      if(!kinds.includes(key))continue
      const tile=mask(kinds,layer,key)
      const v=st.y.mul(rows).fract()
      const lap=smoothstep(0,key==='Ardoise'?.225:.128,v).oneMinus()
      recess=mix(recess,v.oneMinus().mul(.50).add(basin.mul(.38)).add(contrast.mul(.34)).add(.18),tile)
      cavity=mix(cavity,lap.max(smoothstep(.27,.65,contrast)),tile)
    }
    target.store(globalId.xy,vec4(recess,orm.gb,cavity))
  })().compute([Math.ceil(w/8),Math.ceil(h/8),depth??1],[8,8,1]).setName(dst.name)
  return {dst,kernel}
}

// Same centimetre elevation field as the sky probes. Extend the surveyed
// curb profile out across the flanking turrets, never down to the river.
function groundLevel(net){
  const bytes=new Uint8Array(net.ground.buffer,net.ground.byteOffset,net.ground.byteLength)
  const map=new T.DataTexture(bytes,net.width,net.depth,T.RGFormat)
  map.name='Langeais · soubassements'
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const at=p.xz.sub(vec2(net.ox-1,net.oz-1)).div(vec2(2*net.width,2*net.depth))
  const ground=dot(texture(map,at).level(0).rg,vec2(2.55,652.8))
  const b=net.deck
  const offset=p.xz.sub(vec2(b.x,b.z))
  const along=dot(offset,vec2(b.dx,b.dz)).mul(b.inv)
  const across=dot(offset,vec2(-b.dz,b.dx)).div(b.len).abs()
  const atCurb=t=>net.height(b.x+t*b.dx-3.5*b.dz/b.len,b.z+t*b.dz+3.5*b.dx/b.len)
  const start=atCurb(0),end=atCurb(1),crown=atCurb(.5)-(start+end)*.5
  const t=along.clamp()
  const curb=mix(start,end,t).add(t.mul(t.oneMinus()).mul(crown*4))
  const pier=across.lessThan(7.5).and(along.greaterThan(-.008)).and(along.lessThan(1.008))
    .and(p.y.greaterThan(curb.sub(.25)))
  // Keep the analytic deck profile separate. Hardware can use it without
  // binding the elevation map in either of the full finish batches.
  return {above:p.y.sub(pier.select(curb,ground)),curb,across,along:along.mul(b.len),length:b.len}
}

// Reciprocal basis of the projected tangent plane. Unlike a normalized
// TBN this maps one metre along *any* world vector to the correct UV
// displacement on a mirrored, non-square or obliquely cut piece.
function reliefRay(response,layer,height,sun){
  const q=uv(),dx=dFdx(q),dy=dFdy(q)
  const a=dFdx(p),b=dFdy(p)
  const x=cross(b,n),y=cross(n,a),det=dot(a,x)
  const inv=det.sign().div(det.abs().max(1e-10))
  const project=v=>dx.mul(dot(v,x)).add(dy.mul(dot(v,y))).mul(inv)
  const face=dot(n,eye).abs()
  const reach=smoothstep(17,42,distance).oneMinus().mul(smoothstep(.055,.24,face))
  const scale=height.mul(reach)
  const limit=2.8/response.image.width
  const bound=v=>v.mul(float(limit).div(v.length().max(limit)))
  const march=bound(project(eye).mul(scale.negate().div(face.max(.32))))
  const light=bound(project(sun).mul(scale))
  const lod=dx.length().max(dy.length()).mul(response.image.width).max(1).log2()
  const depth=at=>sample(response,at,layer).level(lod).r
  // Use one LOD along the ray and the original plane gradients for the
  // eventual anisotropic colour/normal fetch. No derivatives in the loop.
  const hit=Fn(()=>{
    const result=vec3(q,0).toVar()
    If(scale.greaterThan(.00005),()=>{
      const prev=depth(q).toVar(),t=float(0).toVar()
      Loop(6,({i})=>{
        const next=float(i).add(1).div(6)
        const gap=depth(q.add(march.mul(next))).sub(next)
        If(gap.lessThanEqual(0),()=>{
          t.assign(next.sub(gap.negate().div(prev.sub(gap).max(.0001)).div(6)))
          Break()
        })
        prev.assign(gap)
      })
      const st=q.add(march.mul(t))
      const rise=dot(n,sun).mul(faceDirection)
      const block=depth(st.add(light.mul(.52))).add(rise.mul(.52))
        .min(depth(st.add(light)).add(rise))
      const shadow=smoothstep(.046,.37,t.sub(block)).mul(reach).mul(smoothstep(0,.15,rise))
      result.assign(vec3(st,shadow))
    })
    return result
  })()
  return {st:hit.xy,shadow:hit.z,read:map=>sample(map,hit.xy,layer).grad(dx,dy)}
}


// Reorient the slopes from the three orthogonal projections, then
// remove the component along the receiver normal before going to view space.
function grain(stage,scale,on=null){
  const q=p.mul(scale)
  const weights=n.mul(n).mul(n).mul(n)
  const w=weights.div(dot(weights,vec3(1)))
  // Beyond the fade, and on an axis the face is square to, the weight is 0.
  const near=on?distance.lessThan(28).and(on):distance.lessThan(28)
  const read=(st,weight)=>sampleIf(inQuad(near.and(weight.greaterThan(0))),
    texture(stage.mats.render.normalMap,st),vec4(.5)).rg.sub(.5).mul(weight)
  const x=read(q.zy,w.x),y=read(q.xz,w.y),z=read(q.xy,w.z)
  const field=vec3(y.x.add(z.x),x.y.add(z.y),x.x.add(y.y))
  return field.sub(n.mul(dot(field,n))).mul(smoothstep(12,28,distance).oneMinus())
}
const toView=v=>cameraViewMatrix.mul(vec4(v,0)).xyz.mul(faceDirection)
function filtered(rough,slope){
  const x=dFdx(slope),y=dFdy(slope)
  const variance=dot(x,x).add(dot(y,y)).mul(.42).min(.084)
  return rough.mul(rough).add(variance).sqrt().clamp(.105,.99)
}

// Keep all extra light scene-linear. Raking occlusion and canvas scatter
// see the actual shadowed, cloud-attenuated beam. Glass resolves the
// opposite street separately from the rough sky reflection.
class HeritageLight extends T.PhysicalLightingModel {
  constructor(stage,options){
    super()
    this.stage=stage
    Object.assign(this,options)
  }
  sunlit(lit,nl){
    return this.cloth?lit.or(nl.lessThan(.19).and(this.cloth.greaterThan(0))):lit
  }
  direct(data,builder){
    if(data.lightNode.light!==this.stage.sun)return super.direct(data,builder)
    const {lightColor,lightDirection,reflectedLight}=data
    const light=this.shadow?lightColor.mul(this.shadow.mul(-.84).add(1)):lightColor
    super.direct({...data,lightColor:light},builder)
    if(this.cloth){
      const through=dot(normalView,lightDirection).negate().add(.19).clamp()
      const fibre=diffuseColor.rgb.max(0).sqrt().mul(vec3(1,.73,.46))
      reflectedLight.directDiffuse.addAssign(light.mul(fibre).mul(through).mul(this.cloth).mul(.23))
    }
    if(this.coat){
      // Narrow varnish lobe, brushed in the rolling direction. Integrate
      // under the same sun shadow as the broader base-metal GGX lobe.
      const h=lightDirection.add(positionViewDirection)
      const half=h.div(h.length().max(.0001))
      const axis=n.y.abs().lessThan(.9).select(vec3(0,1,0),vec3(1,0,0))
      const across=toView(cross(n,axis).normalize())
      const along=cross(normalView,across)
      const a=dot(half,across).mul(6.7),b=dot(half,along).mul(13.4)
      let lobe=a.mul(a).add(b.mul(b)).add(1).reciprocal().pow2()
      if(this.commercial){
        // Anisotropic Trowbridge-Reitz over the standard base lobe.
        // Re-orthogonalize the rolling axis after applying the bevel.
        const {rolling,rough,active}=this.commercial
        const bitangent=along.normalize(),tangent=cross(bitangent,normalView)
        const alpha=rough.sub(.078).max(.235).pow2()
        const width=rolling.mul(1.48).add(1)
        const ax=alpha.mul(width),ay=alpha.div(width.sqrt())
        const nh=dot(normalView,half).clamp()
        const radius=vec3(dot(half,tangent).div(ax),dot(half,bitangent).div(ay),nh)
        const d=dot(radius,radius).max(.0001).pow2().mul(ax).mul(ay).mul(Math.PI).reciprocal()
        const nv=dot(normalView,positionViewDirection).clamp()
        const nl=dot(normalView,lightDirection).clamp()
        const projected=w=>vec3(dot(w,tangent).mul(ax),dot(w,bitangent).mul(ay),dot(normalView,w)).length()
        const visibility=nl.mul(projected(positionViewDirection)).add(nv.mul(projected(lightDirection))).max(.0001)
        const fresnel=dot(half,positionViewDirection).clamp().oneMinus().pow(5).mul(.956).add(.044)
        lobe=mix(lobe,d.mul(fresnel).mul(.5).div(visibility),active)
      }
      const energy=dot(normalView,lightDirection).clamp().mul(this.coat)
      reflectedLight.directSpecular.addAssign(light.mul(energy).mul(lobe))
    }
  }
  indirectSpecular(builder){
    super.indirectSpecular(builder)
    const {indirectSpecular,indirectDiffuse}=builder.context.reflectedLight
    if(this.glass)indirectSpecular.mulAssign(this.glass.oneMinus())
    if(this.sheen)indirectSpecular.addAssign(this.sheen)
    if(this.skyWeight)indirectSpecular.addAssign(builder.context.radiance.mul(this.skyWeight))
    if(this.cloth){
      // Woven ecru scatters short wavelengths less efficiently on the
      // return through the underside. Keep the direct yarn relief intact.
      const {dusk,overcast}=this.stage.optics
      const low=dusk.mul(overcast.oneMinus())
      const fibre=mix(vec3(1.04,1.08,.78),vec3(1.76,1.15,.39),low)
      const linen=diffuseColor.rgb.max(0).sqrt().mul(mix(vec3(1,.86,.43),vec3(1.14,.815,.315),low))
      const incident=this.stage.skylight.sky.mul(this.cloth).mul(low.mul(.29).add(.105))
      indirectDiffuse.mulAssign(mix(vec3(1),fibre,this.cloth))
      indirectDiffuse.addAssign(incident.mul(linen))
    }
  }
}

// Correct only the mineral substrate. Moss, algae and silt retain their
// own pigment, including on the limewashed walls along the river.
function limewash(base,tint,plaster){
  if(!plaster)return base
  const rgb=base.mul(tint)
  const ivory=vec3(rgb.r.max(rgb.g.mul(1.036)),rgb.g,rgb.b.min(rgb.g.mul(.914)))
  return mix(rgb,ivory,plaster)
}

function facade(stage,above,base,cavity,ashlar,wood,grit,returns,plaster,on){
  const {wetness}=stage.optics
  const {openness}=stage.skylight
  const age=stage.mats.render.map
  const upright=smoothstep(.22,.71,n.y.abs()).oneMinus()
  const wall=mix(p.xz,vec2(dot(p.xz,vec2(n.z,n.x.negate())),p.y),upright)
  // Keep the original stone coordinates. On render, cross the float
  // strokes and the drying patches at different angles to the plumb line.
  const rotate=(c,s)=>wall.mul(c).add(vec2(wall.y.negate(),wall.x).mul(s))
  const turn=(c,s)=>plaster?mix(wall,rotate(c,s),plaster):wall
  const read=st=>sampleIf(on,texture(age,st)).g
  const fleck=read(turn(.96,-.28).div(1.73)).sub(.81)
  const salt=read(turn(.8,.6).div(5.3)).sub(.81)
  const limit=salt.mul(1.14).add(fleck.mul(.82)).add(wetness.mul(.14)).add(.55).clamp(.28,.85)
  const contact=smoothstep(-.02,0,above).mul(upright)
  const damp=smoothstep(.03,limit,above).oneMinus().mul(contact)
  const toe=smoothstep(0,.19,above).oneMinus().mul(contact)
  const exposed=n.y.mul(faceDirection)
  const cap=smoothstep(.35,.91,exposed)
  const shelter=openness.oneMinus()
  const soffit=smoothstep(.15,.72,exposed.negate()).mul(shelter)
  // Recover the vertical component of the sky gradient in metres.
  // A sill cuts off the upper hemisphere as we approach from below.
  const dx=dFdx(wall),dy=dFdy(wall),det=dx.x.mul(dy.y).sub(dx.y.mul(dy.x))
  const gradient=dy.x.mul(dFdx(openness)).sub(dx.x.mul(dFdy(openness)))
    .mul(det.sign()).div(det.abs().max(1e-8))
  const overhang=smoothstep(.012,.19,gradient).mul(upright).mul(wood.oneMinus())
  // On a turned shaft n rotates with the wall. Its projected world X
  // changes scale around the circumference. Use the unwrapped beds there.
  const plumb=mix(wall,vec2(uv().x.mul(5.83),p.y),ashlar.mul(upright))
  const streak=read(plumb.mul(vec2(1.81,.113)))
  const trickle=smoothstep(.707,.834,streak.add(salt.mul(.28))).oneMinus()
  const rain=trickle.mul(soffit.mul(.61).add(overhang.mul(.69))
    .add(upright.mul(shelter).mul(.23).mul(ashlar.oneMinus())))
  const mossZone=damp.mul(cavity).add(cap.mul(shelter).mul(.46)).clamp().mul(wood.oneMinus())
  const moss=smoothstep(-.095,.078,salt.add(fleck.mul(.78))).mul(mossZone)
  // Traffic and roof water spatter the first half metre above the setts.
  const splash=smoothstep(.06,.62,above.add(salt.mul(.9)).add(fleck.mul(.4))).oneMinus().mul(contact)
  const shade=damp.mul(wetness.mul(.14).add(.31)).add(toe.mul(.38)).add(splash.mul(.13))
    .add(soffit.mul(.18)).add(rain.mul(ashlar.mul(.11).add(.29))).clamp(0,.72)
  // Follow the baked block boundaries. Let the ferruginous beds and
  // chalkier faces separate in hue without tinting mortar or open shade.
  const bed=ashlar.mul(cavity.oneMinus())
  const ochre=base.r.sub(base.b).sub(.186).mul(3.6).clamp(-.44,.36).mul(bed)
  const stone=base.mul(ochre.mul(vec3(.112,.018,-.133)).add(1))
  const dust=mix(stone,vec3(.61,.53,.42),cap.mul(.106).mul(wood.oneMinus()))
  const pits=grit.length().mul(.48).min(.13)
  // Split hard normals have zero screen curvature inside each primitive.
  // Include measured returns as well as rolled corners on rounded piers.
  const bend=smoothstep(.014,.21,fwidth(n).length()).max(returns)
  const cut=bend.mul(wood.oneMinus()).mul(smoothstep(14,47,distance).oneMinus())
  const flake=smoothstep(-.046,.058,fleck.add(grit.y.mul(.57)).sub(cavity.mul(.19)))
  const arris=cut.mul(flake.mul(.27).sub(.094).sub(cavity.mul(.19)))
  let lime
  if(plaster){
    // The render tile averages .788 green in linear light. Separate the
    // broad ivory/chalk wash from fine sand so bright walls retain grain.
    const wash=sampleIf(inQuad(plaster.mul(upright).greaterThan(0)),texture(age,rotate(.514,-.858).div(14.63))).g.sub(.788)
    const chalk=wash.mul(2.16).add(salt.add(.022).mul(1.23)).clamp(-.195,.195)
    const tooth=fleck.add(.022).mul(1.18).clamp(-.132,.132)
    const chip=cut.mul(flake.mul(.21).sub(.125))
    const runs=trickle.mul(overhang.mul(.138).add(shelter.mul(.058)))
    const foot=damp.mul(wetness.mul(.066).add(.074))
    // Keep sand and chalk changes mostly in value. A negative chalk
    // excursion must not add blue to the shaded side of the limewash.
    const tint=vec3(1.073,1.014,.89).add(vec3(.77,.74,.68).mul(chalk))
      .add(tooth).add(chip).sub(vec3(.93,.95,1).mul(runs.add(foot)))
    lime=mix(vec3(1),tint,plaster.mul(upright))
  }
  const substrate=limewash(dust,lime,plaster)
  let pigment=mix(substrate,vec3(.127,.17,.052),moss.mul(.77)).mul(arris.add(1))
    .mul(shade.oneMinus()).mul(cavity.mul(ashlar.mul(-.26).sub(.28)).add(1)).mul(pits.oneMinus())
  const throat=overhang.mul(shelter).mul(.28).add(soffit.mul(.17)).mul(ashlar)
  const occlusion=toe.mul(.47).add(damp.mul(.14)).add(soffit.mul(.53)).add(throat)
    .add(cavity.mul(ashlar.mul(.226).add(.46)))
  // Soot carried by the drips is cooler than the stone. Salts dry out in
  // a pale, broken line along the upper limit of the rising damp.
  pigment=pigment.mul(vec3(-.05,-.012,.045).mul(rain).add(1))
  const bloom=smoothstep(.02,.16,above.sub(limit.mul(.92)).abs()).oneMinus().mul(contact)
    .mul(smoothstep(-.02,.09,fleck)).mul(ashlar).mul(wetness.oneMinus())
  pigment=mix(pigment,vec3(.68,.65,.58),bloom.mul(.15))
  // The cutwaters follow the sloping Loire plane, independent of the
  // active planar reflection (which can switch to a lake or millstream).
  const level=p.y.sub(p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL))
  const tide=level.add(fleck.mul(.49)).add(salt.mul(.84)).sub(cavity.mul(.076))
  const bank=smoothstep(-.075,0,level).mul(smoothstep(.99,1.4,level).oneMinus()).mul(upright).mul(wood.oneMinus())
  const film=smoothstep(.08,.72,tide).oneMinus().mul(bank)
  const silt=smoothstep(.026,.165,tide.sub(.94).abs()).oneMinus().mul(bank)
  const algae=mix(vec3(.091,.059,.028),vec3(.061,.087,.031),smoothstep(-.061,.045,salt))
  pigment=mix(pigment,vec3(.382,.258,.141),silt.mul(.36))
    .mul(film.mul(-.38).add(1))
  pigment=mix(pigment,algae,film.mul(cavity.mul(.32).add(trickle.mul(.27)).add(.39)))
  const satin=damp.mul(-.175).sub(wetness.mul(cap).mul(.27)).add(moss.mul(.136))
    .sub(film.mul(.47)).add(silt.mul(.053)).sub(rain.mul(wetness).mul(.13))
  return {pigment,ao:occlusion.oneMinus().max(.18),satin,lime}
}

function slates(stage,base,cavity,rough,clay,st,on){
  const row=st.y.mul(mix(31,18,clay))
  const plane=vec2(st.x.mul(mix(23,22,clay)),row)
  const width=fwidth(uv()).mul(vec2(23,31))
  const resolve=smoothstep(.27,.96,width.x.max(width.y)).oneMinus()
  const cell=vec2(plane.x.add(row.floor().mod(2).mul(.5).mul(clay.oneMinus())),row).floor()
  const seed=dot(cell,vec2(.754877,.56984)).fract()
  const tilt=vec2(seed,seed.mul(7.31).fract()).sub(.5).mul(resolve)
  const field=p.xz.add(vec2(.53,-.42).mul(p.y))
  const read=st=>sampleIf(on,texture(stage.mats.render.map,st)).g.sub(.81)
  const patch=read(field.div(13.71)),patina=read(field.div(3.53))
  const old=patch.mul(1.8).add(patina).add(cavity.mul(.066))
  const lichen=smoothstep(.117,.298,old)
  // Each butt drops a hard shadow on the slate below, then catches the
  // light on its own dressed arris. Both go before they reach one pixel.
  const v=row.fract(),fine=width.y.add(.035)
  const fresh=clay.oneMinus().mul(resolve)
  const drop=smoothstep(fine.mul(.6),fine.mul(1.6).add(.05),v).oneMinus().mul(fresh)
  const lip=smoothstep(fine.mul(-1.4).add(.97),1,v).mul(fresh)
  // A chipped tail exposes bright cleavage beside a small dark notch.
  // Both share the course footprint fade to avoid distant sparkling.
  const chip=smoothstep(.04,.19,patina.add(tilt.y.mul(.18))).mul(lip)
  const arris=lip.sub(chip)
  const shade=cavity.mul(-.44).add(1).mul(drop.mul(-.38).add(1))
    .mul(arris.mul(.28).sub(chip.mul(.32)).add(1))
  const silver=patch.mul(1.42).add(tilt.x.mul(.34)).clamp(-.31,.41)
  const slate=base.mul(vec3(1.21,1,.76).mul(silver).add(1))
    .mul(mix(vec3(.64,.69,.74),vec3(1),clay))
  const pigment=mix(slate,vec3(.191,.153,.063),lichen.mul(.52))
    .mul(shade).mul(stage.optics.wetness.mul(-.24).add(1))
  // Shallow pitches reflect a broad solar highlight. Keep the steep
  // mansard apron and the cleaved colour of each slate independent of it.
  const alignment=dot(reflect(stage.optics.sunDir.negate(),n),eye)
  const glare=smoothstep(.35,.76,n.y.abs()).mul(smoothstep(.78,.985,alignment))
  const grazing=rim.mul(rim).max(glare).mul(clay.oneMinus())
  const gloss=rough.sub(mix(.037,.073,clay)).add(tilt.y.mul(.18)).add(lichen.mul(.24))
    .add(chip.mul(.106)).sub(arris.mul(.059))
    .sub(stage.optics.wetness.mul(.115)).clamp(mix(.24,.59,glare).max(grazing.mul(.37).add(.31)),.91)
  const mica=mix(vec3(.8,.95,1.17),vec3(1),clay)
  const sheen=mica.mul(stage.skylight.openness).mul(rim.pow(3).mul(.27).add(.082))
    .mul(mix(grazing.mul(-.21).add(.39),1,clay))
    .mul(tilt.x.mul(.54).add(silver).add(1)).mul(cavity.oneMinus()).mul(drop.oneMinus()).mul(arris.mul(.55).add(1)).mul(lichen.oneMinus()).mul(clay.mul(-.73).add(1))
  return {pigment,gloss,sheen,tilt:tilt.mul(.112)}
}

// A weak crown in each light steers the sky independently. Keep the
// interior in the wall frame, recessed behind the specular surface.
function glazing(stage,glass){
  return Fn(()=>{
    const result=vec3(0).toVar()
    If(glass.greaterThan(.002),()=>{
      const ray=reflect(eye.negate(),normalWorld)
      const reflection=reflectedStreet(stage,ray,n,false,true)
      const f=dot(eye,normalWorld).clamp().oneMinus().pow(5).mul(.958).add(.042)
      const fresnel=f.mul(2).div(f.add(1))
      const back=p.sub(eye.mul(float(.39).div(dot(n,eye).abs().max(.31))))
      const along=dot(back.xz,vec2(n.z,n.x.negate()))
      const reveal=smoothstep(.29,.48,along.mul(.75).fract().sub(.5).abs())
      const shade=back.y.mul(2.41).add(along.mul(.36)).sin().mul(.28).add(.56)
      const interior=stage.skylight.sky.mul(vec3(.083,.068,.054)).mul(shade).mul(reveal.mul(-.72).add(1))
      const high=smoothstep(.026,.38,ray.y)
      const vault=stage.skyIBL.specular(ray,.12)
      const sky=mix(reflection.mul(.63),vault,high)
      result.assign(mix(interior,sky,fresnel).mul(glass))
    })
    return result
  })()
}

function crown(){
  const q=vec2(dot(p.xz,vec2(n.z,n.x.negate())),p.y)
  return q.mul(vec2(11.9,8.3)).add(q.yx.mul(1.83)).sin().mul(.016)
}

function leaded(stage,m){
  const finish=texture(m.normalMap,uv())
  const orm=texture(m.roughnessMap,uv())
  const came=smoothstep(.29,.49,orm.g),glass=came.oneMinus()
  const slope=finish.rg.sub(.5).mul(came.mul(1.38).add(.53)).add(crown().mul(glass))
  m.normalNode=normalMap(vec3(slope.mul(.5).add(.5),finish.b),vec2(m.normalScale.x,m.normalScale.y))
  m.colorNode=texture(m.map,uv()).rgb.mul(vec3(m.color.r,m.color.g,m.color.b)).mul(glass.mul(-.84).add(1)).clamp()
  m.metalnessNode=orm.b.add(came.mul(.71)).clamp()
  m.roughnessNode=filtered(orm.g.sub(glass.mul(.106)),slope)
  // Carry the baked reveal attenuation through the reflected sky too.
  const access=m.vertexColors?smoothstep(.24,.42,attribute('color','vec4').g):float(1)
  m.emissiveNode=glazing(stage,glass).mul(access.mul(.68).add(.32))
  m.setupLightingModel=()=>new HeritageLight(stage,{glass})
  return m
}

// Bake distance to the first real overhang in metres. Balcony ceilings,
// return sills and the eave slab have downward-facing triangles in the
// two mineral streams. A probe 22 mm outside the wall cannot hit itself.
// Do this before the high LOD is merged into the town-wide atlas.
function housingContact(parts,streams,survey){
  if(!parts)return
  const owns=m=>['residence','motte'].includes(survey.names.get(m))&&
    ['Crepi','Beton'].includes(kindOf(m.material))
  if(!parts.some(({mesh})=>owns(mesh)))return
  const ceilings=new Grid(4),rows=[]
  const {position,normal,color}=streams
  const points=position.array
  const marks=new Float32Array(position.count*2)
  let start=0
  for(const {mesh} of parts){
    const end=start+mesh.geometry.attributes.position.count
    if(owns(mesh)){
      rows.push({mesh,start,end})
      const f=mesh.geometry.index.array
      for(let j=0;j<f.length;j+=3){
        if(normal.getY(start+f[j])>-.8)continue
        const a=3*(start+f[j]),b=3*(start+f[j+1]),c=3*(start+f[j+2])
        const x=points[a],z=points[a+2],dx=points[b]-x,dz=points[b+2]-z
        const u=points[c]-x,v=points[c+2]-z,det=dx*v-dz*u
        if(Math.abs(det)<.013)continue
        ceilings.rect(x+Math.min(0,dx,u),z+Math.min(0,dz,v),x+Math.max(0,dx,u),z+Math.max(0,dz,v),
          {x,z,dx,dz,u,v,det,y:points[a+1],dy:points[b+1]-points[a+1],h:points[c+1]-points[a+1]},.025)
      }
    }
    start=end
  }
  const plinth=new Set([0xc4bcad,0xcac1ae,0xd1a968,0xc69e5b]),dye=new T.Color()
  for(const {mesh,start,end} of rows){
    const slab=kindOf(mesh.material)==='Beton'
    for(let i=start;i<end;i++){
      dye.fromBufferAttribute(color,i)
      const red=dye.r>.24&&dye.g<dye.r*.43&&dye.b<dye.g
      marks[2*i]=slab?3:plinth.has(dye.getHex())?4:red?2:1
      const x=position.getX(i)+.022*normal.getX(i),z=position.getZ(i)+.022*normal.getZ(i)
      const y=position.getY(i)
      let gap=12
      if(Math.abs(normal.getY(i))<.12)for(const t of ceilings.at(x,z)){
        const a=x-t.x,b=z-t.z,s=(a*t.v-b*t.u)/t.det,r=(b*t.dx-a*t.dz)/t.det
        if(s<-.002||r<-.002||s+r>1.002)continue
        const delta=t.y+t.dy*s+t.h*r-y
        if(delta>-.015)gap=Math.min(gap,Math.max(0,delta))
      }
      marks[2*i+1]=gap
    }
  }
  streams.siteLoggia=new T.BufferAttribute(marks,2)
  return attribute('siteLoggia','vec2')
}

// On split masonry faces, match coincident stations with crossing wall
// tangents. Store distance to each return on the colour pass only.
// This needs neither a depth tap nor another ceiling survey.
function wallReturns(parts,streams){
  if(!streams)return float(0)
  const {position,normal}=streams,xyz=position.array
  const edge=new Uint16Array(position.count*2).fill(65535)
  let base=0,found=false
  for(const {mesh} of parts){
    const f=mesh.geometry.index.array,corners=new Map()
    // Two independent distances let a narrow pier wear at both ends.
    // Match upright edges at their mid-height, including split indices.
    function pair(a,b,side){
      const i=3*a,j=3*b
      if(Math.abs(xyz[i]-xyz[j])+Math.abs(xyz[i+2]-xyz[j+2])>.002)return
      const key=(Math.round(xyz[i]*128)*1048576+Math.round(xyz[i+2]*128))*8192+
        Math.round((xyz[i+1]+xyz[j+1])*16)
      const other=corners.get(key)
      if(!other){corners.set(key,{a,b,side});return}
      const k=other.a
      if(Math.abs(normal.getX(a)*normal.getX(k)+normal.getZ(a)*normal.getZ(k))>.72)return
      found=true
      edge[2*a+side]=edge[2*b+side]=edge[2*k+other.side]=edge[2*other.b+other.side]=0
    }
    const key=kindOf(mesh.material)
    if(relief[key]&&key!=='Chene'&&key!=='Ardoise'&&key!=='Tuile')for(let i=0;i+5<f.length;i+=3){
      if(f[i]!==f[i+3]||f[i+2]!==f[i+4])continue
      const a=base+f[i],b=base+f[i+1],c=base+f[i+2],d=base+f[i+5]
      if(Math.abs(normal.getY(a))<.12){
        if(Math.abs(position.getY(a)-position.getY(b))>.02){pair(a,b,0);pair(c,d,1)}
        else{pair(a,d,0);pair(b,c,1)}
      }
      i+=3
    }
    base+=mesh.geometry.attributes.position.count
  }
  if(!found)return float(0)
  streams.siteReturn=new T.BufferAttribute(edge,2,true)
  const q=attribute('siteReturn','vec2')
  const pixels=q.div(fwidth(q).max(.00001))
  return smoothstep(.04,1.56,pixels.x.min(pixels.y)).oneMinus()
}

function panels(stage,m,maps,response,deck,loggia,returns){
  const {above,along,across,curb}=deck
  const {kinds,color,detail}=maps
  const style=color.isDataArrayTexture?attribute('siteLayer','vec2').toVarying().setInterpolation('flat'):null
  const layer=style?.x.toInt()
  const is=key=>mask(kinds,layer,key)
  const ashlarPanel=!style&&(kinds[0]==='Tuffeau'||kinds[0]==='Soubassement')
  const tint=style?style.y:ashlarPanel?materialReference('color','color'):vec3(m.color.r,m.color.g,m.color.b)
  const roof=is('Ardoise').add(is('Tuile'))
  const ashlar=ashlarPanel?float(1):is('Tuffeau').add(is('Soubassement'))
  // Only the four masonry portals and their cutwaters. Include the
  // pointed spandrels between the shafts, down to the Loire waterline.
  const station=along.sub(44.893).div(90.06).round().clamp(0,3).mul(90.06).add(44.893)
  const pier=along.sub(station).abs().lessThan(2.15).and(across.lessThan(7.5)).select(ashlar,0)
  const wood=is('Chene')
  let height=float(0),active=float(0)
  for(const key of kinds)if(relief[key]){
    height=height.add(is(key).mul(relief[key]))
    active=active.add(is(key))
  }
  if(ashlarPanel){
    m.userData.ashlarHeight=relief[kinds[0]]
    height=materialReference('userData.ashlarHeight','float')
  }
  const housing=loggia?smoothstep(0,.5,loggia.x):float(0)
  const concrete=is('Beton').mul(housing)
  const ray=reliefRay(response,layer,height.add(pier.mul(.009)),stage.optics.sunDir)
  const base=ray.read(color).rgb,finish=ray.read(detail).rgb,orm=ray.read(response)
  const crepi=is('Crepi')
  const plain=loggia?smoothstep(1,2,loggia.x).oneMinus():float(1)
  const plaster=kinds.some(k=>['Crepi','Enduit','Muret'].includes(k))?
    crepi.mul(plain).add(is('Enduit')).add(is('Muret')):null
  const cavity=orm.a.mul(active).mul(crepi.mul(-.91).add(1))
  const wall=active.sub(roof)
  // In a shared atlas the finish is one flat layer per triangle, and every
  // mineral term is weighted by `wall`, every slate term by `roof`.
  const mineral=style?wall.greaterThan(0):null
  let micro=grain(stage,mix(vec3(.81),vec3(2.31,.23,2.31),wood),mineral).mul(wall)
  const lime=mix(base,vec3(.765,.735,.668),crepi.mul(.49))
  const stone=facade(stage,above,lime,cavity,ashlar,wood,micro,returns,plaster,mineral)
  if(kinds.includes('Tuffeau')){
    // Unwrapped metric U follows the round shafts. Runoff collects
    // beneath the gallery, turret coping and the deck bearing below.
    const h=p.y.sub(curb).add(.141)
    const drop=h.lessThan(0).select(h.negate(),h.lessThan(12.4).select(float(12.4).sub(h),float(16).sub(h)))
    const st=vec2(uv().x.mul(8).add(station.mul(.13)),h)
    const on=inQuad(pier.greaterThan(0))
    const run=scale=>sampleIf(on,texture(stage.mats.render.map,st.mul(scale))).g
    const lanes=run(vec2(.57,.043)).mul(.65).add(run(vec2(2.21,.097)).mul(.35))
    const streak=smoothstep(.71,.823,lanes).oneMinus().mul(smoothstep(1,11,drop).oneMinus())
      .mul(n.y.abs().oneMinus()).mul(pier)
    const joint=cavity.mul(pier)
    const soot=streak.mul(stage.optics.wetness.mul(.21).add(.48))
    stone.pigment=stone.pigment.mul(soot.oneMinus()).mul(joint.mul(-.47).add(1))
    stone.ao=stone.ao.mul(joint.mul(-.31).add(1))
    stone.satin=stone.satin.sub(streak.mul(stage.optics.wetness).mul(.19))
  }
  // Four embedded rack feet, at the surveyed pitch on the brick apron.
  // Restrict contact to upward-facing brick immediately below the tubes.
  if(kinds.includes('Brique')){
    const across=vec2(.567,-1.018),d=p.xz.sub(vec2(184.3,-63.65))
    const nearest=dot(d,across).div(1.357).round().clamp(0,3)
    const toe=d.sub(across.mul(nearest)).length()
    const contact=smoothstep(.033,.205,toe).oneMinus().pow2().mul(is('Brique'))
      .mul(smoothstep(.65,.94,n.y)).mul(smoothstep(.25,.36,p.y.sub(40.76).abs()).oneMinus())
    stone.ao=stone.ao.mul(contact.mul(-.69).add(1))
    stone.pigment=stone.pigment.mul(contact.mul(-.37).add(1))
  }
  let pigment=mix(base,stone.pigment,wall),ao=mix(float(1),stone.ao,wall)
  let rough=orm.g.add(stone.satin.mul(wall)),sheen
  const strength=ashlar.mul(cavity.mul(.45).add(.74)).add(pier.mul(1.12)).add(active.mul(.29)).add(1).sub(crepi.mul(.44))
  let slope=finish.rg.sub(.5).mul(2).mul(strength)
  if(kinds.includes('Ardoise')||kinds.includes('Tuile')){
    const slate=slates(stage,base,cavity,orm.g,is('Tuile'),ray.st,style?roof.greaterThan(0):null)
    pigment=mix(pigment,slate.pigment,roof)
    ao=mix(ao,cavity.mul(-.52).add(1),roof)
    rough=mix(rough,slate.gloss,roof)
    slope=slope.add(slate.tilt.mul(roof))
    sheen=slate.sheen.mul(roof)
  }
  if(loggia){
    const accent=loggia.x.sub(2).abs().lessThan(.25).select(1,0)
    const baseCourse=loggia.x.greaterThan(3.5).select(1,0)
    const structural=concrete.max(baseCourse)
    const vertical=smoothstep(.09,.47,n.y.abs()).oneMinus()
    const soffit=smoothstep(.58,.93,n.y.negate())
    const overhang=smoothstep(0,.29,loggia.y).oneMinus().pow2().mul(vertical)
    const toe=smoothstep(.01,.24,above).oneMinus().mul(vertical)
    const joint=smoothstep(.01,.128,above).oneMinus().mul(vertical)
    // Keep broad walls clean. The only runs in the mineral paint begin
    // at a measured overhead edge or the contact with the garden soil.
    const along=vec3(n.z,0,n.x.negate())
    const s=vec2(dot(p,along),p.y)
    const painted=inQuad(housing.greaterThan(0))
    const drip=sampleIf(painted,texture(stage.mats.render.map,s.mul(vec2(1.69,.13)))).g
    const damp=overhang.mul(.08).add(toe.mul(.125)).mul(smoothstep(.71,.91,drip).oneMinus())
    const falloff=overhang.mul(.28).add(soffit.mul(.24)).add(joint.mul(.28)).add(damp).min(.62)
    const sand=sampleIf(painted,texture(stage.civicAtlas,mix(p.xz,s,vertical).mul(.81)).depth(3))
    const pores=along.mul(sand.r.sub(.5)).add(vec3(0,sand.g.sub(.5),0))
    micro=micro.add(pores.mul(housing).mul(vertical).mul(structural.mul(.37).add(1.16)))
    const plasterTone=vec3(.779,.754,.704).mul(sand.b.sub(.5).mul(.26).add(1))
    const render=mix(plasterTone,vec3(.824,.68,.573),accent)
    const cement=mix(base,vec3(.479,.462,.421),baseCourse.mul(.57).add(concrete.mul(.27)))
    const finishTone=mix(render,cement,structural).mul(falloff.oneMinus())
    const grit=sand.a.sub(.5).mul(structural.mul(.29).add(.08))
    pigment=mix(pigment,limewash(finishTone,stone.lime,plaster).mul(grit.add(1)),housing)
    ao=mix(ao,falloff.mul(-.87).add(1),housing)
    rough=mix(rough,orm.g.mul(.34).add(.584).sub(damp.mul(.24)).sub(grit.mul(.61)),housing)
    slope=slope.mul(housing.mul(.29).add(1))
  }
  if(plaster)micro=micro.mul(plaster.mul(.34).add(1))
  if(loggia||kinds.includes('Ardoise')||kinds.includes('Tuile'))satinLimit(m,roof.max(housing))
  if(kinds.includes('Tuffeau'))stoneLight(m,lanternLight(stage).mul(is('Tuffeau')),cavity)
  const shoulder=smoothstep(.02,.18,orm.r).oneMinus().mul(ashlar)
    .mul(smoothstep(.048,.17,finish.rg.sub(.5).length()))
  m.colorNode=pigment.mul(tint).mul(shoulder.mul(.18).add(1)).clamp()
  m.aoNode=ao.clamp()
  const tangent=normalMap(vec3(slope.mul(.5).add(.5),finish.b),vec2(m.normalScale.x,m.normalScale.y))
  m.normalNode=tangent.add(toView(micro).mul(.93)).normalize()
  const aa=loggia?fwidth(micro).length().mul(.28).min(.15).mul(housing):float(0)
  m.roughnessNode=mix(orm.g,filtered(rough.add(aa),vec3(slope,0).add(micro)),active.max(concrete))
  m.metalnessNode=orm.b
  m.setupLightingModel=()=>new HeritageLight(stage,{shadow:ray.shadow,skyWeight:sheen})
  return m
}


// Flat-shaded returns have no normal derivatives. Recover the perimeter
// of isolated four-corner panels from the original split indices. All
// four incidence counts must match, so a joined strip or an internal
// triangulation edge never picks up a bright line. One RGBA8 attribute
// carries the Blender role, panel coordinates and validity for all views.
function finishPanels(parts,streams,survey){
  const data=new Uint8Array(streams.position.count*4)
  let start=0
  for(const {mesh} of parts){
    const {index,attributes}=mesh.geometry
    const end=start+attributes.position.count,key=kindOf(mesh.material)
    const tag=finishes.indexOf(key)
    for(let i=start;i<end;i++)data[4*i]=tag
    if(key!=='Matte'&&key!=='Tissu'){
      const f=index.array,count=new Uint16Array(attributes.position.count)
      for(let i=0;i<f.length;i++)count[f[i]]++
      for(let i=0;i+5<f.length;i+=3){
        const a=f[i],b=f[i+1],c=f[i+2],d=f[i+5]
        if(f[i+3]!==a||f[i+4]!==c||count[a]!==2||count[c]!==2||count[b]!==1||count[d]!==1)continue
        data[4*(start+b)+1]=data[4*(start+c)+1]=255
        data[4*(start+c)+2]=data[4*(start+d)+2]=255
        // Zero marks an unmatched face. Each civic light has one fixed
        // lean across both triangles, leaving crown distortion to Plomb.
        const pane=key==='Glass'?1+Math.floor((a*.618034%1)*255):255
        data[4*(start+a)+3]=data[4*(start+b)+3]=data[4*(start+c)+3]=data[4*(start+d)+3]=pane
        i+=3
      }
    }
    markCommerce(survey,mesh,key,data,start,streams.siteFinish)
    markCivic(survey.civic,mesh,key,data,start,streams)
    start=end
  }
  return data
}

// Each family owns a contiguous range in the shop sign table. Check
// assembly order as well as vertex counts. A changed grouping (including
// a missing atlas) invalidates all subsequent sign offsets.
function panelSurvey(cache,survey){
  let saved=cache?.get('panels')
  const rows=[]
  function apply(parts,streams){
    const key=JSON.stringify(parts.map(({mesh,root})=>[
      root.name,mesh.name,mesh.material.name,mesh.geometry.attributes.position.count,mesh.geometry.index.count
    ]))
    const base=survey.rectangles.length,prior=saved?.[rows.length]
    const paint=streams.siteFinish.array
    let tags
    if(prior?.key===key&&prior.base===base&&prior.tags.length===4*streams.position.count&&
       prior.paint.length===paint.length){
      // Separate the live vertex buffer from the full download.
      tags=prior.tags.slice()
      paint.set(prior.paint)
      for(const row of prior.labels)survey.rectangles.push(new T.Vector4().fromArray(row))
      Object.assign(survey.civic.apertures,prior.apertures)
    }else{
      saved=null
      tags=finishPanels(parts,streams,survey)
    }
    rows.push({key,base,tags,paint,apertures:{...survey.civic.apertures},
      labels:survey.rectangles.slice(base).map(v=>v.toArray())})
    shopGrade(survey.civic.net,streams,tags)
    streams.sitePanel=new T.BufferAttribute(tags,4,true)
    return attribute('sitePanel','vec4')
  }
  function finish(){
    if(!saved)cache?.put('panels',rows)
    rows.length=0
    saved=null
  }
  return {apply,finish}
}

// Measured from the crown of the carriageway. The handrail, lower bars
// and girder seams all follow the arch rather than a fixed world height.
function bridgeSteel(stage,deck,paint,bevel,facets){
  const s=deck.along,h=p.y.sub(deck.curb).add(.141)
  const bridge=s.greaterThan(-12).and(s.lessThan(deck.length+12))
    .and(deck.across.lessThan(5.6)).and(deck.across.greaterThan(2.94))
  const visible=smoothstep(104,284,distance).oneMinus().mul(bridge.select(paint,0))
  const plate=vec2(s,h.add(deck.across.mul(.37)))
  const bow=plate.mul(vec2(4.31,7.37)).add(plate.yx.mul(1.34)).sin()
  const wrinkle=vec3(bow.x.mul(.013),bow.y.mul(.018),bow.x.mul(-.009))
  const tilt=wrinkle.sub(n.mul(dot(wrinkle,n))).mul(visible)
  const splash=smoothstep(.058,.45,h.abs()).oneMinus()
  const top=smoothstep(.53,.96,n.y.mul(faceDirection))
  // The split splice plates have paired fasteners 240 mm apart. Their
  // 4.60 m pitch restarts after each of the four masonry towers.
  const first=s.lessThan(44.893).select(6.045,s.lessThan(134.958).select(50.825,
    s.lessThan(224.978).select(140.865,s.lessThan(315.068).select(230.925,321.715))))
  const count=first.lessThan(10).or(first.greaterThan(320)).select(7,17)
  const offset=s.sub(first)
  const axis=offset.sub(offset.div(4.6).round().clamp(0,count).mul(4.6)).abs()
  const bolt=axis.sub(.12).abs()
  const span=fwidth(s).min(.075)
  const pair=smoothstep(.006,span.add(.026),bolt).oneMinus().mul(smoothstep(.013,.072,span).oneMinus())
  const fastener=pair.mul(smoothstep(.012,.046,h.sub(1.154).abs()).oneMinus())
  // The ten-sided rods are curved along their entire length. Reserve
  // polished edges for the fittings, or every rod turns into a glint.
  const suspension=smoothstep(4.34,4.51,deck.across).mul(smoothstep(1.19,1.36,h)).mul(visible)
  const risk=bevel.mul(.86).mul(suspension.mul(-.69).add(1)).max(splash.mul(.81)).max(top.mul(.68)).max(fastener)
  const grain=texture(stage.mats.render.map,plate.mul(vec2(1.29,1.63))).g
  const loss=grain.sub(.795).mul(-3.85).add(facets.mul(2.6)).add(risk.mul(.48))
  const primer=smoothstep(.557,.677,loss).mul(risk).mul(visible)
  const chip=smoothstep(.673,.753,loss).mul(risk).mul(visible)
  const rust=smoothstep(-.044,.041,facets.add(splash.mul(.052)))
  // Narrow streams start beneath the top rail, the two bar joints and
  // the lower splice. Use the same column down a face, even on a grade.
  const rail=mix(1.26,1.154,pair)
  const row=h.greaterThan(.94).select(rail,h.greaterThan(.21).select(.94,h.greaterThan(-.49).select(.21,-.49)))
  const drop=row.sub(h)
  const lane=texture(stage.mats.render.map,vec2(s.mul(2.23),row.add(h.mul(.079)))).g
  const trail=smoothstep(.716,.781,lane).oneMinus().mul(.68).max(h.greaterThan(.94).select(pair,0))
  const railDrips=trail.mul(smoothstep(-.01,.021,drop)).mul(smoothstep(.036,.47,drop).oneMinus())
    .mul(n.y.abs().oneMinus()).mul(visible)
  // Sag is parabolic between saddles. Reconstruct the lower cable at
  // each hanger so rust originates at the jaw and the lock nut below.
  const end=count.equal(7)
  const mid=first.add(count.mul(2.3))
  const u=end.select(s.min(float(deck.length).sub(s)).div(44.893),s.sub(mid).div(45.03))
  const jaw=u.mul(u).mul(end.select(12.61,12.31)).add(end.select(1.623,1.88))
  const run=h.greaterThan(1.82).select(jaw,float(1.72)).sub(h)
  const bleed=smoothstep(-.09,.09,run).mul(smoothstep(.12,.86,run).oneMinus())
    .mul(smoothstep(.036,.131,axis).oneMinus()).mul(suspension).mul(trail.mul(.53).add(.39))
  const drips=railDrips.max(bleed)
  const oxide=mix(vec3(.045,.022,.013),vec3(.183,.065,.028),smoothstep(.01,.12,drop))
  const stain=mix(oxide,vec3(.266,.154,.059),smoothstep(.12,.48,drop))
  const exposed=mix(vec3(.041,.045,.049),vec3(.174,.063,.029),rust)
  return {tilt,chip,rust,drips,suspension,colour:rgb=>{
    const rim=mix(rgb,vec3(.42,.438,.399),primer.sub(chip).mul(.67))
    return mix(mix(rim,exposed,chip),mix(stain,oxide,bleed),drips.mul(.53))
  }}
}

function hardware(stage,m,panel,deck,survey,civic=false){
  const tag=panel.x.mul(255).round()
  const is=key=>mask(finishes,tag,key)
  const metal=is('Iron').add(is('Paint')).add(is('Bronze'))
  const glass=is('Glass')
  const rgb=m.vertexColors?attribute('color','vec4').rgb:vec3(m.color.r,m.color.g,m.color.b)
  const bright=smoothstep(.43,.74,rgb.g).mul(smoothstep(.34,.61,rgb.r))
  let cloth=is('Tissu').add(is('Matte').mul(bright).mul(smoothstep(.46,.79,n.y.abs())))
  const dx=dFdx(n),dy=dFdy(n)
  const curvature=dot(dx,dx).add(dot(dy,dy)).sqrt()
  const edge=panel.yz.min(panel.yz.oneMinus()).max(0)
  const pixels=edge.div(fwidth(panel.yz).max(.00001))
  const valid=panel.w.greaterThan(0).select(1,0)
  const border=smoothstep(0,1.36,pixels.x.min(pixels.y)).oneMinus().mul(valid)
    .mul(smoothstep(4,26,distance).oneMinus())
  const bevel=smoothstep(.017,.26,curvature).mul(.66).add(rim.pow(4).mul(.54)).add(border.mul(.59)).clamp()
  const forging=grain(stage,vec3(.69,.31,.69))
  const plane=vec2(p.x.add(p.z.mul(.69)),p.y.add(p.z.mul(.81)))
  const facets=texture(stage.mats.render.map,plane.div(1.32)).g.sub(.81)
  const zinc=facets.mul(3.21).add(.32).clamp()
  const steel=survey&&!civic&&bridgeSteel(stage,deck,is('Paint').add(is('Iron')),bevel,facets)
  const polish=steel?steel.suspension.mul(-.91).add(1):float(1)
  const wear=bevel.mul(zinc.mul(.62).add(.68)).mul(metal).mul(polish)
  const weave=plane.mul(vec2(214,238))
  const thread=weave.mul(6.283185).sin().mul(smoothstep(vec2(.12),vec2(.52),fwidth(weave)).oneMinus())
  const wave=vec2(panel.w,panel.w.mul(7.31).fract()).sub(.5).mul(.009).mul(glass).mul(valid)
  const fibre=thread.mul(.114).mul(cloth)
  const yarnSlope=vec3(fibre,fibre.x.mul(.69).add(fibre.y.mul(.81)))
  const ripple=vec3(n.z.mul(wave.x),wave.y,n.x.negate().mul(wave.x)).add(yarnSlope)
  let slope=forging.mul(metal.mul(1.39).add(cloth.mul(.68)).add(.16)).mul(glass.oneMinus())
    .add(ripple.sub(n.mul(dot(ripple,n))))
  if(steel)slope=slope.add(steel.tilt)
  m.normalNode=normalViewGeometry.mul(faceDirection).add(toView(slope)).normalize()
  const pigment=vec3(m.color.r,m.color.g,m.color.b)
  const oxide=mix(vec3(.81,1.04,1.17),vec3(.46,1.21,.86),is('Bronze'))
  const patina=mix(vec3(1),oxide,zinc.mul(.63).mul(wear)).mul(facets.mul(.62).mul(metal).add(1))
  const linen=mix(vec3(1),vec3(1.13,.97,.78),cloth)
  const yarn=facets.mul(.7).mul(cloth).add(fibre.x.add(fibre.y).mul(.23)).add(fibre.x.mul(fibre.y).mul(1.37))
  m.colorNode=pigment.mul(patina).mul(wear.mul(.89).add(1)).mul(glass.mul(-.91).add(1))
    .mul(linen).mul(yarn.add(1))
  const rough=m.roughnessNode??float(m.roughness)
  const alloy=m.metalnessNode??float(m.metalness)
  // The Kiosque's pitched zinc sheets share Iron with the uprights.
  // A planar sheet has zero normal variance even in a direct sun glint.
  const sheet=is('Iron').mul(smoothstep(.7,.9,n.y.abs())).mul(smoothstep(.08,.22,n.xz.length()))
  const satin=rough.sub(metal.mul(.158)).sub(wear.mul(.074)).add(facets.mul(.78).mul(metal))
    .sub(stage.optics.wetness.mul(metal).mul(.105)).clamp(mix(.19,.62,sheet),.97)
  m.roughnessNode=filtered(mix(satin,.117,glass),slope)
  m.metalnessNode=alloy.add(wear.mul(.16)).mul(glass.oneMinus()).clamp()
  const {sky,openness}=stage.skylight
  const glint=wear.mul(.27).add(metal.mul(.022)).mul(n.y.mul(.28).add(.72))
  const fuzz=vec3(1,.69,.36).mul(cloth).mul(rim.pow(3).mul(.31).add(.061))
  const access=openness.mul(.57).add(.43)
  let sheen=sky.mul(access).mul(fuzz),skyWeight=glint.mul(access)
  m.aoNode=border.mul(glass).mul(-.49).add(1)
  let coat=metal.mul(.24).add(wear.mul(.39)).mul(smoothstep(12,46,distance).oneMinus()).mul(sheet.oneMinus())
  let commercial
  if(survey){
    const f=commercialFinish(stage,survey,panel,rgb,forging,civic?civicFinish:null)
    const choose=(base,value)=>mix(base,value,f.active)
    m.vertexColors=false
    let dye=m.colorNode.mul(rgb)
    if(steel){
      dye=steel.colour(dye)
      const {chip,rust,drips}=steel
      m.roughnessNode=mix(m.roughnessNode,rust.mul(.29).add(.44),chip).add(drips.mul(.093))
        .max(steel.suspension.mul(.59)).min(.99)
      m.metalnessNode=mix(m.metalnessNode,rust.mul(-.72).add(.82),chip)
      coat=coat.mul(chip.oneMinus()).mul(polish)
      skyWeight=skyWeight.mul(polish)
    }
    m.colorNode=choose(dye,f.colour)
    m.normalNode=normalViewGeometry.mul(faceDirection).add(toView(choose(slope,f.tilt))).normalize()
    m.roughnessNode=choose(m.roughnessNode,f.rough)
    m.metalnessNode=choose(m.metalnessNode,f.metal)
    m.aoNode=choose(m.aoNode,f.ao)
    sheen=choose(sheen,sky.mul(openness.mul(.42).add(.58)).mul(f.fill).mul(f.civic.oneMinus()))
    skyWeight=skyWeight.mul(f.active.oneMinus())
    cloth=choose(cloth,f.cloth)
    coat=choose(coat,f.coat)
    commercial=f
  }
  satinLimit(m,commercial?commercial.active.max(sheet):sheet)
  const optical=commercial?glass.add(commercial.optical):glass
  m.setupLightingModel=()=>new HeritageLight(stage,{sheen,skyWeight,cloth,glass:optical,coat,commercial})
  m.emissiveNode=glazing(stage,glass)
  if(commercial)m.emissiveNode=m.emissiveNode.add(commercial.fill.mul(commercial.civic))
  return m
}

function standard(source){
  const m=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,source)
  return m
}

export function heritageCraft(stage,net,survey){
  const deck=groundLevel(net),{above}=deck,fields=new Map(),dressed=new Map()
  const facade=panelSurvey(stage.fittings,survey)
  masts(stage,above)
  function dress(source,kind,parts,streams){
    if(dressed.has(source))return dressed.get(source)
    if(source.transparent||source.alphaTest||source.alphaMap)return source
    const key=kindOf(source)
    let m
    if(kind==='finishes'){
      const civic=survey.civic.names.has(parts[0].mesh)
      m=hardware(stage,source,facade.apply(parts,streams),deck,survey,civic)
    }
    else if(finishes.includes(key)&&!source.map)m=hardware(stage,standard(source),vec4(finishes.indexOf(key)/255,0,0,0))
    else if(key==='Plomb')m=leaded(stage,standard(source))
    else{
      const maps=kind==='maps'?parts[0].layer.maps:
        {color:source.map,detail:source.normalMap,response:source.roughnessMap,kinds:[key]}
      if(!maps.kinds.some(k=>relief[k])||!maps.color||!maps.detail||!maps.response)return source
      m=kind==='maps'?source:standard(source)
      m.map=m.normalMap=m.roughnessMap=m.metalnessMap=null
      if(!fields.has(maps.response)){
        for(const t of [maps.color,maps.detail,maps.response])stage.renderer.initTexture(t)
        fields.set(maps.response,reliefField(maps))
      }
      panels(stage,m,maps,fields.get(maps.response).dst,deck,housingContact(parts,streams,survey.civic),wallReturns(parts,streams))
    }
    dressed.set(source,m)
    return m
  }
  // All originals are resident. Submit the one-off integration in one
  // command buffer, then release the staging ORM pages and bindings.
  function bake(){
    facade.finish()
    if(!fields.size)return
    stage.renderer.compute(Array.from(fields.values(),f=>f.kernel))
    for(const [response,{kernel}] of fields){
      kernel.dispose()
      response.dispose()
    }
    fields.clear()
  }
  return {dress,bake}
}
