import * as T from 'three/webgpu'
import {STREET_LAYER} from './survey.js'
import {depthBracket} from './scene-viewport.js'
import {Fn,If,Loop,globalId,storageTexture,texture3DLevel,texture,textureSize,
  cameraPosition,cameraViewMatrix,cameraWorldMatrix,cameraNear,cameraFar,
  logarithmicDepthToViewZ,perspectiveDepthToViewZ,positionView,positionWorld,positionGeometry,
  screenUV,uv,attribute,varying,reference,float,vec2,vec3,vec4,dot,abs,cos,sin,exp,
  smoothstep,mix} from 'three/tsl'

const frames=16,resolution=128
const turn=(v,c,s)=>vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c)))

// Backtrace a pair of finite-core vortices. Angular speed falls with
// radius, so the outside of each eddy stretches into the neighbouring one.
function curl(p,pivot,rate){
  const v=p.sub(pivot)
  const angle=rate.mul(exp(dot(v,v).mul(-5.3)))
  return turn(v,cos(angle),sin(angle)).add(pivot)
}

// Integrate a short volume ray through the same turbulence as the cloud
// layer. An array gives every frame an isolated filter footprint. Only
// the RG normal, B erosion and A column density survive the startup bake.
export function plumeAtlas({renderer,optics}){
  const columns=new T.StorageArrayTexture(resolution,resolution,frames)
  const atlas=new T.StorageArrayTexture(resolution,resolution,frames)
  atlas.name='Roues · volutes de Loire'
  const layer=globalId.z.toInt()
  const st=vec2(globalId.xy).add(.5).div(resolution)
  const integrate=Fn(()=>{
    const time=float(layer).div(frames-1)
    const p=st.mul(2).sub(1)
    const a=curl(p,vec2(-.34,.14),time.mul(2.84))
    const b=curl(a,vec2(.31,-.13),time.mul(-3.42))
    const offset=vec3(.39,.21,time.mul(.137))
    const noise=q=>texture3DLevel(optics.noise,q,0).r.sub(.53)
    const warp=vec3(b.mul(.32),time.mul(.08))
    const flow=vec2(noise(warp),noise(warp.yzx.add(.31)))
    const xy=b.add(flow.mul(.27))
    const strands=noise(vec3(xy.mul(vec2(1.47,2.4)),time.mul(.26)))
    const body=float(0).toVar()
    Loop(14,({i})=>{
      const q=vec3(xy,float(i).add(.5).div(7).sub(1))
      const macro=noise(q.mul(.24).add(offset))
      const fine=noise(q.yzx.mul(.8).sub(offset.mul(.52)))
      const field=dot(q,q).negate().add(.48).add(macro.mul(1.24)).add(fine.mul(.52))
      body.addAssign(smoothstep(-.15,.24,field.add(strands.mul(.36))))
    })
    const boundary=smoothstep(.56,.97,dot(p,p)).oneMinus()
    storageTexture(columns).depth(layer).store(globalId.xy,vec4(body.div(11).mul(boundary),strands.add(.5),0,1))
  })().compute([resolution/8,resolution/8,frames],[8,8,1]).setName('Roues · advection')
  const relief=Fn(()=>{
    const sample=(x,y)=>texture(columns,st.add(vec2(x,y).div(resolution))).depth(layer).level(0)
    const slope=d=>vec2(sample(-d,0).r.sub(sample(d,0).r),sample(0,-d).r.sub(sample(0,d).r))
    const n=vec3(slope(1).mul(1.45).add(slope(3).mul(1.85)),.64).normalize()
    storageTexture(atlas).depth(layer).store(globalId.xy,vec4(n.xy.mul(.5).add(.5),sample(0,0).gr))
  })().compute([resolution/8,resolution/8,frames],[8,8,1]).setName('Roues · relief')
  renderer.compute([integrate,relief])
  integrate.dispose()
  relief.dispose()
  columns.dispose()
  return atlas
}

// The signed lateral coordinate folds the two rear light sockets onto
// one distance calculation. Suppress forward leakage through the boot.
export function tailFlux(wet,p,airborne=false){
  const delta=p.sub(wet.tails.xyz)
  const along=dot(delta,wet.back)
  const across=abs(dot(delta,wet.side)).sub(wet.tails.w)
  if(airborne){
    // The lenses sit under the lip of the boot. Restrict the upper
    // spill and let the cone die rapidly outside either wheel track.
    const beam=smoothstep(-.46,.22,along).mul(smoothstep(-.14,.32,delta.y).oneMinus())
    const r2=across.mul(across).mul(5.9).add(delta.y.mul(delta.y).mul(1.7)).add(along.mul(along).mul(.68))
    return wet.gain.y.mul(beam).div(r2.add(.61))
  }
  const range=across.mul(across).mul(2.93).add(delta.y.mul(delta.y).mul(1.54)).add(along.mul(along).mul(.36))
  return wet.gain.y.mul(smoothstep(-.79,.16,along)).div(range.add(.51))
}

// Henyey-Greenstein phase relative to an isotropic scatterer, g = 0.53.
function phase(cosine){
  const d=cosine.clamp(-1,1).mul(-1.06).add(1.2809)
  return d.inverseSqrt().mul(.7191).div(d)
}

export function plumeMaterial(mat,stage,map,depth,viewport){
  const point=attribute('mistCentre','vec4'),props=attribute('mistSpin','vec4')
  const wake=attribute('mistWake','vec4')
  const water=props.z.lessThan(.5),dust=props.z.greaterThan(1.5)
  // Perspective interpolation can move the material ID a few ulps
  // either side of one. Use the same boundaries as water and dust.
  const smoke=water.or(dust).not()
  const {sunDir,night,rain,overcast,dusk}=stage.optics
  const wet=stage.wetStreet
  // The flow follows the axle at emission even after the car has turned.
  // Counter-rotating cores entrain more air in the rear diffuser wake.
  // At higher speed the vortex forms sooner, keeping its crest in the
  // same few metres of road behind the vehicle.
  const rush=smoothstep(.78,1,abs(wake.w))
  const eddy=sin(props.x.add(wake.z.mul(5.3)))
  const roll=wake.z.mul(water.select(rush.mul(5).add(11),smoke.select(eddy.mul(3.1).add(7.4),7.4)))
  // Keep hot rubber close to the contact patch before the wake picks
  // it up. Give successive wisps slightly different rates of expansion.
  const rise=smoke.select(eddy.mul(.042).add(.27),.173)
  const entrain=smoothstep(0,water.select(rush.mul(-.073).add(.22),rise),wake.z).mul(abs(wake.w))
  const swell=entrain.mul(water.select(rush.mul(.15).add(.29),smoke.select(.48,.64)))
  const lift=entrain.mul(cos(roll).oneMinus().mul(.11).add(water.select(rush.mul(.13).add(.116),smoke.select(.29,.44))))
  const out=entrain.mul(sin(roll).mul(.15).add(water.select(.19,smoke.select(.28,.32)))).add(smoke.select(eddy.mul(entrain).mul(.13),0))
  const centre=point.xyz.add(vec3(wake.x.mul(out),lift,wake.y.mul(out)))
  const radius=point.w.add(swell)
  const angle=props.x.add(wake.w.mul(roll).mul(.24))
  const basis=varying(vec2(cos(angle),sin(angle)))
  mat.positionNode=Fn(()=>{
    const xy=turn(positionGeometry.xy,cos(angle),sin(angle))
    const stretch=water.select(vec2(1.46,1.22),vec2(1.37,1.38))
    return centre.add(cameraWorldMatrix.mul(vec4(xy.mul(stretch).mul(radius),0,0)).xyz)
  })()
  const illumination=varying(Fn(()=>{
    const lamp=stage.lamps.at(centre)
    const amber=vec3(.79,.414,.157).mul(lamp.w.min(1.7))
    const passing=stage.passing.scattering(centre)
    return amber.add(passing)
  })())
  const sunlight=varying(Fn(()=>{
    const dir=cameraViewMatrix.mul(vec4(sunDir,0)).xyz
    const toEye=cameraPosition.sub(centre)
    const cosine=dot(toEye,sunDir).negate().div(dot(toEye,toEye).max(.001).sqrt())
    return vec4(dir,phase(cosine))
  })())
  const toZ=stage.renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
  mat.fragmentNode=Fn(()=>{
    const age=props.w
    const frame=age.mul(frames-4).add(sin(props.x).add(1))
    const local=uv().sub(.5)
    const swirl=dot(local,local).mul(-10).exp().mul(age).mul(wake.w).mul(smoke.select(4.4,2.36))
    const coord=turn(local,cos(swirl),sin(swirl)).add(.5)
    const sample=i=>texture(map,coord).depth(i.toInt()).level(0)
    const field=mix(sample(frame.floor()),sample(frame.floor().add(1)),frame.fract())
    const tangent=turn(field.rg.mul(2).sub(1),cos(swirl),sin(swirl).negate())
    const slope=turn(tangent,basis.x,basis.y)
    const n=vec3(slope,dot(slope,slope).oneMinus().max(.001).sqrt())
    // Let the advected fine strands open gaps in a smoke column. Water
    // and mineral dust keep their original, more uniform scattering.
    const strands=smoothstep(.29,.70,field.b).mul(1.18).add(.25)
    const grain=field.b.mul(water.select(1.64,.94)).add(water.select(.21,.56))
    const thickness=field.a.mul(smoke.select(strands,grain))
    const facing=dot(n,sunlight.xyz).mul(.5).add(.5)
    const rim=n.z.oneMinus().mul(.76).add(field.a.oneMinus().mul(.41))
    // Occlude the direct beam along the sun-facing column. The underside
    // sees less sky but retains cool diffuse fill through the shadow.
    const height=turn(local,basis.x,basis.y).y
    const underside=smoothstep(-.28,.27,height.add(n.y.mul(.18))).oneMinus()
    const path=smoke.select(facing.oneMinus().mul(4.62).add(underside.mul(.89)),facing.oneMinus().mul(2.44))
    const transmit=exp(thickness.mul(path).negate())
    const day=night.oneMinus()
    const direct=day.mul(overcast.mul(-.69).add(1))
    const sky=mix(vec3(.39,.47,.59),vec3(.022,.038,.068),night)
      .mul(n.y.mul(smoke.select(.49,.34)).add(.89)).mul(rain.mul(-.13).add(1))
      .mul(smoke.select(underside.mul(-.46).add(1.11),1))
    const key=vec3(.79,.74,.66).add(vec3(.12,-.22,-.38).mul(dusk))
    const sun=key.mul(facing.add(rim.mul(smoke.select(.81,.6))).add(sunlight.w.mul(.13))).mul(transmit).mul(direct)
    const pigment=dust.select(vec3(.99,.713,.42),water.select(vec3(.93,.978,1),vec3(.94,.955,.98)))
    const beam=illumination.mul(rim.mul(.52).add(.69))
    // Evaluate across each billow so a lit centre cannot colour the
    // entire crest above the rear quarter panel.
    const tail=tailFlux(wet,positionWorld,true)
    const ruby=vec3(1,.006,.009).mul(tail).mul(night.mul(.213).add(.018)).mul(rim.mul(.54).add(.78))
    const ambient=sky.mul(night.mul(tail.min(1)).mul(-.66).add(1))
    const tint=ambient.add(sun).add(beam).mul(pigment).add(ruby)
    const limit=night.mul(.58).add(1.08)
    const rgb=tint.mul(limit.div(tint.r.max(tint.g).max(tint.b).max(limit)))
    const near=smoothstep(2.02,4.06,positionView.z.negate())
    // Once the core disperses, the same mass covers a larger projected
    // area. Without dilution a car turning through its own wake whites out.
    const dilution=radius.sub(.79).max(0).mul(smoke.select(1.4,1.63)).pow2().add(1).reciprocal()
    const dry=dust.select(2.82,thickness.mul(2.1).add(5.4)).mul(dilution)
    const density=props.y.mul(thickness).mul(water.select(3.03,dry))
    let opacity=exp(density.negate()).oneMinus().mul(near)
    if(depth){
      const z=toZ(texture(depth,viewport.map(screenUV)).r,cameraNear,cameraFar)
      opacity=opacity.mul(smoothstep(0,radius.mul(.39).add(.052),positionView.z.sub(z)))
    }
    return vec4(rgb,opacity)
  })()
  return mat
}

// Reconstruct premultiplied radiance and extinction together. Test the
// bilinear footprint first so clear sky and empty road cost one read.
export function resolvePlumes(map,at,z,depthAt){
  const pixel=texture(map,at).level(0).toVar()
  If(pixel.a.greaterThan(.0001),()=>{
    const size=vec2(textureSize(texture(map)))
    const q=at.mul(size).sub(.5)
    const origin=q.floor().add(.5)
    const f=q.fract()
    const taps=[]
    for(const x of [0,1])for(const y of [0,1]){
      const tap=origin.add(vec2(x,y)).div(size)
      const bilinear=(x?f.x:f.x.oneMinus()).mul(y?f.y:f.y.oneMinus())
      taps.push({tap,bilinear,depth:depthAt(tap).toVar()})
    }
    const gap=depthBracket(z,taps.map(t=>t.depth))
    const sum=vec4(0).toVar(),weight=float(0).toVar()
    for(const {tap,bilinear,depth} of taps){
      const delta=abs(depth.sub(z)).sub(gap)
      const gate=smoothstep(.04,z.mul(.031).add(.098),delta).oneMinus()
      const w=bilinear.mul(gate)
      sum.addAssign(texture(map,tap).level(0).mul(w))
      weight.addAssign(w)
    }
    pixel.assign(sum.div(weight.max(.055)))
  })
  return pixel
}

// Two quads per site. The first is a horizontal expanding capillary
// ring, the second is a detached, camera-facing bead. No mist billboard.
function crownGeometry(capacity){
  const g=new T.InstancedBufferGeometry()
  const vertices=[],indices=[]
  for(const z of [0,1]){
    const j=vertices.length/3
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])vertices.push(x,y,z)
    indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('strike',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4))
  g.instanceCount=0
  return g
}

function crownMaterial(shower){
  const {stage,fall,fade}=shower
  const mat=new T.MeshBasicNodeMaterial({name:'Loire · couronnes de pluie',transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const base=attribute('strike','vec4'),drip=base.w.lessThan(0)
  const film=positionGeometry.z.lessThan(.5)
  const seed=base.w.abs(),point=base.xyz
  const phase=fall.mul(seed.mul(4).floor().add(6).mul(.25)).add(seed)
  const age=phase.fract().mul(drip.select(1.34,3.2)).min(1)
  const size=seed.mul(83).fract().mul(.48).add(.78)
  const eye=point.sub(cameraPosition),range=dot(eye,eye)
  const near=smoothstep(.72,4,range),far=smoothstep(68,142,range).oneMinus()
  const shelter=smoothstep(.04,.18,shower.clearance(point))
  const rain=reference('visible','bool',shower.mesh).select(stage.optics.rain,0)
  const visible=near.mul(far).mul(shelter).mul(rain).mul(fade)
  mat.positionNode=Fn(()=>{
    const theta=phase.floor().mul(2.4).add(seed.mul(39))
    const dir=vec2(cos(theta),sin(theta))
    const q=positionGeometry.xy
    const radius=age.mul(.015).add(.003)
    const ring=vec3(q.x,0,q.y).mul(radius.mul(size))
    const offset=dir.mul(age.mul(.024))
    const bead=vec3(offset.x,age.mul(age.oneMinus()).mul(.061),offset.y)
    const span=drip.select(vec2(.0018,.018),vec2(.00155,.00235))
    const card=cameraWorldMatrix.mul(vec4(q.mul(span),0,0)).xyz
    const path=drip.select(vec3(.047,-.84,-.019).mul(age.mul(age)),bead.mul(size)).add(card)
    const live=age.lessThan(1).and(visible.greaterThan(.0001)).and(drip.and(film).not())
    return point.add(live.select(film.select(ring,path),vec3(0)))
  })()
  const shade=varying(Fn(()=>{
    const wet=stage.wetStreet
    const front=wet.lamps.xyz.sub(point)
    const along=dot(front,wet.back)
    const lateral=abs(dot(front,wet.side))
    const beam=smoothstep(0,.84,along).mul(smoothstep(1.06,along.max(0).mul(.35).add(1.52),lateral).oneMinus())
      .mul(smoothstep(3,14,along).oneMinus())
    const sky=mix(vec3(.48,.62,.78),vec3(.039,.071,.122),stage.optics.night)
    const amber=stage.lamps.at(point).w.mul(.64).add(beam.mul(wet.gain.x))
    const tint=sky.add(vec3(1,.76,.45).mul(amber)).add(vec3(.41,.013,.008).mul(tailFlux(wet,point)))
    const coverage=film.select(.32,drip.select(.39,.64))
    const decay=smoothstep(.12,1,age).oneMinus()
    return vec4(tint.min(1.52),coverage.mul(decay).mul(visible))
  })())
  mat.fragmentNode=Fn(()=>{
    const q=positionGeometry.xy,r2=dot(q,q)
    const rim=smoothstep(.23,.61,r2).mul(smoothstep(.61,.96,r2).oneMinus())
    const arc=q.y.mul(.37).add(.63)
    return vec4(shade.rgb,shade.a.mul(film.select(rim.mul(arc),r2.oneMinus().max(0))))
  })()
  return mat
}

const cells=96,pitch=.8/3
const wrap=i=>((i%cells)+cells)%cells

// A toroidal cache of surveyed strike locations. On a straight run only
// the newly exposed strip needs surface queries. Nothing follows the camera
// between cell crossings, and a dry frame submits no work.
export class RainImpacts {
  hit={y:0,code:0}
  deck={}
  sites=new Float32Array(cells*cells*4)
  constructor(shower,net){
    this.net=net
    this.stage=shower.stage
    const mesh=this.mesh=new T.Mesh(crownGeometry(cells*cells),crownMaterial(shower))
    mesh.name=mesh.material.name
    mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.visible=false
    mesh.layers.set(STREET_LAYER)
    mesh.renderOrder=4
    this.stage.scene.add(mesh)
  }
  update(raining){
    const {mesh,stage,sites,net,hit}=this
    mesh.visible=raining&&!!net.contact
    if(!mesh.visible)return
    const eye=stage.camera.position,h=stage.focus.y
    const x0=Math.floor(eye.x/pitch)-cells/2,z0=Math.floor(eye.z/pitch)-cells/2
    const sameLevel=Math.abs(h-this.height)<2
    if(sameLevel&&x0===this.x&&z0===this.z)return
    for(let i=x0;i<x0+cells;i++)for(let j=z0;j<z0+cells;j++){
      if(sameLevel&&i>=this.x&&i<this.x+cells&&j>=this.z&&j<this.z+cells)continue
      const k=(wrap(i)+wrap(j)*cells)*4
      let hash=Math.imul(i,73856093)^Math.imul(j,19349663)
      hash=Math.imul(hash^(hash>>>16),0x7feb352d)
      const x=(i+.09+(hash&255)*.0032)*pitch,z=(j+.09+((hash>>>8)&255)*.0032)*pitch
      const deck=net.deckAt(x,z,h,this.deck)
      // Negative seeds select falling beads in the same instance stream.
      // Snap to the inside lip of the rail, or the inside carrying cable.
      const off=Math.abs(deck?.off??0)
      if(deck&&off>3.97&&off<4.19){
        const {dx,dz,len}=net.deck,s=deck.t*len
        const cable=off>4.12
        const shift=((cable?4.31:4.04)-off)*Math.sign(deck.off)/len
        const d=Math.min(s,len-s)
        const u=d<44.893?d/44.893:(s-89.925)/90.05-Math.round((s-89.925)/90.05)
        const height=d<44.893?1.623+12.61*u*u:(d>135?1.829:1.902)+49.24*u*u
        sites[k]=x-dz*shift;sites[k+1]=deck.y+(cable?height-.028:.917);sites[k+2]=z+dx*shift
        sites[k+3]=-((hash>>>16)+.5)/65536
        continue
      }
      const paved=deck?Math.abs(deck.off)<=2.98:net.contact.lookup(x,z,h,hit)&&
        (hit.code===2||hit.code===5||hit.code===8)
      if(!paved){
        sites[k+3]=0
        continue
      }
      sites[k]=x;sites[k+1]=(deck?.y??hit.y)+.004;sites[k+2]=z
      sites[k+3]=((hash>>>16)+.5)/65536
    }
    this.x=x0;this.z=z0
    if(!sameLevel)this.height=h
    const {strike}=mesh.geometry.attributes
    let n=0
    for(let k=0;k<sites.length;k+=4){
      if(sites[k+3])strike.setXYZW(n++,sites[k],sites[k+1],sites[k+2],sites[k+3])
    }
    mesh.geometry.instanceCount=n
    strike.clearUpdateRanges()
    if(n)strike.addUpdateRange(0,n*4)
    strike.needsUpdate=true
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.material.dispose()
    this.mesh.geometry.dispose()
  }
}
