import * as T from 'three/webgpu'
import {attribute,context,float,normalViewGeometry} from 'three/tsl'
import {loadModel,compressed,tex} from './assets.js'
import {clamp} from './math.js'
import {brushHeight,crownTiles,FADE,GroundLayer,MARGIN,sprays,treeForm} from './thicket.js'
import {PlantLight,canopyNormals,shadeLeaves} from './foliage-shading.js'
import {bakeImpostors,brushQuad,octahedralImpostor} from './impostor-craft.js'
import {Topiary,dressTree,shadeBark,needleAtlas,softCuticle} from './foliage-craft.js'
import {Grass} from './grass.js'
import {dressCivicPlanting} from './planting.js'
import {STREET_LAYER} from './survey.js'

const palette=[[.944,.98,.916],[.86,.94,.87],[.832,.894,.938],[.947,.965,.76],[.712,.813,.795]]
// Estimated summer pigments for spreading oak, poplar, willow, ash and pine.
// Keep blue below green throughout: the skylight already cools the shade,
// and a glaucous willow on top of it reads as chalk against the oaks.
export const summer=[[.918,.94,.67],[.91,.985,.79],[.86,.965,.79],[.88,.925,.70],[.70,.83,.72]]
const barkTint=[1,1,1]
const bladeTint=[[.93,.908,.749],[.882,.936,.914],[.997,1.006,.913],[.789,.947,.786]]
const brushTint=[[.85,.888,.66],[.688,.781,.71],[1.036,.947,.608]]
const form={}
const byDistance=(a,b)=>a.d-b.d

// Keep survey IDs, roots, collision and acoustic radii intact. Pass the
// same adjusted dimensions to tile culling, the atlas and both mesh tiers.
export function treeSizes(trees){
  return {length:trees.length,at(id,out=[]){
    const row=trees.at(id,out)
    if(row!==out)for(let i=0;i<6;i++)out[i]=row[i]
    const [x,z]=out
    const stand=Math.sin(.047*x+.031*z)
    const leader=Math.sin(x*2.37-z*5.19+id*.43)
    const crown=Math.cos(z*3.13+x*4.79)
    out[3]*=1+.113*leader+.049*stand
    out[4]*=1+.132*crown-.057*leader
    return out
  }}
}

// Pivot Painter. Blender writes point attributes in nursery metres. Combine
// both joints with their flex and the existing UV/shell in one vertex slot.
// Four geometry buffers + matrix, instance colour and plantRange = seven.
export function packJoints(g){
  const {position,uv,leafShell,_pivot,_fork,_flex}=g.attributes
  const buffer=new T.InterleavedBuffer(new Float32Array(position.count*(leafShell?11:10)),leafShell?11:10)
  const field=(size,offset)=>new T.InterleavedBufferAttribute(buffer,size,offset)
  const primary=field(4,0),secondary=field(4,4),texcoord=field(2,8),shell=leafShell&&field(1,10)
  for(let i=0;i<position.count;i++){
    primary.setXYZW(i,_pivot.getX(i),_pivot.getY(i),_pivot.getZ(i),_flex.getX(i))
    secondary.setXYZW(i,_fork.getX(i),_fork.getY(i),_fork.getZ(i),_flex.getY(i))
    texcoord.setXY(i,uv.getX(i),uv.getY(i))
    if(shell)shell.setX(i,leafShell.getX(i))
  }
  g.setAttribute('branchPivot',primary).setAttribute('twigPivot',secondary).setAttribute('uv',texcoord)
  if(shell)g.setAttribute('leafShell',shell)
  g.deleteAttribute('_pivot').deleteAttribute('_fork').deleteAttribute('_flex')
}
function write(m,x,y,z,yaw,w,h,depth,tint,k,start,end,warmth=0){
  if(m.count===m.instanceMatrix.count)return false
  // These instance matrices start as identities and only ever yaw.
  const i=m.count++,offset=16*i,a=m.instanceMatrix.array
  const c=Math.cos(yaw),s=Math.sin(yaw)
  a[offset]=c*w;a[offset+2]=-s*w;a[offset+5]=h
  a[offset+8]=s*depth;a[offset+10]=c*depth
  a[offset+12]=x;a[offset+13]=y;a[offset+14]=z
  m.geometry.attributes.plantRange?.setXYZW(i,x,z,start,end)
  m.instanceColor.setXYZ(i,tint[0]*k*(1+warmth),tint[1]*k,tint[2]*k*(1-warmth))
  return true
}
// The interiors of overlapping sprays can reject hidden lighting before
// the colour pass. Share coverage, wind, LOD and live instance buffers.
// Inset the cutout and push depth away from the eye so a rounding difference
// cannot reject the visible leaf. The original colour pass owns every edge.
export function canopyDepth(district,foliage,thorns,shoots){
  const materials=new Map()
  for(const source of district){
    const m=source.material
    if(m!==foliage&&m!==thorns&&m!==shoots)continue
    if(!materials.has(m)){
      const depth=new T.MeshBasicNodeMaterial({side:m.side,fog:false,colorWrite:false,
        vertexColors:m.vertexColors,alphaTest:m.alphaTest+.035,alphaToCoverage:true,
        polygonOffset:true,polygonOffsetUnits:16})
      // Both vertex programs must agree on clip position, including on Metal.
      depth.contextNode=m.contextNode=context({...m.contextNode?.value,invariant:true})
      depth.positionNode=m.positionNode
      depth.colorNode=m.colorNode
      depth.maskNode=m.maskNode
      materials.set(m,depth)
    }
    const mesh=new T.InstancedMesh(source.geometry,materials.get(m),0)
    mesh.name='Feuillage · profondeur'
    mesh.instanceMatrix=source.instanceMatrix
    mesh.instanceColor=source.instanceColor
    mesh.count=source.count
    mesh.matrixAutoUpdate=false
    mesh.layers.set(STREET_LAYER)
    mesh.renderOrder=-.25
    mesh.intersectsFrustum=f=>source.material===m&&m.visible&&
      (!source.frustumCulled||source.intersectsFrustum(f))
    source.add(mesh)
    source.canopyDepth=mesh
  }
}

function finish(m){
  m.visible=m.count>0
  if(m.canopyDepth)m.canopyDepth.count=m.count
  if(!m.visible)return
  for(const a of [m.instanceMatrix,m.instanceColor,m.geometry.attributes.plantRange]){
    if(!a)continue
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
function plantTree(tree,row,id,paint,start,end){
  const {x,z,base,yaw,w,sy,depth,shade,warmth}=treeForm(row,id,tree,form)
  const lit=!!tree.leaves.geometry.attributes.leafShell
  // Match the root-dependent rotation in octahedralImpostor.
  const spin=lit?yaw+.86*Math.sin(x*.71+z*1.77):yaw
  write(tree.stem,x,base,z,spin,w,sy,depth,lit?barkTint:paint,lit?.82+.21*shade:shade,start,end)
  write(tree.leaves,x,base,z,spin,w,sy,depth,paint,shade,start,end,lit?warmth:0)
}

// Keep both tiers resident throughout the blend, even when the focus moves
// almost four metres between district updates. Negative entry = fully in.
function transition(limit,lit,start){
  const end=start+2*FADE
  return {end,start,near2:lit?(end+MARGIN)**2:limit**2,far2:lit?(start-MARGIN)**2:limit**2}
}
export class Woodland {
  constructor(stage,net){
    this.stage=stage;this.net=net
    this.lastX=Infinity;this.lastZ=Infinity
    this.parts=[];this.entries=[];this.brush=[];this.grass=[]
    this.cells=new Map();this.lots=[];this.pool=[];this.treeRow=[]
  }
  batch(geo,material,size,shadow=false,receive=true){
    if(this.far.fadeDetail)geo.setAttribute('plantRange',new T.InstancedBufferAttribute(new Float32Array(size*4),4))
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
  static resources(){
    return Promise.all([loadModel('woodland'),tex('bocage',true,false),
      tex('bark-n',false),compressed('coppice.bin')])
  }
  async init(resources=Woodland.resources()){
    const stage=this.stage,lit=stage.backend==='WebGPU'
    const [[library,crown,barkN,shrubs],blade,grasses]=await Promise.all([
      resources,!lit&&tex('graminees',true,false),!lit&&compressed('meadow.bin')
    ])
    const alpha=map=>{
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=4
      return {map,side:T.DoubleSide,alphaTest:.395,alphaToCoverage:true,vertexColors:true}
    }
    const leaves=library.getObjectByName('Tree0Crown').material
    const bark=library.getObjectByName('Tree0Bole').material
    this.tones=lit?summer:palette
    const atlasMap=lit?needleAtlas(leaves.map):leaves.map
    const foliage=this.foliage=new T.MeshStandardNodeMaterial({...alpha(atlasMap),roughness:.89,
      ...(lit?{color:0xf0f7ec,alphaTest:.485}:{emissive:0x10160c,emissiveIntensity:.57,color:0xdfebdb})})
    const trunks=new T.MeshStandardNodeMaterial({map:bark.map,normalMap:barkN,roughness:.97,
      normalScale:new T.Vector2(.47,.47),vertexColors:true})
    const shell=lit?attribute('leafShell','float'):null
    foliage.positionNode=stage.wind.sway(10,.194,.081,1.08,shell,lit)
    trunks.positionNode=stage.wind.sway(10,.194,.022,1.08,lit?float(0):null,lit)
    const thorns=this.thorns=new T.MeshStandardNodeMaterial({...alpha(atlasMap),roughness:.889,
      ...(lit?{color:0xd9e8c3}:{emissive:0x111705,emissiveIntensity:.47,color:0xc9daa2})})
    thorns.positionNode=stage.wind.sway(1,.123,.22,0,shell)
    if(lit){
      // Riverbank brambles clone the same remapped brush UVs.
      this.sprays=atlasMap
      library.traverse(mesh=>{
        if(!mesh.isMesh||mesh.name.endsWith('Bole'))return
        const {uv}=mesh.geometry.attributes,pine=mesh.name.endsWith('4Crown')
        for(let i=0;i<uv.count;i++){
          const x=uv.getX(i)
          uv.setX(i,(pine?1+(x%.5):x)*2/3)
        }
      })
      const species=[]
      for(let i=0;i<5;i++){
        const crown=library.getObjectByName('Tree'+i+'Crown').geometry
        const bole=library.getObjectByName('Tree'+i+'Bole').geometry
        dressTree(crown,bole,i)
        canopyNormals(crown)
        species.push({meshes:[crown,bole],tint:foliage.color,...bounds(crown)})
      }
      for(let i=0;i<3;i++){
        const bush=library.getObjectByName('Brush'+i+'Foliage').geometry
        // Shape the actual nursery sprays before baking. The impostor
        // and the live mesh then share a rounded, asymmetric shoulder.
        const p=bush.attributes.position
        for(let j=0;j<p.count;j++){
          const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
          const rim=Math.min(1,x*x+z*z)
          p.setY(j,y+Math.max(0,y-.28)*(.082-.37*rim+.055*Math.sin(x*5+z*3+i)))
        }
        canopyNormals(bush)
        species.push({meshes:[bush],tint:thorns.color})
      }
      this.atlas=bakeImpostors(stage.renderer,species,atlasMap,bark.map)
    }
    const rows=this.rows=lit?treeSizes(this.net.map.trees):this.net.map.trees
    this.far=crownTiles(stage,rows,crown,this.tones,this.atlas)
    const imp=this.imp=lit?octahedralImpostor(stage,this.atlas,null,true)
      :new T.MeshBasicNodeMaterial({...alpha(crown),alphaTest:.30})
    if(lit){
      // Coachwork reads this map directly for its tiny paint cubemap.
      // The brush colorNode samples only the octahedral textures.
      imp.map=crown
      imp.name='Bois · taillis'
      stage.rasters=await stage.rasterJob
      shadeBark(stage,trunks)
      trunks.setupLightingModel=()=>new PlantLight()
      softCuticle(shadeLeaves(stage,foliage,shell,.072,true),.62,.30)
      softCuticle(shadeLeaves(stage,thorns),.7,.45)
      for(const m of [foliage,trunks,thorns,imp])this.far.fadeDetail(m,m===foliage||m===thorns)
    }else{
      const grassMat=this.grassMat=new T.MeshLambertNodeMaterial({...alpha(blade),alphaTest:.273,
        name:'Graminées · prairies',emissive:0x121608,emissiveIntensity:.72})
      grassMat.normalNode=normalViewGeometry
      grassMat.positionNode=this.stage.wind.sway(1,.153,.211)
      this.meadow=new GroundLayer(grasses,this.net.extent)
    }
    for(let i=0;i<5;i++){
      const branch=(prefix,suffix)=>library.getObjectByName(prefix+i+suffix).geometry
      const tier=(name,count,cast)=>{
        const crown=branch(name,'Crown'),bole=branch(name,'Bole')
        if(lit&&name==='Grove'){
          dressTree(crown,bole,i,true)
          canopyNormals(crown,false,true)
        }
        if(lit){packJoints(crown);packJoints(bole)}
        return {stem:this.batch(bole,trunks,count,cast),leaves:this.batch(crown,foliage,count,cast),...bounds(crown)}
      }
      this.entries.push([tier('Tree',88,true),tier('Grove',875,false)])
      if(!lit&&i<4)this.grass.push(this.batch(sprays(i,true),this.grassMat,3750,false))
      if(i<3){
        const bush=branch('Brush','Foliage'),proxy=lit?brushQuad(this.atlas,i):sprays(i,false)
        const near=this.batch(bush,thorns,165,true),far=this.batch(proxy,imp,2300,false,false)
        if(lit)far.renderOrder=.25
        this.brush.push([near,far])
      }
    }
    const {cells}=this
    for(let i=0;i<rows.length;i++){
      const a=rows.at(i,this.treeRow)
      const key=Math.floor(a[0]/48)+Math.floor(a[1]/48)*512
      let ids=cells.get(key)
      if(!ids)cells.set(key,ids=[])
      ids.push(i)
    }
    this.coppice=new GroundLayer(shrubs,this.net.extent)
    this.district=this.parts.slice()
  }
  groundCover(){
    this.civic=dressCivicPlanting(this.stage)
    // Both nurseries have finished loading before the reflection and
    // instance-view lists are frozen. Reuse the boxwood atlas if present.
    const shoots=this.stage.plants?.whorls??shadeLeaves(this.stage,new T.MeshStandardNodeMaterial({
      map:this.sprays,vertexColors:true,side:T.DoubleSide,alphaTest:.39,alphaToCoverage:true
    }))
    this.topiary=new Topiary(this,shoots)
    this.district.push(this.topiary.mesh)
    if(this.stage.renderer.reversedDepthBuffer)canopyDepth(this.district,this.foliage,this.thorns,shoots)
    this.cover=new Grass(this.stage,this.net)
    this.parts.push(...this.cover.parts)
  }
  update(focus,stream=false){
    const {x,z}=focus,{quality,hour,dusk,rain}=this.stage
    const lit=this.stage.backend==='WebGPU'
    const rebuild=(x-this.lastX)**2+(z-this.lastZ)**2>=3.96**2||quality!==this.quality
    if(lit){
      this.cover?.update(focus,stream,rebuild||this.stage.budget?.granted>=0)
      this.topiary.focus.value.set(x,z)
    }else{
      const dimmer=1-.92*hour
      this.imp.color.setRGB(.62+.118*dusk,.608-.094*dusk,.584-.156*dusk).multiplyScalar(dimmer*(1-rain*.431))
      this.grassMat.emissiveIntensity=.57*dimmer
      this.foliage.emissiveIntensity=.64*dimmer
      this.thorns.emissiveIntensity=.46*dimmer
    }
    const low=quality==='performance',ultra=quality==='ultra'
    const near=low?24:ultra?56:36,mid=low?92:ultra?174:127,far=low?1080:ultra?2100:1650
    const under=low?17:ultra?38:26,outer=low?93:ultra?194:149
    this.far(focus,mid,far)
    if(!rebuild)return
    this.lastX=x;this.lastZ=z;this.quality=quality
    for(const obj of this.district)obj.count=0
    this.topiary?.update(focus)
    const reach=Math.ceil(mid/48),trees=this.rows
    const u=Math.floor(x/48),v=Math.floor(z/48),lots=this.lots
    let used=0
    for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++){
      const cell=this.cells.get((v+j)*512+(u+i))
      if(!cell)continue
      for(const id of cell){
        const row=trees.at(id,this.treeRow)
        const d=(row[0]-x)**2+(row[1]-z)**2
        if(d>mid*mid)continue
        const lot=this.pool[used]??={d:NaN,id:0}
        lot.d=d;lot.id=id
        lots[used++]=lot
      }
    }
    lots.length=used
    lots.sort(byDistance)
    const band=transition(near,lit,near-2*FADE+3)
    for(const {d,id} of lots){
      const row=trees.at(id,this.treeRow),kind=row[5]
      const shape=kind===5?3:kind
      const [tree,grove]=this.entries[shape],paint=this.tones[shape]
      const use=d<band.near2&&tree.leaves.count<tree.leaves.instanceMatrix.count
      if(use)plantTree(tree,row,id,paint,-FADE,band.end)
      if(!use||d>band.far2)plantTree(grove,row,id,paint,use?band.start:-FADE,mid-MARGIN)
    }
    // Keep the full spray silhouette through the roadside band. A flat
    // substitute against a rendered wall is conspicuous at close range.
    const shrubs=transition(under,lit,under)
    this.coppice.visit(focus,outer,(x,y,z,h,r,style,b,d,id)=>{
      if(lit)h=brushHeight(x,z,h,r)
      const [near,far]=this.brush[style]
      const use=d<shrubs.near2&&near.count<near.instanceMatrix.count
      if(use)write(near,x,y-.062,z,id*.568,r*.91,h*.945,r*.91,brushTint[style],b,-FADE,shrubs.end)
      if(!use||d>shrubs.far2){
        const height=lit ? .945 : clamp((outer-Math.sqrt(d))*.062,0,1)*1.053
        const width=r*(lit ? .91 : 1.04)
        write(far,x,y-.062,z,id*.568,width,h*height,width,brushTint[style],b,use?shrubs.start:-FADE,outer-MARGIN)
      }
    })
    const grasses=low?36:ultra?79:55
    this.meadow?.visit(focus,grasses,(x,y,z,h,r,style,b,d,id)=>{
      const fade=clamp((grasses-Math.sqrt(d))*.092,.015,1)
      write(this.grass[style],x,y-.006,z,id*.41,r,h*fade,r,bladeTint[style],b,-FADE,grasses-MARGIN)
    })
    for(const m of this.district)finish(m)
  }
}
