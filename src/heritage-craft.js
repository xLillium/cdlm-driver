import * as T from 'three/webgpu'
import {Fn,If,Loop,Break,Return,attribute,globalId,storageTexture,texture,textureLoad,uv,float,vec2,vec3,vec4,
  smoothstep,mix,dot,cross,dFdx,dFdy,fwidth,normalMap,normalWorld,normalWorldGeometry,
  normalView,normalViewGeometry,positionViewDirection,cameraViewMatrix,cameraPosition,positionWorld,faceDirection,
  diffuseColor,reflect,materialReference} from 'three/tsl'
import {reflectedStreet} from './artisan.js'
import {markCommerce,commercialFinish,satinLimit} from './commerce-craft.js'
import {markCivic,civicFinish,masts} from './civic-craft.js'
import {Grid} from './math.js'
import {lanternLight,stoneLight} from './stone-light.js'

// Peak-to-trough relief in metres. The UV Jacobian supplies the actual
// scale of the cut, including the stretched blocks around tapered piers.
const relief={
  Tuffeau:.012,Soubassement:.014,Moellon:.018,Brique:.006,Enduit:.005,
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
  return p.y.sub(pier.select(curb,ground))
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
function grain(stage,scale){
  const q=p.mul(scale)
  const weights=n.mul(n).mul(n).mul(n)
  const w=weights.div(dot(weights,vec3(1)))
  const read=st=>texture(stage.mats.render.normalMap,st).rg.sub(.5)
  const x=read(q.zy).mul(w.x),y=read(q.xz).mul(w.y),z=read(q.xy).mul(w.z)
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
  direct(data,builder){
    if(data.lightNode.light!==this.stage.sun)return super.direct(data,builder)
    const {lightColor,lightDirection,reflectedLight}=data
    const light=this.shadow?lightColor.mul(this.shadow.mul(-.78).add(1)):lightColor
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

function facade(stage,above,base,cavity,ashlar,wood,grit){
  const {wetness}=stage.optics
  const {openness}=stage.skylight
  const age=stage.mats.render.map
  const wall=vec2(p.x.add(p.z.mul(.76)),p.y)
  const fleck=texture(age,wall.div(1.73)).g.sub(.81)
  const salt=texture(age,wall.div(5.3)).g.sub(.81)
  const limit=salt.mul(1.14).add(fleck.mul(.82)).add(wetness.mul(.14)).add(.55).clamp(.28,.85)
  const contact=smoothstep(-.02,0,above).mul(smoothstep(.22,.71,n.y.abs()).oneMinus())
  const damp=smoothstep(.03,limit,above).oneMinus().mul(contact)
  const toe=smoothstep(0,.19,above).oneMinus().mul(contact)
  const exposed=n.y.mul(faceDirection)
  const cap=smoothstep(.35,.91,exposed)
  const shelter=openness.oneMinus()
  const soffit=smoothstep(.15,.72,exposed.negate()).mul(shelter)
  const streak=texture(age,wall.mul(vec2(1.81,.153))).g.sub(.81)
  const rain=streak.mul(2.6).add(.53).clamp().mul(soffit)
  const mossZone=damp.mul(cavity).add(cap.mul(shelter).mul(.46)).clamp().mul(wood.oneMinus())
  const moss=smoothstep(-.095,.078,salt.add(fleck.mul(.78))).mul(mossZone)
  const shade=damp.mul(wetness.mul(.14).add(.31)).add(toe.mul(.38))
    .add(soffit.mul(.18)).add(rain.mul(.29)).clamp(0,.78)
  // Modulate the baked, irregular ashlar cuts by their own pigment.
  // Change the mix of honey and ivory over many courses without laying a
  // second, regular joint grid or a dark noise field over the limewash.
  const tone=base.g.sub(.548).mul(3.2).clamp(-.55,.55)
  const phase=dot(p,vec3(.431,.273,-.529)).sin()
  const warmth=tone.mul(phase.mul(.58).add(.57)).mul(ashlar)
  const stone=base.mul(warmth.mul(vec3(.21,.105,-.095)).add(1))
  const dust=mix(stone,vec3(.61,.53,.42),cap.mul(.106).mul(wood.oneMinus()))
  const pits=grit.length().mul(.48).min(.13)
  const pigment=mix(dust,vec3(.127,.17,.052),moss.mul(.77))
    .mul(shade.oneMinus()).mul(cavity.mul(-.28).add(1)).mul(pits.oneMinus())
  const occlusion=toe.mul(.47).add(damp.mul(.14)).add(soffit.mul(.53)).add(cavity.mul(.46))
  const satin=damp.mul(-.175).sub(wetness.mul(cap).mul(.27)).add(moss.mul(.136))
  return {pigment,ao:occlusion.oneMinus().max(.18),satin}
}

function slates(stage,base,cavity,rough,clay,st){
  const row=st.y.mul(mix(31,18,clay))
  const plane=vec2(st.x.mul(mix(23,22,clay)),row)
  const width=fwidth(uv()).mul(vec2(23,31))
  const resolve=smoothstep(.27,.96,width.x.max(width.y)).oneMinus()
  const cell=vec2(plane.x.add(row.floor().mod(2).mul(.5).mul(clay.oneMinus())),row).floor()
  const seed=dot(cell,vec2(.754877,.56984)).fract()
  const tilt=vec2(seed,seed.mul(7.31).fract()).sub(.5).mul(resolve)
  const field=p.xz.add(vec2(.53,-.42).mul(p.y))
  const patch=texture(stage.mats.render.map,field.div(13.71)).g.sub(.81)
  const patina=texture(stage.mats.render.map,field.div(3.53)).g.sub(.81)
  const old=patch.mul(1.8).add(patina).add(cavity.mul(.066))
  const lichen=smoothstep(.117,.298,old)
  const shade=cavity.mul(-.44).add(1)
  const silver=patch.mul(1.42).add(tilt.x.mul(.34)).clamp(-.31,.41)
  const slate=base.mul(vec3(1.21,1,.76).mul(silver).add(1))
  const pigment=mix(slate,vec3(.191,.153,.063),lichen.mul(.52))
    .mul(shade).mul(stage.optics.wetness.mul(-.24).add(1))
  // Shallow pitches reflect a broad solar highlight. Keep the steep
  // mansard apron and the cleaved colour of each slate independent of it.
  const alignment=dot(reflect(stage.optics.sunDir.negate(),n),eye)
  const glare=smoothstep(.35,.76,n.y.abs()).mul(smoothstep(.78,.985,alignment))
  const gloss=rough.sub(mix(.147,.073,clay)).add(tilt.y.mul(.18)).add(lichen.mul(.24))
    .sub(stage.optics.wetness.mul(.115)).clamp(mix(.24,.59,glare),.91)
  const sheen=stage.skylight.openness.mul(rim.pow(3).mul(.24).add(.072))
    .mul(tilt.x.mul(.54).add(silver).add(1)).mul(cavity.oneMinus()).mul(lichen.oneMinus()).mul(clay.mul(-.73).add(1))
  return {pigment,gloss,sheen,tilt:tilt.mul(.112)}
}

// A weak crown in each light steers the sky independently. Keep the
// interior in the wall frame, recessed behind the specular surface.
function glazing(stage,glass){
  return Fn(()=>{
    const result=vec3(0).toVar()
    If(glass.greaterThan(.002),()=>{
      const ray=reflect(eye.negate(),normalWorld)
      const reflection=reflectedStreet(stage,ray,n,false)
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
  m.colorNode=texture(m.map,uv()).rgb.mul(vec3(m.color.r,m.color.g,m.color.b)).mul(glass.mul(-.84).add(1))
  m.metalnessNode=orm.b.add(came.mul(.71))
  m.roughnessNode=filtered(orm.g.sub(glass.mul(.106)),slope)
  m.emissiveNode=glazing(stage,glass)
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

function panels(stage,m,maps,response,above,loggia){
  const {kinds,color,detail}=maps
  const style=color.isDataArrayTexture?attribute('siteLayer','vec2').toVarying().setInterpolation('flat'):null
  const layer=style?.x.toInt()
  const is=key=>mask(kinds,layer,key)
  const ashlarPanel=!style&&(kinds[0]==='Tuffeau'||kinds[0]==='Soubassement')
  const tint=style?style.y:ashlarPanel?materialReference('color','color'):vec3(m.color.r,m.color.g,m.color.b)
  const roof=is('Ardoise').add(is('Tuile'))
  const ashlar=ashlarPanel?float(1):is('Tuffeau').add(is('Soubassement'))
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
  const ray=reliefRay(response,layer,height,stage.optics.sunDir)
  const base=ray.read(color).rgb,finish=ray.read(detail).rgb,orm=ray.read(response)
  const plaster=is('Crepi')
  const cavity=orm.a.mul(active).mul(plaster.mul(-.91).add(1))
  const wall=active.sub(roof)
  let micro=grain(stage,mix(vec3(.81),vec3(2.31,.23,2.31),wood)).mul(wall)
  const lime=mix(base,vec3(.765,.735,.668),plaster.mul(.61))
  const stone=facade(stage,above,lime,cavity,ashlar,wood,micro)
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
  const strength=ashlar.mul(.54).add(active.mul(.29)).add(1).sub(plaster.mul(.58))
  let slope=finish.rg.sub(.5).mul(2).mul(strength)
  if(kinds.includes('Ardoise')||kinds.includes('Tuile')){
    const slate=slates(stage,base,cavity,orm.g,is('Tuile'),ray.st)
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
    const drip=texture(stage.mats.render.map,s.mul(vec2(1.69,.13))).g
    const damp=overhang.mul(.08).add(toe.mul(.125)).mul(smoothstep(.71,.91,drip).oneMinus())
    const falloff=overhang.mul(.28).add(soffit.mul(.24)).add(joint.mul(.28)).add(damp).min(.62)
    const sand=texture(stage.civicAtlas,mix(p.xz,s,vertical).mul(.81)).depth(3)
    const pores=along.mul(sand.r.sub(.5)).add(vec3(0,sand.g.sub(.5),0))
    micro=micro.add(pores.mul(housing).mul(vertical).mul(structural.mul(.37).add(1.16)))
    const plasterTone=vec3(.779,.754,.704).mul(sand.b.sub(.5).mul(.26).add(1))
    const render=mix(plasterTone,vec3(.824,.68,.573),accent)
    const cement=mix(base,vec3(.479,.462,.421),baseCourse.mul(.57).add(concrete.mul(.27)))
    const finishTone=mix(render,cement,structural).mul(falloff.oneMinus())
    const grit=sand.a.sub(.5).mul(structural.mul(.29).add(.08))
    pigment=mix(pigment,finishTone.mul(grit.add(1)),housing)
    ao=mix(ao,falloff.mul(-.87).add(1),housing)
    rough=mix(rough,orm.g.mul(.34).add(.584).sub(damp.mul(.24)).sub(grit.mul(.61)),housing)
    slope=slope.mul(housing.mul(.29).add(1))
  }
  if(loggia||kinds.includes('Ardoise')||kinds.includes('Tuile'))satinLimit(m,roof.max(housing))
  if(kinds.includes('Tuffeau'))stoneLight(m,lanternLight(stage).mul(is('Tuffeau')),cavity)
  const shoulder=smoothstep(.02,.18,orm.r).oneMinus().mul(ashlar)
    .mul(smoothstep(.048,.17,finish.rg.sub(.5).length()))
  m.colorNode=pigment.mul(tint).mul(shoulder.mul(.18).add(1))
  m.aoNode=ao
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

function hardware(stage,m,panel,survey,civic=false){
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
  const wear=bevel.mul(zinc.mul(.62).add(.68)).mul(metal)
  const weave=plane.mul(vec2(274,312))
  const thread=weave.mul(6.283185).sin().mul(smoothstep(vec2(.12),vec2(.52),fwidth(weave)).oneMinus())
  const wave=vec2(panel.w,panel.w.mul(7.31).fract()).sub(.5).mul(.009).mul(glass).mul(valid)
  const fibre=thread.mul(.095).mul(cloth)
  const yarnSlope=vec3(fibre,fibre.x.mul(.69).add(fibre.y.mul(.81)))
  const ripple=vec3(n.z.mul(wave.x),wave.y,n.x.negate().mul(wave.x)).add(yarnSlope)
  const slope=forging.mul(metal.mul(1.39).add(cloth.mul(.58)).add(.16)).mul(glass.oneMinus())
    .add(ripple.sub(n.mul(dot(ripple,n))))
  m.normalNode=normalViewGeometry.mul(faceDirection).add(toView(slope)).normalize()
  const pigment=vec3(m.color.r,m.color.g,m.color.b)
  const oxide=mix(vec3(.81,1.04,1.17),vec3(.46,1.21,.86),is('Bronze'))
  const patina=mix(vec3(1),oxide,zinc.mul(.63).mul(wear))
  const linen=mix(vec3(1),vec3(1.13,.97,.78),cloth)
  const yarn=facets.mul(.63).mul(cloth).add(fibre.x.mul(.36))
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
    m.colorNode=choose(m.colorNode.mul(rgb),f.colour)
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
  const above=groundLevel(net),fields=new Map(),dressed=new Map()
  const facade=panelSurvey(stage.fittings,survey)
  masts(stage,above)
  function dress(source,kind,parts,streams){
    if(dressed.has(source))return dressed.get(source)
    if(source.transparent||source.alphaTest||source.alphaMap)return source
    const key=kindOf(source)
    let m
    if(kind==='finishes'){
      const civic=survey.civic.names.has(parts[0].mesh)
      m=hardware(stage,source,facade.apply(parts,streams),survey,civic)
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
      panels(stage,m,maps,fields.get(maps.response).dst,above,housingContact(parts,streams,survey.civic))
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
