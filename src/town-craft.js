import * as T from 'three/webgpu'
import {Fn,If,Loop,storage,int,attribute,bufferAttribute,positionWorld,normalWorldGeometry,cameraPosition,
  uv,normalMap,texture,textureLoad,ivec2,vec2,vec3,float,dot,dFdx,dFdy,fwidth,mix,smoothstep} from 'three/tsl'
import {tex} from './assets.js'
import {townhouseWindows} from './artisan.js'

// The survey concatenates parts of each material in batch order. Supply
// additional attributes in that order, shared by every camera, without
// touching the position, index or colour streams used for visibility.
const count=parts=>parts.reduce((sum,p)=>sum+p.g.v,0)

function apertures(parts){
  const sizes=new Float32Array(count(parts)*2)
  let k=0
  for(const {pos:p} of parts)for(let i=0;i<p.length;i+=12){
    const w=Math.hypot(p[i+3]-p[i],p[i+5]-p[i+2])
    const h=p[i+7]-p[i+1]
    for(let j=0;j<4;j++){sizes[k++]=w;sizes[k++]=h}
  }
  return bufferAttribute(sizes,'vec2')
}

// A shutter sits 79 mm proud of its own wall. Bin the actual openings
// once so their short contact shadows stay attached to the masonry,
// including when the sun cascade cannot resolve the thin return.
function casements(parts){
  const pitch=2.5,slots=1<<18
  const offsets=new Uint32Array(slots+1)
  const faces=new Float32Array(count(parts)*2)
  let ids
  for(let pass=0;pass<2;pass++){
    let id=0
    for(const {pos:p,uv:q} of parts)for(let i=0;i<p.length;i+=12,id++){
      const row=Math.floor((1-q[i*2/3+1])*4096/384)
      const dx=p[i+3]-p[i],dz=p[i+5]-p[i+2],width=Math.hypot(dx,dz)
      const x=(p[i]+p[i+3])*.5,y=(p[i+1]+p[i+7])*.5,z=(p[i+2]+p[i+5])*.5
      const shutter=row===2,shop=row>=3
      const w=width*.5+(shutter?0:shop?.072:.108)
      const h=(p[i+7]-p[i+1])*.5+(shutter||shop?0:.103)
      if(!pass)faces.set([x,y,z,h,-dz/width,dx/width,w,shutter?.078:.145],id*8)
      const rx=Math.abs(dx)*.5+.39,rz=Math.abs(dz)*.5+.39
      for(let u=Math.floor((x-rx)/pitch);u<=(x+rx)/pitch;u++)
        for(let v=Math.floor((z-rz)/pitch);v<=(z+rz)/pitch;v++)
          for(let j=Math.floor((y-h-.27)/pitch);j<=(y+h+.27)/pitch;j++){
            const bin=(u+v*2053+j*7919)&(slots-1)
            if(pass)ids[--offsets[bin]]=id
            else offsets[bin]++
          }
    }
    if(!pass){
      for(let i=1;i<=slots;i++)offsets[i]+=offsets[i-1]
      ids=new Uint32Array(offsets[slots])
    }
  }
  const read=(data,n,type)=>storage(new T.StorageBufferAttribute(data,n),type,data.length/n).toReadOnly()
  const cells=read(offsets,1,'uint'),list=read(ids,1,'uint'),rects=read(faces,4,'vec4')
  return Fn(()=>{
    const p=positionWorld
    const weight=smoothstep(16,39,cameraPosition.sub(p).length()).oneMinus()
    const shade=float(0).toVar()
    If(weight.greaterThan(0),()=>{
      const k=p.div(pitch).floor()
      const key=int(dot(k,vec3(1,7919,2053))).bitAnd(int(slots-1))
      Loop({start:int(cells.element(key)),end:int(cells.element(key.add(1))),type:'int',condition:'<'},({i})=>{
        const id=int(list.element(i)).mul(2)
        const a=rects.element(id),b=rects.element(id.add(1))
        const q=p.sub(a.xyz)
        const along=dot(q.xz,vec2(b.y,b.x.negate())).abs().sub(b.z)
        const gap=dot(q.xz,b.xy).add(.056).abs()
        const d=vec2(along,q.y.add(.011).abs().sub(a.w)).max(0)
        const reach=b.w.mul(smoothstep(-.4,.15,q.y).mul(-.39).add(1.13))
        const mask=smoothstep(.04,.085,gap).oneMinus().mul(smoothstep(.97,.998,dot(normalWorldGeometry.xz,b.xy)))
        shade.assign(shade.max(smoothstep(0,reach,d.length()).oneMinus().pow2().mul(mask)))
      })
    })
    return shade.mul(weight).mul(.69)
  })()
}

function standard(source){
  const m=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,source)
  return m
}

// Select a different physical shingle from the 14 × 18 sheet. A shift
// by an even number of rows preserves the half-tile stagger. Derivatives
// below are always taken on the unbroken roof plane, before addressing.
function lottery(cell){
  const p=vec3(cell.xyx).mul(vec3(.1031,.103,.0973)).fract()
  const q=p.add(dot(p,p.yzx.add(33.33)))
  return q.xxy.add(q.yzz).mul(q.zyx).fract()
}

// Each surveyed facet is a triangle soup. Mark shared folds, not the
// internal triangulation edges, with perpendicular distances in metres.
// Distance to the opposite edge is affine on a triangle, even on hips.
function folds(parts){
  const out=new Float32Array(count(parts)*3).fill(1000)
  let base=0
  for(const {pos:p,normal:n,uv:q} of parts){
    const edges=new Map()
    const point=i=>p[i]+','+p[i+1]+','+p[i+2]
    function mark(i,k){
      const a=i+(k+1)%3*3,b=i+(k+2)%3*3,c=i+3*k
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
      const h=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/Math.max(.00001,Math.hypot(x,y,z))
      for(let j=0;j<3;j++)out[base+i+3*j+k]=j===k?h:0
    }
    for(let i=0;i<p.length;i+=9){
      // Fitted facets have +V uphill. On simpler ridge roofs the two
      // pitches share a single V axis. Turn the downhill half around so
      // the overlap casts a shadow below the butt on both slopes.
      const j=i*2/3,du=q[j+2]-q[j],dv=q[j+4]-q[j]
      const rise=du*(p[i+7]-p[i+1])-dv*(p[i+4]-p[i+1])
      const area=du*(q[j+5]-q[j+1])-dv*(q[j+3]-q[j+1])
      if(rise*area<0)for(let k=j+1;k<j+6;k+=2)q[k]=-q[k]
      const keys=[point(i),point(i+3),point(i+6)]
      for(let k=0;k<3;k++){
        const a=keys[(k+1)%3],b=keys[(k+2)%3]
        const id=a<b?a+'|'+b:b+'|'+a
        const other=edges.get(id)
        if(!other){edges.set(id,{i,k});continue}
        const u=4*i/3,v=4*other.i/3
        if(n[u]*n[v]+n[u+1]*n[v+1]+n[u+2]*n[v+2]<.975*127*127){
          mark(i,k);mark(other.i,other.k)
        }
        edges.delete(id)
      }
    }
    base+=p.length
  }
  return bufferAttribute(out,'vec3')
}

// Feed the broad vault return to the same indirect specular accumulator
// as the PMREM. It then receives the normal sky and material occlusion.
class SlateLight extends T.PhysicalLightingModel {
  constructor(vault){super();this.vault=vault}
  indirectSpecular(builder){
    super.indirectSpecular(builder)
    builder.context.reflectedLight.indirectSpecular.addAssign(this.vault)
  }
}

function roof(source,parts,stage,clay){
  const m=standard(source),{wetness}=stage.optics
  const n=normalWorldGeometry,p=positionWorld
  const plane=uv().mul(vec2(14,-18))
  const row=plane.y.floor()
  const cell=vec2(plane.x.add(row.mul(.5)),plane.y)
  const seed=attribute('color','vec4').rg.mul(255).round()
  const r=lottery(cell.floor().add(seed))
  const st=uv().add(r.xy.mul(vec2(14,9)).floor().div(vec2(14,9)))
  const dx=dFdx(uv()),dy=dFdy(uv())
  const sample=map=>texture(map,st).grad(dx,dy)
  const width=fwidth(plane)
  const footprint=width.x.max(width.y)
  const resolve=smoothstep(.13,.74,footprint).oneMinus()
  const tile=sample(m.map).rgb
  const face=sample(m.normalMap).rg.sub(.5)
  const grit=sample(m.roughnessMap).g.sub(.75)
  const joint=plane.y.add(.5).fract().sub(.5)
  const aa=width.y.mul(.5).clamp(.004,.25)
  const transition=smoothstep(aa.negate(),aa,joint)
  // The butt is much narrower than a slate. Fade its shadow first and
  // let the mip chain carry the full shingle contrast into the distance.
  const course=resolve.mul(smoothstep(.075,.35,width.y).oneMinus()).mul(r.x.mul(.5).add(.5))
  const overlap=transition.mul(smoothstep(.014,aa.add(.178),joint).oneMinus()).mul(course)
  const lip=transition.oneMinus().mul(smoothstep(aa.add(.145).negate(),0,joint)).mul(course)
  const ageMap=stage.mats.render.map
  const area=p.xz.add(p.y.mul(vec2(.38,-.47)))
  const old=texture(ageMap,area.div(15.71)).g.sub(.81)
  const fleck=texture(ageMap,area.div(2.93)).g.sub(.81)
  // Filter the slate grain at two larger physical scales, rotated off
  // the courses. Each pitch has its own distribution of silvered stone.
  const drift=area.add(vec2(area.y,area.x.negate()).mul(.63))
  const cluster=texture(m.roughnessMap,drift.div(12.37).add(seed.mul(.017))).level(5).g.sub(.755)
  const patch=texture(m.roughnessMap,area.yx.div(41.8).add(seed.mul(.031))).level(6).g.sub(.755)
  const silver=cluster.mul(3.2).add(patch.mul(3.8)).add(old.mul(1.3)).clamp(-.36,.42)
  const distances=folds(parts)
  const fold=smoothstep(.02,.58,distances.x.min(distances.y).min(distances.z)).oneMinus()
  const exposure=n.z.negate().mul(.047).add(n.y.mul(.076)).add(fold.mul(.12))
  const patina=old.mul(.89).add(fleck.mul(.74)).add(cluster.mul(.7)).add(exposure).add(overlap.mul(.058))
  const moss=smoothstep(.142,.269,patina).mul(clay?.43:.54)
  const stain=mix(vec3(.114,.112,.057),vec3(.267,.188,.087),fleck.mul(4).add(.45).clamp())
  const hue=r.z.sub(.5).mul(smoothstep(.42,1.35,footprint).oneMinus())
  const base=tile.mul(vec3(.28,.18,.09).mul(hue).add(1))
  const tone=base.mul(vec3(m.color.r,m.color.g,m.color.b)).mul(vec3(1.21,1,.72).mul(silver).add(1))
  const edge=lip.mul(.101).sub(overlap.mul(.41)).sub(fold.mul(.13)).add(1)
  m.colorNode=mix(tone,stain,moss).mul(edge).mul(wetness.mul(-.26).add(1))
  m.aoNode=overlap.mul(-.49).sub(fold.mul(.21)).add(1)
  // Fold unresolved cleavage into the roughness lobe instead of
  // continuing to steer highlights with sub-pixel normals.
  const tilt=r.yz.sub(.5).mul(clay?.042:.113).mul(resolve)
  const roll=clay?cell.x.fract().mul(Math.PI*2).sin().mul(.129).mul(resolve):float(0)
  const slope=face.mul(1.63).add(tilt).add(vec2(roll,lip.mul(.073)))
  const variance=dot(dFdx(slope),dFdx(slope)).add(dot(dFdy(slope),dFdy(slope))).min(.11)
  const rough=grit.mul(.61).add(clay?.63:.385).add(moss.mul(.29)).sub(wetness.mul(.134))
  m.roughnessNode=rough.pow2().add(variance).add(resolve.oneMinus().mul(.091)).sqrt().clamp(.24,.91)
  m.normalNode=normalMap(vec3(slope.mul(.5).add(.5),1))
  const eye=cameraPosition.sub(p).normalize()
  const grazing=dot(eye,n).abs().oneMinus().clamp().pow(3)
  const sheen=grazing.mul(.34).add(clay?.018:.07).mul(clay?.39:1)
  const shine=tilt.y.mul(5.1).sub(grit.mul(.5)).add(silver.mul(.92)).add(1)
    .mul(overlap.oneMinus()).mul(moss.oneMinus())
  const vault=stage.skylight.sky.mul(stage.skylight.openness).mul(shine).mul(sheen)
  m.setupLightingModel=()=>new SlateLight(vault)
  return m
}

// Sample the contact triangles on the actual line of each wall. A
// terrain raster misses the kerb upstand, and just two endpoint heights
// would bridge a hollow halfway along a long frontage. Pack 1D profiles
// into RG16F rows, relative to 42 m NGF for sub-centimetre town precision.
const stride=2048
const datum=42
class Pavement {
  rows=[]
  used=stride
  constructor(net){this.net=net}
  line(p,i){
    const x=p[i],z=p[i+2],dx=p[i+3]-x,dz=p[i+5]-z
    const pitch=Math.abs(x)<520&&z>-340&&z<400?.09:.72
    const steps=Math.min(stride-1,Math.max(1,Math.ceil(Math.hypot(dx,dz)/pitch)))
    if(this.used+steps>=stride){
      this.rows.push(new Uint16Array(stride*2))
      this.used=0
    }
    const row=this.rows.at(-1),start=this.used
    const at=j=>this.net.height(x+dx*j/steps,z+dz*j/steps)
    let last
    for(let j=0;j<=steps;j++){
      const ground=at(j)
      // Locate the exact upstand within a sample interval. The second
      // channel stays zero for continuous grades, even on a steep hill.
      if(j&&Math.abs(ground-last)>.064){
        let l=j-1,r=j,a=last,b=ground
        for(let i=0;i<6;i++){
          const mid=(l+r)*.5,v=at(mid)
          if(Math.abs(v-a)<Math.abs(v-b)){l=mid;a=v}
          else{r=mid;b=v}
        }
        if(Math.abs(a-b)>.05)row[this.used*2-1]=T.DataUtils.toHalfFloat((l+r)*.5-j+1)
      }
      row[2*this.used]=T.DataUtils.toHalfFloat(ground-datum)
      this.used++
      last=ground
    }
    return [start,start+steps,this.rows.length-1]
  }
  walls(parts){
    const data=new Float32Array(count(parts)*3)
    let k=0
    for(const {pos:p,g,normal} of parts){
      // Some unrelated land batches share the ashlar and gable materials.
      // Keep those and horizontal coping faces out of the moisture mask.
      if(g.l!=='house'&&g.m!=='gardenWall'&&g.m!=='rubble'){k+=3*g.v;continue}
      for(let i=0;i<p.length;i+=12,k+=12){
        if(Math.abs(normal[4*i/3+1])>32)continue
        const [l,r,row]=this.line(p,i)
        const left=p[i+10]-p[i+1],right=p[i+7]-p[i+4]
        // A metre offset reserves zero as the unmodified land sentinel.
        // Interpolate the distance to the sloping roof line, never a
        // repeated course V or a single height for an entire building.
        const eaves=g.l==='house'&&left>.3&&right>.3
        data.set([l,row,eaves?1+left:2,r,row,eaves?1+right:2,r,row,eaves?1:2,l,row,eaves?1:2],k)
      }
    }
    return bufferAttribute(data,'vec3')
  }
  // The town kit also places a projecting plain plinth over many walls.
  // Its untextured quad has the default UVs. Reuse them only on these
  // broad, low, vertical strips, leaving trim, sills and railings intact.
  plinths(parts){
    for(const {pos:p,index:f,uv:q,g,color,normal} of parts){
      if(g.l!=='moulding')continue
      for(let j=0;j<f.length;j+=3){
        const a=f[j],i=3*a
        if(f[j+3]!==a||f[j+5]!==a+3||f[j+2]!==a+2)continue
        j+=3
        const h=p[i+7]-p[i+1]
        if(normal[a*4+1]||h<.90||color[a*4]>131||color[a*4]<80||
          Math.hypot(p[i+3]-p[i],p[i+5]-p[i+2])<1.69)continue
        const [l,r,row]=this.line(p,i)
        const tag=-8192-row
        q.set([l,tag,r,tag,r,tag,l,tag],a*2)
      }
    }
  }
  finish(){
    const h=this.rows.length
    const data=new Uint16Array(2*stride*h)
    this.rows.forEach((row,i)=>data.set(row,2*i*stride))
    const map=new T.DataTexture(data,stride,h,T.RGFormat,T.HalfFloatType)
    map.name='Langeais · pied des murs'
    map.needsUpdate=true
    return address=>{
      const x=address.x.clamp(0,stride-1.001)
      const xy=ivec2(x.floor(),address.y.round())
      const a=textureLoad(map,xy).rg,b=textureLoad(map,xy.add(ivec2(1,0))).r
      const t=x.fract()
      const f=a.y.greaterThan(0).select(t.greaterThan(a.y).select(1,0),t)
      return positionWorld.y.sub(datum).sub(mix(a.x,b,f))
    }
  }
}

// All variation in the tide mark is multiplied by a finite contact
// envelope. No world-space stain field reaches the middle of the stucco.
function dampFoot(h,grain,wet){
  const limit=grain.mul(.79).add(.55).add(wet.mul(.14)).clamp(.27,.70)
  const damp=smoothstep(.06,limit,h).oneMinus()
  const toe=smoothstep(0,.18,h).oneMinus()
  const shade=damp.mul(wet.mul(.115).add(.31)).add(toe.mul(.46))
  return {damp,toe,shade}
}

function plinthMaterial(source,above,stage){
  const m=standard(source),wet=stage.optics.wetness
  const p=positionWorld
  const profile=Fn(()=>{
    const finish=vec2(1,m.roughness).toVar()
    If(uv().y.lessThan(-4096),()=>{
      const st=vec2(p.x.add(p.z.mul(.82)),p.y).div(1.7)
      const grain=texture(stage.mats.render.map,st).g.sub(.81)
      const {damp,shade}=dampFoot(above(vec2(uv().x,uv().y.negate().sub(8192))),grain,wet)
      finish.assign(vec2(grain.mul(.58).add(1).mul(shade.oneMinus()),damp.mul(wet).mul(-.31).add(m.roughness)))
    })
    return finish
  })()
  m.colorNode=vec3(profile.x)
  m.roughnessNode=profile.y
  return m
}

function masonry(source,key,location,above,stage,frames){
  const m=standard(source),wet=stage.optics.wetness
  const stone=key==='stone',rubble=key==='rubble'
  const plaster=!stone&&!rubble
  const active=location.z.greaterThan(.5).select(1,0)
  const h=above(location.xy)
  const eave=smoothstep(0,.52,location.z.sub(1)).oneMinus().pow2().mul(active)
  const base=texture(m.map).rgb
  const normal=texture(m.normalMap).rgb
  const micro=texture(stage.mats.render.normalMap,uv().mul(4.137)).rg.sub(.5)
  const grain=plaster?base.g.sub(.81):texture(stage.mats.render.map,uv().mul(1.321)).g.sub(.81)
  const {damp,toe,shade}=dampFoot(h,grain.add(micro.x.mul(.47)),wet)
  const joint=stone?smoothstep(.23,.446,base.g).oneMinus():rubble?smoothstep(.095,.29,base.g).oneMinus():float(0)
  let pigment=base,bevel=vec2(0)
  if(stone){
    const grid=uv().mul(vec2(6,-12))
    const cell=vec2(grid.x.add(grid.y.floor().mul(.5)),grid.y)
    const blocks=lottery(cell.floor())
    const width=fwidth(grid)
    const fade=smoothstep(.13,.56,width.x.max(width.y)).oneMinus()
    const cut=cell.fract().sub(.5)
    const edge=smoothstep(vec2(.446,.406),vec2(.495),cut.abs())
    const tint=vec3(.11,.077,.034).mul(blocks.x.sub(.5)).add(vec3(.017,0,-.093).mul(blocks.y.sub(.5)))
    pigment=base.mul(tint.mul(fade).add(1))
    bevel=edge.mul(cut.sign()).mul(vec2(.089,-.107)).mul(fade)
  }else if(plaster){
    // Retain mineral grain but compress the coarse albedo variation of
    // the original lime tile, particularly on the shaded side of a street.
    pigment=mix(vec3(.856,.809,.706),base,.46)
  }
  const warmth=vec3(.97,.995,1.085).mul(shade).mul(active).oneMinus()
  const lip=key==='render'||stone?frames.mul(active):float(0)
  const carved=joint.mul(damp.mul(.31).add(.18)).add(eave.mul(.55)).mul(active).add(lip.mul(.32))
  const tint=vec3(m.color.r,m.color.g,m.color.b)
  m.colorNode=mix(base,pigment,active).mul(tint).mul(warmth).mul(carved.oneMinus())
  m.aoNode=toe.mul(.52).add(damp.mul(.12)).add(joint.mul(.28)).add(eave.mul(.54)).mul(active)
    .add(lip.mul(.46)).oneMinus().max(.18)
  m.roughnessNode=grain.mul(.27).sub(damp.mul(wet).mul(.32)).add(joint.mul(.081))
    .mul(active).add(m.roughness).clamp(.39,.98)
  const strength=stone?.89:plaster?.56:.99
  const slope=normal.rg.sub(.5).mul(2*strength).add(micro.mul(plaster?.56:.39)).add(bevel)
  const original=normal.rg.sub(.5).mul(2*m.normalScale.x)
  m.normalNode=normalMap(vec3(mix(original,slope,active).mul(.5).add(.5),normal.b))
  return m
}

export async function dressTown(stage,net){
  const {mats,batches}=stage
  const rooms=await tex('logis',true,false)
  const replace=(key,make)=>{
    const rows=batches.filter(t=>t.obj.material===mats[key])
    if(!rows.length)return
    const m=make(mats[key],rows.map(t=>t.part))
    mats[key]=m
    for(const {obj} of rows)obj.material=m
  }
  const frames=casements(batches.filter(t=>t.obj.material===mats.facades).map(t=>t.part))
  replace('facades',(source,parts)=>townhouseWindows(source,stage,rooms,apertures(parts)))
  for(const key of ['slate','tiles'])replace(key,(source,parts)=>roof(source,parts,stage,key==='tiles'))
  const pavement=new Pavement(net)
  const walls=new Map()
  for(const key of ['render','stone','gables','gardenWall','rubble']){
    const parts=batches.filter(t=>t.obj.material===mats[key]).map(t=>t.part)
    if(parts.length)walls.set(key,pavement.walls(parts))
  }
  pavement.plinths(batches.filter(t=>t.obj.name==='houses / detail').map(t=>t.part))
  const above=pavement.finish()
  for(const [key,locations] of walls)replace(key,m=>masonry(m,key,locations,above,stage,frames))
  replace('detail',m=>plinthMaterial(m,above,stage))
}
