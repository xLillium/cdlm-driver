import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const root=new URL('../',import.meta.url)
const text=path=>readFileSync(new URL(path,root),'utf8')
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}
const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}

function glb(path){
  const raw=readFileSync(new URL(path,root)),size=raw.readUInt32LE(12)
  const src=JSON.parse(raw.toString('utf8',20,20+size)),origin=28+size
  const attribute=i=>{
    const a=src.accessors[i],v=src.bufferViews[a.bufferView],n=width[a.type],T=types[a.componentType]
    const start=origin+(v.byteOffset??0)+(a.byteOffset??0),bytes=T.BYTES_PER_ELEMENT
    const step=v.byteStride??n*bytes,out=new T(a.count*n)
    const view=new DataView(raw.buffer,raw.byteOffset)
    const read={1:'getUint8',2:'getUint16',4:a.componentType===5126?'getFloat32':'getUint32'}[bytes]
    for(let j=0;j<a.count;j++)for(let k=0;k<n;k++)out[j*n+k]=view[read](start+j*step+k*bytes,true)
    return out
  }
  return {src,attribute}
}

const residents=[...'abcdef'].map(letter=>{
  const {src,attribute}=glb(`public/assets/vehicle_local_${letter}.glb`)
  const [near,far]=src.meshes.map(m=>m.primitives[0])
  const read=key=>attribute(near.attributes[key])
  return {letter,src,index:attribute(near.indices),far:attribute(far.indices),
    p:read('POSITION'),n:read('NORMAL'),dye:read('_DYE'),rgb:read('COLOR_0')}
})
const luma=(rgb,i)=>(.2126*rgb[4*i]+.7152*rgb[4*i+1]+.0722*rgb[4*i+2])/65535
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
const isSkin=band=>band===3||band===5||band===6
const pick=({p,dye},test)=>{
  const out=[]
  for(let i=0;i<p.length/3;i++)if(test(Math.abs(p[3*i]),p[3*i+1],p[3*i+2],dye[4*i+1]))out.push(i)
  return out
}

test('six residents keep the shared rig, the walk joints and their budgets',()=>{
  const bones=({src})=>src.skins[0].joints.map(i=>src.nodes[i].name)
  const rig=bones(residents[0])
  assert.equal(rig.length,21)
  for(const name of ['Hips','Chest','Head','UpperL','ForeR','HandL','ThighR','CalfL','FootR','BlinkL','BlinkR'])
    assert.ok(rig.includes(name),name)
  for(const r of residents){
    assert.deepEqual(bones(r),rig,r.letter)
    assert.ok(r.index.length/3<=60000&&r.far.length/3<=8000,r.letter)
    assert.ok(r.p.every(Number.isFinite)&&r.n.every(Number.isFinite),r.letter)
  }
})

test('nothing grows or darkens between the nose and the mouth',()=>{
  for(const r of residents){
    const lip=(a,y,z)=>a<.022&&y>1.537&&y<1.551&&z<-.08
    assert.equal(pick(r,(a,y,z,band)=>lip(a,y,z)&&band===7).length,0,r.letter+' wears a moustache')
    const upper=pick(r,(a,y,z,band)=>isSkin(band)&&a<.016&&y>1.5455&&y<1.5495&&z<-.08)
    const cheek=pick(r,(a,y,z,band)=>isSkin(band)&&a>.030&&a<.046&&y>1.553&&y<1.572&&z<-.05)
    assert.ok(upper.length>40&&cheek.length>40,r.letter)
    const ratio=mean(upper.map(i=>luma(r.rgb,i)))/mean(cheek.map(i=>luma(r.rgb,i)))
    assert.ok(ratio>.5&&ratio<1.25,`${r.letter} upper lip ${ratio}`)
  }
})

test('lips are moist, rosier than the chin and modelled in the skin',()=>{
  const red=(r,list)=>mean(list.map(i=>r.rgb[4*i]))/mean(list.map(i=>r.rgb[4*i+1]))
  for(const r of residents){
    const wet=pick(r,(a,y,z,band)=>isSkin(band)&&a<.03&&y>1.518&&y<1.548&&z<-.07).filter(i=>r.dye[4*i+3]>120)
    const chin=pick(r,(a,y,z,band)=>isSkin(band)&&a<.018&&y>1.500&&y<1.513&&z<-.07)
    assert.ok(wet.length>120,`${r.letter} ${wet.length} lip vertices`)
    const ratio=red(r,wet)/red(r,chin)
    assert.ok(ratio>1.08&&ratio<1.9,`${r.letter} lips ${ratio}`)
    // A lower lip that rolls forward meets the light at varied angles.
    const tilt=wet.map(i=>r.n[3*i+1])
    assert.ok(Math.max(...tilt)-Math.min(...tilt)>.6,r.letter+' flat lips')
  }
})

test('skin varies in tone and dry skin stays free of the lip gloss',()=>{
  for(const r of residents){
    const face=pick(r,(a,y,z,band)=>isSkin(band)&&y>1.49&&z<-.04)
    const warmth=face.map(i=>r.rgb[4*i]/Math.max(1,r.rgb[4*i+2])).sort((a,b)=>a-b)
    const at=q=>warmth[Math.floor(q*(warmth.length-1))]
    assert.ok(at(.95)/at(.05)>1.12,r.letter+' has one flat skin tone')
    const brow=pick(r,(a,y,z,band)=>isSkin(band)&&y>1.59&&z<-.04)
    assert.ok(brow.every(i=>r.dye[4*i+3]<60),r.letter)
  }
})

test('each eye keeps the five nested islands that the cornea shader looks for',()=>{
  for(const {letter,p,dye,index} of residents){
    const parent=Uint32Array.from({length:p.length/3},(_,i)=>i)
    const find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
    for(let i=0;i<index.length;i+=3){
      const a=index[i]
      if(dye[4*a+1]||p[3*a+1]<1.57)continue
      parent[find(index[i+1])]=find(a);parent[find(index[i+2])]=find(a)
    }
    const size=new Map(),spot=new Map()
    for(let i=0;i<parent.length;i++){const k=find(i);size.set(k,(size.get(k)??0)+1);spot.set(k,i)}
    const count={124:0,90:0,35:0}
    for(const [k,n] of size){
      const i=spot.get(k),x=Math.abs(p[3*i]),y=p[3*i+1]
      if(n in count&&x>.015&&x<.051&&y>1.595&&y<1.607)count[n]++
    }
    assert.deepEqual(count,{124:2,90:6,35:2},letter)
  }
})

test('the portrait material adds no texture binding and keeps its lobes bounded',()=>{
  const code=text('src/character-craft.js')
  assert.equal([...code.matchAll(/\btexture\(/g)].length,4)
  const [,dry,wet]=code.match(/select\((\.\d+),(\.\d+),id == 8\),\.97\)/)
  assert.ok(+wet>=.04&&+wet<=.08&&+dry>.1)
  const [,film]=code.match(/occlusion = 1\.-\.27\*tag\.w;/)?code.match(/rough = (\.0\d+);/):[]
  assert.ok(+film>=.04&&+film<=.08)
  // Linear skin roughness at its extremes of grain, pigment and moisture.
  const [,a,b,c,d,e]=code.match(/rough = (\.\d+) \+ (\.\d+)\*glint \+ (\.\d+)\*clamp\(melange,-\.5,\.5\) - (\.\d+)\*melanin - (\.\d+)\*tag\.w;/).map(Number)
  assert.ok(a-.5*b-.5*c-d-e>.12&&a+.5*b+.5*c<1)
  assert.ok(a-.5*b-.5*c-d>.4,'dry skin turns waxy')
})

const town=glb('public/assets/landmark_gambetta.glb')
const site=JSON.parse(text('blender_src/gambetta_site.json'))
// Triangles of one material in a facade's own frame: x along the street,
// y into the building and z up, as the windows are drawn.
function facade(key,material){
  const {origin,angle}=site.facades[key],base=site.origin
  const c=Math.cos(angle),s=Math.sin(angle),out=[]
  for(const node of town.src.nodes){
    if(node.mesh===undefined)continue
    for(const part of town.src.meshes[node.mesh].primitives){
      if(!town.src.materials[part.material].name.endsWith(' | '+material))continue
      const p=town.attribute(part.attributes.POSITION),index=town.attribute(part.indices)
      const [tx,ty,tz]=node.translation??[0,0,0]
      const local=i=>{
        const x=p[3*i]+tx-(origin[0]-base[0]),y=-(p[3*i+2]+tz)-(origin[1]-base[1]),z=p[3*i+1]+ty-(origin[2]-base[2])
        return [c*x+s*y,c*y-s*x,z]
      }
      for(let i=0;i<index.length;i+=3)out.push([local(index[i]),local(index[i+1]),local(index[i+2])])
    }
  }
  return out
}
const inside=(triangles,left,right)=>triangles.filter(t=>t.every(([x,y,z])=>x>left&&x<right&&y>-.02&&y<2.5&&z>.05&&z<2.3))

test('the menswear window shows round, draped forms well behind its glass',()=>{
  const W=site.facades.coiffure.length
  const cloth=inside(facade('coiffure','Tissu'),W*.6,W)
  assert.ok(cloth.length>9000,`${cloth.length} triangles of cloth`)
  const points=cloth.flat()
  assert.ok(Math.min(...points.map(p=>p[1]))>.15,'cloth passes through the pane')
  assert.ok(Math.min(...points.map(p=>p[2]))>.19,'cloth sinks into the plinth')
  // Eight-sided cones had at most ten directions in plan.
  const chest=cloth.filter(t=>t.every(p=>p[2]>1.25&&p[2]<1.75&&p[1]<1.02))
  const plan=new Set(chest.map(([a,b,c])=>{
    const u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i])
    return Math.round(Math.atan2(u[2]*v[0]-u[0]*v[2],u[1]*v[2]-u[2]*v[1])*18)
  }))
  assert.ok(plan.size>70,`${plan.size} directions`)
  // Forms in front, a rail of clothes behind and stock on the low step.
  const depth=(lo,hi)=>cloth.filter(t=>t.every(p=>p[1]>lo&&p[1]<hi)).length
  assert.ok(depth(.15,.46)>200&&depth(.46,1.04)>4000&&depth(1.1,2.4)>1000)
})

test('Rue Gambetta keeps its materials, draws and sound triangles',()=>{
  const names=town.src.materials.map(m=>m.name)
  assert.equal(new Set(names).size,21)
  assert.equal(town.src.meshes.reduce((n,m)=>n+m.primitives.length,0),21)
  const lod=glb('public/assets/landmark_gambetta_lod.glb')
  assert.equal(lod.src.meshes.reduce((n,m)=>n+m.primitives.length,0),1)
  let total=0
  for(const mesh of town.src.meshes)for(const part of mesh.primitives){
    const p=town.attribute(part.attributes.POSITION),n=town.attribute(part.attributes.NORMAL),index=town.attribute(part.indices)
    for(let i=0;i<index.length;i+=3){
      const [a,b,c]=[index[i],index[i+1],index[i+2]].map(k=>3*k)
      const u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[c+k]-p[a+k])
      const f=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
      total++
      assert.ok(Math.hypot(...f)>1e-10,'collapsed triangle')
      if(names[part.material].endsWith(' | Tissu'))
        assert.ok([a,b,c].reduce((q,k)=>q+f[0]*n[k]+f[1]*n[k+1]+f[2]*n[k+2],0)>0,'flipped cloth')
    }
  }
  assert.ok(total<260000,`${total} triangles`)
})
