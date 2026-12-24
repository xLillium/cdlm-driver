import * as T from 'three/webgpu'
import {Fn,If,attribute,uniformArray,positionWorld,positionLocal,positionGeometry,cameraPosition,normalWorldGeometry,
  normalViewGeometry,faceDirection,output,texture,uv,vec2,vec3,vec4,float,reflect,
  smoothstep,mix,dot,dFdx,dFdy,fwidth,wgslFn,diffuseColor,materialEmissive,roughness} from 'three/tsl'
import {reflectedStreet} from './artisan.js'
import {STREET_LAYER} from './survey.js'

const world=positionWorld,eye=cameraPosition.sub(world).normalize()
const grazing=dot(normalWorldGeometry,eye).abs().clamp().oneMinus()

// Scene-linear, before bloom. Preserve hue and unit slope at the knee.
// Lacquer, brass, enamel and glass may carry a highlight into the print's
// shoulder. Matte stone, asphalt and cloth stay just above paper white.
// Never touch the alpha attachment.
export const SATIN_KNEE=.78,SATIN_MATTE=.305,SATIN_POLISHED=1.9
export function satinLimit(m,mask=float(1)){
  const peak=output.r.max(output.g).max(output.b).max(SATIN_KNEE)
  const excess=peak.sub(SATIN_KNEE)
  const room=mix(SATIN_POLISHED,SATIN_MATTE,smoothstep(.3,.62,roughness))
  const gain=excess.mul(excess).div(excess.add(room).mul(peak))
  m.outputNode=vec4(output.rgb.mul(gain.mul(mask).oneMinus()),output.a)
}

// Straight-alpha transmission through a thin, parallel plate. The
// underlying pixels are the real display geometry, already depth tested.
// No refraction scene copy (or extra G-buffer target) is necessary.
export function plateGlass(stage,m,edge){
  const {night,wetness}=stage.optics
  const n=normalWorldGeometry
  const across=vec3(n.z,0,n.x.negate())
  const q=vec2(dot(world,across),world.y)
  const st=q.mul(vec2(53,37))
  const seed=dot(st.floor(),vec2(.754877,.56984)).fract()
  const bead=st.fract().sub(.5).add(vec2(seed,seed.mul(13).fract()).sub(.5).mul(.56))
  const film=smoothstep(.04,.19,bead.length()).oneMinus().mul(smoothstep(.52,.81,seed))
    .mul(smoothstep(.28,1.15,fwidth(st).length()).oneMinus()).mul(wetness)
  const optical=Fn(()=>{
    const bevel=smoothstep(vec4(.001),vec4(.014).add(fwidth(edge).mul(.48)),edge).oneMinus()
    const lip=bevel.xy.max(bevel.zw)
    const wipe=texture(stage.mats.render.normalMap,q.mul(vec2(.54,.18))).rg.sub(.5)
    const slope=bevel.zw.sub(bevel.xy).mul(.118).add(wipe.mul(.008)).add(bead.mul(film).mul(2.4))
    const surface=n.add(across.mul(slope.x)).add(vec3(0,slope.y,0)).normalize()
    const mu=dot(eye,surface).abs().clamp()
    const f=mu.oneMinus().pow(5).mul(.955).add(.045)
    // Incoherent front + back reflections, including internal bounces.
    const fresnel=f.mul(2).div(f.add(1))
    const dust=smoothstep(.01,.136,edge.y).oneMinus().pow2().mul(wipe.x.add(.44).clamp())
    // Light crosses the plate twice before leaving the shop. The slant
    // path darkens the room, so the reflection reads against depth.
    // A lit window at dusk stays clear.
    const body=mu.max(.4).reciprocal().mul(stage.optics.dusk.mul(-.094).add(.135))
    const loss=lip.x.max(lip.y).mul(.26).add(dust.mul(.07)).add(film.mul(.17)).add(body)
    const alpha=fresnel.add(fresnel.oneMinus().mul(loss))
    const ray=reflect(eye.negate(),surface)
    const rough=fwidth(surface).length().mul(.48).add(grazing.mul(.05)).add(.034).min(.59)
    const light=reflectedStreet(stage,ray,n,true,true)
    const sky=stage.skylight.sky
    const reflection=mix(light,sky.mul(.53),rough.pow2()).mul(vec3(.9,.98,.99))
    const green=vec3(.12,.4,.3).mul(lip.x.add(lip.y)).add(vec3(.66,.56,.43).mul(dust))
      .add(vec3(.004,.011,.009))
    const returnLight=vec3(.03,.021,.012).mul(stage.skylight.openness.oneMinus())
    const rgb=reflection.mul(fresnel.div(alpha)).add(green).add(returnLight)
    return vec4(rgb.add(film.mul(.19)),alpha)
  })()
  // Keep the entire original night BRDF, opacity, jamb silvering and
  // ceiling/sill returns. Both paths go through the same valley fog.
  const setup=m.setupOutput
  m.emissiveNode=m.emissiveNode.add(vec3(.045,.037,.026).mul(film).mul(night))
  m.setupOutput=function(builder,lit){
    return setup.call(this,builder,mix(optical,lit,night))
  }
  satinLimit(m)
  return m
}

// The atlas mask is still sampled by the stock alpha-test code. Recover
// the slope on its INSIDE edge only. The derivative basis remains valid
// for mirrored, rotated and very oblique lettering.
function lettering(stage,m){
  const a=texture(m.map,uv()).a
  const spread=fwidth(a).max(.015)
  const relief=smoothstep(.39,.90,a).oneMinus().mul(.32)
  const slope=vec2(dFdx(a),dFdy(a).negate()).div(spread).mul(relief)
  const n=normalViewGeometry.mul(faceDirection)
  const tilt=vec3(slope,0)
  m.normalNode=n.sub(tilt.sub(n.mul(dot(n,tilt)))).normalize()
  m.roughnessNode=spread.mul(.14).add(grazing.mul(.14)).add(.295).min(.61)
  m.clearcoat=.32
  m.clearcoatNormalNode=m.normalNode
  m.clearcoatRoughnessNode=m.roughnessNode.sub(.072)
  // Ochre and cream-gold pigments are leaf over size, rubbed thin at the
  // shoulders. Red, white and black enamel keep the dielectric response.
  const dye=diffuseColor.rgb,peak=dye.r.max(.02)
  const leaf=smoothstep(.42,.62,dye.g.div(peak)).mul(smoothstep(.24,.52,dye.b.div(peak).oneMinus()))
  m.metalnessNode=leaf.mul(.27).add(.16)
  // The leaf returns the open street even where no lamp or sun reaches it.
  const day=stage.optics.night.oneMinus()
  m.emissiveNode=materialEmissive.add(dye.mul(stage.skylight.sky).mul(leaf.mul(.13).add(.035)).mul(day))
  satinLimit(m)
}

// The untextured Piece stream also contains poster quads. Reuse its
// constant UVs to distinguish lacquered plaques from shelves and stock.
function posters(family,{uv}){
  if(!uv)return
  let base=0
  for(const {mesh} of family){
    panels(mesh,(ids,p,n,c)=>{
      if(ids.length!==4||Math.abs(n.getY(ids[0]))>.02)return
      const i=ids[0]
      if(c.getZ(i)-c.getX(i)<.055)return
      const u=k=>p.getX(k)*n.getZ(i)-p.getZ(k)*n.getX(i)
      const x=ids.map(u),y=ids.map(k=>p.getY(k))
      const l=Math.min(...x),b=Math.min(...y),w=Math.max(...x)-l,h=Math.max(...y)-b
      if(w<.38||h<.4)return
      for(const k of ids)uv.setXY(base+k,2+(u(k)-l)/w,(p.getY(k)-b)/h)
    })
    base+=mesh.geometry.attributes.position.count
  }
}

const roomBounce=.36

// Piece also carries paper posters (including SPORT / LOTO), merchandise
// and the illuminated shelves. Lift the actual pigment under the arcade
// instead of putting a pale veil across the entire shop window.
export function displayFinish(stage,m,emission){
  const day=stage.optics.night.oneMinus()
  const st=uv().sub(vec2(2,0))
  const enamel=st.x.greaterThanEqual(-.001).and(st.x.lessThanEqual(1.001)).select(1,0)
  const width=fwidth(st).max(.0001)
  const pixels=st.min(st.oneMinus()).div(width)
  const edge=smoothstep(0,1.4,pixels.x.min(pixels.y)).oneMinus().mul(enamel)
  const lift=stage.skylight.openness.oneMinus().mul(day).mul(.16)
  // The pendants fill a room by way of its floor and counters. Shape that
  // tungsten return by the facing of the goods, so that busts, shelves and
  // the rear wall separate, and let it die away towards the ceiling.
  const {dusk}=stage.optics
  const n=normalWorldGeometry.mul(faceDirection)
  const form=n.y.mul(.24).add(n.x.mul(.19)).add(n.z.mul(.11)).add(.62)
  const bounce=vec3(1,.61,.31).mul(dusk.mul(day)).mul(stage.skylight.openness.oneMinus())
    .mul(form).mul(roomBounce)
  // Saturated stock loses its flat poster colour under a warm lamp.
  const glow=mix(float(1),form.add(.24),dusk.mul(day).mul(enamel.oneMinus()))
  m.emissiveNode=emission.mul(glow).add(diffuseColor.rgb.mul(vec3(1,.79,.55).mul(lift).add(bounce)))
    .add(stage.skylight.sky.mul(edge).mul(day).mul(.24))
  const satin=grazing.mul(.13).add(.34).add(width.length().min(.17))
  m.roughnessNode=mix(float(m.roughness),satin,enamel.mul(day))
  m.clearcoatNode=enamel.mul(day).mul(.37)
  m.clearcoatRoughnessNode=satin.sub(.079)
  satinLimit(m,enamel.mul(day))
}

// Blender splits hard edges but preserves shared indices within a cap.
// Reconnect triangles by index, never by proximity (lettering and panels
// can be only two millimetres apart). Includes chamfered and round caps.
export function panels(mesh,visit){
  const {index,attributes:{position:p,normal:n,color}}=mesh.geometry
  const roots=new Int32Array(p.count).fill(-1)
  function find(i){
    while(roots[i]>=0)i=roots[i]
    return i
  }
  for(let i=0;i<index.count;i+=3){
    const a=find(index.getX(i))
    for(let j=1;j<=2;j++){
      const b=find(index.getX(i+j))
      if(a!==b)roots[b]=a
    }
  }
  const sets=[]
  for(let i=0;i<p.count;i++)(sets[find(i)]??=[]).push(i)
  for(const ids of sets)if(ids)visit(ids,p,n,color)
}

// These are paint swatches from the survey, not world-space anchors.
// The two rows on Gambetta and Pierre de Brosse live in 'terrasses'.
const tops=new Set([0xccc6af,0x645044,0xb7af9e])
const swatch=new T.Color()
const hex=(c,i)=>swatch.fromBufferAttribute(c,i).getHex()
function tableFace(mesh,ids,p){
  const ring=ids.map(i=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld))
  const centre=new T.Vector3()
  for(const v of ring)centre.add(v)
  centre.divideScalar(ring.length)
  if(ring.some(v=>Math.abs(v.y-centre.y)>.00001))return
  // Use exactly the same float conversion as collect() in architecture.
  centre.y=Math.fround(ring[0].y)
  const angle=v=>Math.atan2(v.z-centre.z,v.x-centre.x)
  ring.sort((a,b)=>angle(a)-angle(b))
  const next=i=>ring[(i+1)%ring.length]
  let longest=0
  for(let i=1;i<ring.length;i++){
    if(ring[i].distanceToSquared(next(i))>ring[longest].distanceToSquared(next(longest)))longest=i
  }
  const u=next(longest).clone().sub(ring[longest]).normalize()
  const frame=new T.Matrix4().makeBasis(u,new T.Vector3(0,1,0),new T.Vector3(-u.z,0,u.x)).setPosition(centre)
  const inverse=frame.clone().invert()
  const bounds=new T.Box3().setFromPoints(ring)
  bounds.min.y=centre.y+.00001
  bounds.max.y=centre.y+.26
  for(const v of ring)v.applyMatrix4(inverse)
  const size=new T.Box3().setFromPoints(ring).getSize(new T.Vector3())
  if(Math.min(size.x,size.z)<.57||Math.max(size.x,size.z)>.71)return
  // Half-spaces of the actual polygon, including the cut-off corners.
  const sides=ring.map((v,i)=>{
    const d=next(i).clone().sub(v).normalize()
    const inward=new T.Vector3(-d.z,0,d.x)
    return new T.Plane().setFromNormalAndCoplanarPoint(inward,v)
  })
  if(sides.some(s=>s.constant<.27))return
  return {centre,frame,inverse,sides,bounds,size,obstacles:[]}
}

// Scan once, before collect() removes the meshes and assembleSurvey()
// releases the batch streams. Keep only triangles crossing a tabletop's
// service volume. The shadow-only hulls duplicate the high/low surfaces.
function clearance(stage,tables){
  const triangle=new T.Triangle(),box=new T.Box3()
  function scan(bounds,p,index,matrix){
    const near=tables.filter(t=>t.bounds.intersectsBox(bounds))
    if(!near.length)return
    const area=new T.Box3()
    for(const t of near)area.union(t.bounds)
    const read=(point,i)=>{
      point.fromBufferAttribute(p,index.getX(i))
      if(matrix)point.applyMatrix4(matrix)
    }
    const {a,b,c}=triangle
    for(let i=0;i<index.count;i+=3){
      read(a,i);read(b,i+1);read(c,i+2)
      if(Math.max(a.y,b.y,c.y)<area.min.y||Math.min(a.y,b.y,c.y)>area.max.y)continue
      box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      if(!area.intersectsBox(box))continue
      for(const t of near)if(t.bounds.intersectsBox(box)&&t.bounds.intersectsTriangle(triangle)){
        t.obstacles.push(new T.Triangle(a.clone().applyMatrix4(t.inverse),
          b.clone().applyMatrix4(t.inverse),c.clone().applyMatrix4(t.inverse)))
      }
    }
  }
  for(const {high,low} of stage.landmarks)for(const obj of [high,low])obj?.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.layers.isEnabled(0))return
    const {attributes,index}=mesh.geometry
    scan(mesh.worldBox,attributes.position,index,mesh.matrixWorld)
  })
  for(const {box,part} of stage.batches){
    scan(box,new T.BufferAttribute(part.pos,3),new T.BufferAttribute(part.index,1))
  }
}

// Turn the lip, inner wall, foot and well as continuous profiles. All
// contact rings and the bottom cloth hem are at local y=0.
const turn=(profile,n=20)=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),n)
function serviceWare(){
  const positions=[],normals=[],colors=[],finish=[],indices=[]
  let menu=0
  function add(g,colour,metal=0,rough=.29){
    const offset=positions.length/3
    const c=typeof colour==='function'?null:new T.Color(colour)
    positions.push(...g.attributes.position.array)
    normals.push(...g.attributes.normal.array)
    for(let i=0;i<g.attributes.position.count;i++){
      const tint=c??colour(i)
      colors.push(tint.r,tint.g,tint.b)
      finish.push(metal,rough,menu)
    }
    for(const i of g.index.array)indices.push(i+offset)
  }
  const ivory=0xf8f2e3,gold=0xc3924f
  const slab=(x,y,z,w,h,d,...args)=>add(new T.BoxGeometry(w,h,d).translate(x,y,z),...args)
  const glaze=new T.Color(ivory),gilt=new T.Color(gold)
  add(turn([[0,.002],[.031,0],[.041,0],[.068,.009],[.069,.012],[.066,.013],[.064,.013],
    [.062,.0125],[.060,.012],[.039,.005],[0,.005]]),i=>i%11===6?gilt:glaze)
  add(turn([[.021,.005],[.024,.005],[.024,.011],[.031,.02],[.038,.052],[.039,.064],
    [.038,.066],[.035,.066],[.034,.061],[.032,.053],[.023,.018],[0,.018]]),ivory)
  const crema=new T.Color(0xc48241),espresso=new T.Color(0x592c12)
  add(turn([[.033625,.0595],[.031,.059],[.027,.059],[0,.059]]),i=>i%4<2?crema:espresso,0,.24)
  add(new T.TorusGeometry(.014,.0042,6,14,Math.PI*1.25)
    .rotateZ(-Math.PI*.625).translate(.041,.041,0),ivory)
  // Folded linen with a woven wine-red selvedge and a demitasse spoon.
  slab(-.112,.003,0,.075,.006,.146,0xe7ded0,0,.84)
  slab(-.105,.007,0,.061,.002,.146,ivory,0,.8)
  for(const z of [.054,.061])slab(-.105,.0082,z,.06,.0004,.002,0x9b3730,0,.86)
  slab(-.104,.009,0,.005,.002,.09,0xb1b5b4,.82)
  add(new T.SphereGeometry(1,10,6).scale(.011,.002,.016).translate(-.104,.01,-.047),0xcdd1cc,.83)
  menu=1
  add(turn([[0,0],[.043,0],[.043,.005],[.037,.01],[.011,.013],[.006,.022],[.005,.066]]),gold,.7)
  slab(0,.134,0,.121,.136,.009,gold,.64)
  for(const s of [-1,1]){
    slab(0,.134,.005*s,.113,.128,.001,0x263531,0,.8)
    for(let i=0;i<5;i++){
      slab(0,.18-.019*i,.0057*s,[.045,.086,.061,.071,.036][i],i===0?.006:.002,.0004,
        i===0?gold:ivory,0,.71)
    }
  }
  const g=new T.BufferGeometry()
  for(const [key,data] of Object.entries({position:positions,normal:normals,color:colors,ware:finish})){
    g.setAttribute(key,new T.Float32BufferAttribute(data,3))
  }
  g.setIndex(indices)
  const bounds=[new T.Box3(),new T.Box3()]
  for(let i=0;i<finish.length;i+=3)bounds[finish[i+2]].expandByPoint(new T.Vector3().fromArray(positions,i))
  const glass=turn([[0,0],[.032,0],[.033,.006],[.037,.113],[.037,.118],[.034,.118],[.034,.113],
    [.031,.012],[0,.012]],16)
  glass.computeBoundingBox()
  bounds.push(glass.boundingBox)
  return {g,glass,bounds}
}

function placeSettings(stage,tables){
  if(!tables.length)return
  clearance(stage,tables)
  const {g,glass,bounds}=serviceWare()
  const solids=[],glasses=[]
  tables.sort((a,b)=>a.centre.x-b.centre.x||a.centre.z-b.centre.z)
  for(const [i,t] of tables.entries()){
    const placed=[]
    t.footprints=[]
    // Test the actual geometry extents in the tabletop frame. A small
    // perimeter margin covers rounding and leaves space to lift the cup.
    function fit(kind){
      for(const inset of [.52,.34,.65])for(let j=0;j<4;j++){
        const turn=(i+kind+j)%4
        const local=new T.Matrix4().makeRotationY(turn*Math.PI/2)
        const x=(turn<2?1:-1)*t.size.x*.5*inset
        const z=(turn===0||turn===3?1:-1)*t.size.z*.5*inset
        const localPosition=new T.Vector3(x,0,z)
        local.setPosition(localPosition)
        const box=bounds[kind].clone().applyMatrix4(local).expandByScalar(.012)
        box.min.y=.00001
        if(t.sides.some(s=>box.intersectsPlane(s)||s.distanceToPoint(localPosition)<=0))continue
        if(placed.some(b=>box.intersectsBox(b))||t.obstacles.some(f=>box.intersectsTriangle(f)))continue
        placed.push(box)
        const pose=t.frame.clone().multiply(local)
        const list=kind===2?glasses:solids
        list.push({pose,kind,owner:t.owner,centre:t.centre})
        t.footprints.push({x,z,r:[.062,.043,.033][kind]})
        if(kind===0){
          const napkin=new T.Vector3(-.112,0,0).applyMatrix4(local)
          t.footprints.push({x:napkin.x,z:napkin.z,r:.043})
        }
        return true
      }
    }
    const coffee=fit(0)
    if(i%3!==1||!coffee)fit(1)
    fit(2)
    if(coffee&&i%3===1)fit(0)
  }
  const porcelain=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide})
  const surface=attribute('ware','vec3')
  porcelain.metalnessNode=surface.x
  porcelain.roughnessNode=surface.y.add(fwidth(normalWorldGeometry).length().mul(.14).min(.21))
  const order=new T.InstancedBufferAttribute(new Float32Array(solids.length),1)
  g.setAttribute('order',order)
  // Two independently placeable opaque silhouettes in one instanced
  // draw. Collapse the unused one before rasterization.
  porcelain.positionNode=attribute('order','float').equal(surface.z).select(positionLocal,vec3(0))
  satinLimit(porcelain)
  const crystal=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  const lip=smoothstep(.112,.118,positionGeometry.y).add(smoothstep(.003,.018,positionGeometry.y).oneMinus())
  const fresnel=grazing.pow(5).mul(.954).add(.046)
  crystal.colorNode=Fn(()=>{
    const n=normalWorldGeometry
    return reflectedStreet(stage,reflect(eye.negate(),n),n,false).mul(vec3(.83,.96,1)).add(lip.mul(.32))
  })()
  crystal.opacityNode=fresnel.add(lip.mul(.49)).add(.038).clamp()
  satinLimit(crystal)
  function batch(geometry,material,items,flags){
    const mesh=new T.InstancedMesh(geometry,material,items.length)
    mesh.layers.set(STREET_LAYER)
    mesh.name=flags?'Terrasses / Porcelaine':'Terrasses / Cristal'
    mesh.receiveShadow=!!flags
    mesh.frustumCulled=false
    stage.survey.add(mesh)
    const active=[]
    return eye=>{
      let count=0,dirty=false
      for(const item of items){
        if(!item.owner.visible||item.centre.distanceToSquared(eye)>48**2)continue
        if(active[count]!==item){
          active[count]=item
          mesh.setMatrixAt(count,item.pose)
          flags?.setX(count,item.kind)
          dirty=true
        }
        count++
      }
      mesh.visible=count>0
      mesh.count=count
      if(dirty){
        mesh.instanceMatrix.needsUpdate=true
        if(flags)flags.needsUpdate=true
      }
    }
  }
  const cups=batch(g,porcelain,solids,order),water=batch(glass,crystal,glasses)
  return eye=>{cups(eye);water(eye)}
}

// Small contact patches in the measured top frame, independent of the
// screen-space AO radius. No shadow planes or extra transparent passes.
function tableContacts(tables){
  if(!tables.length)return
  const size=64,bytes=new Uint8Array(size*size*tables.length)
  let k=0
  for(const [index,t] of tables.entries()){
    t.slice=index+1
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const x=((i+.5)/size-.5)*t.size.x,z=((j+.5)/size-.5)*t.size.z
      let shade=0
      for(const f of t.footprints){
        const d=Math.hypot(x-f.x,z-f.z)
        shade=Math.max(shade,.68*Math.exp(-((d/f.r)**2)*.74))
      }
      bytes[k++]=Math.round(255*shade)
    }
  }
  const atlas=new T.DataArrayTexture(bytes,size,size,tables.length)
  atlas.format=T.RedFormat
  atlas.minFilter=atlas.magFilter=T.LinearFilter
  atlas.needsUpdate=true
  return atlas
}

// Extend the existing RGBA8 sitePanel vocabulary. No additional vertex
// stream, material split or per-building draw. G/B are face coordinates,
// A is validity, a cap profile or a one-based atlas rectangle.
const SIGN=6,WOOD=7,SHUTTER=8,CHAIR=9,TABLE=10,STEEL=11,CANVAS=12,FOLDED=13,TYPE=14,ZINC=15
const OCHRE=16,SCRIPT=17

// The opaque finish batch reads colour.rgb explicitly. Its spare alpha
// can carry local grade without changing any cached tag or paint byte.
// Interpolate the existing 2 m terrain grid, with no contact raycasts.
export function shopGrade(net,{position,color},tags){
  for(let i=0;i<position.count;i++){
    const tag=tags[4*i]
    if(tag!==SIGN&&tag!==WOOD&&tag!==STEEL&&tag!==CANVAS&&tag!==CHAIR)continue
    const floor=net.groundAt(position.getX(i),position.getZ(i))
    color.setW(i,T.MathUtils.clamp((position.getY(i)-floor+.5)/6,0,1))
  }
}
const frontage=new Set(['fringale','gambetta','brosse','terrasses','thiers','parvis','office','gare','kiosque',
  'halles_boyer','boyer','juillet','pellet','chateau','avenue'])
const vector=(p,i)=>new T.Vector3().fromBufferAttribute(p,i)

// Recover the rectified label frame from the actual atlas quad. Project
// it back onto its first parallel board, never onto plaster or the far side.
function labels(mesh){
  const {position:p,uv:st}=mesh.geometry.attributes
  const list=[]
  for(let i=0;i+3<p.count;i+=4){
    const origin=vector(p,i)
    const u=vector(p,i+1).sub(origin),v=vector(p,i+3).sub(origin)
    const n=u.clone().cross(v).normalize()
    const size=new T.Vector4(st.getX(i),st.getY(i),st.getX(i+2)-st.getX(i),st.getY(i+2)-st.getY(i))
    const project=q=>new T.Vector2(q.dot(u)/u.lengthSq(),q.dot(v)/v.lengthSq())
    list.push({origin,n,size,project,centre:origin.clone().addScaledVector(u,.5).addScaledVector(v,.5)})
  }
  return list
}

export function surveyCommerce(stage){
  const tables=[],parts=new WeakMap(),rectangles=[]
  let atlas
  for(const {high,name} of stage.landmarks){
    if(name==='brosse_coeur'){
      high.traverse(mesh=>{
        if(mesh.isMesh&&mesh.material.name.endsWith(' | Matte'))parts.set(mesh,{name})
      })
      continue
    }
    if(!frontage.has(name))continue
    let type=[]
    const caps=new Map()
    high.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.layers.isEnabled(0))return
      const key=mesh.material.name.split(' | ').at(-1)
      if(key==='Type'){
        atlas=mesh.material.map
        type=labels(mesh)
      }
      if(key==='Paint'&&(name==='terrasses'||name==='fringale')){
        panels(mesh,(ids,p,n,c)=>{
          const i=ids[0]
          if((ids.length!==8&&ids.length!==18)||n.getY(i)<.9999||!tops.has(hex(c,i)))return
          const t=tableFace(mesh,ids,p)
          if(t){
            t.owner=high
            tables.push(t)
            caps.set(i,t)
          }
        })
      }
    })
    high.traverse(mesh=>{
      if(mesh.isMesh&&mesh.layers.isEnabled(0))parts.set(mesh,{name,type,caps})
    })
  }
  stage.tableService=placeSettings(stage,tables)
  return {parts,rectangles,atlas,contacts:tableContacts(tables),lettering:m=>lettering(stage,m),posters}
}

function faceRole(name,key,colour,vertical,width,height,count,bottom){
  if(key==='Matte'){
    if(name==='thiers'&&colour===0xb38a5d&&vertical)return OCHRE
    if(name==='chateau'&&[0xf9eee2,0xb51426,0x4a3938].includes(colour))return TYPE
    if(name==='parvis'&&vertical&&[0x1c3455,0x6694ac,0xebece9].includes(colour))return SIGN
    return
  }
  if(key==='Tissu'){
    if(name==='fringale'&&colour===0x977762&&height>1)return FOLDED
    if(name==='terrasses'&&colour===0xe4ae44)return
    return CANVAS
  }
  if(key==='Iron'){
    if(name==='kiosque'&&[0x6e7c7e,0x667376,0x5d6e73,0x819197].includes(colour))return ZINC
    if(name==='thiers'&&vertical&&width>2.8&&[0x777e81,0x585e60,0x868e92].includes(colour))return SHUTTER
    if(name==='fringale'&&colour===0xbf322b)return CHAIR
    if((name==='terrasses'&&colour===0x343233)||(name==='fringale'&&colour===0x303b39))return STEEL
    return
  }
  // The optician's painted frames and shelves sit inside the vitrines.
  if(key!=='Paint'||name==='brosse')return
  if(name==='terrasses'||name==='fringale'){
    if(tops.has(colour))return TABLE
    // The veranda script shares its paint with the chairs. Include the
    // straight four-vertex strokes above the doors as well as the curves.
    if(name==='fringale'&&colour===0xbf322b&&vertical&&bottom>2)return SCRIPT
    if([0xbf322b,0xb18653,0xd8c79e,0xb72d31,0xa83138].includes(colour)&&height<.92&&width<.55)return CHAIR
    if(name==='terrasses')return
  }
  if(vertical){
    if(width>=.27&&height>=.16&&height<1.78&&(width>.75*height||width>.38))return SIGN
    if(width<.42&&height<.46&&count!==4)return TYPE
    if(height>.42||width>.56)return WOOD
  }
}

// The square mast survey gives the local orientation of the eight ribs.
// The Brosse octagon starts half a gore later. Use the actual outer ring
// for scale and keep the skirt, furniture and folded canvas independent.
function parasolFrames(map,matte){
  const site=matte?map.quarters?.find(q=>q.asset==='brosse_coeur'):map.terraces
  const frames=[]
  for(const {name,ring,top} of site?.solids??[]){
    if(!name?.endsWith('parasol'))continue
    const [[a,b],[c,d],[e,f]]=ring
    const angle=Math.atan2(d-b,c-a)+(matte?Math.PI/8:0)
    frames.push({x:(a+e)/2,z:(b+f)/2,y:top-(matte?.5:0),u:Math.cos(angle),v:Math.sin(angle),
      radius:0,vertices:[]})
  }
  return frames
}

// Reuse the two PBR scalars on projected boards: the shader supplies
// their enamel roughness/metalness independently of the original Paint.
export function markCommerce(survey,mesh,key,data,start,finish){
  const site=survey?.parts.get(mesh)
  if(!site||!['Paint','Iron','Tissu','Matte'].includes(key))return
  if(key==='Matte'&&!['thiers','parvis','chateau','brosse_coeur'].includes(site.name))return
  if(key==='Iron'&&!['thiers','terrasses','fringale','kiosque'].includes(site.name))return
  const matte=site.name==='brosse_coeur'
  const canopy=matte||site.name==='terrasses'&&key==='Tissu'
  const frames=canopy?parasolFrames(survey.civic.net.map,matte):null
  const point=canopy&&new T.Vector3()
  panels(mesh,(ids,p,n,c)=>{
    const first=ids[0],nx=n.getX(first),nz=n.getZ(first)
    if(frames&&ids.length===4&&Math.abs(n.getY(first))>.68){
      point.fromBufferAttribute(p,first).applyMatrix4(mesh.matrixWorld)
      // Neighbouring tips almost touch in the row at Café du Château.
      let frame,nearest=1.73**2
      for(const mast of frames){
        if(point.y<mast.y-.055||point.y>mast.y+.65)continue
        const d=(point.x-mast.x)**2+(point.z-mast.z)**2
        if(d<nearest){nearest=d;frame=mast}
      }
      if(frame){
        for(const i of ids){
          point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
          const x=point.x-frame.x,z=point.z-frame.z
          frame.radius=Math.max(frame.radius,Math.hypot(x,z))
          frame.vertices.push([4*(start+i),x*frame.u+z*frame.v,z*frame.u-x*frame.v])
        }
        return
      }
    }
    if(matte)return
    const vertical=Math.abs(n.getY(first))<.035
    const u=i=>vertical?p.getX(i)*nz-p.getZ(i)*nx:p.getX(i)
    const v=i=>vertical||key==='Tissu'?p.getY(i):p.getZ(i)
    let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
    for(const i of ids){
      l=Math.min(l,u(i));r=Math.max(r,u(i))
      b=Math.min(b,v(i));t=Math.max(t,v(i))
    }
    const w=r-l,h=t-b
    const tag=faceRole(site.name,key,hex(c,first),vertical,w,h,ids.length,b)
    if(!tag)return
    let stamp=0,label
    const valid=vertical&&(ids.length===4||ids.length===8)
    if((tag===SIGN||tag===OCHRE)&&valid&&site.type.length){
      const at=vector(p,first),normal=vector(n,first)
      label=site.type.find(({centre,n})=>{
        if(Math.abs(normal.dot(n))<.9999)return false
        const d=centre.x*nz-centre.z*nx
        return d>l&&d<r&&centre.y>b&&centre.y<t&&Math.abs(normal.dot(centre.clone().sub(at)))<.025
      })
      if(label&&survey.rectangles.length<254)stamp=survey.rectangles.push(label.size)
    }
    const st=mesh.geometry.attributes.uv
    const coords=tag===FOLDED?Math.max(...ids.map(i=>st.getX(i))):0
    const cap=tag===TABLE&&site.caps.get(first)
    for(const i of ids){
      const k=4*(start+i)
      data[k]=tag
      if(tag===SCRIPT)finish.setY(start+i,T.MathUtils.smoothstep(p.getY(i),2.83,3.18))
      if(stamp){
        const q=label.project(vector(p,i).sub(label.origin))
        finish.setXY(start+i,q.x,q.y)
      }
      if(cap){
        const q=vector(p,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(cap.inverse)
        data[k+1]=Math.round(255*(q.x/cap.size.x+.5))
        data[k+2]=Math.round(255*(q.z/cap.size.z+.5))
        data[k+3]=cap.slice
        finish.setXY(start+i,cap.slice,ids.length===18?1:0)
      }else if(valid||tag===FOLDED){
        data[k+1]=Math.round(255*(coords?st.getX(i)/coords:(u(i)-l)/Math.max(w,.00001)))
        data[k+2]=Math.round(255*(v(i)-b)/Math.max(h,.00001))
        data[k+3]=stamp||(tag===SHUTTER&&h<.04?128:255)
      }else data[k+3]=0
    }
  })
  // Interpolate a Cartesian disk, never a wrapped angle across a rib.
  // The two half-alpha codes preserve the original Matte/Tissu exposure.
  for(const {radius,vertices} of frames??[])for(const [k,x,z] of vertices){
    data[k]=CANVAS
    data[k+1]=Math.round(127.5*(1+x/radius))
    data[k+2]=Math.round(127.5*(1+z/radius))
    data[k+3]=matte?127:128
  }
}

// Single scattering through a woven sheet lit from the far side. The
// diffuse lobe follows the irradiance on the hidden face; the narrower
// forward lobe is direct light between the yarns, towards the sun.
// boutique() is compiled from the same numbers. The sheen is weighted by
// sky radiance downstream; sun is the ratio of the clear beam to that sky.
export const duck={diffuse:.44,forward:.30,power:5,seam:.58,hem:.40,sun:1.9,
  day:[1.02,.87,.62],low:[1.16,.72,.37]}
export function canvasGlow(facing,towards,altitude,seam=0,hem=0){
  const back=Math.max(0,-facing),beam=Math.max(0,towards)**duck.power
  const up=T.MathUtils.smoothstep(altitude,-.02,.11)
  return (duck.diffuse*back+duck.forward*beam*Math.min(1,back*4))*up*(1-duck.seam*seam)*(1-duck.hem*hem)
}
const triple=v=>`vec3f(${v.join(',')})`

// One divergent material evaluation per pixel, with all derivative inputs
// outside the branches. Columns hold albedo/metal, normal tilt/roughness,
// reflected sky/coat, and cavity/cloth/rolling anisotropy.
const shop=wgslFn(`
fn boutique(p:vec3f,n:vec3f,eye:vec3f,panel:vec4f,width:vec2f,pixel:f32,
            dye:vec3f,grain:vec3f,wet:f32,contact:f32,detail:f32,day:f32,above:f32,
            size:vec2f,sun:vec3f,low:f32,fair:f32)->mat4x4f {
  let tag=i32(round(panel.x*255.));
  let id=select(select(tag,${SIGN},tag==${OCHRE}),${TYPE},tag==${SCRIPT});
  if(id<${SIGN} || id>${SCRIPT}){return mat4x4f();}
  let rim=1.-clamp(abs(dot(n,eye)),0.,1.);
  let near=1.-smoothstep(.017,.068,pixel);
  let u=vec3f(n.z,0.,-n.x);
  let v=vec3f(0.,1.,0.);
  let s=dot(p,u);
  let q=panel.yz;
  let px=min(q,1.-q)/max(width,vec2f(.00001));
  let dist=min(px.x,px.y);
  let curve=(1.-smoothstep(vec2f(.0),vec2f(1.47),px))*near*sign(q-.5);
  let edge=max(abs(curve.x),abs(curve.y));
  let brush=grain.x+grain.y+grain.z;
  var rgb=dye;
  var tilt=grain*.22;
  var ao=1.;
  var rough=.41;
  var metal=.14;
  var coat=.19;
  var fill=vec3f(0.);
  var cloth=0.;
  var rolling=0.;
  if(id==${SIGN} || id==${TYPE} || id==${WOOD} || id==${CHAIR}){
    let frame=id==${WOOD};
    let letter=id==${TYPE};
    let valid=select(0.,1.,panel.w>0. && !letter);
    let lip=edge*valid;
    let bevel=u*curve.x+v*curve.y;
    let foot=(1.-smoothstep(0.,.16,q.y))*valid;
    let fibre=sin(612.*s+sin(183.*s+4.*p.y)*2.1)*(.5+.5*sin(46.*s+1.6*p.y))
        *(1.-smoothstep(.001,.006,pixel));
    tilt=bevel*(.34*valid)+grain*.29;
    rough=.325+.11*rim+.09*brush-.048*wet;
    coat=.41;
    metal=.16+.35*lip;
    ao=(1.-.12*foot)*(1.-.19*valid*smoothstep(.35,1.3,dist)*(1.-smoothstep(1.3,2.4,dist))*near);
    rgb*=vec3f(1.04,1.014,.99)*(1.+brush*.083);
    if(frame){
      tilt+=u*(.052*fibre);
      rgb*=1.+.071*fibre;
      rough+=.093;
      metal=.047;
      ao*=1.-.24*foot*foot;
      coat=.23;
      // Stiles and rails throw a soft line into the rebate below them.
      if(valid>.5 && min(size.x,size.y)>.16){
        let gap=min(q,1.-q)*size;
        let blurred=max(.011,pixel*1.3);
        ao*=1.-(.20*exp(-(1.-q.y)*size.y/blurred)+.11*exp(-gap.x/blurred))*near;
      }
      // Hand polish at latch height, limited to narrow upright stiles.
      let stile=smoothstep(.15,.83,width.x/max(.0001,width.y));
      let hand=(1.-smoothstep(.028,.202,abs(above-1.047+.036*brush)))*stile*valid;
      rough-=.082*hand;
      coat+=.094*hand;
    }
    if(tag==${SIGN}){
      let bow=sin(vec2f(5.31*s+1.18*p.y,8.13*p.y-.93*s));
      tilt+=(u*bow.x+v*bow.y)*(.017*valid*(1.-edge));
    }
    if(letter){
      rgb*=1.22;
      rough+=.034;
    }
    if(id==${CHAIR}){
      metal=.085;
      coat=.32;
      rgb*=vec3f(1.18,1.035,.996);
      tilt+=u*((q.x-.5)*.24*valid);
    }
    // The varnish reflects a band of open sky above the opposite eaves.
    // Tint the broad return by the lacquer, not the narrow casing edge.
    let ray=reflect(-eye,normalize(n+tilt));
    let band=smoothstep(.03,.29,ray.y);
    let light=.028+.26*band+.15*rim*rim+.049*q.y;
    fill=(sqrt(dye)*light+vec3f(.22,.235,.25)*lip)*select(1.,.51,frame);
    if(id==${SIGN}){
      let seam=(1.-smoothstep(.0,.89,dist))*near*valid;
      let satin=smoothstep(.22,.88,q.y)*(.105+.045*rim);
      fill+=sqrt(dye)*satin+vec3f(.13,.15,.17)*seam*(.76+brush);
      rough+=.048*seam;
      if(tag==${OCHRE}){
        // Concept Optique: keep the casing silver, let the sky skim the
        // varnish at grazing angles and retain the warm pigment in shade.
        let face=day*(1.-lip);
        let skim=smoothstep(.35,.91,rim);
        fill=mix(fill,dye*vec3f(1.47,.91,.32)*(light+satin),face*(1.-skim));
        rgb*=mix(vec3f(1.),vec3f(1.32,1.03,.51),face);
        coat*=1.-.72*face*(1.-skim);
      }
      // Planted bead 34 mm inside the perimeter of a fascia. Metric, so it
      // has one section on every board, and filtered by the pixel footprint.
      if(valid>.5 && size.y>.24 && size.x>.62){
        let gap=min(q,1.-q)*size;
        let run=min(gap.x,gap.y);
        let reach=max(.0065,pixel*.9);
        let depth=.0065/reach;
        // Signed offsets. WGSL leaves pow() undefined below zero.
        let crest=(run-.034)/reach;
        let hollow=crest-1.7;
        let bead=exp(-crest*crest);
        let quirk=exp(-hollow*hollow);
        let upper=select(0.,1.,q.y>.5 && gap.y<gap.x);
        let lower=select(0.,1.,q.y<.5 && gap.y<gap.x);
        // The cornice shades the head of the board. The bead catches the
        // sky on its lower run and holds a dark quirk under the upper one.
        let head=exp(-(1.-q.y)*size.y/.062);
        ao*=1.-.27*head-(.25+.21*upper)*quirk*depth;
        fill+=sqrt(dye)*bead*depth*(.055+.12*lower);
        // Handling and ladders take the lacquer off the arrises first.
        let worn=(1.-smoothstep(.002,.017+pixel,run))*smoothstep(-.05,.21,brush+.06*sin(23.*s+3.*p.y));
        rgb=mix(rgb,mix(dye,vec3f(.40,.36,.30),.62),worn*.44*near);
        // Chalking follows the rain down the face, breaking the satin.
        let chalk=.5+.5*sin(3.1*s+1.7*sin(1.3*s)+.8*p.y);
        rough+=.085*chalk*(1.-q.y*.5)+.11*worn;
        coat*=1.-.34*chalk-.4*worn;
        rgb*=1.+.045*(chalk-.5);
      }
    }
    if(letter){
      let leaf=smoothstep(.42,.62,dye.g/max(.02,dye.r))*smoothstep(.24,.52,1.-dye.b/max(.02,dye.r));
      fill=sqrt(dye)*.13+dye*(.19+.16*leaf);
      metal+=.24*leaf;
      rough+=.05*leaf*(.5+brush);
    }
    if(tag==${SCRIPT}){
      // Warm satin return strongest on the upper strokes under the sconces.
      fill+=dye*vec3f(1.68,1.13,.77)*day*(.78+.38*detail);
    }
    if(id==${CHAIR}){
      // Cane and bentwood are ochre; the enamelled frames are not. Woven
      // rattan loses the varnish and shows a 13 mm over-and-under pitch.
      let cane=smoothstep(.36,.58,dye.g/max(.02,dye.r));
      let strand=vec2f(s,p.y)*483.3;
      let plait=sin(strand.x)*sin(strand.y)*(1.-smoothstep(.0021,.0056,pixel))*cane;
      tilt+=(u*cos(strand.x)*sin(strand.y)+v*sin(strand.x)*cos(strand.y))
          *(.15*cane*(1.-smoothstep(.0021,.0056,pixel)));
      rgb*=1.+.19*plait;
      ao*=1.-.17*max(0.,-plait);
      rough=mix(rough-.055,.63+.07*brush,cane);
      metal=mix(.12,0.,cane);
      coat=mix(.43,.07,cane);
      fill+=sqrt(dye)*(.055+.09*abs(2.*q.x-1.)*valid)*mix(1.,.55,cane);
      // Feet and stretchers close to the paving lose the sky.
      let ground=1.-smoothstep(.0,.27,above);
      ao*=1.-.46*ground*ground;
      rgb*=1.-.24*ground*ground;
    }
    rgb*=1.-contact*.43;
    ao*=1.-contact*.56;
  }else if(id==${SHUTTER}){
    // Slab and two split metal lips use the same surveyed 64 mm pitch.
    let stripe=q.y*2.398;
    let phase=(stripe-.099)*98.17477;
    let wave=select(sin(phase),2.*q.y-1.,panel.w<.75);
    let cut=select(pow(max(0.,cos(phase)),4.),1.-q.y,panel.w<.75);
    let resolved=1.-smoothstep(.009,.038,pixel);
    let splash=select(0.,1.-smoothstep(.0,.13,q.y),panel.w>.75);
    tilt=v*(wave*.28*resolved)+grain*.37;
    ao=1.-.39*cut*resolved-.13*splash;
    rgb=mix(dye*vec3f(1.11,1.12,1.13),vec3f(.48,.415,.33),splash*.17)*(1.+brush*.31);
    rough=.38+.1*cut+.08*rim+.16*brush;
    metal=.72-.22*splash;
    fill=vec3f(.063,.074,.081)*(.79+.56*wave*resolved)*ao;
    coat=.49;
    rolling=1.;
  }else if(id==${CANVAS} || id==${FOLDED}){
    let folded=id==${FOLDED};
    let canopy=!folded && abs(panel.w-.5)<.01;
    let twill=vec2f(p.x+.74*p.z,p.y+.83*p.z)*vec2f(1290.,1440.);
    let yarn=sin(twill)*(1.-smoothstep(.0008,.0026,pixel));
    tilt=grain*.83+vec3f(yarn,.74*yarn.x+.83*yarn.y)*.108;
    rgb*=1.+.024*(yarn.x+yarn.y)+.018*yarn.x*yarn.y+.086*brush;
    let fold=(q.x*9.+.076*sin(7.*q.y))*6.283185;
    let bulk=smoothstep(.16,.33,q.y)*(1.-smoothstep(.86,1.,q.y));
    if(folded){
      let depth=bulk*(1.-smoothstep(.017,.061,pixel));
      tilt+=u*(sin(fold)*.12+.09*sin(fold*2.))*depth;
      ao-=.37*depth*pow(max(0.,.5-.5*cos(fold)),2.);
      rgb*=1.+.075*sin(fold+.45)*depth;
    }
    // The hanging skirt has a measured bottom. On unrectified canopy
    // gores use the break into the vertical valance to catch street dust.
    let vertical=1.-smoothstep(.15,.87,abs(n.y));
    // Light the camera side of the sheet, whichever way it was wound.
    let side=select(-1.,1.,dot(n,eye)>=0.);
    let under=smoothstep(.04,.5,-n.y*side);
    var seam=0.;
    var hem=select(vertical*(1.-smoothstep(2.24,2.77,above)),
        1.-smoothstep(.016,.23,q.y),folded || panel.w>0.);
    if(canopy){
      let disk=2.*q-1.;
      let a=abs(disk);
      // Distance measured across the octagon, including its flat sides.
      let span=max(a.x,a.y)+.414214*min(a.x,a.y);
      let rib=min(min(a.x,a.y),.707107*abs(a.x-a.y));
      let footprint=length(width);
      let tension=smoothstep(.075,.38,span)*(1.-smoothstep(.025,.088,footprint));
      let stitch=(1.-smoothstep(.003,.019+footprint,rib))*tension;
      let phase=8.*atan2(disk.y,disk.x);
      let foldShade=(.5+.5*cos(phase))*tension;
      let pull=sin(phase*2.+span*2.7)*tension*span;
      let across=u/max(.18,length(u));
      // Each gore bellies between its ribs. The slope is odd about both.
      tilt+=across*(sin(phase)*.19*tension+.024*pull);
      let crown=1.-smoothstep(.17,.81,span);
      hem=smoothstep(.81,1.,span)*(.84+.16*brush);
      rgb*=vec3f(1.)+vec3f(.083,.059,.028)*crown;
      rgb*=1.-.16*stitch-.083*foldShade+.026*pull;
      // A broad soft shade beside the taped seam, and the double cloth of
      // the scalloped valance, four lobes to the gore.
      let beside=rib/(.045+footprint);
      let tuck=exp(-beside*beside)*tension;
      let scallop=.956+.006*abs(cos(phase*2.));
      let soft=.007+.6*footprint;
      let valance=smoothstep(scallop-soft,scallop+soft,span);
      let offset=(span-scallop)/soft;
      let line=exp(-offset*offset)*(.007/soft);
      ao-=.085*stitch+.10*tuck+.07*line+.05*valance;
      // Doubled cloth is denser in the direct beam as well.
      rgb*=1.-.105*tuck-.075*line-.045*valance;
      seam=clamp(tuck*.7+stitch*.5,0.,1.);
      hem=max(hem*.6,valance*.8);
    }
    let gather=sin(31.*s+1.9*p.y+.41*sin(11.*s))*near*vertical;
    rgb*=1.+.046*gather;
    rgb=mix(rgb,vec3f(.33,.251,.161),hem*(.149+.047*brush));
    tilt+=u*(gather*.039);
    // Keep the pale parasol gores below the shoulder as the sun moves
    // over them, so the authored raised seams and scallops stay visible.
    let pale=select(.50,.19,canopy && panel.w<.5);
    rgb*=1.-pale*smoothstep(.28,.76,dye.g);
    rough=.816-.135*wet+.063*hem;
    coat=0.;
    metal=0.;
    cloth=1.;
    fill=vec3f(1.,.79,.54)*sqrt(dye)*(.07+.22*rim*rim*rim)*ao;
    if(!folded){
      // Under the cloth the sky is gone; what remains arrives through it.
      ao*=1.-.24*under;
      let facing=dot(n,sun)*side;
      let back=max(0.,-facing);
      let beam=pow(max(0.,-dot(eye,sun)),${duck.power.toFixed(1)});
      let glow=(${duck.diffuse}*back+${duck.forward}*beam*min(1.,back*4.))*smoothstep(-.02,.11,sun.y)
          *(1.-${duck.seam}*seam)*(1.-${duck.hem}*clamp(hem,0.,1.))*(1.+.05*(yarn.x+yarn.y)+.12*brush);
      let warm=mix(${triple(duck.day)},${triple(duck.low)},low);
      fill+=dye*warm*max(0.,glow)*fair*${duck.sun};
      // The lit face takes the low sun as a warm bloom across the weave.
      fill+=dye*warm*(.17*low*fair*max(0.,facing)*(1.-.6*seam));
      // The shared dusk linen tint is made for thick ecru. Acrylic keeps
      // more of its own pigment, so the ivory does not turn to khaki.
      cloth=1.-.17*low;
      // At dusk the lit terrace and pale paving return through the sheet
      // from below, strongest near the open rim and masked by each seam.
      let spill=.095+.12*smoothstep(.25,.95,hem)+.05*under;
      fill+=dye*warm*(spill*low*(1.-.55*seam));
    }
  }else if(id==${TABLE}){
    let roundTop=detail>.5;
    let d=q-.5;
    let arc=(1.-smoothstep(0.,1.62,(.5-length(d))/max(.0001,length(width))))*near;
    let roll=select(curve,arc*d*2.,roundTop)*select(0.,1.,panel.w>0.);
    tilt+=select(vec3f(roll.x,0.,roll.y),u*roll.x+v*roll.y,abs(n.y)<.2)*.26;
    let vein=sin(p.x*39.+p.z*61.+sin(15.*p.x)*2.8+brush*1.7);
    ao=1.-contact;
    rgb*=(1.-.069*smoothstep(.72,1.,vein)*near)*ao;
    fill=vec3f(.068,.063,.057)*length(roll);
    rough=.325+.13*rim;
    metal=.036;
    coat=.37;
  }else{
    let roof=id==${ZINC} && abs(n.y)>.68;
    metal=.67;
    tilt=grain*.46;
    rough=select(.34+.11*rim,.63,roof);
    coat=select(.28,0.,roof);
    rolling=.65;
    fill=vec3f(.03,.036,.042)*(.46+rim*rim);
  }
  if(tag==${SIGN} || id==${WOOD} || id==${STEEL}){
    let foot=(1.-smoothstep(.014,.51,above+.092*brush))*(1.-smoothstep(.18,.72,abs(n.y)));
    let kick=sin(above*146.+s*5.2+brush*1.9);
    let rub=smoothstep(.54,.94,kick)*smoothstep(.35,.91,sin(18.9*s+above*9.))*near*foot;
    rgb=mix(rgb,vec3f(.183,.132,.093),foot*(.17+.08*brush));
    rgb=mix(rgb,vec3f(.317,.257,.213),rub*.38);
    rough+=foot*(.13-.09*wet)+rub*.081;
    coat*=1.-.49*foot;
    ao*=1.-.27*foot;
  }
  return mat4x4f(vec4f(rgb,metal),vec4f(tilt-n*dot(n,tilt),rough),
     vec4f(fill,coat),vec4f(ao,cloth,rolling,1.));
}`)

function contactInk({rectangles,atlas,contacts},panel){
  const coords=attribute('siteFinish','vec2')
  const id=panel.w.mul(255).round()
  const tag=panel.x.mul(255).round()
  return Fn(()=>{
    const shade=float(0).toVar()
    if(rectangles.length){
      const rect=uniformArray(rectangles,'vec4')
      const at=rect.element(id.sub(1).clamp(0,rectangles.length-1).toInt())
      const q=coords.add(vec2(-.0015,.016))
      const st=at.xy.add(at.zw.mul(q))
      const dx=dFdx(st).toVar(),dy=dFdy(st).toVar()
      const valid=tag.equal(SIGN).or(tag.equal(OCHRE)).and(id.greaterThan(0)).and(id.lessThan(255))
        .and(q.x.greaterThan(0)).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1))
      If(valid,()=>{shade.assign(texture(atlas,st).grad(dx,dy).a.mul(.68))})
    }
    if(contacts)If(tag.equal(TABLE).and(id.greaterThan(0)).and(id.lessThan(255)),()=>{
      shade.assign(texture(contacts,panel.yz).depth(id.sub(1).toInt()).level(0).r)
    })
    return shade
  })()
}

export function commercialFinish(stage,survey,panel,rgb,grain,finish){
  const n=normalWorldGeometry
  const {sunDir,dusk,night,overcast}=stage.optics
  // Ratio of two linear fields on a planar board: its size in metres.
  const run=fwidth(panel.yz)
  const size=fwidth(vec2(world.x.mul(n.z).sub(world.z.mul(n.x)),world.y)).div(run.max(.00001))
  const clear=overcast.oneMinus().mul(night.oneMinus())
  const shopLayers=shop(world,n,eye,panel,run,fwidth(world).length().mul(.58),
    rgb,grain,stage.optics.wetness,finish?float(0):contactInk(survey,panel),attribute('siteFinish','vec2').y,
    night.oneMinus(),attribute('color','vec4').a.mul(6).sub(.5),size,sunDir,dusk.mul(clear),clear)
  const {layers,civic,optical}=finish?finish(stage,panel,rgb,shopLayers):
    {layers:shopLayers.toVar(),civic:float(0),optical:float(0)}
  const [base,micro,sky,light]=[layers[0],layers[1],layers[2],layers[3]]
  const blur=fwidth(micro.xyz).length().mul(.32).add(fwidth(n).length().mul(.24)).min(.29)
  return {active:light.w,civic,optical,colour:base.rgb,metal:base.a,tilt:micro.xyz,rough:micro.w.add(blur).clamp(mix(.27,.115,civic),.96),
    fill:sky.rgb,coat:sky.a.mul(blur.mul(-2).add(1)),ao:light.x,cloth:light.y,rolling:light.z}
}

// Smooth the fabric separately from the vertical hem and the canopy ribs.
// Accumulate unnormalised triangle normals by position across UV seams.
function weightCanvas(g,first=0){
  const {position:p,normal:n}=g.attributes
  const byPosition=new Map(),vertices=[]
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  const f=g.index.array
  for(let i=0;i<f.length;i+=3){
    if(f[i]<first||(!first&&n.getY(f[i])<.68))continue
    a.fromBufferAttribute(p,f[i]);b.fromBufferAttribute(p,f[i+1]);c.fromBufferAttribute(p,f[i+2])
    const face=b.sub(a).cross(c.sub(a))
    if(!first&&face.lengthSq()<.00001)continue
    for(let j=0;j<3;j++){
      const k=f[i+j]
      if(!vertices[k]){
        const key=p.getX(k)+'/'+p.getY(k)+'/'+p.getZ(k)
        if(!byPosition.has(key))byPosition.set(key,new T.Vector3())
        vertices[k]=byPosition.get(key)
      }
      vertices[k].add(face)
    }
  }
  for(const v of byPosition.values())v.normalize()
  vertices.forEach((v,i)=>n.setXYZ(i,v.x,v.y,v.z))
}

// La Fringale's two folded canopies have measured rings and a duplicated
// UV seam. Round each bend of the profile in the radius/height plane and
// gather the cloth between ribs. Keep the end rings, straps, caps, support
// geometry and original material group. Run before the solar hull is made.
function gatherCanvas(mesh){
  const g=mesh.geometry,{position,normal,uv,color}=g.attributes
  const xyz=Array.from(position.array),st=Array.from(uv.array),rgb=Array.from(color.array)
  const replaced=new Set(),faces=[]
  panels(mesh,(ids,p,n,c)=>{
    if(hex(c,ids[0])!==0x977762)return
    const rings=new Map()
    for(const i of ids){
      const h=p.getY(i)
      if(!rings.has(h))rings.set(h,[])
      rings.get(h).push(i)
    }
    const rows=[...rings.values()].sort((a,b)=>p.getY(a[0])-p.getY(b[0]))
    if(rows.length<5||rows.some(row=>row.length!==rows[0].length))return
    const ribs=rows[0].length-1,steps=ribs*8
    for(const row of rows)row.sort((a,b)=>uv.getX(a)-uv.getX(b))
    const centre=new T.Vector3()
    for(const i of rows[0].slice(0,ribs))centre.add(vector(p,i))
    centre.divideScalar(ribs)
    const radius=i=>Math.hypot(p.getX(i)-centre.x,p.getZ(i)-centre.z)
    const points=rows.map(([i])=>new T.Vector2(radius(i),p.getY(i)))
    const profile=[points[0]]
    for(let j=1;j<points.length-1;j++){
      const knot=points[j]
      const curve=new T.QuadraticBezierCurve(knot.clone().lerp(points[j-1],.21),knot,
        knot.clone().lerp(points[j+1],.21))
      profile.push(...curve.getPoints(4))
    }
    profile.push(points.at(-1))
    const start=xyz.length/3
    for(const i of ids)replaced.add(i)
    for(const [j,{x:r,y:h}] of profile.entries()){
      for(let k=0;k<=steps;k++){
        const s=(k%steps)/8,l=Math.floor(s),f=s-l
        const row=j===profile.length-1?rows.at(-1):rows[0]
        const pos=vector(p,row[l]).lerp(vector(p,row[l+1]),f)
        if(j>0&&j<profile.length-1){
          const wave=Math.sin(Math.PI*s+.32*Math.sin(h*4+s*2*Math.PI/ribs))
          const depth=.155*wave**4*T.MathUtils.smoothstep(r,.042,.14)
          pos.sub(centre).setY(0).setLength(r*(1-depth)).add(centre).setY(h)
        }
        xyz.push(pos.x,pos.y,pos.z)
        st.push(k/steps,1-h)
        const offset=ids[0]*4
        rgb.push(...color.array.subarray(offset,offset+4))
        if(k&&j){
          const d=start+j*(steps+1)+k,a=d-steps-2
          faces.push(a,a+1,d,a,d,d-1)
        }
      }
    }
  })
  if(!replaced.size)return
  const f=g.index.array
  for(let i=0;i<f.length;i+=3)if(!replaced.has(f[i]))faces.push(f[i],f[i+1],f[i+2])
  const normals=new Float32Array(xyz.length)
  normals.set(normal.array)
  g.setIndex(faces)
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('normal',new T.BufferAttribute(normals,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(st,2))
  g.setAttribute('color',new T.BufferAttribute(new color.array.constructor(rgb),4,true))
  weightCanvas(g,position.count)
  g.computeBoundingBox()
  g.computeBoundingSphere()
}

export function tailorCanvas(name,root){
  if(name!=='fringale'&&name!=='terrasses')return
  root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.name.endsWith(' | Tissu'))return
    if(name==='fringale')gatherCanvas(mesh)
    else weightCanvas(mesh.geometry)
  })
}
