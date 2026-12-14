import * as T from 'three/webgpu'
import {tex} from './assets.js'
import {Upstairs} from './interiors.js'
import {Fn,If,vec2,vec3,vec4,texture,normalMap,dFdx,dFdy,positionWorld,cameraPosition,normalWorldGeometry,
  dot,uv,attribute,diffuseColor,smoothstep,mix} from 'three/tsl'

// PBR glazing looks into modelled rooms. Only purpose-built bulbs and a
// subset of the upstairs windows light up, leaving the shutters opaque.
export class ShopLights {
  sources = []
  upstairs=new Upstairs()
  async wire(model) {
    const panes=[]
    model.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      const key=m.name.split(' | ').at(-1)
      m.side=T.DoubleSide
      if(key==='Logis'||key==='Veille')panes.push(o)
      if(key==='Patine')o.material=limestone(m)
      if(key==='Vitrine'){
        m.transparent=true
        m.opacity=.235
        m.depthWrite=false
        m.metalness=.29
        m.roughness=.08
        m.envMapIntensity=1.84
        o.castShadow=false
        o.renderOrder=2
      }
      if(key==='Type'){
        m.alphaTest=.39
        m.map.anisotropy=12
        o.castShadow=false
        m.side=T.DoubleSide
      }
      if(['Tuffeau','Enduit','Mineral'].includes(key))m.color.multiplyScalar(1.23)
      if(['Lampes','Nuit','Piece'].includes(key)){
        m.emissive.setHex(key==='Lampes'?0xffd096:key==='Nuit'?0xffb86a:0xe8934d)
        this.sources.push([m,key==='Lampes'?3.45:key==='Nuit'?.358:.131,key==='Lampes'?.37:.007])
      }
      if(key==='Iron')m.side=T.DoubleSide
    })
    if(panes.length){
      const [atlas,reflection]=await Promise.all([tex('logis',true,false),tex('reflets',false,false)])
      atlas.anisotropy=reflection.anisotropy=1
      for(const pane of panes)this.upstairs.paint(pane,atlas,reflection)
    }
  }
  update(stage) {
    const t=Math.min(1,stage.hour+.36*stage.dusk+.28*stage.rain)
    this.upstairs.update(stage,t)
    for(const [m,p,base] of this.sources)m.emissiveIntensity=base+p*t
  }
}

// The long cuts and rain marks are unique to each elevation. Reuse the
// red and green channels of the small roughness tile for close-range
// pigment and grain, so this stays at the usual three surface samples.
function limestone(source){
  const m=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(m,source)
  m.map=m.normalMap=m.metalnessMap=m.roughnessMap=null
  m.color.setScalar(1.16)
  const q=uv()
  const grit=texture(source.roughnessMap,q.mul(vec2(38,19)))
  // Grain breaks the edge of fresh lime at arm’s length. Take derivatives
  // on the continuous wall to avoid blurring it or shimmering when moving.
  const grain=grit.rg.sub(vec2(.487,.785))
  const st=q.add(grain.mul(vec2(2.4/4096,2.4/2048)))
  const base=texture(source.map,st).grad(dFdx(q),dFdy(q))
  const finish=texture(source.normalMap,q)
  m.colorNode=vec4(base.rgb.mul(grain.x.mul(.89).add(1)).mul(m.color.r),1)
  m.roughnessNode=grit.g
  m.metalness=0
  const porous=vec3(finish.rg.add(grain.mul(.397)),finish.b)
  m.normalNode=normalMap(porous,vec2(source.normalScale.x,source.normalScale.y))
  return m
}

// The generated house atlas starts with twelve 256 × 384 window panels.
// Only glazing responds. Doors, metal shutters, mullions and roller blinds
// are masked. One tint value per complete quad provides a stable room seed.
export function houseWindows(material,lights){
  const m=new T.MeshStandardNodeMaterial({
    map:material.map,roughness:material.roughness,metalness:material.metalness,vertexColors:true
  })
  m.name='Langeais · fenêtres habitées'
  m.emissiveNode=Fn(()=>{
    const result=vec3(0).toVar()
    const st=vec2(uv().x.mul(12),uv().y.oneMinus().mul(4096/384))
    If(lights.strength.greaterThan(.0001).and(st.y.lessThan(1)),()=>{
      const style=st.x.floor()
      const key=attribute('color','vec4').r.mul(255).round()
      const seed=key.mul(.618034).add(style.mul(.39857)).fract()
      const x=st.x.fract(),y=st.y
      const pane=x.sub(.5).abs()
      const jamb=smoothstep(.021,.034,pane).mul(smoothstep(.388,.415,pane).oneMinus())
      const rows=style.mod(3).equal(0).select(4,3)
      const bar=y.sub(18/384).mul(384/345).mul(rows).fract()
      const opening=jamb.mul(smoothstep(.032,.068,bar)).mul(smoothstep(.913,.958,bar).oneMinus())
        .mul(smoothstep(.036,.054,y)).mul(smoothstep(.924,.949,y).oneMinus())
      const blinds=style.equal(6).and(y.lessThan(.675)).select(.016,1)
      // Recess the room light behind the glass. The frame stays still
      // while the interior pool slides beneath it as the car passes by.
      const eye=cameraPosition.sub(positionWorld).normalize()
      const n=normalWorldGeometry
      const tangent=vec2(n.z,n.x.negate())
      const shift=vec2(dot(tangent,eye.xz).negate(),eye.y.mul(.61))
        .mul(.29).div(dot(n,eye).abs().add(.42))
      const q=vec2(x,y).add(shift).sub(vec2(seed.mul(1.52).add(.29),.28))
      const core=smoothstep(.015,.399,dot(q,q)).oneMinus()
      const curtain=smoothstep(.017,.168,diffuseColor.g)
      const radiance=core.mul(.34).add(.19).mul(curtain.mul(-.65).add(1))
      const strength=seed.lessThan(.305).select(seed.mul(1.78).add(.63),0)
      const tone=mix(vec3(1,.443,.16),vec3(.967,.79,.579),key.mul(.1467).fract())
      result.assign(tone.mul(strength).mul(radiance).mul(opening).mul(blinds).mul(lights.strength))
    })
    return result
  })()
  return m
}
