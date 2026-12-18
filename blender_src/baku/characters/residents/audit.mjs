// Independent runtime checks for our six resident contracts.
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Object3D, Raycaster, Vector3 } from 'three'
import assert from 'node:assert/strict'
import { walkerFactory } from '../../../../src/vehicle_walker.js'
import { holdItem } from '../../../../src/errand-props.js'
const files = ['walker', ...Array.from('abcdef', c => 'local_' + c)]
const loader = new GLTFLoader()
const residents = await Promise.all(files.map(async name => {
  const b = readFileSync((name !== 'walker' && process.argv[2] || 'public/assets') + '/vehicle_' + name + '.glb')
  const gltf = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  return { ...gltf, size:b.length }
}))
const pool = walkerFactory(residents.map(g=>g.scene)), v = new Vector3()
// Use the highest point of the shipped espresso handle, outside the bowl.
const market = readFileSync('public/assets/market.glb')
const props = await loader.parseAsync(market.buffer.slice(market.byteOffset,market.byteOffset+market.byteLength),'')
const cup = props.scene.getObjectByName('Expresso').geometry.attributes.position
const crest = new Vector3(0,-Infinity,0)
for(let i=0;i<cup.count;i++) {
  if(cup.getX(i)>.04 && cup.getY(i)>crest.y) crest.fromBufferAttribute(cup,i)
}
assert.ok(Number.isFinite(crest.y))
const coffee = {carry:'coffee',item:new Object3D()}
const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.1)
for(let seed=0;seed<6;seed++) {
  const p = pool.createLocal(seed), [m,street] = p.lod.levels.map(l=>l.object)
  const {size,parser:{json}} = residents[seed+1]
  assert.equal(json.skins.length,1)
  assert.deepEqual(json.nodes.filter(n=>n.mesh!=null).map(n=>n.skin),[0,0])
  assert.deepEqual(json.meshes.map(m=>[m.name,m.primitives.length]),[['Portrait',1],['Street',1]])
  assert.equal(json.materials[0].name,'VertexCloth')
  assert.equal(m.skeleton,street.skeleton)
  const {position:xyz,skinIndex:joints,_dye:dye,uv} = m.geometry.attributes
  const fingers = p.arms.map(a=>{
    const slot = m.skeleton.bones.indexOf(a.hand)
    return Array.from({length:xyz.count},(_,i)=>i).filter(i=>joints.getX(i)===slot&&joints.getY(i)===slot)
  })
  let min=1, max=-1, lowest
  for(const seatHeight of [.395,.46,.51]) for(const tableHeight of [undefined,.74]) for(let tick=0;tick<12;tick++) {
    p.update({pose:'seated',seatHeight,tableHeight,look:.57*Math.sin(tick),blink:tick%2},.15)
    p.root.updateMatrixWorld(true)
    m.skeleton.update()
    if(!tableHeight) continue
    if(!process.argv[2] && seed%2===0 && seatHeight===.46 && tick===0) {
      holdItem(coffee,p)
      ray.ray.origin.copy(coffee.item.localToWorld(crest.clone()))
      ray.ray.origin.y+=.05
      const hit=ray.intersectObject(m,false)[0]
      assert.ok(hit && hit.distance<.05,files[seed+1]+' espresso handle breaks through the palm')
    }
    for(const hand of fingers) {
      let gap=1
      for(const i of hand) {
        const d=m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).y-tableHeight
        if(d<min) {min=d;lowest=v.fromBufferAttribute(xyz,i).toArray().map(x=>Math.round(x*10000)/10)}
        gap=Math.min(gap,d)
      }
      max=Math.max(max,gap)
    }
  }
  let ao=255, ground=1, outside=0, islands=[]
  const par=Uint32Array.from({length:xyz.count},(_,i)=>i)
  const find=i=>par[i]===i?i:par[i]=find(par[i])
  for(let i=0, idx=m.geometry.index;i<idx.count;i+=3) {
    const a=idx.getX(i)
    if(dye.getY(a)||xyz.getY(a)<1.57) continue
    par[find(idx.getX(i+1))]=find(a)
    par[find(idx.getX(i+2))]=find(a)
  }
  const sizes=new Uint16Array(par.length)
  for(let i=0;i<par.length;i++) sizes[find(i)]++
  for(let i=0;i<par.length;i++) {
    ao=Math.min(ao,dye.getZ(i));ground=Math.min(ground,xyz.getY(i))
    assert.equal(dye.getY(i),Math.floor(8*uv.getY(i)))
    assert.ok(dye.getX(i)<=3)
    const n=sizes[find(i)], x=Math.abs(xyz.getX(i)), y=xyz.getY(i), z=xyz.getZ(i)
    if(![124,90,35].includes(n) || x>.055 || y<1.59 || y>1.61 || z>-.065) continue
    if(find(i)===i) islands.push(n)
    if(x<.015||x>.051||y<1.595||y>1.607||z<-.092||z>-.072) outside++
  }
  const near=m.geometry.index.count/3, far=street.geometry.index.count/3
  console.log(files[seed+1],near,far,size,ao, (min*1000).toFixed(3),(max*1000).toFixed(3),fingers.map(a=>a.length),lowest,islands.sort((a,b)=>a-b).join(','),'outside',outside)
  if(!process.argv[2]) {
    assert.ok(max<.003&&min>=0&&fingers.every(a=>a.length>200))
    assert.ok(near<=60000&&far<=8000&&ao<180&&Math.abs(ground-.002)<1e-6)
    assert.equal(outside,0)
    assert.deepEqual(islands,[35,35,90,90,90,90,90,90,124,124])
    for(let i=0;i<street.geometry.attributes.position.count;i++) assert.equal(street.geometry.attributes._dye.getZ(i),255)
  }
  p.dispose()
}
pool.dispose()
