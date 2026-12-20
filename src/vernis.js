import * as T from 'three/webgpu'
import {shellHit} from './vehicle-reflections.js'
import {Fn,If,uniform,cubeTexture,frontFacing,vec2,vec3,vec4,dot,attribute,positionGeometry,normalGeometry,
  cameraPosition,positionWorld,normalWorld,renderGroup,reflect,diffuseColor,
  highpModelViewMatrix,normalViewGeometry,negateOnBackSide,materialRoughness,materialClearcoat,
  materialClearcoatRoughness,texture,dFdx,dFdy,mix,smoothstep} from 'three/tsl'

export function paintTextures(raw){
  if(raw.byteLength<24)throw Error('Missing water on paint')
  const [signature,a,b,p,q,n]=new Uint32Array(raw,0,6)
  const offset=24+4*(a*a+b*b)
  if(signature!==0x32455652||!a||!b||!p||!q||!n||offset+n!==raw.byteLength)
    throw Error('Invalid water on paint')
  const field=(size,start,name)=>{
    const map=new T.DataTexture(new Uint8Array(raw,start,4*size*size),size,size)
    map.name=name
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.generateMipmaps=true
    map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter
    map.anisotropy=4
    map.needsUpdate=true
    return map
  }
  const exposure=Float32Array.from(new Uint8Array(raw,offset,n),v=>v/255)
  return {caps:field(a,24,'RIVE · perles'),tracks:field(b,24+4*a*a,'RIVE · filets'),
    spacing:p/1000,stride:q/1000,exposure:new T.BufferAttribute(exposure,1)}
}

// The rain bake is indexed by the untouched body. Replay the door cutter's
// edge splits in order, since later cuts may lie on an earlier split edge.
export function paintExposure(geometry,exposure){
  const {count}=geometry.attributes.position
  const splits=geometry.userData.doorSplits
  if(count===exposure.count)return exposure
  if(splits?.length!==3*(count-exposure.count))throw Error('RIVE paint exposure mismatch')
  const values=new Float32Array(count)
  values.set(exposure.array)
  for(let i=0,n=exposure.count;i<splits.length;i+=3,n++){
    const a=values[splits[i]],b=values[splits[i+1]]
    values[n]=a+(b-a)*splits[i+2]
  }
  return new T.BufferAttribute(values,1)
}

// Use the survey at the car itself. A camera on the other side of a portal
// (or a player walking away from the RIVE) must have no say in deposition.
export function underCover(roofList,position){
  const {x,y,z}=position
  outer:for(const roof of roofList){
    if(y+1.27>=roof.ceiling)continue
    for(const p of roof.planes)if(p.x*x+p.y+p.z*z>0)continue outer
    return true
  }
  return false
}

// Both paint batches retain the original glTF frame, in metres, nose at -X.
// Sample in that frame to keep the fine details stuck to the curved body.
// Runners fall towards -Y on vertical panels and follow the longitudinal
// airflow on the bonnet. The stationary population stays fixed to the car.
function drops(data,water,flow,cycle,wet){
  const {caps,tracks,spacing,stride}=data
  return Fn(()=>{
    const result=vec4(0).toVar()
    const p=positionGeometry
    // Derivatives must be taken before the per-finish branch. The small
    // distortion breaks up repetitions without crossing a UV seam.
    const dx=dFdx(p).toVar(),dy=dFdy(p).toVar()
    If(wet.greaterThan(.0001),()=>{
      const q=p.add(p.yzx.mul(15.43).add(p.zxy.mul(9.7)).sin().mul(.0081))
      const n=normalGeometry
      const w2=n.mul(n),w6=w2.mul(w2).mul(w2)
      const w=w6.div(w6.x.add(w6.y).add(w6.z).max(.001))
      // Mip-filter the premultiplied nucleation order with the covered
      // area. Sub-pixel droplets gradually merge into the continuous film.
      const sample=(map,coord,x,y,offset,scale)=>{
        const value=texture(map,coord.div(scale).add(offset)).grad(x.div(scale),y.div(scale))
        const birth=value.a.div(value.b.max(.004)).mul(.77)
        let amount=smoothstep(birth,birth.add(.245),wet)
        if(map===caps){
          // A pinned drop thins slowly and refills quickly on impact.
          // Vary the time across tiles. Only resolved caps need animation.
          const age=cycle.add(dot(q,vec3(1.23,-1.43,.816))).add(birth.mul(1.17)).fract()
          const refill=smoothstep(0,.024,age).mul(smoothstep(.76,.994,age).oneMinus())
          amount=amount.mul(mix(1,refill,smoothstep(.26,.86,value.b)))
        }
        return vec3(value.rg.mul(255/127).sub(128/127),value.b).mul(amount)
      }
      const top=sample(caps,q.xz,dx.xz,dy.xz,0,spacing).mul(w.y).toVar()
      const side=sample(caps,q.xy,dx.xy,dy.xy,.37,spacing).mul(w.z).toVar()
      const end=sample(caps,q.zy,dx.zy,dy.zy,.71,spacing).mul(w.x).toVar()
      If(flow.greaterThan(.001),()=>{
        // The baked tail points along +V. Mirror the longitudinal axis,
        // phase and slope together as the moving layer fades through zero.
        const axis=water.w.lessThan(0).select(1,-1)
        const along=v=>vec2(v.z,v.x.mul(axis))
        const run=sample(tracks,along(q),along(dx),along(dy),vec2(0,water.z.mul(axis).negate()),stride)
        const fall=sample(tracks,q.xy,dx.xy,dy.xy,vec2(.31,water.y),stride)
        const tail=sample(tracks,q.zy,dx.zy,dy.zy,vec2(.62,water.y),stride)
        top.addAssign(vec3(run.y.mul(axis),run.x,run.z).mul(w.y).mul(water.w.abs()).mul(flow))
        side.addAssign(fall.mul(w.z).mul(flow))
        end.addAssign(tail.mul(w.x).mul(flow))
      })
      const slope=vec3(top.x.add(side.x),side.y.add(end.y),top.y.add(end.x))
      const area=top.z.add(side.z).add(end.z).min(1)
      result.assign(vec4(slope,area))
    })
    return result
  })()
}

// A broad sky reflection sweeps up the flanks. Resolve it in
// reflection space so the break travels over the wings when turning,
// including when raindrops tilt the underlying normal.
export function paintFill(stage,primary){
  const enamel=uniform(stage.colour.enamel).setGroup(renderGroup)
  const shoulder=uniform(stage.colour.shoulder).setGroup(renderGroup)
  return Fn(builder=>{
    const eye=cameraPosition.sub(positionWorld).normalize()
    const n=normalWorld
    const facing=dot(n,eye).saturate()
    const ray=reflect(eye.negate(),n)
    const rise=smoothstep(-.4,.78,n.y)
    const edge=facing.oneMinus().pow2()
    const height=ray.y.add(dot(stage.optics.atmosphere.celestial.sun.xz,ray.xz).mul(.094))
    const card=smoothstep(.389,.568,height).mul(smoothstep(.61,.765,height).oneMinus())
    // The Clio's diffuse colour already includes the red pigment and
    // baked occlusion. Borrow only the livery's changing light level.
    let base=enamel
    if(!primary||builder.material.userData.solidPaint){
      const pigment=primary?diffuseColor.rgb:attribute('color','vec3')
      base=pigment.mul(enamel.y.mul(3.14))
    }
    const tint=base.mul(rise.mul(.77).add(.35)).mul(edge.mul(.36).add(.96))
    let strip=shoulder.mul(card).mul(edge.mul(.65).add(.05))
    if((stage.reflections.sky||stage.reflections.soft)&&stage.coach){
      // A doorway must interrupt the broad return from the open sky.
      // Depth is stored in units of 256 m. Only the sky reaches 1.
      const {maps,phase,gain,origins}=stage.coach
      const visibility=i=>{
        const depth=p=>cubeTexture(maps[i].texture,p).level(0).a
        const seen=p=>smoothstep(.41,.99,depth(p))
        if(!stage.reflections.soft)return seen(ray)
        const q=shellHit(ray,positionWorld.sub(origins[i]),depth(ray).mul(256))
        // Match the angular footprint of the clear coat. The four rays
        // spread across the two sides of a skyline instead of stepping
        // from a full sky return to black in one texel.
        const h=.012
        return seen(q.add(vec3(h,h,h))).add(seen(q.add(vec3(h,-h,-h))))
          .add(seen(q.add(vec3(-h,h,-h)))).add(seen(q.add(vec3(-h,-h,h)))).mul(.25)
      }
      const filtered=strip.toVar()
      If(gain.greaterThan(0).and(card.greaterThan(0)),()=>{
        filtered.mulAssign(mix(visibility(0),visibility(1),phase))
      })
      strip=filtered
    }
    const mask=primary?frontFacing:frontFacing.and(attribute('enamel','float').greaterThan(.5))
    return mask.select(tint.add(strip),vec3(0))
  })()
}

function varnish(material,paint,masked){
  const {water,flow,data}=paint
  // Some panels are single double-sided sheets. A sky-facing roof is wet
  // on the outside only, even when its underside fills the cockpit view.
  const wet=frontFacing.select(masked?water.x.mul(attribute('enamel','float')):water.x,0)
  const field=drops(data,water,flow,paint.cycle,wet)
  // Rotate only the perturbation. Translating the world position through
  // a kilometre-scale scene here would introduce visible swimming.
  const base=negateOnBackSide(normalViewGeometry)
  const tilt=highpModelViewMatrix.mul(vec4(field.xyz,0)).xyz
  const tangent=tilt.sub(base.mul(dot(tilt,base)))
  const deform=(k,dry=base)=>wet.greaterThan(.0001).select(dry.add(tangent.mul(k)).normalize(),dry)
  // Very small curved mirrors concentrate the sun into subpixel flashes.
  // Widen the lobe only where its slope changes within a screen pixel.
  const dx=dFdx(field.xyz),dy=dFdy(field.xyz)
  const variance=dot(dx,dx).add(dot(dy,dy))
  const spread=smoothstep(.002,.176,variance).mul(wet)
  material.normalNode=deform(.49,material.normalNode??base)
  material.clearcoatNormalNode=deform(1.34,material.clearcoatNormalNode??base)
  const rough=material.roughnessNode??materialRoughness
  const coat=material.clearcoatNode??materialClearcoat
  const sheen=material.clearcoatRoughnessNode??materialClearcoatRoughness
  material.roughnessNode=mix(rough,.168,wet).sub(field.w.mul(.026)).add(spread.mul(.089))
  material.clearcoatNode=mix(coat,.735,wet).add(field.w.mul(.24))
  material.clearcoatRoughnessNode=mix(sheen,.087,wet).sub(field.w.mul(.011)).add(spread.mul(.131))
}

export class PaintRain {
  water=uniform(new T.Vector4(0,0,0,0))
  flow=uniform(0)
  cycle=uniform(0)
  enabled=true
  constructor(data){
    this.data=data
    this.reset(0)
  }
  install(stage){
    const materials=new Map()
    stage.player.traverse(mesh=>{
      if(!mesh.isMesh)return
      const original=mesh.material
      const trim=original.name.startsWith('RIVE · metal')
      // The Clio uses a separate painted skin. RIVE's exposure values
      // follow the original Rive37.glb vertex order and livery batches.
      const skin=original.name==='Paint'
      if(!skin&&!trim&&!original.name.startsWith('01 '))return
      if(!skin&&!trim){
        const {exposure}=this.data
        mesh.geometry.setAttribute('enamel',paintExposure(mesh.geometry,exposure))
      }
      if(!materials.has(original)){
        const node=stage.renderer.library.fromMaterial(original)
        if(!node)return
        varnish(node,this,!skin)
        node.userData.polishedPaint=true
        node.userData.primaryPaint=!trim
        if(skin)node.userData.solidPaint=true
        materials.set(original,node)
      }
      mesh.material=materials.get(original)
    })
  }
  reset(deposit){
    this.amount=deposit
    this.cycle.value=0
    this.down=0;this.back=0;this.sweep=0;this.direction=0
  }
  update(dt,stage,speed){
    const {player,shower,rain,hour}=stage
    if(!this.amount&&rain<.012){
      this.water.value.setScalar(0)
      this.flow.value=0
      return
    }
    if(dt>0){
      const caught=rain>=.012&&!underCover(shower.roofs,player.position)?rain:0
      const wind=Math.min(1,Math.abs(speed)/32)
      // Independent, exponential deposition and shedding. A passing shower
      // can leave beads long after the last rain streak has vanished.
      const fill=.84*caught
      const drain=(1-caught)*(.024+.021*(1-hour))+.079*wind*wind
      const rate=fill+drain
      this.amount+=(fill/rate-this.amount)*-Math.expm1(-rate*dt)
      if(!caught&&this.amount<.001)this.amount=0
      this.cycle.value=(this.cycle.value+dt*caught*(.183+.061*wind))%1
      const charge=this.amount*this.amount
      this.down=(this.down+dt*(.026+.079*charge)/this.data.stride)%1
      // Smooth the population, but keep the orientation in step with
      // travel. Let the moving layer disappear below walking speed.
      this.direction=Math.max(-1,Math.min(1,speed/2))
      this.back=(this.back+dt*(.0038+.29*wind*wind)*charge*this.direction/this.data.stride)%1
      this.sweep+=(Math.min(1,wind*2.7)-this.sweep)*-Math.expm1(-3.7*dt)
    }
    // The orbit lens reaches 56 m. Let the filtered slopes converge to a
    // sheen there, without making the paint suddenly dry as the lens moves.
    this.water.value.set(this.enabled?this.amount:0,this.down,this.back,this.sweep*this.direction)
    this.flow.value=stage.quality==='performance'?0:Math.min(1,Math.max(0,2.1*this.amount-.86))
  }
}
