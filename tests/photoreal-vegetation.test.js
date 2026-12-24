import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshStandardMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {prepareLandmark,SUN_LAYER} from '../src/shadows.js'
import {dressCivicPlanting,islands,plazaForms,pollard} from '../src/planting.js'
import {loadMap} from '../qa/map.mjs'
import {GrassRegion,Turf,footprints,selectRoots,surveyTurf,swardForm,tuftSlots} from '../src/grass.js'
import {smooth} from '../src/math.js'
import {lawnSurvey,vergeSurvey} from '../src/verges.js'
import {summer} from '../src/woodland.js'

const site=new Vector3(232,41.8,5)
async function landmark(name){
  const b=readFileSync(new URL(`../public/assets/landmark_${name}.glb`,import.meta.url))
  const json=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
  // Textures cannot decode in Node. Keep the names, sides and cutouts.
  const loader=new GLTFLoader().register(()=>({name:'geometry',loadMaterial:async i=>{
    const m=json.materials[i]
    return new MeshStandardMaterial({name:m.name,side:m.doubleSided?2:0,alphaTest:m.alphaMode==='MASK'?.5:0})
  }}))
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  scene.traverse(m=>{if(m.isMesh)m.castShadow=!/ \| (Type|Vitrine|Lampes|Piece)$/.test(m.material.name)})
  scene.position.copy(site)
  scene.updateMatrixWorld(true)
  prepareLandmark(scene)
  return scene
}
const part=(root,key)=>{
  let mesh
  root.traverse(o=>{if(o.isMesh&&o.layers.mask!==(1<<SUN_LAYER)&&o.material.name.endsWith(' | '+key))mesh??=o})
  return mesh
}
const square=(async()=>{
  const high=await landmark('juillet'),low=await landmark('juillet_lod')
  const stage={landmarks:[{name:'juillet',high,low}]}
  const before={}
  for(const key of ['Buis','Rameaux','Chene','Pelouse'])before[key]=part(high,key).geometry
  before.crowns=islands(before.Buis).filter(c=>c.size.x>3.6)
  const report=dressCivicPlanting(stage)
  return {stage,high,low,before,report}
})()

test('five pruning hands give the plaza limes distinct, bounded silhouettes',()=>{
  assert.equal(new Set(plazaForms.map(f=>f.name)).size,5)
  const profiles=plazaForms.map((form,i)=>{
    const {lobes,wood}=pollard(form,431+i),again=pollard(form,431+i)
    assert.deepEqual(lobes,again.lobes)
    assert.ok(wood.length>=form.limbs&&lobes.length===wood.length)
    const width=Math.max(...lobes.map(l=>Math.hypot(l.x,l.z)+l.a))
    const top=Math.max(...lobes.map(l=>l.y+l.b)),foot=Math.min(...lobes.map(l=>l.y-l.b))
    const lean=Math.hypot(...['x','z'].map(k=>lobes.reduce((n,l)=>n+l[k],0)/lobes.length))
    assert.ok(width>1.7&&width<2.75,`${form.name} width ${width}`)
    assert.ok(top<2.75&&foot>-.45,`${form.name} ${foot} to ${top}`)
    return [width,top,(top-foot)/width,lean]
  })
  for(let i=0;i<5;i++)for(let j=0;j<i;j++)
    assert.ok(profiles[i].reduce((n,v,k)=>n+Math.abs(v-profiles[j][k]),0)>.12,`${i} and ${j} are twins`)
})

test('the rebuilt square keeps its roots, streams and joined shadow hull',async()=>{
  const {high,before,report}=await square
  assert.equal(report.trees,14);assert.equal(report.shrubs,2);assert.ok(report.mounds>=11)
  assert.ok(report.triangles<56000,`added ${report.triangles} triangles`)
  for(const key of ['Buis','Rameaux','Chene']){
    const g=part(high,key).geometry,count=g.attributes.position.count
    assert.deepEqual(Object.keys(g.attributes).sort(),Object.keys(before[key].attributes).sort())
    for(const [name,a] of Object.entries(g.attributes)){
      const b=before[key].attributes[name]
      assert.ok(a.array.constructor===b.array.constructor&&a.normalized===b.normalized&&a.itemSize===b.itemSize,name)
      assert.equal(a.count,count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(g.index.array.every(i=>i<count))
    const n=new Vector3()
    for(let i=0;i<count;i+=7)assert.ok(Math.abs(n.fromBufferAttribute(g.attributes.normal,i).length()-1)<.02,key)
  }
  const crown=new Vector3(),{position}=part(high,'Rameaux').geometry.attributes
  for(const {centre} of before.crowns){
    let n=0
    for(let i=0;i<position.count;i++){
      crown.fromBufferAttribute(position,i)
      if(crown.y>1.6&&Math.hypot(crown.x-centre.x,crown.z-centre.z)<2.9)n++
    }
    assert.ok(n>900,'every surveyed trunk keeps a full crown')
  }
  // The sun sees the new hearts and limbs, and no face of the old spheres.
  const hull=high.children.find(o=>o.layers.mask===(1<<SUN_LAYER)&&o.geometry.attributes.position.count>40000)
  assert.ok(hull,'the solid hull is still joined')
  const h=hull.geometry,p=h.attributes.position,key=v=>v.toArray().map(c=>Math.round(c*500)).join()
  assert.ok(h.index.array.every(i=>i<p.count))
  const used=new Set()
  for(const i of h.index.array)used.add(key(crown.fromBufferAttribute(p,i)))
  let stale=0,total=0
  for(const {ids} of before.crowns)for(const i of ids){
    total++
    if(used.has(key(crown.fromBufferAttribute(before.Buis.attributes.position,i))))stale++
  }
  assert.ok(total>3500&&stale<total*.01,`${stale} of ${total} old crown vertices still cast`)
  const heart=part(high,'Buis').geometry.attributes.position
  for(let i=heart.count-400;i<heart.count;i++)assert.ok(used.has(key(crown.fromBufferAttribute(heart,i))),'new hearts cast')
})

test('every new limb is wound outwards, like the timber it grows from',async()=>{
  const {high,before}=await square
  const spot=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)].join()
  const old=new Set(),{position:q}=before.Chene.attributes
  for(let i=0;i<q.count;i++)old.add(spot(q,i))
  const {attributes:{position,normal},index}=part(high,'Chene').geometry
  const [a,b,c,n,m]=Array.from({length:5},()=>new Vector3())
  let fresh=0,kept=0,inverted=0
  for(let i=0;i<index.count;i+=3){
    const ids=[0,1,2].map(j=>index.getX(i+j))
    a.fromBufferAttribute(position,ids[0]);b.fromBufferAttribute(position,ids[1]).sub(a);c.fromBufferAttribute(position,ids[2]).sub(a)
    n.crossVectors(b,c);a.set(0,0,0)
    for(const id of ids)a.add(m.fromBufferAttribute(normal,id))
    if(ids.some(id=>old.has(spot(position,id))))kept++
    else fresh++
    if(!(n.dot(a)>0))inverted++
  }
  assert.ok(fresh>15000&&kept>1000,`${fresh} new and ${kept} surveyed triangles`)
  assert.equal(inverted,0,`${inverted} faces oppose their shading normals`)
})

test('leaf pigments stay botanical and bounded',async()=>{
  const {high}=await square
  for(const [r,g,b] of summer)assert.ok(b<g&&r<=g&&g<=1,'no blue broadleaf stand')
  const {color}=part(high,'Rameaux').geometry.attributes
  let dressed=0
  for(let i=0;i<color.count;i++)if(color.getW(i)<1){
    dressed++
    assert.ok(color.getW(i)>=.899,'the packed depth never thins a leaf cutout')
    assert.ok(color.getZ(i)<color.getY(i)*.85)
  }
  assert.ok(dressed>20000)
})

test('both survey layers share the distant crown skeleton',async()=>{
  const {high,low,before}=await square
  const far=islands(part(low,'Matte').geometry).filter(s=>s.ids.length===42&&s.size.x>1&&s.centre.y>2)
  for(const {centre} of before.crowns){
    const near=far.filter(s=>Math.hypot(s.centre.x-centre.x,s.centre.z-centre.z)<2.4)
    assert.ok(near.length>=6,'one distant shell for each lobe')
  }
  assert.ok(high)
})

test('raised lawns grow turf at their own height, clear of beds and trunks',async()=>{
  const {stage,high}=await square,turf=surveyTurf(stage)
  assert.ok(turf.tiles.size>8)
  const lawn=part(high,'Pelouse'),reference=new Turf(),p=new Float32Array(lawn.geometry.attributes.position.array)
  for(let i=0;i<p.length;i+=3){p[i]+=site.x;p[i+1]+=site.y;p[i+2]+=site.z}
  reference.lay(p,lawn.geometry.index.array)
  let open=0,total=0
  for(const [key,tile] of reference.tiles)for(let i=0;i<tile.length;i++)if(tile[i]>0){
    total++
    if(turf.tiles.get(key)[i]>0)open++
  }
  assert.ok(open/total>.55&&open<total,`${open}/${total} open`)
  const net={ox:0,oz:0,width:1,depth:1,water:new Uint8Array([1])}
  const cover={at:()=>({u:0,v:0,data:new Uint8ClampedArray(130*130*4)})}
  const field=new GrassRegion(net,{blocked:()=>true,lawn:()=>0},cover,cover,turf)
  field.populate(new Vector3(193,42,-17),false,1000)
  let roots=0
  for(const cell of field.cells)for(const block of cell.blocks)if(block)for(let i=0;i<block.count;i++){
    const o=i*11,[x,y,z,height]=block.data.subarray(o,o+4)
    assert.ok(Math.abs(turf.at(x,z)-y)<1e-6)
    assert.ok(height>.01&&height<.2)
    assert.equal(block.data[o+4],2)
    roots++
  }
  assert.ok(roots>5000,`${roots} roots on the beds`)
})

test('turf thins steadily between the near and middle bands, within its slots',async()=>{
  const {stage}=await square,turf=surveyTurf(stage),net=loadMap()
  const flat=value=>{
    const data=new Uint8ClampedArray(130*130*4).fill(value)
    return {at:(x,z)=>({u:Math.floor(x/128)*128,v:Math.floor(z/128)*128,data})}
  }
  const inside=footprints(net.map),lawn=lawnSurvey(net,vergeSurvey(net).edges,false)
  const grow=(ground,x,z)=>{
    const field=new GrassRegion(net,ground?{blocked:(x,z)=>inside(x,z),lawn}:{blocked:Object.assign(()=>true,{sealed:()=>true}),lawn:()=>0},
      flat(ground?255:0),flat(0),turf)
    field.populate(new Vector3(x,net.groundAt(x,z),z),false,1000)
    return field.cells
  }
  // Standing tufts and leaf area on one patch while the car backs away,
  // faded exactly like positionNode.
  const survey=(ground,cx,cz,wide)=>{
    const out=[]
    for(let d=6;d<=20;d++){
      let tufts=0,area=0
      for(const {blocks} of grow(ground,cx+d,cz)){
        const block=blocks[0]
        if(block)for(let i=0,o=0;i<block.count;i++,o+=11){
          const a=block.data,x=a[o]-cx,z=a[o+2]-cz
          if(x*x+z*z>wide*wide)continue
          const r=Math.hypot(x-d,z),fade=smooth(a[o+6],a[o+6]+7,r)*(1-smooth(a[o+7]*.66,a[o+7],r)),h=a[o+3]*fade
          area+=h*fade*a[o+10]
          if(h>.015)tufts++
        }
      }
      out.push({d,tufts,area})
    }
    return out
  }
  for(const [name,...patch] of [['raised lawn',false,202,-13,1],['open lawn',true,756,-504,1.5]]){
    const steps=survey(...patch),settled=steps.find(s=>s.d===18)
    assert.ok(settled.tufts>30&&settled.area>0,`${name}: ${settled.tufts} tufts at 18 m`)
    for(const {d,tufts,area} of steps)if(d<18){
      assert.ok(tufts>=settled.tufts*.94,`${name}: ${tufts} tufts at ${d} m, ${settled.tufts} at 18 m`)
      assert.ok(area>=settled.area*.94,`${name}: bald at ${d} m, ${area} of ${settled.area}`)
    }
    for(let i=2;i<steps.length;i++)
      assert.ok(steps[i].area<=steps[i-1].area*1.06,`${name}: regrows at ${steps[i].d} m`)
  }
  // Fully planted and seen all round: beside the raised lawns, then in the
  // park that needs the most slots of a 12 m survey of the whole map.
  for(const [x,z] of [[189,-15],[1151,-751]]){
    let used=0
    const eye=new Vector3(x,net.groundAt(x,z),z)
    for(const {blocks} of grow(true,x,z))if(blocks[0])used+=selectRoots(blocks[0],eye,1)
    assert.ok(used>20000&&used<tuftSlots*.97,`${used} of ${tuftSlots} slots at ${x}, ${z}`)
  }
})

test('worn drifts are a minority of a mown sward',()=>{
  let worn=0
  for(let i=0;i<4000;i++){
    const f=swardForm(i*1.37,i*.61-300)
    assert.ok(f.clump>=0&&f.clump<=1&&f.fine>=-1e-9&&f.fine<=1.0001&&f.worn>=0&&f.worn<=1)
    if(f.worn>.5)worn++
  }
  assert.ok(worn>80&&worn<1000,`${worn}`)
})
