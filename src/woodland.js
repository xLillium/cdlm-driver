import * as T from 'three/webgpu'
import {loadModel,compressed,tex,url} from './assets.js'
import {clamp,random} from './math.js'

// Four LOD ranges. Trunks + branch sprays near the camera, simpler solid
// crowns in the middle distance, crossed silhouettes on the outer hills.
function crossed(variant,grass=false){
  const pos=[],uv=[],colors=[],indices=[]
  const x=.5*(variant%2),y=variant<2?.5:0
  for(let i=0;i<(grass?3:2);i++){
    const a=i*Math.PI/(grass?3:2)
    const w=grass?.68:3.45,h=grass?1:10.15
    const u=w*Math.cos(a),v=w*Math.sin(a),s=grass?.13:0
    pos.push(-u,0,-v,u,0,v,u+s,h,v,-u+s,h,-v)
    uv.push(x+.002,y+.002,x+.498,y+.002,x+.498,y+.498,x+.002,y+.498)
    for(const k of [.43,.43,1,1])colors.push(k,k,k)
    const n=i*4;indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}
function makeInstances(scene,geo,mat,n,cast=false,receive=true) {
  const mesh=new T.InstancedMesh(geo,mat,n)
  mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=cast;mesh.receiveShadow=receive
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0,new T.Color())
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}
const dark=new T.Color(.67,.74,.66)
const paint=[
  [1,.99,.82],[.66,.86,.75],[.69,.86,.81],[.80,.87,.61],[.97,.94,.62],[.73,.80,.49]
]
export class Woodland {
  constructor(stage,net){
    this.stage=stage;this.net=net
    this.lastX=Infinity;this.lastZ=Infinity
    this.parts=[];this.entries=[];this.mats=[]
    this.grass=[]
  }
  async init(){
    const scene=this.stage.scene,load=new T.TextureLoader()
    const [library,crown,blade,barkN,grasses]=await Promise.all([
      loadModel('woodland'),load.loadAsync(url('textures/distant.png')),
      load.loadAsync(url('textures/blades.png')),tex('bark-n',false),compressed('grass.bin')
    ])
    const alpha=map=>{
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=4
      return {map,side:T.DoubleSide,alphaTest:.405,alphaToCoverage:true,vertexColors:true}
    }
    const leaves=library.getObjectByName('Tree0Crown').material
    const bark=library.getObjectByName('Tree0Bole').material
    const foliage=new T.MeshStandardNodeMaterial({...alpha(leaves.map),roughness:.89,
      emissive:0x0d1107,emissiveIntensity:.7,color:0xdfefcd})
    const trunks=new T.MeshStandardNodeMaterial({map:bark.map,normalMap:barkN,roughness:.97,
      normalScale:new T.Vector2(.47,.47),vertexColors:true})
    foliage.positionNode=this.stage.wind.sway(10,.228,.109,1.08)
    trunks.positionNode=this.stage.wind.sway(10,.228,.022,1.08)
    const imp=new T.MeshBasicMaterial({...alpha(crown),alphaTest:.35})
    const grassMat=new T.MeshBasicNodeMaterial({...alpha(blade),alphaTest:.29})
    grassMat.positionNode=this.stage.wind.sway(1,.167,.234)
    this.imp=imp;this.grassMat=grassMat
    for(let i=0;i<4;i++){
      const branch=(prefix,suffix)=>library.getObjectByName(prefix+i+suffix).geometry
      const part=(...args)=>{const m=makeInstances(scene,...args);this.parts.push(m);return m}
      const high=[part(branch('Tree','Bole'),trunks,96,true),part(branch('Tree','Crown'),foliage,96,true)]
      const medium=[part(branch('Grove','Bole'),trunks,375,false),part(branch('Grove','Crown'),foliage,375,false)]
      const low=[part(crossed(i),imp,8500,false,false)]
      this.entries.push([high,medium,low])
      this.grass.push(part(crossed(i,true),grassMat,3000,false,false))
    }
    const rng=random(),mat=new T.Matrix4(),color=new T.Color()
    const cells=new Map()
    const insert=(x,z,item)=>{
      const key=Math.floor(x/80)+Math.floor(z/80)*1000
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(item)
    }
    this.cells=cells
    for(const [x,z,y,h,r,kind] of this.net.map.trees){
      const shape=kind===4?0:kind===5?3:kind
      const v=paint[kind]
      color.setRGB(...v).multiplyScalar(.82+rng()*.39)
      mat.makeRotationY(rng()*6.283)
      const w=r/3.15
      mat.scale(new T.Vector3(w,h*.10,w*(.9+.20*rng())))
      mat.setPosition(x,y-.05,z)
      insert(x,z,{x,z,shape,mat:mat.clone(),color:color.clone(),h})
    }
    const raw=new Float32Array(grasses)
    this.grasses=raw
    this.grassCells=new Map()
    for(let j=0;j<raw.length;j+=5){
      const key=Math.floor(raw[j]/32)+Math.floor(raw[j+2]/32)*1000
      let arr=this.grassCells.get(key)
      if(!arr){arr=[];this.grassCells.set(key,arr)}
      arr.push(j)
    }
  }
  update(focus){
    const {x,z}=focus
    this.imp.color.copy(dark).multiplyScalar((1-this.stage.hour*.87)*(1-this.stage.rain*.37))
    this.grassMat.color.setScalar((1-this.stage.hour*.88)*(1-this.stage.rain*.27))
    if((x-this.lastX)**2+(z-this.lastZ)**2<6**2)return
    this.lastX=x;this.lastZ=z
    const small=this.stage.quality==='performance'
    const near=small?38:61,mid=small?129:198,far=small?750:1340
    const count=(far/80|0)+1
    for(const obj of this.parts)obj.count=0
    for(let j=-count;j<=count;j++)for(let i=-count;i<=count;i++){
      const cell=this.cells.get((Math.floor(z/80)+j)*1000+Math.floor(x/80)+i)
      if(!cell)continue
      for(const row of cell){
        const dist=(row.x-x)**2+(row.z-z)**2
        if(dist>far*far)continue
        let lod=dist<near*near?0:dist<mid*mid?1:2
        const options=this.entries[row.shape]
        while(lod<2 && options[lod][0].count===options[lod][0].instanceMatrix.count)lod++
        for(const mesh of options[lod]){
          if(mesh.count>=mesh.instanceMatrix.count)continue
          mesh.setMatrixAt(mesh.count,row.mat)
          mesh.setColorAt(mesh.count++,row.color)
        }
      }
    }
    const raw=this.grasses,mat=new T.Matrix4(),v=new T.Vector3(),color=new T.Color()
    const reach=small?52:92
    for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
      const cell=this.grassCells.get((Math.floor(z/32)+j)*1000+Math.floor(x/32)+i)
      if(!cell)continue
      for(const k of cell){
        const gx=raw[k],gz=raw[k+2],h=raw[k+3],variant=raw[k+4]
        const d=Math.hypot(gx-x,gz-z)
        const mesh=this.grass[variant]
        if(d>reach||mesh.count>=mesh.instanceMatrix.count)continue
        mat.makeRotationY(k*7.33)
        mat.scale(v.set(1.38,h*clamp((reach-d)/12,.1,1),1.38))
        mat.setPosition(gx,raw[k+1],gz)
        mesh.setMatrixAt(mesh.count,mat)
        mesh.setColorAt(mesh.count++,color.setScalar(.71+.24*Math.cos(k*11.59)))
      }
    }
    for(const m of this.parts){
      m.visible=!!m.count
      if(!m.visible)continue
      m.instanceMatrix.needsUpdate=true
      m.instanceColor.needsUpdate=true
    }
  }
}
