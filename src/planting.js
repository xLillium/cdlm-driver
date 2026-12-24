import * as T from 'three/webgpu'
import {Fn,attribute,bool,float,materialColor,mix,smoothstep,texture,uv,vec2,vec3,vec4} from 'three/tsl'
import {loadModel,compressed} from './assets.js'
import {District} from './instances.js'
import {clamp,mix as lerp,random,smooth,TAU} from './math.js'
import {canopyNormals,shadeLeaves} from './foliage-shading.js'
import {Shoots,nursery,shadeInterior,softCuticle} from './foliage-craft.js'
import {SUN_LAYER,boundSurveyMesh} from './shadows.js'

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
function fineShoots(stage,mat,cedar=null,whorls=false,civic=null){
  // The shadow pass multiplies map alpha by colorNode alpha. Own the
  // cutout here so that it sees exactly the same silhouette as the street.
  const original=texture(mat.map).bias(-.32).mul(vec4(materialColor,1))
  mat.map=null
  mat.colorNode=Fn(()=>{
    // Keep the veined, broad leaf tile on short terminal shoots.
    const fine=cedar?float(1):attribute('leafTraits','vec2').x.oneMinus()
    const conifer=cedar??(whorls?attribute('plantRange','vec4').w.lessThan(0).select(1,0):float(0))
    const tile=uv().x.greaterThan(.5).select(.005,.505)
    const row=civic?civic.x.mul(.5).add(.005):.005
    const origin=mix(vec2(tile,row),vec2(1.005,tile),conifer)
    const coords=uv().mul(2).fract().mul(.49).add(origin).mul(vec2(2/3,1))
    const tuft=texture(stage.woodland.sprays,coords).bias(-.42)
    const tint=mix(original.rgb,tuft.rgb.mul(mix(vec3(1),vec3(.62,.85,1.21),conifer)),civic?conifer.mul(.68).max(civic.y.mul(.5)).add(.32):conifer.mul(.68).add(.32))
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
  const branch=new Float32Array(position.count*4),p=new T.Vector3(),n=new T.Vector3()
  const [a,b]=cedars
  const d=([x,z])=>(p.x-x)**2+(p.z-z)**2
  // The rebuilt crowns bring their own rounded normals and their depth in
  // the foliage, packed in the top tenth of the unused vertex alpha. The
  // upper half of that range selects the narrow olive leaf.
  for(let i=0;i<position.count;i++){
    const alpha=color.getW(i),olive=alpha>=.95
    branch[i*4+1]=alpha<1?clamp((alpha-(olive?.95:.9))*20,0,1):core?.53:.93
    if(alpha<1){branch[i*4+2]=Number(olive);branch[i*4+3]=1}
  }
  if(!core){
    // The small non-cedar shoots carry flat, often downward normals.
    // Bend them into the upper hemisphere before adding the leaf relief.
    for(let i=0;i<position.count;i++){
      if(color.getW(i)<1){color.setW(i,1);continue}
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
      if(branch[i*4]||color.getZ(i)<color.getY(i)*1.04||color.getY(i)<color.getX(i)*1.01)continue
      // Architecture is packed in world coordinates. Detail positions
      // still use the site's local frame, but their normals are world space.
      branch[i*4]=1
      if(core)continue
      p.fromBufferAttribute(position,i).applyMatrix4(tile.obj.matrixWorld)
      const [x,z]=d(a)<d(b)?a:b
      n.set(p.x-x,1.26,p.z-z).normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
    }
  }
  return new T.BufferAttribute(branch,4)
}

// Five hands of the same municipal pruner. Each row is the number of
// scaffold limbs, crown radius, height of the knuckles over the fork,
// lobe size, the lean of the leader and the arc left open by the cut.
export const plazaForms=[
  {name:'boule',limbs:6,reach:1.18,rise:.98,lobe:.84,crown:2,lean:.09,gap:0,tint:[.70,.80,.40]},
  {name:'parasol',limbs:7,reach:1.46,rise:.66,lobe:.76,crown:3,lean:.12,gap:0,tint:[.83,.84,.37]},
  {name:'têtard',limbs:5,reach:1.02,rise:1.21,lobe:.79,crown:2,lean:.20,gap:.55,tint:[.57,.75,.40]},
  {name:'drapeau',limbs:6,reach:1.24,rise:.88,lobe:.81,crown:2,lean:.46,gap:1.05,tint:[.76,.79,.34]},
  {name:'gobelet',limbs:6,reach:1.38,rise:1.12,lobe:.73,crown:0,lean:.06,gap:.38,tint:[.64,.80,.46]}
]
// The two olives beside the beds: many low stems with their skirts on the soil.
export const oliveForm={name:'olivier',limbs:9,reach:.42,rise:.93,lobe:.37,crown:3,lean:.07,gap:0,tint:[.74,.80,.47],shrub:true,narrow:true}
// Dwarf shrubs along the lawns, sheared low in the export.
export const moundForm={name:'massif',limbs:7,reach:.27,rise:.28,lobe:.235,crown:2,lean:.04,gap:0,tint:[.71,.82,.37],shrub:true,low:true}

// Limbs, knuckles and overlapping leaf lobes in the frame of one trunk.
// Every tier is derived from this skeleton, so the silhouettes agree.
export function pollard(form,seed){
  const rng=random(seed),{limbs,reach,rise,lobe,crown,lean,gap,shrub}=form
  const turn=rng()*TAU,open=turn+Math.PI
  const lobes=[],wood=[]
  const add=(x,y,z,s)=>lobes.push({x,y,z,a:s*(.94+.17*rng()),b:s*(shrub?.92+.2*rng():.78+.17*rng())})
  for(let i=0;i<limbs;i++){
    const t=(i+.5+(rng()-.5)*.5)/limbs
    const phi=open+gap*.5+t*(TAU-gap)
    const low=i%2,r=reach*(low?1.05:.79)*(.88+.25*rng())
    const y=rise*(shrub?[.24,.66,1.0][i%3]:low?.70:1.04)*(.91+.18*rng())
    const x=r*Math.cos(phi)+lean*Math.cos(turn),z=r*Math.sin(phi)+lean*Math.sin(turn)
    add(x,y,z,lobe*(low?1:.92)*(.89+.24*rng()))
    wood.push({phi,x,y,z,r:shrub?.013:.062+.016*rng()})
  }
  for(let i=0;i<crown;i++){
    const phi=turn+i*TAU/crown+rng()*.6,r=reach*.36*(.5+rng())
    const x=r*Math.cos(phi)+lean*1.3*Math.cos(turn),z=r*Math.sin(phi)+lean*1.3*Math.sin(turn)
    const y=rise*(1.33+.2*rng())
    add(x,y,z,lobe*(.86+.19*rng()))
    wood.push({phi,x,y,z,r:shrub?.012:.055})
  }
  return {form,lobes,wood}
}

const position3=new T.Vector3(),normal3=new T.Vector3()
// Visible sprays on the outer face of each lobe. Leave out whatever the
// neighbouring lobes already hide, so the gaps between them stay open.
function leafLobes({form,lobes},at,rng){
  const shoots=new Shoots(),{shrub,tint}=form,p=position3,n=normal3
  const top=Math.max(...lobes.map(l=>l.y+l.b)),foot=Math.min(...lobes.map(l=>l.y-l.b))
  const span=Math.max(...lobes.map(l=>Math.hypot(l.x,l.z)+l.a))
  const tone=.89+.2*rng(),count=form.low?66:shrub?112:62
  for(const l of lobes){
    const hue=rng(),mass=.86+.25*rng()
    for(let i=0;i<count;i++){
      const u=1-2*(i+.5)/count,phi=i*2.399963+rng()*.7,s=Math.sqrt(1-u*u)
      n.set(s*Math.cos(phi),u,s*Math.sin(phi))
      const depth=.73+.33*rng()
      p.set(l.x+n.x*l.a*depth,l.y+n.y*l.b*depth,l.z+n.z*l.a*depth)
      if(shrub&&p.y<.03)continue
      if(lobes.some(q=>q!==l&&((p.x-q.x)**2+(p.z-q.z)**2)/q.a**2+((p.y-q.y)/q.b)**2<.52))continue
      if(!shrub&&u<-.55&&rng()<.55)continue
      const high=clamp((p.y-foot)/(top-foot),0,1)
      const outer=clamp(Math.hypot(p.x,p.z)/span,0,1)
      const facing=.5+.5*(n.x*p.x+n.z*p.z)/(Math.hypot(p.x,p.z)+.05)*s+.24*u
      // Depth under the whole crown, not only below this one lobe.
      const shell=clamp(.29+.35*high+.19*outer+.29*clamp(facing,0,1)*depth,.2,1)
      n.x=n.x*.78+p.x/span*.4;n.z=n.z*.78+p.z/span*.4;n.y=n.y*.72+.06+.1*high
      n.normalize()
      const size=form.low?.14+.10*rng():shrub?.19+.12*rng():.42+.25*rng()
      const value=tone*mass*(.55+.45*shell)*(.82+.33*rng())
      const warm=.13*(hue-.5)+.15*(rng()-.5)+.08*high
      const pigment=[tint[0]*(1+warm),tint[1],tint[2]*(1-1.1*warm)].map(c=>c*value*(shrub?1.02:1.09))
      p.add(at)
      const from=shoots.shell.length
      shoots.add(p,n,(rng()-.5)*2.1,shrub?.35+.95*rng():.14+.96*rng()**1.2,size*(1.02+.22*rng()),size,rng()<(shrub?.5:.41)?0:1,pigment)
      for(let j=from;j<shoots.shell.length;j++)shoots.shell[j]=shell*(shoots.shell[j]===1?1:.69)
    }
  }
  return shoots
}

const ball=new T.IcosahedronGeometry(1,1),nut=new T.IcosahedronGeometry(1,0)
const grain=.61
// Triangles in the four streams of the landmark exports.
class Growth {
  position=[];normal=[];uv=[];color=[];index=[]
  vertex(p,n,u,v,tint,shell=1){
    this.position.push(p.x,p.y,p.z);this.normal.push(n.x,n.y,n.z)
    this.uv.push(u,v);this.color.push(...tint,shell)
    return this.position.length/3-1
  }
  // A closed, softly dented heart behind the sprays of one lobe.
  heart(l,at,scale,tint,rng,shell=1){
    // Dwarf shrubs never show theirs. Twenty faces still seal the shadow.
    const {position:q}=(l.a<.31?nut:ball).attributes,ids=new Map(),p=new T.Vector3(),n=new T.Vector3(),phase=rng()*TAU
    for(let i=0;i<q.count;i++){
      n.fromBufferAttribute(q,i).normalize()
      const key=n.toArray().map(c=>Math.round(c*1000)).join()
      if(!ids.has(key)){
        const k=scale*(1+.13*Math.sin(n.x*5+phase)*Math.cos(n.z*4-n.y*3))
        p.set(l.x+n.x*l.a*k,l.y+n.y*l.b*k,l.z+n.z*l.a*k).add(at)
        const c=.68+.32*clamp(n.y*.5+.5,0,1)
        ids.set(key,this.vertex(p,n,(p.x+p.z*.7)*grain,(p.y+p.z*.3)*grain,tint.map(t=>t*c),shell))
      }
      this.index.push(ids.get(key))
    }
  }
  limb(points,radii,sides,tint){
    const p=new T.Vector3(),n=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),t=new T.Vector3()
    let run=0
    points.forEach((a,k)=>{
      t.subVectors(points[Math.min(k+1,points.length-1)],points[Math.max(k-1,0)]).normalize()
      u.set(t.z,0,-t.x)
      if(u.lengthSq()<1e-4)u.set(1,0,0)
      u.normalize();v.crossVectors(t,u)
      if(k)run+=a.distanceTo(points[k-1])
      for(let j=0;j<=sides;j++){
        const phi=j*TAU/sides
        n.copy(u).multiplyScalar(Math.cos(phi)).addScaledVector(v,Math.sin(phi))
        const i=this.vertex(p.copy(a).addScaledVector(n,radii[k]),n,j/sides*.5,run*.7,tint.map(c=>c*(.78+.22*n.y)))
        if(k&&j)this.index.push(i-sides-2,i-1,i-sides-1,i-sides-1,i-1,i)
      }
    })
  }
}
const bark=[.44,.60,.88]
function branches({form,wood,lobes},fork,growth,rng){
  for(const [i,w] of wood.entries()){
    const end=new T.Vector3(w.x,w.y,w.z).add(fork),l=lobes[i]
    const start=fork.clone();start.y+=form.shrub?.02+.12*rng():-.30*rng()-.05
    // Rise steeply from the fork, then swing out to last winter's knuckle.
    const mid=start.clone().lerp(end,.47)
    mid.y+=form.shrub?-.04:.12-.24*Math.min(1,Math.hypot(w.x,w.z)/1.5)
    mid.x+=(rng()-.5)*.14*form.reach;mid.z+=(rng()-.5)*.14*form.reach
    growth.limb([start,mid,end],[w.r,w.r*.77,w.r*.71],form.shrub?4:6,bark)
    for(let j=0;j<3;j++){
      const a=w.phi+(j-1)*1.03+(rng()-.5)*.5,k=.74+.17*rng()
      const tip=end.clone().add(new T.Vector3(Math.cos(a)*l.a*k,l.b*(.18+.5*rng()),Math.sin(a)*l.a*k))
      growth.limb([end,end.clone().lerp(tip,.5).add(new T.Vector3(0,.05*l.b,0)),tip],[w.r*.64,w.r*.4,w.r*.18],4,bark)
    }
  }
}

// Connected shells of one export, welded across its UV seams.
export function islands(geometry){
  const {position}=geometry.attributes,index=geometry.index.array
  const parent=Array.from({length:position.count},(_,i)=>i),seen=new Map()
  const root=i=>{
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  for(let i=0;i<position.count;i++){
    const key=[position.getX(i),position.getY(i),position.getZ(i)].map(c=>Math.round(c*1e4)).join()
    if(seen.has(key))parent[root(i)]=root(seen.get(key))
    else seen.set(key,i)
  }
  for(let i=0;i<index.length;i+=3){
    parent[root(index[i])]=root(index[i+1])
    parent[root(index[i+1])]=root(index[i+2])
  }
  const parts=new Map(),p=new T.Vector3()
  for(let i=0;i<position.count;i++){
    const id=root(i)
    let part=parts.get(id)
    if(!part)parts.set(id,part={ids:[],box:new T.Box3()})
    part.ids.push(i);part.box.expandByPoint(p.fromBufferAttribute(position,i))
  }
  return [...parts.values()].map(part=>({...part,centre:part.box.getCenter(new T.Vector3()),size:part.box.getSize(new T.Vector3())}))
}

// Drop whole shells from an export and append the new growth in the same
// typed streams, keeping the material and every remaining vertex.
export function regraft(mesh,removed,growth){
  const {attributes:a,index}=mesh.geometry,map=new Int32Array(a.position.count)
  let kept=0
  for(let i=0;i<map.length;i++)map[i]=removed.has(i)?-1:kept++
  const extra=growth?growth.position.length/3:0,geometry=new T.BufferGeometry()
  for(const [name,source] of Object.entries(a)){
    const {itemSize:k,normalized,array}=source,out=new array.constructor((kept+extra)*k)
    for(let i=0;i<map.length;i++)if(map[i]>=0)for(let j=0;j<k;j++)out[map[i]*k+j]=array[i*k+j]
    const peak=normalized?2**(8*array.BYTES_PER_ELEMENT)-1:1
    const fresh=growth?.[name]??[]
    for(let i=0;i<fresh.length;i++)out[kept*k+i]=normalized?Math.round(clamp(fresh[i],0,1)*peak):fresh[i]
    geometry.setAttribute(name,new T.BufferAttribute(out,k,normalized))
  }
  const faces=[]
  for(let i=0;i<index.count;i+=3){
    const f=[0,1,2].map(j=>map[index.getX(i+j)])
    if(Math.min(...f)>=0)faces.push(...f)
  }
  if(growth)for(const i of growth.index)faces.push(kept+i)
  geometry.setIndex(kept+extra>65535?new T.BufferAttribute(new Uint32Array(faces),1):new T.BufferAttribute(new Uint16Array(faces),1))
  mesh.geometry=geometry
  if(mesh.worldBox)boundSurveyMesh(mesh)
}

// prepareLandmark() has already joined the opaque finishes into a single
// depth hull, in traversal order. Repeat its join to find one part's slots.
function hullOffset(root,mesh){
  const side=mesh.material.side===T.DoubleSide,hull=root.children.find(o=>
    o.isMesh&&o.layers.mask===(1<<SUN_LAYER)&&(o.material.side===T.DoubleSide)===side)
  if(!hull)return
  let start=-1,total=0
  root.traverse(o=>{
    const m=o.material
    if(!o.isMesh||o===hull||o.layers.mask===(1<<SUN_LAYER)||!o.geometry.index||m.transparent||m.alphaTest>0||m.alphaMap||
      (m.side===T.DoubleSide)!==side||/ \| (Type|Vitrine|Lampes|Piece)$/.test(m.name))return
    if(o===mesh)start=total
    total+=o.geometry.attributes.position.count
  })
  return start>=0&&total===hull.geometry.attributes.position.count?{hull,start}:undefined
}

// The square's fourteen limes, its two olives and the raised lawns are part
// of the landmark. Rebuild them before the town is packed for the camera,
// the mirrors or the sun, so every view and both LODs share one skeleton.
export function dressCivicPlanting(stage){
  const report={trees:0,shrubs:0,mounds:0,sprays:0,triangles:0}
  for(const {name,high,low} of stage.landmarks){
    if(name!=='juillet')continue
    const part=(root,key)=>{
      let found
      root?.traverse(o=>{if(o.isMesh&&o.layers.mask!==(1<<SUN_LAYER)&&o.material.name.endsWith(' | '+key))found??=o})
      return found
    }
    const buis=part(high,'Buis'),rameaux=part(high,'Rameaux'),chene=part(high,'Chene'),matte=part(low,'Matte')
    if(!buis||!rameaux||!chene)continue
    const crowns=islands(buis.geometry),timber=islands(chene.geometry),sprays=islands(rameaux.geometry)
    const distant=matte?islands(matte.geometry):[]
    const plants=[]
    for(const {centre,size,ids} of crowns){
      const tree=size.x>3.6&&size.y>1.9&&size.y<3,shrub=size.x>1.2&&size.x<1.6&&size.y>2.1&&size.y<2.4
      const low=size.x>.8&&size.x<1.1&&size.y>.3&&size.y<.45
      if(low)plants.push({low,centre,size,ids,x:centre.x,z:centre.z,ground:centre.y-size.y*.5})
      if(!tree&&!shrub)continue
      const trunk=timber.find(t=>Math.hypot(t.centre.x-centre.x,t.centre.z-centre.z)<.4&&t.size.y>(tree?3:.7))
      if(trunk)plants.push({tree,centre,size,ids,trunk,x:trunk.centre.x,z:trunk.centre.z})
    }
    const gone={buis:new Set(),rameaux:new Set(),chene:new Set(),matte:new Set()}
    const drop=(set,ids)=>{for(const i of ids)set.add(i)}
    const hearts=new Growth(),limbs=new Growth(),leaves=new Growth(),far=new Growth()
    for(const plant of plants){
      const {tree,low,centre,size,ids,trunk,x,z}=plant,box=trunk?.box
      const seed=Math.round((x*7.3+z*11.9)*100)>>>0,order=report.trees
      // Neighbours in either row never share a form.
      const form=tree?plazaForms[order*2%5]:low?moundForm:oliveForm
      const fork=new T.Vector3(x,low?plant.ground+.01:box.max.y-(tree?.72:.41),z)
      const skeleton=pollard(form,seed),rng=random(seed^0x5bd1)
      report[tree?'trees':low?'mounds':'shrubs']++
      const inside=(c,pad)=>Math.hypot(c.x-x,c.z-z)<size.x*.5+pad&&c.y>centre.y-size.y*.5-pad&&c.y<centre.y+size.y*.5+pad
      drop(gone.buis,ids)
      for(const s of sprays)if(inside(s.centre,tree?.45:low?.22:.3))drop(gone.rameaux,s.ids)
      if(tree){
        for(const t of timber)if(t!==trunk&&Math.hypot(t.centre.x-x,t.centre.z-z)<1.1&&t.centre.y>fork.y-.2&&t.ids.length===30)drop(gone.chene,t.ids)
        for(const t of distant)if(t.ids.length===35&&inside(t.centre,.2))drop(gone.matte,t.ids)
        // Lime bark is grey under its green bloom, never varnished oak.
        const {position,color,uv}=chene.geometry.attributes
        for(const i of trunk.ids){
          const phi=Math.atan2(position.getZ(i)-z,position.getX(i)-x),y=position.getY(i)
          const k=.88+.15*Math.sin(phi*3+y*2.7+order)-.17*(1-smooth(0,.5,y-box.min.y))
          const top=Math.max(.45,color.getX(i))
          color.setXYZ(i,top*bark[0]*k,top*bark[1]*k,top*bark[2]*k)
          uv.setXY(i,uv.getX(i)*1.7,uv.getY(i)*1.3)
        }
      }
      const shoots=leafLobes(skeleton,fork,rng)
      const base=leaves.position.length/3
      for(const key of ['position','normal','uv'])for(const v of shoots[key])leaves[key].push(v)
      for(let i=0;i<shoots.shell.length;i++)
        leaves.color.push(...[0,1,2].map(j=>shoots.color[i*4+j]/65535),.9+(form.narrow?.05:0)+.0499*shoots.shell[i])
      for(const i of shoots.index)leaves.index.push(base+i)
      report.sprays+=shoots.shell.length/6
      for(const l of skeleton.lobes){
        hearts.heart(l,fork,tree?.53:.6,tree?[.42,.47,.35]:[.40,.45,.30],rng,tree?1:.92)
        if(tree&&matte)far.heart(l,fork,.93,[.045+.012*form.tint[0],.088,.021],rng)
      }
      branches(skeleton,fork,limbs,rng)
    }
    // Break the flat print below the new turf: thatch between the culms,
    // worn earth in drifts. Never brighter than the exported finish.
    const lawn=part(high,'Pelouse')
    if(lawn){
      const {position,color}=lawn.geometry.attributes
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),z=position.getZ(i)
        const patch=.5+.29*Math.sin(x*1.9+z*.7)+.21*Math.sin(z*2.6-x*1.1)
        color.setXYZ(i,color.getX(i)*lerp(.60,.80,patch),color.getY(i)*lerp(.70,.74,patch),color.getZ(i)*lerp(.56,.68,patch))
      }
    }
    const before=[buis,rameaux,chene].reduce((n,m)=>n+m.geometry.index.count/3,0)
    // Both offsets come from the original join, before either part grows.
    const grafts=[[buis,gone.buis,hearts],[chene,gone.chene,limbs]].map(g=>[...g,hullOffset(high,g[0])])
    for(const [mesh,removed,growth,slot] of grafts){
      if(slot)regraftHull(slot,removed,growth)
      regraft(mesh,removed,growth)
    }
    regraft(rameaux,gone.rameaux,leaves)
    if(matte&&far.index.length)regraft(matte,gone.matte,far)
    report.triangles+=[buis,rameaux,chene].reduce((n,m)=>n+m.geometry.index.count/3,0)-before
  }
  return report
}
// Replace a part's faces inside the joined hull. Its old vertices stay in
// place unreferenced, so the offsets of every other finish still hold.
function regraftHull({hull,start},removed,growth){
  const {position}=hull.geometry.attributes,{array}=hull.geometry.index,faces=[]
  for(let i=0;i<array.length;i+=3)if(!removed.has(array[i]-start))faces.push(array[i],array[i+1],array[i+2])
  const p=new Float32Array(position.array.length+growth.position.length)
  p.set(position.array);p.set(growth.position,position.array.length)
  for(const i of growth.index)faces.push(position.count+i)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(p,3))
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(faces),1))
  hull.geometry=geometry
  boundSurveyMesh(hull)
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
      const bough=attribute('bough','vec4'),cedar=bough.x
      if(core){
        // Keep the solid fans as shadow casters only. Their visible
        // silhouette comes from the twelve drooping sprays on each limb.
        mat.maskNode=cedar.lessThan(.5)
        mat.maskShadowNode=bool(true)
        stage.woodland.topiary.seed(mesh,branch)
        shadeInterior(stage,mat)
      }else{
        fineShoots(stage,mat,cedar,false,bough.zw)
        mat.alphaToCoverage=true
      }
      mat.normalScale.setScalar(.22)
      shadeLeaves(stage,mat,bough.y)
      if(!core)softCuticle(mat,.34,.27)
      materials.set(source,{material:mat,branch})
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
      softCuticle(shadeLeaves(this.stage,this.whorls,undefined,wax),.5,.4)
      leaves.normalScale.setScalar(.29)
      fineShoots(this.stage,leaves)
      softCuticle(shadeLeaves(this.stage,leaves,undefined,wax),.6,.5)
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
