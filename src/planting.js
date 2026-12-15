import * as T from 'three/webgpu'
import {Fn,attribute,bool,float,materialColor,mix,smoothstep,texture,uv,vec2,vec3,vec4} from 'three/tsl'
import {loadModel,compressed} from './assets.js'
import {District} from './instances.js'
import {random} from './math.js'
import {canopyNormals,shadeLeaves} from './foliage-shading.js'
import {nursery,shadeInterior} from './foliage-craft.js'

function leafMaterial(source){
  const mat=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(mat,source)
  mat.metalness=0;mat.metalnessMap=mat.roughnessMap=null
  mat.normalScale.setScalar(.29)
  return mat
}

// On metre-wide cards the laurel leaves read as fins. Use the nursery's
// finer silhouette while retaining the local pigment and the original
// flower and grass tiles. Both atlases use padded half-width tiles.
function fineShoots(stage,mat,cedar=null){
  // The shadow pass multiplies map alpha by colorNode alpha. Own the
  // cutout here so that it sees exactly the same silhouette as the street.
  const original=texture(mat.map).bias(-.32).mul(vec4(materialColor,1))
  mat.map=null
  mat.colorNode=Fn(()=>{
    // Keep the veined, broad leaf tile on short terminal shoots.
    const fine=cedar?float(1):attribute('leafTraits','vec2').x.oneMinus()
    const conifer=cedar??float(0)
    const tile=uv().x.greaterThan(.5).select(.005,.505)
    const origin=mix(vec2(tile,.005),vec2(.505,.505),conifer)
    const tuft=texture(stage.woodland.sprays,uv().mul(2).fract().mul(.49).add(origin)).bias(-.42)
    const tint=mix(original.rgb,tuft.rgb,conifer.mul(.68).add(.32))
    // Soften the red petals only in the nursery's Abelia tile. Preserve
    // all authored flower colours in the landmark planters.
    const blush=cedar?original:vec4(mix(original.rgb,vec3(.91,.57,.53),
      smoothstep(.18,.56,original.r.sub(original.g)).mul(.65)),original.a)
    return mix(blush,vec4(tint,tuft.a),uv().y.greaterThan(.5).select(fine,conifer))
  })()
}

// The station cedars are authored in the landmark, outside the tree
// instances. Their blue-green Buis fans are solid triangular supports for
// the Rameaux sprays. Fit the shoots to the axes from parvis.py / martin_site.py.
const cedars=[[290.479,52.762],[293.816,51.439]]
function stationBoughs(stage,mesh,core){
  const {position,normal,color}=mesh.geometry.attributes
  const parvis=stage.landmarks.find(site=>site.name==='parvis')
  const branch=new Float32Array(position.count),p=new T.Vector3(),n=new T.Vector3()
  const [a,b]=cedars
  const d=([x,z])=>(p.x-x)**2+(p.z-z)**2
  if(!core){
    // The small non-cedar shoots carry flat, often downward normals.
    // Bend them into the upper hemisphere before adding the leaf relief.
    for(let i=0;i<position.count;i++){
      n.fromBufferAttribute(normal,i)
      n.y=Math.abs(n.y)+.83
      n.normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
    }
  }
  for(const tile of mesh.tiles){
    if(tile.obj!==parvis?.high)continue
    for(const i of tile.indices){
      // The station's copper-leaved shrub has a strong red vertex dye.
      // Retain warm growth without turning the shaded leaf mass brown.
      const red=color.getX(i)
      if(!core&&red>color.getY(i)*2&&mesh.geometry.attributes.uv.getY(i)>.5)
        color.setXYZ(i,red*.81,red*.72,red*.54)
      if(branch[i]||color.getZ(i)<color.getY(i)*1.04||color.getY(i)<color.getX(i)*1.01)continue
      // Architecture is packed in world coordinates. Detail positions
      // still use the site's local frame, but their normals are world space.
      branch[i]=1
      if(core)continue
      p.fromBufferAttribute(position,i).applyMatrix4(tile.obj.matrixWorld)
      const [x,z]=d(a)<d(b)?a:b
      n.set(p.x-x,1.26,p.z-z).normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
    }
  }
  return new T.BufferAttribute(branch,1)
}

// Called once after landmark assembly. Both survey layers share the same
// vertex streams and material, including the authored local frame transform.
export function shadeLandmarkPlanting(stage){
  const materials=new Map()
  for(const mesh of [...stage.architecture,...stage.details.parts]){
    const source=mesh.material,core=source.name==='Val de Loire | Buis'
    if(!core&&source.name!=='Val de Loire | Rameaux')continue
    if(!materials.has(source)){
      const mat=core?leafMaterial(source):source
      const branch=stationBoughs(stage,mesh,core)
      const cedar=attribute('bough','float')
      if(core){
        // Keep the solid fans as shadow casters only. Their visible
        // silhouette comes from the twelve drooping sprays on each limb.
        mat.maskNode=cedar.lessThan(.5)
        mat.maskShadowNode=bool(true)
        stage.woodland.topiary.seed(mesh,branch)
        shadeInterior(stage,mat)
      }else{
        fineShoots(stage,mat,cedar)
        mat.alphaToCoverage=true
      }
      mat.normalScale.setScalar(.22)
      materials.set(source,{material:shadeLeaves(stage,mat,float(core ? .53 : .93)),branch})
    }
    const {material,branch}=materials.get(source)
    mesh.material=material
    mesh.geometry.setAttribute('bough',branch)
  }
  stage.woodland.topiary.pack()
}

// Root transforms are exported from the same survey as the colliders. One
// row is centre xyz, Lambert bearing and grade, x/y/z scale, form and tone.
export class Planting extends District {
  constructor(stage){super(stage,267,54)}
  async init(){
    const [library,bin]=await Promise.all([loadModel('palissage'),compressed('planting.bin')])
    const material=library.getObjectByName('TroeneFoliage').material
    const lit=this.stage.backend==='WebGPU'
    const leaves=new T.MeshStandardNodeMaterial({
      name:'Laurier · feuilles',map:material.map,normalMap:material.normalMap,normalScale:new T.Vector2(.47,.47),
      alphaTest:.386,alphaToCoverage:true,vertexColors:true,side:T.DoubleSide,
      roughness:.824,...(lit?{}:{emissive:0x101905,emissiveIntensity:.529})
    })
    leaves.positionNode=this.stage.wind.sway(1.775,.071,.321,0,lit?attribute('leafShell','float'):null)
    const source=library.getObjectByName('TroeneCore').material
    const core=lit?leafMaterial(source):source
    const distant=lit?leafMaterial(source):source
    core.roughness=.91
    if(lit){
      this.whorls=leafMaterial(material)
      this.whorls.name='Buis · pousses'
      this.whorls.side=T.DoubleSide
      this.whorls.vertexColors=true
      this.whorls.alphaTest=.39
      this.whorls.alphaToCoverage=true
      this.whorls.positionNode=this.stage.wind.sway(0,.024,.39,0,attribute('leafShell','float'))
      fineShoots(this.stage,this.whorls)
      const wax=attribute('leafTraits','vec2').y
      shadeLeaves(this.stage,this.whorls,undefined,wax)
      leaves.normalScale.setScalar(.29)
      fineShoots(this.stage,leaves)
      shadeLeaves(this.stage,leaves,undefined,wax)
      shadeInterior(this.stage,core)
      shadeLeaves(this.stage,core,float(.47))
      shadeLeaves(this.stage,distant)
    }else core.normalScale.set(.66,.66)
    for(const name of ['Troene','Charmille','Laurier','Abelia']){
      const get=suffix=>library.getObjectByName(name+suffix).geometry
      const inner=get('Core'),outer=get('Distant'),foliage=get('Foliage')
      let tips=foliage
      if(lit){
        const clipped=name==='Troene'||name==='Charmille'
        tips=nursery(name,inner,foliage,clipped)
        for(const geo of [inner,outer,tips])canopyNormals(geo,clipped)
      }
      const block=this.batch(inner,core,317,true)
      const shoots=this.batch(tips,leaves,317,true)
      const field=this.batch(outer,distant,2416,false)
      this.define([[51,block,shoots],[267,field]])
    }
    const raw=new Float32Array(bin)
    const m=new T.Matrix4(),v=new T.Vector3(),e=new T.Euler(),tint=new T.Color()
    const rng=random(797)
    for(let i=0;i<raw.length;i+=10){
      const shape=raw[i+8]
      m.makeRotationFromEuler(e.set(0,raw[i+3],raw[i+4],'YXZ'))
      m.scale(v.set(raw[i+5],raw[i+6],raw[i+7]))
      m.setPosition(raw[i],raw[i+1],raw[i+2])
      const value=raw[i+9]
      const warm=rng()
      tint.setRGB(.82+.26*warm,.937+.092*warm,1.116-.32*warm).multiplyScalar(value)
      this.add(shape,m,tint)
    }
  }
}
