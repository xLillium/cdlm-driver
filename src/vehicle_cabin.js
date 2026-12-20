import * as T from 'three/webgpu'
import {Fn,attribute,uniformArray,positionLocal,normalLocal,tangentLocal,vec4,mat3,vec3,
  positionGeometry,normalGeometry,materialRoughness,smoothstep,vec2,fwidth} from 'three/tsl'

// CockpitActions mounts its moving switch panel after the stage has dressed
// the vehicle. Keep the original legends and material colours live.
export function dressSwitches(stage,body,clio,resources){
  function attach({child}){
    const shell=child.getObjectByName('Commutateurs')
    if(!shell?.isMesh)return
    body.removeEventListener('childadded',attach)
    const m=stage.renderer.library.fromMaterial(shell.material)
    if(!m)return
    if(m!==shell.material)resources.push(m)
    shell.material=m
    // Measure proud faces along the tilted radio plate's normal. The GT's
    // three round plungers and the Chipie's hazard key sit off that plate.
    const p=positionGeometry
    const main=clio?vec2(.77,-.35):vec2(.637,-.136)
    const extra=clio?vec2(.791,-.355):vec2(.754,-.1485)
    const separate=p.x.lessThan(clio?-.1:-.045)
    const axis=clio?vec2(.525,.851):separate.select(vec2(.305,.952),vec2(.444,.896))
    const depth=p.yz.sub(separate.select(extra,main)).dot(axis)
    const face=smoothstep(.003,.011,depth).mul(smoothstep(.28,.85,normalGeometry.yz.dot(axis)))
    const wipe=p.x.add(p.y.mul(.32)).mul(336)
    const streak=wipe.sin().mul(smoothstep(.72,2.9,fwidth(wipe)).oneMinus())
    m.roughnessNode=materialRoughness.sub(face.mul(streak.mul(.014).add(clio?.066:.044)))
  }
  body.addEventListener('childadded',attach)
}

// Leave the IK hierarchy and moving rim intact. A vertex belongs to just one
// rigid pivot, so it only needs one transform index, with no blend weights.
// Each section is contiguous. Leaving the car removes hands and sleeves too,
// and the inside lens excludes the driver's own helmet.
function surfaces(root){
  const found=[]
  root?.traverse(o=>{if(o.isMesh)found.push(o)})
  return found
}

function materialFor(transforms,inside,crafted=false){
  const finish=attribute('finish','vec4')
  const joint=attribute('joint','float')
  const pose=uniformArray(transforms,'mat4')
  const material=inside?new T.MeshPhysicalNodeMaterial({side:T.DoubleSide}):
    crafted?new T.MeshPhysicalNodeMaterial():new T.MeshStandardNodeMaterial()
  material.name=inside?'RIVE · upholstery and driver':'RIVE · steering and mirror hardware'
  material.vertexColors=true
  material.metalnessNode=finish.x
  material.roughnessNode=finish.y
  if(inside){
    material.clearcoatNode=finish.z
    material.clearcoatRoughnessNode=finish.w
  }
  material.positionNode=Fn(()=>{
    const m=pose.element(joint.toInt()).toVar()
    // The IK solver scales an arm along its local Y axis. Divide out the
    // squared column lengths for the corresponding inverse transpose.
    const axes=mat3(m)
    if(crafted)tangentLocal.assign(axes.mul(tangentLocal))
    const squared=vec3(axes[0].dot(axes[0]),axes[1].dot(axes[1]),axes[2].dot(axes[2]))
    normalLocal.assign(axes.mul(normalLocal.div(squared.max(.000001))))
    return m.mul(vec4(positionLocal,1)).xyz
  })()
  return material
}

const indexCount=m=>m.geometry.index?.count??m.geometry.attributes.position.count

function assemble(body,resources,parts,inside){
  if(parts.length<2)return
  const side=inside?T.DoubleSide:T.FrontSide
  // Future artist edits with textured cloth or a separate glass finish
  // must retain their own materials rather than lose that information.
  if(parts.some(m=>{
    const f=m.material
    return !f?.isMeshStandardMaterial||m.castShadow||m.receiveShadow!==inside||
      !m.geometry.attributes.normal||f.side!==side||f.flatShading||f.transparent||
      f.map||f.normalMap||f.emissive.getHex()||f.transmission||f.sheen||
      f.roughnessMap||f.metalnessMap||f.aoMap||f.clearcoatMap||f.emissiveMap
  }))return
  const count=parts.reduce((s,p)=>s+p.geometry.attributes.position.count,0)
  const n=parts.reduce((s,p)=>s+indexCount(p),0)
  const geometry=new T.BufferGeometry()
  const vec=(name,size)=>{
    const data=new T.BufferAttribute(new Float32Array(count*size),size)
    geometry.setAttribute(name,data)
    return data
  }
  const pos=vec('position',3),normal=vec('normal',3),rgb=vec('color',3)
  const finish=vec('finish',4),joint=vec('joint',1)
  const indices=count>65535?new Uint32Array(n):new Uint16Array(n)
  const matrices=parts.map(()=>new T.Matrix4())
  const masks=parts.map(p=>p.layers.mask)
  let base=0,k=0
  for(let id=0;id<parts.length;id++){
    const part=parts[id],f=part.material
    const {index,attributes:{position:p,normal:a,color}}=part.geometry
    const c=f.color
    for(let i=0;i<p.count;i++){
      const j=base+i
      pos.setXYZ(j,p.getX(i),p.getY(i),p.getZ(i))
      normal.setXYZ(j,a.getX(i),a.getY(i),a.getZ(i))
      if(f.vertexColors&&color)rgb.setXYZ(j,c.r*color.getX(i),c.g*color.getY(i),c.b*color.getZ(i))
      else rgb.setXYZ(j,c.r,c.g,c.b)
      finish.setXYZW(j,f.metalness,f.roughness,f.clearcoat??0,f.clearcoatRoughness??0)
      joint.setX(j,id)
    }
    const length=indexCount(part)
    for(let i=0;i<length;i++)indices[k++]=base+(index?index.getX(i):i)
    base+=p.count
  }
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.setDrawRange(0,n)
  // Geometry is now in several local frames. Use one conservative bound
  // in the sprung body's frame, including both projecting mirror casings.
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.82,.08),1.96)
  const material=materialFor(matrices,inside)
  const mesh=new T.Mesh(geometry,material)
  mesh.name=material.name
  mesh.receiveShadow=inside
  // The bonnet camera points away from the entire interior. Reuse the
  // original local spheres to avoid drawing the driver behind that lens.
  mesh.intersectsFrustum=frustum=>{
    for(const part of parts)if(frustum.intersectsObject(part))return true
    return false
  }
  const inverse=new T.Matrix4()
  mesh.onBeforeRender=()=>{
    inverse.copy(body.matrixWorld).invert()
    for(let i=0;i<parts.length;i++)matrices[i].multiplyMatrices(inverse,parts[i].matrixWorld)
  }
  body.add(mesh)
  resources.push(geometry,material)
  function enable(enabled){
    mesh.visible=enabled
    for(let i=0;i<parts.length;i++)parts[i].layers.mask=enabled?0:masks[i]
  }
  enable(true)
  function craft(){
    // Both batches need the physical anisotropic lobe. Transport its axis
    // with the same joint as the normal, including the moving gloves.
    mesh.material=materialFor(matrices,inside,true)
    resources.push(mesh.material)
  }
  return {mesh,matrices,parts,n,enable,craft}
}

export function cabinBatches(body,rig,mirrors,resources){
  const {head,rotor,driver,links}=rig
  const helmet=surfaces(head),seats=surfaces(body.getObjectByName('RIVE cabin'))
  const gloves=links.map(l=>l.glove)
  const clothes=surfaces(driver).filter(m=>!helmet.includes(m)).concat(gloves)
  const inside=assemble(body,resources,[...seats,...clothes,...helmet],true)
  const trim=rotor.children.filter(c=>c.name==='RIVE cockpit detail')
  const frame=mirrors[0]?.parent.children.find(m=>m!==mirrors[0])?.material
  const hardware=assemble(body,resources,[...trim,...surfaces(body).filter(m=>m.material===frame)],false)
  const limit=seats.reduce((s,p)=>s+indexCount(p),0)
  const hood=clothes.reduce((s,p)=>s+indexCount(p),limit)
  let enabled=true
  return {
    inside,hardware,
    update(state){
      if(!inside)return
      const count=state.parked?limit:state.cockpit?hood:inside.n
      inside.mesh.geometry.drawRange.count=count
      // The Clio's seats are in its GLB. There is nothing left to draw
      // in the driver batch once the player steps outside.
      inside.mesh.visible=enabled&&count>0
    },
    enable(on){
      enabled=on
      inside?.enable(on)
      hardware?.enable(on)
    },
  }
}
