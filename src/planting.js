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
function fineShoots(stage,mat,cedar=null,whorls=false){
  // The shadow pass multiplies map alpha by colorNode alpha. Own the
  // cutout here so that it sees exactly the same silhouette as the street.
  const original=texture(mat.map).bias(-.32).mul(vec4(materialColor,1))
  mat.map=null
  mat.colorNode=Fn(()=>{
    // Keep the veined, broad leaf tile on short terminal shoots.
    const fine=cedar?float(1):attribute('leafTraits','vec2').x.oneMinus()
    const conifer=cedar??(whorls?attribute('plantRange','vec4').w.lessThan(0).select(1,0):float(0))
    const tile=uv().x.greaterThan(.5).select(.005,.505)
    const origin=mix(vec2(tile,.005),vec2(1.005,tile),conifer)
    const coords=uv().mul(2).fract().mul(.49).add(origin).mul(vec2(2/3,1))
    const tuft=texture(stage.woodland.sprays,coords).bias(-.42)
    const tint=mix(original.rgb,tuft.rgb.mul(mix(vec3(1),vec3(.62,.85,1.21),conifer)),conifer.mul(.68).add(.32))
    // Soften the red petals only in the nursery's Abelia tile. Preserve
    // all authored flower colours in the landmark planters.
    const blush=cedar?original:vec4(mix(original.rgb,vec3(.91,.57,.53),
      smoothstep(.18,.56,original.r.sub(original.g)).mul(.65)),original.a)
    return mix(blush,vec4(tint,tuft.a),uv().y.greaterThan(.5).select(fine.max(conifer),conifer))
  })()
}

// The station cedars are authored in the landmark, outside the tree
// instances. Their blue-green Buis fans are solid triangular supports for
// the Rameaux sprays. Fit the shoots to the axes from parvis.py / martin_site.py.
const cedars=[[290.479,52.762,53.5718],[293.816,51.439,51.9606]]

// parvis.py exports a split-normal, capped beam (24 vertices) per bough.
// Retain the surveyed insertions and azimuths. Reuse those same 24 slots
// for four five-sided rings with a UV seam, before packing *any* camera
// or sun geometry. Both exports retain their own independent silhouette.
export function stationCedars(root,low=false){
  const pads=[],rng=random(37701)
  root.traverse(mesh=>{
    if(mesh.isMesh&&mesh.material.name.endsWith(' | Rameaux')){
      // The twelve original sprays per bough all stand vertically. Fold
      // them into spreading plumes instead of a wall of upright tufts.
      const {position:p,color}=mesh.geometry.attributes
      const rand=random(721)
      for(let i=0;i+3<p.count;i+=4){
        if(color.getZ(i)<color.getY(i)*1.04||color.getY(i)<color.getX(i)*1.01)continue
        const y=Math.min(...[0,1,2,3].map(j=>p.getY(i+j)))
        const a=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
        const [x,z,top]=cedars.reduce((s,t)=>Math.hypot(a.x-s[0],a.z-s[1])<Math.hypot(a.x-t[0],a.z-t[1])?s:t)
        const phi=Math.atan2(a.z-z,a.x-x)+(rand()-.5)*1.8
        const pitch=.25+rand()*.45,reach=.38+rand()*.41,limit=top-mesh.matrixWorld.elements[13]
        for(let j=i;j<i+4;j++){
          const v=p.getY(j)-y
          p.setXYZ(j,p.getX(j)+Math.cos(phi)*reach*v,Math.min(y+.19+v*pitch,limit),p.getZ(j)+Math.sin(phi)*reach*v)
        }
      }
      mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere()
    }
    if(!mesh.isMesh||!mesh.material.name.endsWith(low?' | Matte':' | Chene'))return
    const g=mesh.geometry,{position,normal,color,uv}=g.attributes
    const changed=new Uint8Array(position.count),indices=[]
    const point=i=>new T.Vector3().fromBufferAttribute(position,i)
    const centre=i=>{
      const p=new T.Vector3()
      for(let j=0;j<12;j++)p.add(point(i+j))
      return p.multiplyScalar(1/12)
    }
    // Preserve the actual lathed trunks. Break up the varnished oak tint
    // and repeat its grain along each of the eleven bark flutes.
    if(!low)for(let i=0;i<position.count;i++){
      if(Math.abs(color.getX(i)-.638)>.003)continue
      const p=point(i).applyMatrix4(mesh.matrixWorld)
      const trunk=cedars.find(([x,z])=>Math.hypot(p.x-x,p.z-z)<.303)
      if(!trunk)continue
      const phi=Math.atan2(p.z-trunk[1],p.x-trunk[0])
      const tone=.357+.111*Math.sin(phi*4+p.y*.47)+.067*Math.cos(phi*3)
      color.setXYZ(i,tone*.92,tone,tone*1.09)
      uv.setXY(i,uv.getX(i)*2.8,uv.getY(i)*1.51)
    }
    for(let i=0;i+23<position.count;i++){
      if(Math.abs(color.getX(i)-(low?.188:.723))>.002)continue
      const a=centre(i),b=centre(i+12),p=a.clone().applyMatrix4(mesh.matrixWorld)
      const tree=cedars.find(([x,z])=>Math.hypot(p.x-x,p.z-z)<.004)
      if(!tree||Math.abs(a.y-b.y-.211)>.002)continue
      const axis=b.clone().sub(a),length=axis.length()
      const across=new T.Vector3(-axis.z,0,axis.x).normalize()
      const curl=(rng()-.5)*.117*length
      function rail(t){
        const q=a.clone().lerp(b,t).addScaledVector(across,curl*Math.sin(Math.PI*t))
        q.y+=length*(.046*Math.sin(6.28*t)-.048*t+.136*t**5)
        return q
      }
      for(let k=0;k<4;k++){
        const t=[0,.31,.627,.928][k],at=rail(t)
        const tangent=rail(t+.01).sub(rail(t-.01)).normalize()
        const up=new T.Vector3().crossVectors(tangent,across).normalize()
        const side=new T.Vector3().crossVectors(up,tangent)
        for(let j=0;j<=5;j++){
          const id=i+6*k+j,phi=j*Math.PI*.4
          const n=side.clone().multiplyScalar(Math.cos(phi)).addScaledVector(up,Math.sin(phi))
          const v=at.clone().addScaledVector(n,[.048,.035,.019,.004][k]*Math.min(1,.52+length*.21))
          position.setXYZ(id,v.x,v.y,v.z)
          normal.setXYZ(id,n.x,n.y,n.z)
          uv?.setXY(id,j/5,t*length*.46)
          changed[id]=1
          if(k&&j)indices.push(id-7,id-6,id,id-7,id,id-1)
        }
      }
      if(!low)for(let k=0;k<12;k++){
        const t=(k+.54)/12,side=k%2?1:-1
        const at=rail(t).addScaledVector(across,side*(.04+rng()*.14))
        const n=across.clone().multiplyScalar(side*.61).addScaledVector(axis,.23)
        n.y=.64+rng()*.36
        pads.push({at:at.applyMatrix4(mesh.matrixWorld),n:n.normalize(),top:tree[2],size:(1.29+rng()*.79)*(1-.31*t)})
      }
      i+=23
    }
    if(!indices.length)return
    for(let i=0;i<g.index.count;i+=3){
      const j=g.index.getX(i)
      if(!changed[j])indices.push(j,g.index.getX(i+1),g.index.getX(i+2))
    }
    g.setIndex(indices)
    g.computeBoundingBox();g.computeBoundingSphere()
  })
  return pads
}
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
  static resources(){
    return Promise.all([loadModel('palissage'),compressed('planting.bin')])
  }
  async init(resources=Planting.resources()){
    const [library,bin]=await resources
    const material=library.getObjectByName('TroeneFoliage').material
    const lit=this.stage.backend==='WebGPU'
    const leaves=new T.MeshStandardNodeMaterial({
      name:'Laurier · feuilles',map:material.map,normalMap:material.normalMap,normalScale:new T.Vector2(.47,.47),
      alphaTest:.386,alphaToCoverage:true,vertexColors:true,side:T.DoubleSide,
      roughness:.824,...(lit?{}:{emissive:0x101905,emissiveIntensity:.529})
    })
    // Keep clipped shoots inside fitHedges' 52 mm pier allowance at full
    // storm force. The two free-growing forms retain their longer sway.
    const wax=lit?attribute('leafTraits','vec2').y:null
    leaves.positionNode=this.stage.wind.sway(1.775,lit?wax.lessThan(.05).select(.012,.071):.071,
      .321,0,lit?attribute('leafShell','float'):null)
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
      fineShoots(this.stage,this.whorls,null,true)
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
