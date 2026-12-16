import * as T from 'three/webgpu'
import {Fn,If,Loop,uniform,uniformArray,renderGroup,positionWorld,normalWorldGeometry,
  cameraPosition,materialEmissive,diffuseColor,attribute,dot,mix,smoothstep,int,vec2,vec3,float} from 'three/tsl'
import {smooth} from './math.js'
import {kelvin} from './interiors.js'
import {plateGlass,displayFinish} from './commerce-craft.js'
import {opalGlass} from './civic-craft.js'

// Weld split normals and UV seams in the same 57 cm neighbourhood as
// scripts/lamplight.py. Use the high survey once, before assembly removes
// the original meshes. A bounding centre doesn't favour a tessellated cap.
function fixtures(mesh){
  const {position}=mesh.geometry.attributes
  const groups=[]
  for(let i=0;i<position.count;i++){
    const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    let group
    for(let j=groups.length-1;j>=0;j--){
      const g=groups[j]
      if(g.box.distanceToPoint(p)>.57||!g.points.some(q=>q.distanceToSquared(p)<=.57**2))continue
      if(!group)group=g
      else{
        group.points.push(...g.points)
        group.box.union(g.box)
        groups.splice(j,1)
      }
    }
    if(!group)groups.push(group={box:new T.Box3(),points:[]})
    group.points.push(p)
    group.box.expandByPoint(p)
  }
  return groups.map(({box})=>({p:box.getCenter(new T.Vector3()),size:box.getSize(new T.Vector3())}))
}

// The bridge has no hanging lantern geometry. These are the existing
// grazing projectors from floodlights() in the lamplight bake, in the
// local bridge frame (+station is -Z). Never put bulbs on the cables.
function projectors(root,out){
  for(const s of [44.893,134.958,224.978,315.068]){
    const t=s/359.961,y=2.6722*t-2.6387*t*t
    for(const side of [-1,1])for(const face of [-1,1]){
      const p=new T.Vector3(side*4.04,y+.48,-s-face*3.97).applyMatrix4(root.matrixWorld)
      const aim=new T.Vector3(side*5.26,y+8.9,-s).applyMatrix4(root.matrixWorld)
      out.push({p,axis:aim.sub(p).normalize(),throw:9.4})
    }
  }
}

// Each display is a rectangular slab with constant source UVs. Recover
// metric edge distances from the two triangles, independently on each side.
function pane(mesh,stage){
  const night=stage.optics.night
  const {geometry:g,material}=mesh
  const {position:p,normal:n}=g.attributes
  const edge=new T.BufferAttribute(new Float32Array(p.count*4),4)
  const corners=[new T.Vector2(),new T.Vector2(),new T.Vector2()]
  const box=new T.Box2()
  for(let i=0;i<g.index.count;i+=3){
    for(let j=0;j<3;j++){
      const k=g.index.getX(i+j)
      corners[j].set(p.getX(k)*n.getZ(k)-p.getZ(k)*n.getX(k),p.getY(k))
    }
    box.setFromPoints(corners)
    for(let j=0;j<3;j++){
      const {x,y}=corners[j]
      edge.setXYZW(g.index.getX(i+j),x-box.min.x,y-box.min.y,box.max.x-x,box.max.y-y)
    }
  }
  g.setAttribute('paneEdge',edge)
  const m=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,material)
  const e=attribute('paneEdge','vec4')
  const near=e.xy.min(e.zw)
  const lip=smoothstep(.004,.045,near.x.min(near.y)).oneMinus()
  const eye=cameraPosition.sub(positionWorld).normalize()
  const fresnel=dot(eye,normalWorldGeometry).abs().oneMinus().pow(4)
  const silver=vec3(.18,.22,.28).mul(lip.mul(fresnel.add(.29)))
  const sill=smoothstep(0,.29,e.y).oneMinus().pow2()
  // Return from the ceiling recess at the upper interface, spreading
  // towards the jambs with distance below the transom.
  const along=e.x.sub(e.z).mul(.5).div(e.w.mul(.47).add(.29))
  const wash=along.pow2().add(1).reciprocal().mul(smoothstep(0,1.18,e.w).oneMinus())
  m.emissiveNode=silver.add(kelvin(3650).mul(sill.mul(.122).add(wash.mul(.091)))).mul(night)
  mesh.material=plateGlass(stage,m,e)
}

const capacity=12
export class Practicals {
  lamps=[]
  displays=[]
  nearest=[]
  data=Array.from({length:capacity},()=>new T.Vector4())
  table=uniformArray(this.data,'vec4').setGroup(renderGroup)
  count=uniform(0,'int').setGroup(renderGroup)
  constructor(stage){
    this.stage=stage
    this.night=stage.optics.night
  }
  get apartments(){
    const {stage}=this
    // Same clock as the street circuit. A rain-only rise in the lamp
    // demand must not switch on a whole row of apartments at noon.
    return smoothstep(.04,.77,stage.lamps.strength)
      .mul(this.night.add(stage.optics.dusk.mul(.86)).clamp())
  }
  survey({name,high}){
    if(name==='bridge')projectors(high,this.lamps)
    high.traverse(mesh=>{
      if(!mesh.isMesh)return
      const label=mesh.material.name.split(' | ').at(-1)
      if(label==='Vitrine')pane(mesh,this.stage)
      if(label!=='Lampes')return
      for(const {p,size} of fixtures(mesh)){
        const span=Math.max(size.x,size.z)
        // The small chamfered shop pendants are 153 x 153 x 74 mm.
        // Do not turn illuminated lettering or pharmacy crosses into
        // street lamps, even when they share this material.
        if(size.y>.062&&size.y<.088&&span>.14&&span<.23){
          this.displays.push({p})
        }else if((size.y>.206&&size.y<.88&&span>.13&&span<.92)||
          (name==='avenue'&&span>.48&&span<.76)){
          this.lamps.push({p,axis:new T.Vector3(0,-1,0),throw:name==='avenue'?7:4.7})
        }
      }
    })
  }
  update(eye){
    const {nearest,displays,data,count}=this
    nearest.length=0
    if(this.night.value>0)for(const bulb of displays){
      bulb.d=eye.distanceToSquared(bulb.p)
      if(bulb.d<46**2)nearest.push(bulb)
    }
    nearest.sort((a,b)=>a.d-b.d)
    count.value=Math.min(capacity,nearest.length)
    const far=nearest.length>capacity?Math.sqrt(nearest[capacity].d):46
    for(let i=0;i<count.value;i++){
      const {p,d}=nearest[i]
      const fade=1-smooth(Math.max(0,far-5),far,Math.sqrt(d))
      data[i].set(p.x,p.y,p.z,fade)
    }
  }
  // Both the packed street and capture meshes retain the original
  // material's daytime emissive schedule. Use the pigment of the actual
  // objects under the light, including dark painted panels and posters.
  dress(stage){
    const display=this.displayLight(false)
    const bulb=this.displayLight(true)
    const dress=mesh=>{
      const m=mesh.material
      if(!m?.isMeshStandardNodeMaterial)return
      if(m.name.endsWith(' | Piece'))displayFinish(stage,m,mix(materialEmissive,display,this.night))
      if(m.name.endsWith(' | Lampes'))opalGlass(stage,m,mix(materialEmissive,bulb,this.night))
    }
    for(const mesh of stage.details.parts)dress(mesh)
  }
  displayLight(bulb){
    return Fn(()=>{
      const wash=vec3(0).toVar()
      Loop({start:int(0),end:this.count,type:'int',condition:'<'},({i})=>{
        const light=this.table.element(i)
        const v=light.xyz.sub(positionWorld)
        const r2=dot(v,v)
        If(r2.lessThan(bulb?.05:7),()=>{
          // Seed by fixture, independent of table ordering or fade.
          const seed=dot(light.xz,vec2(.173,.319)).fract()
          const tint=kelvin(seed.mul(1200).add(3000))
          const power=light.w
          if(bulb)wash.addAssign(tint.mul(power))
          else{
            const spread=v.y.max(0).mul(.46).add(.45)
            const beam=dot(v.xz,v.xz).div(spread.pow2()).add(1).reciprocal()
            const facing=dot(normalWorldGeometry,v).div(r2.add(.04).sqrt()).max(0)
            const falloff=smoothstep(1.38,2.38,v.y).oneMinus().mul(smoothstep(3,7,r2).oneMinus())
            const pool=beam.mul(facing.mul(.82).add(.53)).mul(falloff).div(r2.mul(.62).add(.47))
            wash.addAssign(tint.mul(power).mul(pool).mul(2.37))
          }
        })
      })
      if(bulb){
        const eye=cameraPosition.sub(positionWorld).normalize()
        const facing=dot(eye,normalWorldGeometry).abs()
        const mantle=kelvin(2400).mul(facing.mul(1.35).add(.93))
        return mantle.mul(wash.r.clamp().oneMinus()).add(wash.mul(1.85))
      }
      return diffuseColor.rgb.mul(wash.add(vec3(.094,.082,.075)))
    })()
  }
  // Finite entrance portals. Integrate across the nearest chord of the
  // aperture: the whole opening illuminates the paving, only a shallow
  // return catches the jambs. Keep each contribution on its street side.
  portals(){
    const power=this.night.add(this.stage.optics.dusk.mul(.68)).clamp()
    return Fn(()=>{
      const p=positionWorld,n=normalWorldGeometry
      const pool=float(0).toVar()
      const here=p.x.greaterThan(159).and(p.x.lessThan(195)).and(p.z.lessThan(-59))
        .and(p.z.greaterThan(-84)).and(p.y.greaterThan(40.3)).and(p.y.lessThan(44.2))
      If(here.and(power.greaterThan(.001)),()=>{
        const aperture=(x,y,z,nx,nz,radius,gain,repeat=0)=>{
          const offset=p.xz.sub(vec2(x,z)),normal=vec2(nx,nz)
          const across=dot(offset,vec2(nz,-nx)),out=dot(offset,normal)
          const u=repeat?across.sub(across.div(repeat).round().clamp(-1,1).mul(repeat)):across
          const edge=u.abs().sub(radius)
          const h=p.y.sub(y)
          const d=out.max(0).add(.31)
          const spread=edge.max(0).div(d.mul(.62).add(.145))
          const coverage=spread.pow2().add(1).reciprocal().pow2()
          const floor=n.y.max(0).mul(smoothstep(.04,.44,h).oneMinus())
          const jamb=smoothstep(.01,.37,edge.abs()).oneMinus().mul(smoothstep(.14,.46,out).oneMinus())
            .mul(smoothstep(1.7,2.25,h).oneMinus()).mul(n.y.abs().oneMinus())
          const gate=smoothstep(-.075,.01,out).mul(smoothstep(1.45,3.05,out).oneMinus())
            .mul(smoothstep(-.72,-.32,h))
          pool.addAssign(coverage.mul(floor.add(jamb.mul(.65))).mul(gate)
            .mul(gain).div(d.pow2().add(.62)))
        }
        aperture(187.794,41.046,-69.715,-.5164,.8563,.815,.86)
        aperture(189.198,41.066,-68.787,-.5164,.8563,.503,.42,3.364)
        aperture(170.449,41.156,-71.872,.783,.622,1.18,.79)
        aperture(163.472,41.555,-65.141,.654,.756,.628,.35,2.895)
      })
      return diffuseColor.rgb.mul(kelvin(2820)).mul(pool.min(.95)).mul(power)
    })()
  }
  spill(){
    return Fn(()=>{
      const bounce=float(0).toVar()
      Loop({start:int(0),end:this.count,type:'int',condition:'<'},({i})=>{
        const light=this.table.element(i)
        const v=light.xyz.sub(positionWorld)
        const fall=smoothstep(.35,7.8,dot(v.xz,v.xz)).oneMinus().pow2()
        bounce.addAssign(fall.mul(light.w).mul(smoothstep(1.1,2.1,v.y)).mul(smoothstep(3.2,4.1,v.y).oneMinus()))
      })
      return vec3(.147,.084,.041).mul(bounce).mul(this.night).mul(diffuseColor.rgb).add(this.portals())
    })()
  }
}
