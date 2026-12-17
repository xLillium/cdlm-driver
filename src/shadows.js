import * as T from 'three'
import {copyPositions} from './landmark-streams.js'

// Layer zero is the visible scene. Depth-only hulls must never appear in
// the driver's camera, mirrors, river reflections or exported photographs.
export const SUN_LAYER = 4
const closed = new T.MeshBasicMaterial()
const twoSided = new T.MeshBasicMaterial({side:T.DoubleSide})

export function depthMesh(geometry,name,side=T.DoubleSide){
  const mesh = new T.Mesh(geometry,side===T.DoubleSide?twoSided:closed)
  mesh.name = name + ' · shadow'
  mesh.layers.set(SUN_LAYER)
  mesh.castShadow = true
  mesh.matrixAutoUpdate = false
  return mesh
}

// The shadow camera has a dedicated layer. Avoid sorting or projecting
// receivers (roads, decals, glass, sky, etc.) as candidate shadow casters.
// Actors enter the scene as complete rigs, including pooled traffic.
// The depth texel is 3–6 cm across. Use the same animated skeleton with
// the street silhouette, regardless of which lens sees the portrait. The
// extra mesh references the existing skin without duplicating its buffers.
export function residentShadow(lod){
  const [portrait,street]=lod.levels.map(l=>l.object)
  const depth=street.clone(false)
  depth.name='Resident · shadow'
  depth.layers.set(SUN_LAYER)
  depth.visible=depth.castShadow=true
  depth.receiveShadow=false
  portrait.castShadow=street.castShadow=false
  lod.add(depth)
  return depth
}

function register(mesh){
  if(mesh.castShadow&&mesh.isMesh)mesh.layers.enable(SUN_LAYER)
}
export function solarCasters(group){
  group.addEventListener('childadded',({child})=>child.traverse(register))
}

function intersectsWorldBox(frustum){
  if(!frustum.intersectsBox(this.worldBox))return false
  const sight=this.streetSight
  return !sight?.covers(frustum)||!sight.hidden(this.worldBox)
}
// A sphere around a low terrace or a strip of road extends several storeys
// into the air. Test static geometry against its actual six world bounds.
export function boundSurveyMesh(mesh){
  const g=mesh.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  mesh.worldBox=g.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
  mesh.intersectsFrustum=intersectsWorldBox
}

export function prepareLandmark(root){
  const solid=[[],[]]
  root.traverse(o=>{
    if(!o.isMesh)return
    boundSurveyMesh(o)
    const m=o.material
    // Cutout planting and decorative screens retain their alpha textures.
    if(!o.castShadow||!o.geometry.index||m.transparent||m.alphaTest>0||m.alphaMap)return
    solid[m.side===T.DoubleSide?1:0].push(o)
  })
  for(const parts of solid){
    if(parts.length<2)continue
    // Only depth participates in the solar pass. Join the indexed positions
    // once, in local space, with the original winding and no decimation.
    const n=parts.reduce((s,p)=>s+p.geometry.attributes.position.count,0)
    const count=parts.reduce((s,p)=>s+p.geometry.index.count,0)
    const vertices=new Float32Array(3*n)
    const indices=n>65535?new Uint32Array(count):new Uint16Array(count)
    const inverse=root.matrixWorld.clone().invert()
    const transform=new T.Matrix4()
    let base=0,k=0
    for(const o of parts){
      const {index,attributes:{position}}=o.geometry
      transform.multiplyMatrices(inverse,o.matrixWorld)
      copyPositions(vertices,base,position,transform)
      for(let j=0;j<index.count;j++)indices[k++]=base+index.array[j]
      base+=position.count
      o.castShadow=false
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(indices,1))
    geo.setAttribute('position',new T.BufferAttribute(vertices,3))
    const hull=depthMesh(geo,parts[0].name,parts[0].material.side)
    root.add(hull)
    hull.updateMatrixWorld(true)
    boundSurveyMesh(hull)
  }
}

const across=new T.Vector3(),above=new T.Vector3()
const snap=(d,step)=>Math.round(d/step)*step-d
export function alignSun(light,dir,focus){
  // Snap in the two axes of the light's image, independent of the heading
  // of the street or the gradient of the hill. World-axis snapping still
  // crawls laterally by fractions of a pixel along the suspension cables.
  const step=(light.shadow.camera.right-light.shadow.camera.left)/light.shadow.mapSize.x
  across.set(dir.z,0,-dir.x).normalize()
  above.crossVectors(dir,across)
  const target=light.target.position.copy(focus)
  target.addScaledVector(across,snap(across.dot(focus),step))
  target.addScaledVector(above,snap(above.dot(focus),step))
  light.position.copy(target).addScaledVector(dir,142)
}
