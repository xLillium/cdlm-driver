import * as T from 'three/webgpu'
import {Fn,If,Loop,uniform,uniformArray,renderGroup,positionWorld,positionGeometry,normalWorldGeometry,
  cameraPosition,materialEmissive,diffuseColor,attribute,dot,mix,smoothstep,int,vec2,vec3} from 'three/tsl'
import {smooth} from './math.js'
import {kelvin} from './interiors.js'
import {plateGlass,displayFinish} from './commerce-craft.js'
import {PracticalSurvey} from './practical-survey.js'
import {ggxFit} from './ltc-lights.js'
import {ClusteredLights} from './clustered-lights.js'
import {opalGlass} from './civic-craft.js'

// Weld split normals and UV seams in the same 57 cm neighbourhood as
// scripts/lamplight.py. Use the high survey once, before assembly removes
// the original meshes. A bounding centre doesn't favour a tessellated cap.
function fixtures(mesh,radius=.57){
  const {position,color}=mesh.geometry.attributes
  const groups=[]
  for(let i=0;i<position.count;i++){
    // Luminous green pharmacy crosses share the lantern material.
    if(color&&color.getY(i)>color.getX(i)*1.3)continue
    const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    let group
    for(let j=groups.length-1;j>=0;j--){
      const g=groups[j]
      if(g.box.distanceToPoint(p)>radius||!g.points.some(q=>q.distanceToSquared(p)<=radius**2))continue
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

// Each display is a rectangular slab with constant source UVs. Recover
// metric edge distances from the two triangles, independently on each side.
function pane(mesh,stage,panes){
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
  if(panes.has(material)){mesh.material=panes.get(material);return}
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
  panes.set(material,mesh.material)
}

// Integrate a finite aerosol column around each opal globe. The ten
// volumes share one depth-tested MSAA draw, so foliage behind a crown
// cannot punch holes in it at subpixel depth discontinuities. Subtract
// the boundary density to make both value and slope vanish at the edge.
function opalAir(globes,night){
  const radius=1.67
  const m=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,fog:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const view=cameraPosition.sub(positionWorld)
  const ray=view.normalize()
  const offset=positionGeometry.sub(ray.mul(dot(ray,positionGeometry)))
  const r2=dot(offset,offset)
  const half=r2.negate().add(radius*radius).max(0).sqrt()
  const width=r2.add(.23**2).sqrt()
  const column=half.div(width).atan().div(width).sub(half.div(radius*radius+.23**2)).max(0)
  const fade=smoothstep(82,116,view.length()).oneMinus()
  m.colorNode=vec3(1,.52,.217).mul(column.mul(.018).mul(fade).mul(night))
  const mesh=new T.InstancedMesh(new T.SphereGeometry(radius,24,16),m,globes.length)
  mesh.name='Place Léon Boyer · Opale'
  globes.forEach(({p},i)=>mesh.setMatrixAt(i,new T.Matrix4().setPosition(p)))
  return mesh
}

const capacity=12
export class Practicals {
  lamps=[]
  displays=[]
  panes=new WeakMap()
  nearest=[]
  data=Array.from({length:capacity},()=>new T.Vector4())
  table=uniformArray(this.data,'vec4').setGroup(renderGroup)
  count=uniform(0,'int').setGroup(renderGroup)
  constructor(stage,map){
    this.sources=new PracticalSurvey(map)
    this.luminaires=new Map(map.quarters.filter(q=>q.luminaires).map(q=>[q.asset,q.luminaires]))
    this.coefficients=ggxFit()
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
    // At sites with an explicit fixture survey use the same anchors as
    // the offline light bake. Glowing typography and LCDs stay emissive.
    const fixturesAtSite=this.luminaires.get(name)
    const street=(fixturesAtSite??[]).map(light=>({
      p:new T.Vector3().fromArray(light.position),radius:light.radius,light
    }))
    high.traverse(mesh=>{
      if(!mesh.isMesh)return
      const label=mesh.material.name.split(' | ').at(-1)
      if(label==='Vitrine')pane(mesh,this.stage,this.panes)
      if(label!=='Lampes'||fixturesAtSite)return
      for(const {p,size} of fixtures(mesh,name==='boyer'?.22:.57)){
        const span=Math.max(size.x,size.z)
        // The small chamfered shop pendants are 153 x 153 x 74 mm.
        // Do not turn illuminated lettering or pharmacy crosses into
        // street lamps, even when they share this material.
        if(size.y>.062&&size.y<.088&&span>.14&&span<.23){
          this.displays.push({p})
        }else if((size.y>.206&&size.y<.61&&span>.13&&span<.92)||
          (name==='avenue'&&span>.48&&span<.76)||(name==='residence'&&size.y>.12&&span>.34)){
          street.push({p,radius:span*.5})
        }
      }
    })
    this.sources.site({name,high},street)
    // Boyer has its own finite columns. Do not scatter the same light
    // again in the shared street lantern volume.
    if(name==='boyer'){
      this.opal=opalAir(street,this.night)
    }else{
      for(const {p,light} of street){
        const reach=light?Math.min(7,.36*light.range):name==='avenue'?7:4.7
        this.lamps.push({p,axis:new T.Vector3(0,-1,0),throw:reach})
      }
    }
  }
  async install(net){
    this.sources.parked(net)
    for(const l of this.sources.lights)if(l.site==='bridge')this.lamps.push({...l,throw:9.4})
    this.clustered=new ClusteredLights(this.stage,this.sources,await this.coefficients)
    this.sources=null
  }
  update(eye){
    const {nearest,displays,data,count}=this
    if(this.opal)this.opal.visible=this.night.value>.0001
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
    if(this.opal)stage.scene.add(this.opal)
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
}
