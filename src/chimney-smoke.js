import * as T from 'three/webgpu'
import {Fn,attribute,cameraFar,cameraNear,cameraPosition,cameraWorldMatrix,cos,dot,
  logarithmicDepthToViewZ,mix,perspectiveDepthToViewZ,positionGeometry,positionView,
  screenUV,sin,smoothstep,texture,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {Grid,smooth,TAU} from './math.js'
import {airlight} from './valley-mist.js'

// Chimney openings have a separate, unlit pigment in the Matte stream.
// The two municipal roofs use rectangular throats, the mansards use
// turned pots. Read only the upward face of the innermost terminal.
const throats=[
  [2333,2170,1937,10], // terracotta pot, 158 mm bore
  [997,805,761,4],     // hôtel de ville
  [1156,1212,1212,4]   // château
]

export function landmarkPots({name,high}){
  const pots=[],v=new T.Vector3()
  high.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material?.name?.endsWith(' | Matte'))return
    const {position,normal,color}=mesh.geometry.attributes
    if(!color||!normal||!color.normalized)return
    const faces=throats.map(()=>[])
    for(let i=0;i<position.count;i++){
      if(normal.getY(i)<.999)continue
      const r=Math.round(color.getX(i)*65535)
      for(let j=0;j<throats.length;j++){
        const [red,g,b,count]=throats[j]
        if(r!==red||Math.round(color.getY(i)*65535)!==g||Math.round(color.getZ(i)*65535)!==b)continue
        const face=faces[j]
        face.push(i)
        if(face.length!==count)continue
        const centre=new T.Vector3()
        for(const k of face)centre.add(v.fromBufferAttribute(position,k))
        centre.divideScalar(count)
        // Reject unrelated paint or a split face. All original cap
        // vertices are coplanar and equidistant from the throat axis.
        const radius=centre.distanceTo(v)
        if((count===10?Math.abs(radius-.079)<.001:radius>.19&&radius<.6)&&
          face.every(k=>Math.abs(position.getY(k)-centre.y)<.0005&&
            Math.abs(v.fromBufferAttribute(position,k).distanceTo(centre)-radius)<.0005)){
          centre.applyMatrix4(mesh.matrixWorld)
          pots.push({x:centre.x,y:centre.y,z:centre.z,kind:name})
        }
        face.length=0
      }
    }
  })
  return pots
}

// Register turned pots against their seated masonry across tile boundaries.
// No emission from a dormer, an unmatched lid or one buried in a higher pitch.
export function hearthSurvey(batches,landmarks){
  const grid=new Grid(2),stacks=[]
  for(const {obj,part} of batches){
    if(obj.name!=='houses / gutter')continue
    const {pos:p,color:c}=part
    for(let i=0;i+50<=part.g.v;i++){
      const k=i*4
      if(c[k]!==14||c[k+1]!==7||c[k+2]!==5||c[k+196]!==14)continue
      // Eight side quads and six lid triangles. Opposite points on
      // the rim recover the centre without weighting the fan root.
      const a=i*3+9,b=a+48
      const x=(p[a]+p[b])*.5,z=(p[a+2]+p[b+2])*.5
      grid.rect(x,z,x,z,{x,y:p[a+1],z,kind:'stack'},.33)
      i+=49
    }
  }
  const observe=({kind,top,high,low},{pos:p},i)=>{
    if(kind==='dormer'||!Number.isFinite(low))return
    const pots=[]
    if(kind==='legacy'){
      // Wall.block lids of the two rectangular terracotta terminals.
      for(const lid of [68,108]){
        const a=i+lid*3
        pots.push({kind,x:(p[a]+p[a+6])*.5,y:p[a+1],z:(p[a+2]+p[a+8])*.5})
      }
    }else{
      // Use the diagonal of the actual shaft. Its flashing footprint
      // extends downhill beyond the centre of the brickwork.
      const x=(p[i]+p[i+15])*.5,z=(p[i+2]+p[i+17])*.5
      for(const pot of grid.at(x,z)){
        if(Math.abs(pot.y-top-.216)>.001||Math.hypot(pot.x-x,pot.z-z)>.30)continue
        pots.push(pot)
      }
    }
    if(pots.length&&pots[0].y>high+.025)stacks.push(pots)
  }
  function finish(){
    for(const site of landmarks){
      const groups=[]
      for(const pot of landmarkPots(site)){
        const match=groups.find(g=>Math.abs(g[0].y-pot.y)<.001&&
          g.some(q=>Math.hypot(q.x-pot.x,q.z-pot.z)<.72))
        if(match)match.push(pot)
        else groups.push([pot])
      }
      stacks.push(...groups)
    }
    return stacks
  }
  return {observe,finish}
}

// Hash the location, never the order in which the map archives arrived.
function seed(x,z){
  let n=Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663)^10
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}

export function activeHearths(stacks){
  const candidates=[]
  for(const pots of stacks){
    const {x,z}=pots[0],phase=seed(z,x)
    const rank=seed(x,z)
    if(rank<.35)candidates.push({...pots[Math.floor(phase*pots.length)],rank,phase})
  }
  // Avoid a factory row along a party wall, including duplicate returns
  // of the same LiDAR cluster. A double stack heats only one hearth.
  candidates.sort((a,b)=>a.rank-b.rank)
  const hot=new Grid(12),active=[]
  for(const p of candidates){
    if(hot.at(p.x,p.z).some(q=>Math.hypot(q.x-p.x,q.z-p.z)<8))continue
    active.push(p)
    hot.rect(p.x,p.z,p.x,p.z,p,8)
  }
  return active
}

const samples=56,maxStacks=64,breaths=14

// Wind.speed integrates distance, not velocity. Follow the same travelling
// wave as the tree crowns. Even at phase zero the air carries a rising
// parcel downriver. Use the emission phase so eddies travel up the column.
export function hearthBreeze(wind){
  return 1.42+.42*(wind.force.value-.63)+.17*Math.sin(wind.speed.value*.39)
}

// Sample the continuous stream more densely at the narrow, rapidly moving
// mouth. The plume is already fully developed on the first exposure.
export function smokePoint(out,p,a,time,breeze){
  const phase=p.phase*TAU
  const turn=phase+(time-a)*1.61
  const size=1-Math.exp(-a*1.07)
  const arc=breeze*(a-size/1.07)
  const core=size*(.22+.079*a)
  const curl=turn+.74*Math.sin(phase+a*.95)
  // Advect over the lip through a smaller counter-rotating eddy before
  // the larger overturning cell takes over. The two components are the
  // tangents to a pair of circular streamlines in the wind/rise plane.
  const lip=phase+time*2.7-a*5.7
  const entrain=.31*size*Math.exp(-a*.44)
  const along=arc+core*Math.sin(curl)+entrain*Math.sin(lip)
  const across=core*(Math.cos(curl*1.17)+.52*Math.cos(2.21*turn))
  const rise=(1-Math.exp(-a*.34))*(3.28+1.86*p.phase)+a*.43
  out.set(p.x+.938*along+.346*across,p.y+rise+core*.69*Math.cos(curl)-entrain*Math.cos(lip),
    p.z-.346*along+.938*across)
  return out
}

function smokeMaterial(stage,map,depth,viewport){
  const mat=new T.MeshBasicNodeMaterial({name:'Touraine · foyers',transparent:true,
    forceSinglePass:true,depthTest:false,depthWrite:false,fog:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
  const point=attribute('fluePoint','vec4'),flow=attribute('flueFlow','vec4')
  const {sunDir,night,dusk}=stage.optics
  const c=cos(flow.x),s=sin(flow.x)
  mat.positionNode=Fn(()=>{
    const xy=positionGeometry.xy.mul(point.w)
    const turn=vec2(xy.x.mul(c).sub(xy.y.mul(s)),xy.x.mul(s).add(xy.y.mul(c)))
    return point.xyz.add(cameraWorldMatrix.mul(vec4(turn,0,0)).xyz)
  })()
  const light=varying(Fn(()=>{
    const vapour=flow.w.lessThan(0)
    const lift=flow.w.max(0)
    const mu=dot(point.xyz.sub(cameraPosition).normalize(),sunDir)
    const rim=smoothstep(.15,.98,mu)
    // Sample the street light grid below the terminal as well as in the
    // plume. Warm reflected light from the cornice falls off with height.
    const lamp=stage.lamps.at(point.xyz).w
    const eave=stage.lamps.at(point.xyz.sub(vec3(0,lift.add(5),0))).w
    const bounce=eave.mul(.82).add(lamp).min(.86).add(.087).mul(lift.mul(-1.72).exp())
    const amber=vec3(1,.52,.176).mul(vapour.select(lamp.mul(.3),bounce))
    const moon=vec3(.105,.156,.246).mul(smoothstep(.15,1.9,lift).mul(.88).add(.33))
    const gold=mix(vec3(.86,.61,.387),vec3(.693,.591,.504),smoothstep(1.2,5.3,lift))
      .mul(rim.mul(.39).add(.63))
    const sun=mix(vec3(.48,.53,.61),gold,dusk)
    return vec4(mix(sun,moon,night).add(amber),rim)
  })())
  const toZ=stage.renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
  mat.fragmentNode=Fn(()=>{
    const age=flow.z
    // Fractionally advance between isolated volume integrals of the
    // counter-rotating cores. Erode the fringe into thin trailing fibres.
    const frame=age.mul(11).add(sin(flow.x).add(1).mul(1.46))
    const sample=i=>texture(map,uv()).depth(i.toInt()).level(0)
    const field=mix(sample(frame.floor()),sample(frame.floor().add(1)),frame.fract())
    const local=uv().sub(.5)
    const edge=smoothstep(.12,.235,dot(local,local)).oneMinus()
    const density=field.a.mul(field.b.mul(1.91).sub(.07).max(0)).mul(edge)
    const z=toZ(texture(depth,viewport.map(screenUV)).level(0).r,cameraNear,cameraFar)
    // Keep the thin, nearby exhaust in contact with the pipes. At a tree
    // line, taper the column over its own radius and the depth footprint
    // of a distant leaf instead of cutting the billow off at a hard plane.
    const span=point.w.mul(.29).add(.026)
    const fringe=smoothstep(22,112,positionView.z.negate()).mul(point.w.mul(.18).add(.14))
    const soft=smoothstep(0,span.add(fringe),positionView.z.sub(z))
    const alpha=flow.y.mul(density).mul(soft).mul(smoothstep(.8,2.1,positionView.z.negate()))
    const rim=field.a.oneMinus().mul(light.w.mul(.45).add(.31)).mul(dusk)
    const tint=light.rgb.add(vec3(.74,.53,.3).mul(rim))
    return vec4(airlight(tint),alpha.clamp())
  })()
  return mat
}

// Outlet centres in the sprung body frame, including the Clio's single
// rolled pipe below the left bumper. The fourth value sets the curl phase.
const tips=[[-.538,.251,2.214,-1],[-.663,.251,2.187,-1],[.538,.251,2.214,1],[.663,.251,2.187,1]]
const chipieTip=[[-.453,.156,1.701,-1]]
export class ChimneySmoke {
  point=new T.Vector3()
  ahead=new T.Vector3()
  visible=[]
  constructor(stacks){
    this.hearths=activeHearths(stacks)
    const g=this.geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
    const channel=name=>{
      const data=new T.InstancedBufferAttribute(new Float32Array((samples*maxStacks+breaths*4)*4),4)
      data.setUsage(T.DynamicDrawUsage)
      g.setAttribute(name,data)
      return data
    }
    this.points=channel('fluePoint')
    this.flow=channel('flueFlow')
    g.instanceCount=1
  }
  connect(mist,depth,viewport){
    const material=smokeMaterial(mist.stage,mist.map,depth,viewport)
    const mesh=this.mesh=mist.create(material,this.geometry)
    mesh.name=material.name
    mesh.renderOrder=-1
    mist.scene.add(mesh)
  }
  pack(diameter,angle,alpha,age,lift){
    const i=this.count++,p=this.point
    this.points.setXYZW(i,p.x,p.y,p.z,diameter)
    this.flow.setXYZW(i,angle,alpha,age,lift)
  }
  plume(p,time,breeze,gain){
    const phase=p.phase*TAU,life=8+3.4*p.phase
    const far=smooth(112,253,p.distance)
    const power=gain*(1-smooth(350,620,p.distance))*(1-.39*far)
    for(let i=0;i<samples;i++){
      const t=(i+.48)/samples,u=t*(.22+.78*t),age=u*life
      smokePoint(this.point,p,age,time,breeze)
      const roll=phase+(time-age)*1.36
      const swell=Math.sin(roll)+.51*Math.sin(roll*2.35)
      const width=.293+age*(.49+.097*swell)
      const fade=(1-smooth(.36,1,u))*(1-far*(1-smooth(0,.27,age)))
      const alpha=power*fade*(.178+.05*swell)*(.63+.37*smooth(.018,.28,age))/(1+.22*age)
      this.pack(width,phase+.75*age+1.13*Math.sin(roll),alpha,u,this.point.y-p.y)
    }
  }
  exhaust(model,time,strength){
    model.body.updateWorldMatrix(true,false)
    const frame=model.body.matrixWorld
    const outlets=model.spec.id==='clio'?chipieTip:tips
    for(const [x,y,z,sign] of outlets){
      for(let i=0;i<breaths;i++){
        const t=(i+.5)/breaths
        const phase=sign*1.5+Math.abs(x)*8+time*5.2-t*5.4
        const curl=Math.sin(phase)
        const back=t*(.72+.05*curl)
        this.point.set(x+sign*t*.026+t*t*(.065+.053*curl),
          y+t*t*(.13+.055*Math.cos(phase)),z+back).applyMatrix4(frame)
        this.pack((outlets===tips?.135:.082)+.39*t,phase,.021*strength*(1-t*t)*(1+.26*curl),t,-1)
      }
    }
  }
  update(stage,model,driver){
    const {hour,dusk,wind,rain,time,camera}=stage
    const gain=(dusk*.82+hour)*(1-smooth(.25,.87,rain))
    this.count=0
    if(gain<=.001)return false
    const {visible,ahead}=this,eye=camera.position
    ahead.set(0,0,-1).applyQuaternion(camera.quaternion)
    visible.length=0
    const cosine=1/Math.sqrt(1+(1+camera.aspect**2)*Math.tan(camera.fov*Math.PI/360)**2)
    for(const p of this.hearths){
      const x=p.x-eye.x,y=p.y-eye.y,z=p.z-eye.z
      const d2=x*x+y*y+z*z
      if(d2>=620**2)continue
      const distance=Math.sqrt(d2)
      if(x*ahead.x+y*ahead.y+z*ahead.z<distance*cosine-24)continue
      p.distance=distance
      visible.push(p)
    }
    visible.sort((a,b)=>a.distance-b.distance)
    const breeze=hearthBreeze(wind)
    const n=Math.min(visible.length,maxStacks)
    const edge=visible[n]?.distance??620
    for(let i=n-1;i>=0;i--){
      const p=visible[i]
      this.plume(p,time,breeze,gain*(1-smooth(.86*edge,edge,p.distance)))
    }
    if((model.spec.id==='rive'||model.spec.id==='clio')&&!driver.cockpit&&Math.abs(driver.speed)<6)
      this.exhaust(model,time,gain*(.07+.93*hour)*(1-smooth(1,6,Math.abs(driver.speed))))
    if(!this.count)return false
    this.geometry.instanceCount=this.count
    for(const buffer of [this.points,this.flow]){
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0,4*this.count)
      buffer.needsUpdate=true
    }
    return true
  }
  dispose(){
    this.mesh?.material.dispose()
    this.geometry.dispose()
  }
}
