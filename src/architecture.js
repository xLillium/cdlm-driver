import * as T from 'three'
import {SurveySurface,STREET_LAYER,CAPTURE_LAYER} from './survey.js'

// The GLBs share textures but give each building a separate material.
// Merge only opaque finishes with the same complete rendering state.
// Keep depth proxies, glass, cutouts, labels and animated bulbs independent.
function signature(mesh){
  const m=mesh.material,g=mesh.geometry
  if(!m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.transparent||
    m.alphaTest||m.alphaMap||m.emissive.getHex()||m.emissiveMap||
    mesh.castShadow||!mesh.receiveShadow||!g.index||g.groups.length)return null
  const {position,normal,color,uv}=g.attributes
  if(!position||!normal||!uv||color?.itemSize!==4||!color.normalized||
    !(color.array instanceof Uint16Array||color.array instanceof Uint8Array)||
    color.isInterleavedBufferAttribute||uv.isInterleavedBufferAttribute||Object.keys(g.attributes).length!==4)return null
  if(mesh.matrixWorld.determinant()<=0)return null
  return [
    m.name.split(' | ').at(-1),color.array.BYTES_PER_ELEMENT,m.side,m.color.r,m.color.g,m.color.b,
    m.metalness,m.roughness,m.vertexColors,m.flatShading,m.opacity,
    m.map?.uuid,m.normalMap?.uuid,m.normalMapType,m.normalScale.x,m.normalScale.y,
    m.roughnessMap?.uuid,m.metalnessMap?.uuid,m.aoMap?.uuid,m.aoMapIntensity,m.envMapIntensity
  ].join('/')
}

function collect(parts){
  const n=parts.reduce((sum,p)=>sum+p.mesh.geometry.attributes.position.count,0)
  const position=new T.BufferAttribute(new Float32Array(3*n),3)
  const normal=new T.BufferAttribute(new Float32Array(3*n),3)
  const uv=new T.BufferAttribute(new Float32Array(2*n),2)
  const Channel=parts[0].mesh.geometry.attributes.color.array.constructor
  const color=new T.BufferAttribute(new Channel(4*n),4,true)
  const streams={position,normal,uv,color}
  const tiles=[]
  const matrix=new T.Matrix3(),v=new T.Vector3()
  let offset=0
  for(const {mesh,root} of parts){
    const {index,attributes:a}=mesh.geometry
    matrix.getNormalMatrix(mesh.matrixWorld)
    for(let i=0;i<a.position.count;i++){
      const j=offset+i
      v.fromBufferAttribute(a.position,i).applyMatrix4(mesh.matrixWorld).toArray(position.array,j*3)
      v.fromBufferAttribute(a.normal,i).applyNormalMatrix(matrix).toArray(normal.array,j*3)
    }
    uv.array.set(a.uv.array,offset*2)
    color.array.set(a.color.array,offset*4)
    const indices=new Uint32Array(index.count)
    for(let i=0;i<index.count;i++)indices[i]=offset+index.getX(i)
    offset+=a.position.count
    tiles.push({obj:root,indices,box:mesh.worldBox,c:mesh.worldBox.getCenter(new T.Vector3())})
    mesh.removeFromParent()
  }
  return {streams,tiles}
}

export function assembleArchitecture(scene,landmarks){
  const groups=new Map()
  // Keep the order independent of the order in which downloads finish.
  const buildings=landmarks.slice().sort((a,b)=>a.name.localeCompare(b.name))
  for(const {high:root} of buildings)root.traverse(mesh=>{
    if(!mesh.isMesh)return
    const key=signature(mesh)
    if(!key)return
    let parts=groups.get(key)
    if(!parts)groups.set(key,parts=[])
    parts.push({root,mesh})
  })
  const batches=[]
  for(const parts of groups.values()){
    if(parts.length<2)continue
    const material=parts[0].mesh.material
    const {streams,tiles}=collect(parts)
    const label='Architecture / '+material.name.split(' | ').at(-1)
    for(const layer of [STREET_LAYER,CAPTURE_LAYER]){
      const packed=new SurveySurface(label,material,tiles,streams,layer)
      scene.add(packed)
      batches.push(packed)
    }
  }
  return batches
}
