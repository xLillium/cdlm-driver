import * as T from 'three'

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
