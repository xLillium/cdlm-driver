import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Only pass the fixed scenery. Keep lights and every working hinge, dial
// and switch outside the group, or batch them separately about their pivot.
export function batchStatic(group){
  group.updateWorldMatrix(true,true)
  const inverse=group.matrixWorld.clone().invert(),local=new T.Matrix4(),bins=new Map()
  group.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {geometry,material}=mesh
    const key=material.id+' '+mesh.renderOrder+' '+(geometry.index?'i':'v')+Object.keys(geometry.attributes).sort().join(',')
    if(!bins.has(key))bins.set(key,{material,pieces:[],order:mesh.renderOrder})
    // Prototypes (bread, shelves, balusters, etc.) often share geometry.
    // Copy directly into a plain buffer: cloning a parametric geometry also
    // constructs a default sphere/torus before replacing all its attributes.
    local.multiplyMatrices(inverse,mesh.matrixWorld)
    bins.get(key).pieces.push(new T.BufferGeometry().copy(geometry).applyMatrix4(local))
  })
  group.clear()
  for(const {material,pieces,order} of bins.values()){
    const geometry=pieces.length===1?pieces[0]:mergeGeometries(pieces)
    const mesh=new T.Mesh(geometry,material)
    mesh.renderOrder=order
    group.add(mesh)
  }
  return group
}

const shadows=new WeakMap()
export function contact(parent,x,y,z,width,depth,opacity=.42,yaw=0){
  let root=parent
  while(root.parent)root=root.parent
  if(!shadows.has(root)){
    const n=64,data=new Uint8Array(n*n*4)
    for(let i=0;i<n*n;i++){
      const u=(i%n+.5)*2/n-1,v=(Math.floor(i/n)+.5)*2/n-1
      data[4*i+3]=255*(1-T.MathUtils.smoothstep(u*u+v*v,.06,1))**2
    }
    const map=new T.DataTexture(data,n,n)
    map.minFilter=map.magFilter=T.LinearFilter
    map.needsUpdate=true
    shadows.set(root,{map,materials:new Map()})
  }
  const {map,materials}=shadows.get(root)
  if(!materials.has(opacity))materials.set(opacity,new T.MeshBasicMaterial({
    map,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }))
  const mesh=new T.Mesh(new T.PlaneGeometry(width,depth),materials.get(opacity))
  mesh.position.set(x,y+.002,z)
  mesh.rotation.set(-Math.PI/2,yaw,0,'YXZ')
  mesh.renderOrder=-1
  parent.add(mesh)
  return mesh
}

// Sizes are lengths in the room. Keep canvas resolution independent of
// the user's window, so the same lettering holds up when approached.
export function label(parent,text,x,y,z,width,height,options={}){
  const {font='Georgia',weight='600',italic=false,bg=null,color='#222',
    yaw=0,pitch=0,roll=0,size=.72,pixels=512}=options
  const material=new T.MeshBasicMaterial({transparent:!bg,depthWrite:!!bg})
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas')
    canvas.width=pixels
    canvas.height=Math.max(16,Math.round(pixels*height/width))
    const ctx=canvas.getContext('2d')
    if(bg){
      ctx.fillStyle=bg
      ctx.fillRect(0,0,pixels,canvas.height)
    }
    ctx.fillStyle=color
    ctx.font=(italic?'italic ':'')+weight+' '+Math.round(canvas.height*size)+'px '+font
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(text,pixels/2,canvas.height*.52,pixels*.96)
    material.map=new T.CanvasTexture(canvas)
    material.map.colorSpace=T.SRGBColorSpace
    material.map.anisotropy=4
  }
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),material)
  mesh.position.set(x,y,z)
  mesh.rotation.set(pitch,yaw,roll,'YXZ')
  parent.add(mesh)
  return mesh
}
