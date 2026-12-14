import * as T from 'three/webgpu'
import {normalViewGeometry} from 'three/tsl'
import {loadModel,compressed,tex} from './assets.js'
import {clamp} from './math.js'
import {crownTiles,GroundLayer,sprays} from './thicket.js'

const palette=[[.944,.98,.916],[.86,.94,.87],[.832,.894,.938],[.947,.965,.76],[.712,.813,.795]]
const bladeTint=[[.93,.908,.749],[.882,.936,.914],[.997,1.006,.913],[.789,.947,.786]]
const brushTint=[[.85,.888,.66],[.688,.781,.71],[1.036,.947,.608]]
const mat4=new T.Matrix4(),dim=new T.Vector3(),color=new T.Color()
function write(m,x,y,z,yaw,w,h,depth,tint,k){
  if(m.count===m.instanceMatrix.count)return false
  mat4.makeRotationY(yaw)
  mat4.scale(dim.set(w,h,depth))
  mat4.setPosition(x,y,z)
  m.setMatrixAt(m.count,mat4)
  m.setColorAt(m.count++,color.setRGB(tint[0]*k,tint[1]*k,tint[2]*k))
  return true
}
function finish(m){
  m.visible=m.count>0
  if(!m.visible)return
  for(const a of [m.instanceMatrix,m.instanceColor]){
    a.clearUpdateRanges()
    a.addUpdateRange(0,m.count*a.itemSize)
    a.needsUpdate=true
  }
}
function bounds(geometry){
  geometry.computeBoundingBox()
  const b=geometry.boundingBox
  return {r:(b.max.x-b.min.x+b.max.z-b.min.z)*.25,h:b.max.y}
}
export class Woodland {
  constructor(stage,net){
    this.stage=stage;this.net=net
    this.lastX=Infinity;this.lastZ=Infinity
    this.parts=[];this.entries=[];this.brush=[];this.grass=[]
    this.cells=new Map();this.lots=[]
  }
  batch(geo,material,size,shadow=false,receive=true){
    const m=new T.InstancedMesh(geo,material,size)
    m.name='Lisière · '+(geo.name||material.name)
    m.matrixAutoUpdate=false;m.frustumCulled=false
    m.castShadow=shadow;m.receiveShadow=receive
    m.setColorAt(0,new T.Color())
    // finish() marks the changed prefix. DynamicDrawUsage would upload
    // the entire reserved capacity even between district changes.
    m.count=0;m.visible=false
    this.stage.scene.add(m);this.parts.push(m)
    return m
  }
  async init(){
    const [library,crown,blade,barkN,grasses,shrubs]=await Promise.all([
      loadModel('woodland'),tex('bocage',true,false),
      tex('graminees',true,false),tex('bark-n',false),compressed('meadow.bin'),compressed('coppice.bin')
    ])
    const alpha=map=>{
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=4
      return {map,side:T.DoubleSide,alphaTest:.395,alphaToCoverage:true,vertexColors:true}
    }
    const leaves=library.getObjectByName('Tree0Crown').material
    const bark=library.getObjectByName('Tree0Bole').material
    const foliage=this.foliage=new T.MeshStandardNodeMaterial({...alpha(leaves.map),roughness:.89,
      emissive:0x10160c,emissiveIntensity:.57,color:0xdfebdb})
    const trunks=new T.MeshStandardNodeMaterial({map:bark.map,normalMap:barkN,roughness:.97,
      normalScale:new T.Vector2(.47,.47),vertexColors:true})
    foliage.positionNode=this.stage.wind.sway(10,.194,.081,1.08)
    trunks.positionNode=this.stage.wind.sway(10,.194,.022,1.08)
    const imp=this.imp=new T.MeshBasicNodeMaterial({...alpha(crown),alphaTest:.30})
    const thorns=this.thorns=new T.MeshStandardNodeMaterial({...alpha(leaves.map),roughness:.889,
      emissive:0x111705,emissiveIntensity:.47,color:0xc9daa2})
    thorns.positionNode=this.stage.wind.sway(1,.123,.22)
    const grassMat=this.grassMat=new T.MeshLambertNodeMaterial({...alpha(blade),alphaTest:.273,
      name:'Graminées · prairies',emissive:0x121608,emissiveIntensity:.72})
    // Upward patch normals stay lit on both sides of the crossed blades.
    grassMat.normalNode=normalViewGeometry
    grassMat.positionNode=this.stage.wind.sway(1,.153,.211)
    for(let i=0;i<5;i++){
      const branch=(prefix,suffix)=>library.getObjectByName(prefix+i+suffix).geometry
      const tier=(name,count,cast)=>{
        const crown=branch(name,'Crown')
        return {stem:this.batch(branch(name,'Bole'),trunks,count,cast),leaves:this.batch(crown,foliage,count,cast),...bounds(crown)}
      }
      this.entries.push([tier('Tree',88,true),tier('Grove',875,false)])
      if(i<4)this.grass.push(this.batch(sprays(i,true),grassMat,3750,false))
      if(i<3)this.brush.push([this.batch(branch('Brush','Foliage'),thorns,165,true),this.batch(sprays(i,false),imp,2300,false,false)])
    }
    this.far=crownTiles(this.stage,this.net.map.trees,crown,palette)
    const {cells}=this
    const rows=this.net.map.trees
    for(let i=0;i<rows.length;i++){
      const a=rows[i]
      const key=Math.floor(a[0]/48)+Math.floor(a[1]/48)*512
      let ids=cells.get(key)
      if(!ids)cells.set(key,ids=[])
      ids.push(i)
    }
    this.meadow=new GroundLayer(grasses,this.net.extent)
    this.coppice=new GroundLayer(shrubs,this.net.extent)
  }
  update(focus){
    const {x,z}=focus,{quality,hour,dusk,rain}=this.stage
    const dimmer=1-.92*hour
    this.imp.color.setRGB(.62+.118*dusk,.608-.094*dusk,.584-.156*dusk).multiplyScalar(dimmer*(1-rain*.431))
    this.grassMat.emissiveIntensity=.57*dimmer
    this.foliage.emissiveIntensity=.64*dimmer
    this.thorns.emissiveIntensity=.46*dimmer
    const low=quality==='performance',ultra=quality==='ultra'
    const near=low?24:ultra?56:36,mid=low?92:ultra?174:127,far=low?1080:ultra?2100:1650
    this.far(focus,mid,far)
    if((x-this.lastX)**2+(z-this.lastZ)**2<3.96**2&&quality===this.quality)return
    this.lastX=x;this.lastZ=z;this.quality=quality
    for(const obj of this.parts)obj.count=0
    const reach=Math.ceil(mid/48),trees=this.net.map.trees
    const u=Math.floor(x/48),v=Math.floor(z/48),lots=this.lots
    lots.length=0
    for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++){
      const cell=this.cells.get((v+j)*512+(u+i))
      if(!cell)continue
      for(const id of cell){
        const row=trees[id]
        const d=(row[0]-x)**2+(row[1]-z)**2
        if(d>mid*mid)continue
        lots.push([d,id])
      }
    }
    lots.sort((a,b)=>a[0]-b[0])
    for(const [d,id] of lots){
      const [x,z,y,h,r,kind]=trees[id]
      const shape=kind===5?3:kind
      let tree=this.entries[shape][d<near*near?0:1]
      if(tree.leaves.count>=tree.leaves.instanceMatrix.count)tree=this.entries[shape][1]
      const angle=id*2.399963,shade=.771+.16*Math.sin(x*13.13+z*28.69)
      const w=r/tree.r,depth=w*(.94+.08*Math.cos(x*16.36+z))
      const sy=h/tree.h,paint=palette[shape]
      write(tree.stem,x,y-.02,z,angle,w,sy,depth,paint,shade)
      write(tree.leaves,x,y-.02,z,angle,w,sy,depth,paint,shade)
    }
    const under=low?17:ultra?38:26,outer=low?93:ultra?194:149
    this.coppice.visit(focus,outer,(x,y,z,h,r,style,b,d,id)=>{
      const [near,far]=this.brush[style]
      const use=d<under*under&&near.count<near.instanceMatrix.count
      const m=use?near:far
      const scale=clamp((outer-Math.sqrt(d))*.062,0,1)
      const size=r*(use?.91:1.04)
      write(m,x,y-.062,z,id*.568,size,h*scale*(use?.945:1.053),size,brushTint[style],b)
    })
    const grasses=low?36:ultra?79:55
    this.meadow.visit(focus,grasses,(x,y,z,h,r,style,b,d,id)=>{
      const fade=clamp((grasses-Math.sqrt(d))*.092,.015,1)
      write(this.grass[style],x,y-.006,z,id*.41,r,h*fade,r,bladeTint[style],b)
    })
    for(const m of this.parts)finish(m)
  }
}
