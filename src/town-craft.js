import * as T from 'three/webgpu'
import {Fn,If,Loop,storage,int,attribute,bufferAttribute,positionWorld,normalWorldGeometry,cameraPosition,
  uv,normalMap,texture,textureLoad,ivec2,vec2,vec3,float,dot,dFdx,dFdy,fwidth,mix,smoothstep,vertexColor} from 'three/tsl'
import {tex} from './assets.js'
import {townhouseWindows} from './artisan.js'
import {satinLimit} from './commerce-craft.js'
import {random} from './math.js'

// Linear multipliers on the lime render. The two ends of the wash are
// yellow ochre and dry chalk, and neither may lift blue above red. Shade
// is lit by a blue sky, where a cool multiplier reads as a violet stain.
export const limewash={limit:.18,base:[1.02,1,.955],ochre:[.34,.02,-.72],chalk:[-.33,-.35,-.36],
  body:[.85,.765,.615],cover:.42}
// Rain on a lime front, in metres above the pavement and below the eaves.
// Each loss is a fraction of the dry pigment. A wet coat is darker, never
// tinted: what it reflects in open shade already carries the grey sky.
export const rainwash={tide:.50,rise:.24,foot:[.12,.15],eave:[.62,1.55],
  streak:[.34,.34],soak:.15,film:.27,cast:[.985,1,1.01]}
// The material multiplies the dye of the house in after the colour node.
// Bound their product, so that pale lime on a dark dye keeps its tone and
// no lit crest of the trowel returns more light than it receives.
export const boundAlbedo=(rgb,dye)=>rgb.clamp(0,dye.max(1/255).reciprocal())
// Tone and warmth of a single ashlar, for lottery values from 0 to 1.
export const ashlar={tone:[.115,.104,.086],ochre:[.024,0,-.105]}
// Relief of a slate course, in fractions of its exposed height or width.
// The mean replaces the drawn shadows once a course nears pixel size, so
// that a roof keeps its tone as the car drives away from it.
export const slating={overlap:.56,lap:.178,lip:.128,rise:.145,joint:.24,gap:.05,mean:.043}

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
          for(let j=Math.floor((y-h-1.21)/pitch);j<=(y+h+.27)/pitch;j++){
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
    const weight=smoothstep(24,58,cameraPosition.sub(p).length()).oneMinus()
    const contact=vec2(0).toVar()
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
        const shade=smoothstep(0,reach,d.length()).oneMinus().pow2()
        // Water leaves the two ends of the sill, never the head of the
        // window. Share the opening lookup with the short contact shadow.
        const drop=q.y.negate().sub(a.w)
        const run=smoothstep(-.02,.04,drop).mul(smoothstep(.04,1.16,drop).oneMinus())
          .mul(smoothstep(.012,.139,along.add(.035).abs()).oneMinus())
        contact.assign(contact.max(vec2(shade,run).mul(mask)))
      })
    })
    return contact.mul(weight).mul(vec2(.81,1))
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

// Reuse the GGX incident radiance, including its filtered micro-normal
// and roughness. The cleavage shares the material's sky occlusion.
class SlateLight extends T.PhysicalLightingModel {
  constructor(sheen){super();this.sheenWeight=sheen}
  indirectSpecular(builder){
    super.indirectSpecular(builder)
    const {radiance,reflectedLight}=builder.context
    reflectedLight.indirectSpecular.addAssign(radiance.mul(this.sheenWeight))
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
  const arh=m.roughnessMap?sample(m.roughnessMap):vec3(1,m.roughness,.65)
  const grit=arh.g.sub(.75)
  const joint=plane.y.add(.5).fract().sub(.5)
  const aa=width.y.mul(.5).clamp(.004,.25)
  const transition=smoothstep(aa.negate(),aa,joint)
  // The butt is much narrower than a slate. Fade its shadow first and
  // let the mip chain carry the full shingle contrast into the distance.
  const course=resolve.mul(smoothstep(.075,.35,width.y).oneMinus()).mul(r.x.mul(.5).add(.5))
  const overlap=transition.mul(smoothstep(.014,aa.add(slating.lap),joint).oneMinus()).mul(course)
  const lip=transition.oneMinus().mul(smoothstep(aa.add(slating.rise).negate(),0,joint)).mul(course)
  const side=cell.x.fract().sub(.5).abs().oneMinus().sub(.5)
  const cleft=smoothstep(0,width.x.mul(.5).add(slating.gap),side).oneMinus()
    .mul(smoothstep(.06,.27,width.x).oneMinus()).mul(course)
  const settled=resolve.mul(smoothstep(.075,.35,width.y).oneMinus()).oneMinus()
  const ageMap=stage.mats.render.map
  const area=p.xz.add(p.y.mul(vec2(.38,-.47)))
  const old=texture(ageMap,area.div(15.71)).g.sub(.81)
  const fleck=texture(ageMap,area.div(2.93)).g.sub(.81)
  // Filter the slate grain at two larger physical scales, rotated off
  // the courses. Each pitch has its own distribution of silvered stone.
  const drift=area.add(vec2(area.y,area.x.negate()).mul(.63))
  const cluster=m.roughnessMap?texture(m.roughnessMap,drift.div(12.37).add(seed.mul(.017))).level(5).g.sub(.755):float(0)
  const patch=m.roughnessMap?texture(m.roughnessMap,area.yx.div(41.8).add(seed.mul(.031))).level(6).g.sub(.755):float(0)
  const silver=cluster.mul(3.2).add(patch.mul(3.8)).add(old.mul(1.3)).clamp(-.36,.42)
  const distances=folds(parts)
  const fold=smoothstep(.02,.58,distances.x.min(distances.y).min(distances.z)).oneMinus()
  const exposure=n.z.negate().mul(.047).add(n.y.mul(.076)).add(fold.mul(.12))
  const patina=old.mul(.89).add(fleck.mul(.74)).add(cluster.mul(.7)).add(exposure).add(overlap.mul(.058))
  // The shuffled height follows the same tile and gradients as its face.
  // Dust catches under the raised butt and in the cleft between slates.
  const bed=smoothstep(.21,.49,arh.b).oneMinus().mul(resolve)
  const fines=bed.mul(overlap.mul(.64).add(arh.r.oneMinus()).add(.13)).clamp()
  const moss=smoothstep(.142,.269,patina.add(fines.mul(.13))).mul(clay?.43:.54)
  const stain=mix(vec3(.114,.112,.057),vec3(.267,.188,.087),fleck.mul(4).add(.45).clamp())
  const hue=r.z.sub(.5).mul(smoothstep(.42,1.35,footprint).oneMinus())
  const vein=r.y.sub(.5).mul(smoothstep(.42,1.35,footprint).oneMinus())
  const base=tile.mul(vec3(.28,.18,.09).mul(hue).add(clay?vec3(0):vec3(-.09,.01,.12).mul(vein)).add(1))
  const quarry=base.mul(vec3(m.color.r,m.color.g,m.color.b)).mul(vec3(1.21,1,.72).mul(silver).add(1))
  // Angers slate is a grey stone with a little blue in it. The sky adds
  // the rest. Settle the product with the dye of this roof, then divide
  // that dye out again because the material still multiplies by it.
  const dye=attribute('color','vec4').rgb.max(.02)
  const lit=quarry.mul(dye),grey=dot(lit,vec3(.2126,.7152,.0722))
  const tone=clay?quarry:mix(vec3(.965,1,1.075).mul(grey),lit,.42).div(dye)
  const edge=lip.mul(slating.lip).sub(overlap.mul(slating.overlap)).sub(cleft.mul(slating.joint))
    .sub(settled.mul(slating.mean)).sub(fold.mul(.13)).add(1)
  const dust=mix(tone,vec3(.29,.239,.167),fines.mul(.124))
  m.colorNode=mix(dust,stain,moss).mul(edge).mul(wetness.mul(-.26).add(1))
  m.aoNode=overlap.mul(-.55).sub(cleft.mul(.2)).sub(fold.mul(.21)).add(1).mul(mix(1,arh.r,.77))
  // Fold unresolved cleavage into the roughness lobe instead of
  // continuing to steer highlights with sub-pixel normals.
  const tilt=r.yz.sub(.5).mul(clay?.042:.113).mul(resolve)
  const roll=clay?cell.x.fract().mul(Math.PI*2).sin().mul(.129).mul(resolve):float(0)
  const slope=face.mul(1.63).add(tilt).add(vec2(roll,lip.mul(.073)))
  const variance=dot(dFdx(slope),dFdx(slope)).add(dot(dFdy(slope),dFdy(slope))).min(.11)
  const rough=grit.mul(.61).add(clay?.63:.47).add(moss.mul(.29)).add(fines.mul(.1)).sub(wetness.mul(.134))
  m.roughnessNode=rough.pow2().add(variance).add(resolve.oneMinus().mul(clay?.12:.19)).sqrt().clamp(.31,.93)
  m.normalNode=normalMap(vec3(slope.mul(.5).add(.5),1))
  const eye=cameraPosition.sub(p).normalize()
  const grazing=dot(eye,n).abs().oneMinus().clamp().pow(3)
  // Past the last resolved course the mirror facets no longer face one
  // way. Hand their share of the sky back to the rough stone.
  const sheen=grazing.mul(.19).add(clay?.018:.055).mul(clay?.39:1).mul(resolve.mul(.55).add(.45))
  const shine=tilt.y.mul(5.1).sub(grit.mul(.5)).add(silver.mul(.92)).add(1)
    .mul(overlap.oneMinus()).mul(moss.oneMinus())
  const vault=stage.skylight.openness.mul(shine).mul(sheen)
  m.setupLightingModel=()=>new SlateLight(vault)
  satinLimit(m)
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
  line(p,i,end=i+3){
    const x=p[i],z=p[i+2],dx=p[end]-x,dz=p[end+2]-z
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
    const data=new Float32Array(count(parts)*4),corners=new Float32Array(count(parts)*2)
    let base=0
    for(const {pos:p,g,normal,index:f,roofSteps} of parts){
      // Some unrelated land batches share the ashlar and gable materials.
      // Keep those and horizontal coping faces out of the moisture mask.
      const start=base
      base+=g.v
      if(g.l!=='house'&&g.m!=='gardenWall'&&g.m!=='rubble')continue
      const boundary=g.m==='gardenWall'||g.m==='rubble'
      // Fitted roofs divide a single elevation at every change of pitch.
      // Cancel the two bevels where the surface continues uninterrupted.
      // Hash to a local slot, then compare all three original coordinates
      // exactly. Decimal string keys cost three float conversions per
      // corner and keep the resulting strings alive until the tile ends.
      const joins=new Uint32Array(1<<(33-Math.clz32(g.v)))
      const mask=joins.length-1
      function join(i,v,side){
        const x=p[i],y=p[i+1],z=p[i+2]
        let slot=(Math.imul(x*1024,73856093)^Math.imul(y*1024,19349663)^Math.imul(z*1024,83492791))&mask
        while(joins[slot]){
          const value=joins[slot]-1,last=value>>>1,j=3*last
          if(x===p[j]&&y===p[j+1]&&z===p[j+2]){
            if(side!==(value&1)&&normal[v*4]*normal[last*4]+normal[v*4+2]*normal[last*4+2]>.99*127*127){
              corners[2*(start+v)+side]=corners[2*start+value]=1
              return
            }
            break
          }
          slot=(slot+1)&mask
        }
        joins[slot]=v*2+side+1
      }
      let dye=0
      for(let j=0;j<f.length;){
        // MeshPack emits both windings of a quad fan, isolated triangles
        // and roof steps with the *upper* pair first (or one collapsed end).
        const id=f[j],quad=f[j+3]===id&&(f[j+4]===id+3||f[j+5]===id+3)
        const i=id*3
        j+=quad?6:3
        if(Math.abs(normal[id*4+1])>32)continue
        let a=i,b=i+3,c=i+6
        const span=(u,v)=>Math.hypot(p[u]-p[v],p[u+2]-p[v+2])
        if(!quad){
          const ab=span(a,b),ac=span(a,c),bc=span(b,c)
          if(ac>ab&&ac>=bc){b=i+6;c=i+3}
          else if(bc>ab){a=i+6;c=i}
        }
        const width=span(a,b)
        if(width<.001)continue
        const [l,r,row]=this.line(p,a,b)
        const write=(v,t,top,other=top)=>{
          const k=start+v/3
          data[4*k]=l+t*(r-l);data[4*k+1]=row
          data[4*k+2]=1+Math.max(0,top-p[v+1])
          data[4*k+3]=1+Math.max(0,other-p[v+1])
          corners[2*k]=width*t;corners[2*k+1]=width*(1-t)
        }
        if(quad){
          const left=Math.max(p[i+10],p[i+1]),right=Math.max(p[i+7],p[i+4])
          write(i,0,left);write(i+3,1,right);write(i+6,1,right);write(i+9,0,left)
          // Four returns and a lid per enclosure prism. Hash its centre
          // once, so the colour changes at real piers, never mid-panel.
          // W is otherwise a duplicate of Z on these rectangular walls.
          if(boundary){
            if(i%60===0){
              const x=(p[i+48]+p[i+54])*.5,z=(p[i+50]+p[i+56])*.5
              const bay=Math.floor(x/2.5)*73+Math.floor(z/2.5)*157
              dye=Math.sin(bay+Math.round(x*8)*13+Math.round(z*8)*47)*.5
            }
            for(let k=0;k<4;k++)data[4*(start+id+k)+3]=dye
          }
          // The sign marks a surveyed roof return. All four vertices
          // carry it, so the distance to the lower rake stays affine.
          if(g.m==='gables')for(let k=0;k<4;k++){
            const bottom=k===0||k===3?Math.min(p[i+1],p[i+10]):Math.min(p[i+4],p[i+7])
            data[4*(start+id+k)+3]=(1+p[i+3*k+1]-bottom)*(roofSteps?.[id/4]?-1:1)
          }
          join(i,id,0);join(i+9,id+3,0)
          join(i+3,id+1,1);join(i+6,id+2,1)
        }else{
          const t=Math.min(1,span(a,c)/width),y=p[c+1]
          const left=Math.max(p[a+1],t<.0001?y:-Infinity)
          const right=Math.max(p[b+1],t>.9999?y:-Infinity)
          const rise=Math.max(0,y-left*(1-t)-right*t)
          // Two affine distances. Their minimum follows both rakes of
          // a triangular gable without casting a shadow on its base.
          write(a,0,left,left+rise/Math.max(.0001,1-t))
          write(b,1,right+rise/Math.max(.0001,t),right)
          write(c,t,left*(1-t)+right*t+rise)
        }
      }
    }
    return {location:bufferAttribute(data,'vec4'),corners:bufferAttribute(corners,'vec2')}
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

// The atlas already carries the sash and its thin rebate. Its opening is
// set back behind a stone lintel, which hides the sky from the upper
// panes and shutter boards. Measure that shade in metres from the head.
function recess(m,size){
  const across=uv().x.mul(12),row=uv().y.oneMinus().mul(4096/384)
  const head=row.fract().mul(size.y)
  const jamb=across.fract().sub(.5).abs().oneMinus().sub(.5).mul(size.x)
  const shop=row.greaterThanEqual(3)
  const lintel=smoothstep(.015,.34,head).oneMinus()
  const side=shop.select(0,smoothstep(.01,.13,jamb).oneMinus())
  const shade=lintel.mul(.43).max(side.mul(.27)).oneMinus()
  m.colorNode=m.colorNode.mul(shade)
  m.aoNode=m.aoNode.mul(shade)
  m.emissiveNode=m.emissiveNode.mul(lintel.mul(-.24).add(1))
  return m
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
  // Pale, warm vertex dyes are the dressed stone of lintels, sills and
  // string courses. Paint, iron and joinery fall outside of the window.
  const dye=attribute('color','vec4').rgb
  const stone=smoothstep(.24,.40,dye.g).mul(smoothstep(.045,.12,dye.r.sub(dye.b)))
  const weather=Fn(()=>{
    const tone=float(0).toVar()
    If(stone.greaterThan(.01),()=>{
      const along=vec2(p.x.add(p.z.mul(.82)),p.y)
      tone.assign(texture(stage.mats.render.map,along.mul(vec2(.71,.23))).g.sub(.79).mul(stone))
    })
    return tone
  })()
  // Only the sky lights these thin returns. An underside sees the wall
  // and the pavement, and is where soot stays out of reach of the rain.
  const soffit=normalWorldGeometry.y.negate().clamp()
  m.colorNode=vec3(profile.x).mul(vec3(.62,.80,1.06).mul(weather).add(1))
    .mul(vec3(.27,.30,.34).mul(soffit).mul(stone).oneMinus())
  m.aoNode=soffit.mul(stone.mul(.21).add(.31)).oneMinus()
  m.roughnessNode=profile.y
  return m
}

// One square metre of lime float. The sand bed and the shallow arcs left
// by the float are periodic. Store the central differences, not the height,
// so the mip chain converges to a neutral normal and a warm, dry surface.
function limeFloat(){
  const n=512,rng=random(1871),bed=new Float32Array(n*n),data=new Uint8Array(n*n*4)
  const at=(x,y)=>(x&(n-1))+n*(y&(n-1))
  for(let i=0;i<bed.length;i++)bed[i]=(rng()-.5)*.8+(rng()>.94?1:0)
  for(let i=0;i<4300;i++){
    const x=rng()*n,y=rng()*n,r=45+rng()*83,t=rng()*Math.PI*2
    for(let k=-13;k<=13;k++){
      const a=t+k/r
      bed[at(Math.floor(x+r*Math.cos(a)),Math.floor(y+r*Math.sin(a)))]+=(1-Math.abs(k)/14)*.37
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y),u=bed[at(x-1,y)]-bed[at(x+1,y)],v=bed[at(x,y-1)]-bed[at(x,y+1)]
    data[i*4]=128+Math.max(-125,Math.min(125,u*64))
    data[i*4+1]=128+Math.max(-125,Math.min(125,v*64))
    data[i*4+2]=Math.min(255,116+bed[i]*99)
    data[i*4+3]=rng()*255
  }
  const map=new T.DataTexture(data,n,n)
  map.name='Enduit à la chaux'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return map
}

function masonry(source,key,{location,corners},above,stage,frames,lime){
  const m=standard(source),wet=stage.optics.wetness
  const stone=key==='stone',rubble=key==='rubble'
  const plaster=!stone&&!rubble
  const active=location.z.greaterThan(.5).select(1,0)
  const h=above(location.xy)
  const boundary=key==='gardenWall'||rubble
  const top=(key==='gables'||boundary?location.z:location.z.min(location.w)).sub(1)
  const drip=smoothstep(0,.128,top).oneMinus().pow2()
  const eave=boundary?drip.mul(.87):smoothstep(0,.47,top).oneMinus().pow2()
  const arris=smoothstep(0,boundary?.027:.019,corners).oneMinus()
  const edge=arris.y.sub(arris.x)
  const p=positionWorld,n=normalWorldGeometry,age=stage.mats.render.map
  const wall=vec2(dot(p.xz,vec2(n.z,n.x.negate())),p.y)
  const rotate=(c,s)=>wall.mul(c).add(vec2(wall.y.negate(),wall.x).mul(s))
  // Warp the float marks with a much larger, oblique wash. All three
  // authored channels and the tangent normal stay registered in the warp.
  const wash=plaster?texture(age,rotate(.832,.555).div(13.79)).level(3).rgb.sub(vec3(.836,.795,.697)):null
  const st=plaster?uv().add(wash.rb.mul(.34).mul(active)):uv()
  const base=texture(m.map,st).rgb
  const normal=texture(m.normalMap,st).rgb
  const arh=m.userData.arhPacked&&m.roughnessMap?texture(m.roughnessMap,st):vec3(1,m.roughness,.6)
  const micro=texture(stage.mats.render.normalMap,uv().mul(4.137)).rg.sub(.5)
  const grain=texture(age,rotate(.555,-.832).div(3.17)).g.sub(.795)
  const low=smoothstep(.22,.51,arh.b).oneMinus()
  const {damp,toe,shade}=dampFoot(h,grain.add(micro.x.mul(.47)).add(low.mul(.11)),wet)
  const joint=plaster?float(0):low.mul(arh.r.oneMinus().mul(.68).add(.39))
  // A rising fill intersects the actual relief. High tips stay dry
  // while silt and olive growth settle into the pores below 70 cm.
  const fill=damp.mul(.31).add(.128).add(grain.mul(.53)).add(wet.mul(.053))
  const deposit=smoothstep(-.095,.075,fill.sub(arh.b)).mul(damp).mul(low)
  const runs=texture(age,wall.mul(vec2(1.87,.107))).g
  const streak=smoothstep(.707,.827,runs.add(grain.mul(.22))).oneMinus()
  const lip=boundary?float(0):frames.x.mul(active)
  const splash=boundary?float(0):smoothstep(.22,grain.mul(1.3).add(1.08).clamp(.75,1.4),h).oneMinus().mul(active)
  const drop=smoothstep(.02,boundary?.35:streak.mul(.68).add(.48),top).oneMinus()
  const runoff=boundary?drop:drop.max(frames.y)
  const tracks=runoff.mul(streak.pow2().mul(boundary?.32:.34).add(.026)).mul(active)
  const chip=arris.x.max(arris.y).mul(smoothstep(.33,.72,arh.b.oneMinus().add(micro.y.mul(.54))))
  const worn=chip.mul(active)
  let pigment=base,bevel=vec2(0),tooth=vec2(0),mineral=float(0)
  // Darkening and water film of a façade that is still taking rain.
  let washed=float(0),film=float(0)
  if(stone){
    const grid=uv().mul(vec2(6,-12))
    const cell=vec2(grid.x.add(grid.y.floor().mul(.5)),grid.y)
    const blocks=lottery(cell.floor())
    const width=fwidth(grid)
    const fade=smoothstep(.13,.56,width.x.max(width.y)).oneMinus()
    const cut=cell.fract().sub(.5)
    const edge=smoothstep(vec2(.446,.406),vec2(.495),cut.abs())
    const tint=vec3(...ashlar.tone).mul(blocks.x.sub(.5)).add(vec3(...ashlar.ochre).mul(blocks.y))
    pigment=base.mul(tint.mul(fade).add(1))
    bevel=edge.mul(cut.sign()).mul(vec2(.089,-.107)).mul(fade)
  }else if(plaster){
    const sand=texture(lime,rotate(.96,-.28).div(.971))
    const grit=sand.b.sub(.49)
    mineral=grit.mul(.31).add(sand.a.sub(.5).mul(.20))
    tooth=sand.rg.sub(.5).mul(1.42)
    const cast=wash.g.mul(1.7).add(grain.mul(.82)).clamp(-limewash.limit,limewash.limit)
    const mineralTint=vec3(...limewash.base).add(vec3(...limewash.ochre).mul(cast.max(0)))
      .add(vec3(...limewash.chalk).mul(cast.negate().max(0)))
    // Where the coat has worn thin, the tuffeau courses beneath it show
    // through as a shallow print. Never draw them below two pixels.
    const bond=wall.mul(vec2(1.54,3.08))
    const block=vec2(bond.x.add(bond.y.floor().mul(.5)),bond.y).fract().sub(.5)
    const span=fwidth(bond)
    const print=smoothstep(vec2(.468,.436),vec2(.497),block.abs())
      .mul(smoothstep(vec2(.02,.04),vec2(.09,.19),span).oneMinus())
      .mul(smoothstep(-.015,.075,wash.g.negate().add(grain.mul(.31)))).mul(boundary?0:1)
    bevel=print.mul(block.sign()).mul(vec2(.11,-.13))
    pigment=mix(base,vec3(...limewash.body),limewash.cover).mul(mineralTint)
      .mul(print.x.max(print.y).mul(-.085).add(1))
      .mul(grit.mul(.22).add(grain.mul(.46)).add(arh.b.sub(.53).mul(.074)).add(1))
    if(!boundary){
      // The same float again at arm's reach: its arcs become the overlapping
      // sweeps of the trowel, which the light finds from across the street.
      const sweep=texture(lime,rotate(.77,.64).div(4.3))
      tooth=tooth.add(sweep.rg.sub(.5).mul(1.15))
      pigment=pigment.mul(sweep.b.sub(.49).mul(.34).add(1))
      const {tide,rise,foot,eave:[short,long],streak:[dry,rain],soak,film:gloss}=rainwash
      // Capillary water climbs to an uneven line, highest where the coat
      // is worn, and leaves its salts in a thin pale margin above.
      const line=grain.mul(1.15).add(wash.b.mul(1.3)).add(micro.y.mul(.10)).add(wet.mul(rise)).add(tide).clamp(.24,1.1)
      const climb=smoothstep(line.sub(.17),line.add(.035),h).oneMinus()
      const salts=smoothstep(line.sub(.03),line.add(.04),h).mul(smoothstep(line.add(.05),line.add(.17),h).oneMinus())
      // Below the gutter the wash breaks into separate runs. Those under a
      // sill come from the opening lookup, with its own finite length.
      const gutter=smoothstep(.02,streak.mul(long).add(short),top).oneMinus()
      const rills=gutter.max(frames.y).mul(streak.pow2()).mul(wet.mul(rain).add(dry*.45))
      const damped=smoothstep(-.055,.075,wash.r.add(grain.mul(.42))).mul(wet)
      washed=climb.mul(wet.mul(foot[1]).add(foot[0])).add(rills).add(damped.mul(soak))
        .sub(salts.mul(.055)).mul(active).clamp(-.06,.58)
      film=climb.mul(.55).add(rills.mul(1.3)).add(damped.mul(.62)).clamp().mul(wet).mul(gloss).mul(active)
    }
  }
  if(boundary)pigment=pigment.mul(vec3(.162,.121,.046).mul(location.w).add(1))
  const sediment=mix(vec3(.249,.184,.119),vec3(.102,.132,.055),smoothstep(-.061,.042,grain))
  pigment=mix(pigment,sediment,deposit.mul(boundary?.68:.49))
  bevel=bevel.add(vec2(edge.mul(boundary?-.34:.28).mul(chip.mul(-.69).add(1)),
    smoothstep(0,.018,top).oneMinus().mul(.27))).add(micro.mul(chip).mul(1.36))
  const warmth=vec3(.97,.995,1.085).mul(shade).mul(active).oneMinus()
  if(plaster&&!boundary)pigment=pigment.mul(vec3(...rainwash.cast).mul(washed).oneMinus())
  const carved=joint.mul(damp.mul(.31).add(.18)).add(eave.mul(.64)).mul(active).add(lip.mul(.41)).min(.84)
  const tint=vec3(m.color.r,m.color.g,m.color.b)
  m.colorNode=mix(base,pigment,active).mul(tint).mul(warmth).mul(carved.oneMinus())
    .mul(vec3(.91,.99,1.16).mul(tracks).oneMinus()).mul(vec3(.095,.115,.155).mul(splash).oneMinus()).mul(worn.mul(low.mul(-.35).add(.17)).add(1))
  m.aoNode=toe.mul(.52).add(damp.mul(.12)).add(joint.mul(.28)).add(eave.mul(.54)).mul(active)
    .add(lip.mul(.55)).oneMinus().mul(mix(1,arh.r,active.mul(.78))).max(.18)
  m.roughnessNode=(plaster?mineral.negate():grain.mul(.27)).sub(damp.mul(wet.mul(.27).add(.065)))
    .add(joint.mul(.081)).add(arh.g.sub(m.roughness).mul(.78)).mul(active).add(m.roughness)
    .sub(tracks.mul(wet).mul(.41)).sub(film).add(worn.mul(.078)).clamp(.39,.98)
  const strength=stone?.89:plaster?.52:.99
  let slope=normal.rg.sub(.5).mul(2*strength).add(micro.mul(plaster?1.12:.39)).add(tooth).add(bevel)
  const original=normal.rg.sub(.5).mul(2*m.normalScale.x)
  if(key==='gables'){
    const foot=location.w.abs().sub(1)
    const returnShadow=smoothstep(.04,.44,foot).oneMinus().pow2().mul(active)
    m.aoNode=m.aoNode.mul(returnShadow.mul(-.53).add(1))
    // Narrow vertical tracks in the limewash, confined to flashing,
    // cornice and true corners. Continuous rakes share the same metre UVs.
    const step=location.w.lessThan(-.5).select(active,0)
    const corner=smoothstep(.012,.49,corners.x.min(corners.y)).oneMinus()
    const flashing=smoothstep(.035,streak.mul(.31).add(.46),foot).oneMinus()
    const dripZone=smoothstep(.06,streak.mul(.86).add(.42),top).oneMinus()
    const contact=flashing.max(dripZone).max(corner.mul(.77)).mul(step)
    const patina=contact.mul(streak.mul(.182).add(.059).sub(grain.mul(.29)))
    const seam=smoothstep(.035,.14,foot).oneMinus().mul(step)
    m.colorNode=m.colorNode.mul(vec3(.82,.99,1.21).mul(patina).add(seam.mul(.40)).oneMinus())
    m.roughnessNode=m.roughnessNode.sub(patina.mul(wet).mul(.45))
    slope=slope.add(micro.mul(contact).mul(1.47)).add(vec2(0,seam.mul(.19)))
    // The millstream coping also uses this material, on the street layer
    // only. Limit capillary staining to its surveyed water level.
    const quay=positionWorld.x.greaterThan(129).and(positionWorld.x.lessThan(142))
      .and(positionWorld.z.greaterThan(-41)).and(positionWorld.z.lessThan(-10))
    const level=positionWorld.y.sub(39.64).add(grain.mul(.11))
    const wetLine=quay.select(smoothstep(.028,.22,level).oneMinus().mul(active.oneMinus()),0)
    m.colorNode=m.colorNode.mul(mix(vec3(1),vec3(.39,.54,.42),wetLine))
    m.roughnessNode=mix(m.roughnessNode,.31,wetLine)
  }
  if(plaster)m.colorNode=boundAlbedo(m.colorNode,vertexColor().rgb)
  m.normalNode=normalMap(vec3(mix(original,slope,active).mul(.5).add(.5),normal.b))
  return m
}

export async function dressTown(stage,net,yieldFrame){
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
  await yieldFrame()
  replace('facades',(source,parts)=>{
    const size=apertures(parts)
    return recess(townhouseWindows(source,stage,rooms,size),size)
  })
  for(const key of ['slate','tiles'])replace(key,(source,parts)=>roof(source,parts,stage,key==='tiles'))
  await yieldFrame()
  const pavement=new Pavement(net)
  const walls=new Map()
  for(const key of ['render','stone','gables','gardenWall','rubble']){
    const parts=batches.filter(t=>t.obj.material===mats[key]).map(t=>t.part)
    if(parts.length)walls.set(key,pavement.walls(parts))
    await yieldFrame()
  }
  pavement.plinths(batches.filter(t=>t.obj.name==='houses / detail').map(t=>t.part))
  const above=pavement.finish(),lime=limeFloat()
  for(const [key,locations] of walls)replace(key,m=>masonry(m,key,locations,above,stage,frames,lime))
  replace('detail',m=>plinthMaterial(m,above,stage))
}
