import * as T from 'three/webgpu'
import {Fn,varying,vec3,vec4,dot,cross,attribute,cameraPosition,
  uv,positionGeometry,mix,smoothstep,abs,sin,cos} from 'three/tsl'
import {random} from './math.js'
import {STREET_LAYER} from './survey.js'
import {maxPuffs,SPRAY} from './tyre-plumes.js'

// A whole fan shares a single emission point, time and speed. Only these
// eight floats travel across the bus, irrespective of how many droplets
// are resolved in a fan. Each quad has its own seeded ballistic path.
const strands=44
function fans(){
  const g=new T.InstancedBufferGeometry()
  const positions=[],indices=[],tex=[],seeds=[]
  const rnd=random(3737)
  for(let i=0;i<strands;i++){
    const seed=[rnd(),rnd(),rnd(),rnd()]
    const j=i*4
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
      positions.push(x-.5,y-.5,0)
      seeds.push(...seed)
      tex.push(x,y)
    }
    indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  g.setAttribute('scatter',new T.Float32BufferAttribute(seeds,4))
  for(const key of ['originTime','nozzle'])g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(maxPuffs*4),4))
  g.instanceCount=1
  return g
}

function droplets(stage){
  const mat=new T.MeshBasicNodeMaterial({name:'RIVE · gouttelettes',transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const base=attribute('originTime','vec4'),jet=attribute('nozzle','vec4')
  const roll=attribute('scatter','vec4').add(jet.w.mul(vec4(.91,2.1,3.8,1.31))).fract()
  const sn=sin(jet.x),cs=cos(jet.x)
  const speed=jet.y,side=jet.z.sign()
  const forward=vec3(sn.negate(),0,cs.negate()),out=vec3(cs,0,sn.negate()).mul(side)
  const force=abs(speed).mul(.0375).min(1.34)
  const delay=roll.w.mul(.021),t=base.w.sub(delay).max(0)
  const vy=roll.x.mul(force.mul(2.07).add(.53)).add(.44)
  const vz=roll.z.mul(.69).sub(.36).mul(speed)
  const vx=roll.y.mul(force.mul(3.13).add(.54)).add(.11)
  const launch=forward.mul(vz).add(out.mul(vx)).add(vec3(0,vy,0))
  const height=t.mul(t).mul(4.905)
  const p=base.xyz.add(forward.mul(speed.mul(delay))).add(launch.mul(t)).sub(vec3(0,height,0))
  const eye=cameraPosition.sub(p)
  const distance=dot(eye,eye).max(.001).sqrt()
  const motion=launch.sub(vec3(0,t.mul(9.81),0)).sub(stage.shower.velocity)
  const axis=cross(motion,eye)
  const width=distance.mul(.00091).add(.0023).mul(roll.y.mul(.69).add(.75))
  const shutter=roll.z.mul(.004).add(.0036)
  mat.positionNode=Fn(()=>{
    const right=axis.div(dot(axis,axis).max(.00001).sqrt())
    return p.add(right.mul(positionGeometry.x.mul(width))).add(motion.mul(positionGeometry.y.mul(shutter)))
  })()
  const shade=varying(Fn(()=>{
    const sky=mix(vec3(.71,.81,1),vec3(.061,.099,.156),stage.optics.night)
    const lights=stage.wetStreet
    const toTail=lights.tails.xyz.sub(p)
    const distance2=dot(toTail,toTail)
    const red=vec3(1,.062,.013).mul(lights.gain.y.mul(1.6).div(distance2.add(1)))
    const amber=vec3(.94,.673,.34).mul(stage.lamps.at(p).w.min(2.5))
    const tint=sky.add(red).add(amber)
    const fade=smoothstep(.002,.047,t).mul(smoothstep(.27,.44,t).oneMinus())
      .mul(smoothstep(-.046,.043,vy.mul(t).sub(height))).mul(smoothstep(1,2.5,distance))
      .mul(smoothstep(8,29,distance).oneMinus())
    return vec4(tint,fade.mul(abs(jet.z)).mul(roll.w.mul(1.39).add(1.23)))
  })())
  mat.fragmentNode=Fn(()=>{
    const q=uv().sub(.5).mul(2)
    const a=dot(q,q).oneMinus().max(0)
    return vec4(shade.rgb,shade.a.mul(a))
  })()
  return mat
}

export class Spray {
  constructor(stage){
    this.stage=stage
    const mesh=this.mesh=new T.Mesh(fans(),droplets(stage))
    mesh.name='RIVE · fines gouttes'
    mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.visible=false
    mesh.layers.set(STREET_LAYER)
    mesh.renderOrder=4
    stage.scene.add(mesh)
  }
  update(pool){
    const {mesh}=this
    if(!pool.count||this.stage.quality==='performance'){mesh.visible=false;return}
    const {geometry}=mesh,{originTime,nozzle}=geometry.attributes
    let j=0
    for(const p of pool.particles){
      if(p.kind!==SPRAY||p.age>=p.life||p.age>=.46)continue
      originTime.setXYZW(j,p.x,p.y,p.z,p.age)
      nozzle.setXYZW(j,p.yaw,p.speed,p.amount*p.side,p.theta)
      j++
    }
    mesh.visible=j>0
    if(j){
      geometry.instanceCount=j
      for(const a of [originTime,nozzle]){
        a.clearUpdateRanges()
        a.addUpdateRange(0,j*4)
        a.needsUpdate=true
      }
    }
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
