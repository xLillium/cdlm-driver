import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {assembleSurvey,SurveyRegion,CAPTURE_LAYER,STREET_LAYER} from '../src/survey.js'
import {SUN_LAYER} from '../src/shadows.js'

test('rolling WebGPU selection agrees with a full scan across turns, jumps and exact boundaries',()=>{
  function build(rolling){
    const tiles=Array.from({length:1100},(_,i)=>{
      const x=i===0?0:((i*73)%1700)-850,z=i===0?0:((i*41)%440)-220
      const layer=['house','vista','street','ground'][i%4]
      return {id:i,c:new T.Vector3(x,0,z),r:i%17,d:600+i%150,layer,
        bounds:i%4<2?[x-10,z-20,x+10,z+20]:null,transition:238,
        obj:{visible:true,castShadow:i%3===0}}
    })
    const colour={tiles,layers:new T.Layers()},depth={tiles:[...tiles].reverse(),castShadow:true}
    colour.layers.set(STREET_LAYER)
    const region=new SurveyRegion([colour],[depth],rolling)
    return {region,row:colour.region,shadow:depth.region}
  }
  const a=build(true),b=build(false),eye=new T.Vector3()
  function check(x,z,factor=1){
    eye.set(x,0,z)
    a.region.update(eye,factor);b.region.update(eye,factor)
    assert.deepEqual(a.row.flags,b.row.flags)
    assert.equal(a.row.revision,b.row.revision)
    assert.deepEqual(a.row.near.map(t=>t.id),b.row.near.map(t=>t.id))
    assert.deepEqual(a.shadow.near.map(t=>t.id),b.shadow.near.map(t=>t.id))
  }
  check(0,0)
  assert.ok(a.row.blocks.reduce((n,r)=>n+r.count,0)<a.row.tiles.length/2)
  for(let i=0;i<320;i++)check(i*.86,20*Math.sin(i*.05))
  for(const x of [115,248,600]){
    check(x-1,0);check(x-1e-8,0);check(x,0);check(x+1e-8,0)
  }
  check(603,1,.65);check(602,2,1.32);check(-945,-180)
  for(let i=0;i<32;i++)check(-945+i*.8,-180)
})

test('survey reuses packed vertices and updates only the changed indices in each view',()=>{
  const material=new T.MeshStandardMaterial({vertexColors:true})
  const make=x=>{
    const pos=new Float32Array([x,0,0,x,0,1,x+1,0,0])
    return {box:new T.Box3().setFromArray(pos),c:new T.Vector3(x+.5,0,.5),
      obj:{visible:true,material,castShadow:true,name:'test'},
      part:{pos,g:{v:3},uv:new Float32Array(6),index:new Uint16Array([0,2,1]),
        normal:new Int8Array([0,127,0,0,0,127,0,0,0,127,0,0]),
        color:new Uint8Array(12).fill(255)}}
  }
  const tiles=[make(-24),make(0),make(27)]
  const [street,auxiliary,shadow]=assembleSurvey(new T.Group(),tiles)
  const {geometry:g}=street
  const indices=m=>Array.from(m.geometry.index.array.subarray(0,m.geometry.drawRange.count))
  const all={intersectsBox:()=>true}
  const east={intersectsBox:b=>b.max.x>0}
  for(const [mesh,layer] of [[street,STREET_LAYER],[auxiliary,CAPTURE_LAYER],[shadow,SUN_LAYER]]){
    assert.equal(mesh.layers.mask,1<<layer)
    assert.equal(mesh.geometry.attributes.position,g.attributes.position)
  }
  assert.equal(g.attributes.normal.normalized,true)
  assert.equal(g.attributes.color.normalized,true)
  assert.ok(street.intersectsFrustum(all))
  assert.deepEqual(indices(street),[0,2,1,3,5,4,6,8,7])
  const first=g.index.version
  street.intersectsFrustum(all)
  assert.equal(g.index.version,first)
  tiles[1].obj.visible=false
  street.intersectsFrustum(all)
  assert.deepEqual(indices(street),[0,2,1,6,8,7])
  assert.deepEqual(g.index.updateRanges,[{start:3,count:3}])
  tiles[1].obj.visible=true
  tiles[1].obj.castShadow=false
  auxiliary.intersectsFrustum(east)
  shadow.intersectsFrustum(east)
  assert.deepEqual(indices(auxiliary),[3,5,4,6,8,7])
  assert.deepEqual(indices(shadow),[6,8,7])
  assert.deepEqual(indices(street),[0,2,1,6,8,7])
  tiles[2].obj.visible=false
  assert.equal(shadow.intersectsFrustum(east),false)
  assert.deepEqual(indices(shadow),[])
  tiles[2].obj.visible=true
  tiles[1].obj.castShadow=true
  assert.equal(shadow.intersectsFrustum(all),true)
  assert.deepEqual(indices(shadow),[0,2,1,3,5,4,6,8,7])
})

test('nearby selection keeps index order, temporary mirror exclusions and extra river vistas',()=>{
  const solid=new T.MeshStandardMaterial(),distant=new T.MeshStandardMaterial()
  const tile=(x,layer,d,bounds)=>{
    const pos=new Float32Array([x,0,0,x,0,1,x+1,0,0])
    return {box:new T.Box3().setFromArray(pos),c:new T.Vector3(x,0,0),
      obj:{visible:true,material:layer==='vista'?distant:solid,castShadow:layer==='house',name:'test'},
      part:{pos,g:{v:3},uv:new Float32Array(6),index:new Uint16Array([0,2,1]),
        normal:new Int8Array(12),color:new Uint8Array(12)},layer,r:0,d,bounds,transition:238}
  }
  const box=[0,-10,20,20]
  const tiles=[tile(160,'house',500,box),tile(650,'street',170),
    tile(-40,'house',500),tile(160,'vista',1000,box)]
  const surfaces=assembleSurvey(new T.Group(),tiles)
  const region=new SurveyRegion(surfaces)
  const [main,mirror,sun,skyline,water]=surfaces
  const eye=new T.Vector3(),full={intersectsBox:()=>true}
  function draw(mesh){
    mesh.intersectsFrustum(full)
    return Array.from(mesh.geometry.index.array.subarray(0,mesh.geometry.drawRange.count))
  }
  region.update(eye,1)
  assert.deepEqual(main.region.near,[tiles[0],tiles[2]])
  assert.deepEqual(draw(main),[0,2,1,6,8,7])
  assert.deepEqual(draw(sun),[6,8,7])
  tiles[0].obj.visible=false
  assert.deepEqual(draw(mirror),[6,8,7])
  tiles[0].obj.visible=true
  assert.deepEqual(draw(skyline),[])
  tiles[3].obj.visible=true
  assert.deepEqual(draw(water),[0,2,1])
  tiles[3].obj.visible=false
  region.update(eye.set(650,0,0),1)
  assert.deepEqual(draw(main),[3,5,4])
  assert.deepEqual(draw(skyline),[0,2,1])
  region.update(eye.set(200,0,0),.65)
  assert.deepEqual(draw(main),[6,8,7])
  region.update(eye,1.32)
  assert.deepEqual(draw(main),[0,2,1,6,8,7])
  assert.deepEqual(draw(skyline),[])
})

test('depth selection follows material LOD and retains independent landmark changes',()=>{
  const tiles=Array.from({length:10},(_,i)=>({
    c:new T.Vector3(i*120,0,0),d:450,r:0,layer:'house',obj:{visible:false,castShadow:true}
  }))
  const doorway={obj:{dynamic:true,visible:false,castShadow:true}}
  const colour={tiles},depth={tiles:[doorway,...tiles].reverse(),castShadow:true}
  const region=new SurveyRegion([colour],[depth])
  region.update(new T.Vector3(),1)
  assert.deepEqual(depth.region.near,[tiles[0],doorway])
  doorway.obj.visible=true
  region.update(new T.Vector3(180,0,0),1)
  assert.deepEqual(depth.region.near,[tiles[2],tiles[1],doorway])
  region.update(new T.Vector3(730,0,0),.15)
  assert.deepEqual(depth.region.near,[tiles[6],doorway])
})

test('range boundaries keep strict detail, silhouette and shadow transitions in double precision',()=>{
  const make=layer=>({layer,c:new T.Vector3(),r:0,d:700,transition:238,
    bounds:[0,-15,100,15],obj:{visible:false,castShadow:false}})
  const house=make('house'),vista=make('vista')
  const near={tiles:[house]},distant={tiles:[vista],layers:new T.Layers()}
  distant.layers.set(STREET_LAYER)
  const region=new SurveyRegion([near,distant])
  const eye=new T.Vector3()
  for(const factor of [1,.65,1.32]){
    const cut=100+238*factor
    for(const delta of [-1e-8,1e-8]){
      region.update(eye.set(cut+delta,0,0),factor)
      assert.equal(house.obj.visible,delta<0)
      assert.equal(vista.obj.visible,delta>0)
      const revision=near.region.revision
      region.update(eye,factor)
      assert.equal(near.region.revision,revision)
    }
    region.update(eye.set(115-1e-8,0,0),factor)
    assert.equal(house.obj.castShadow,true)
    region.update(eye.set(115,0,0),factor)
    assert.equal(house.obj.castShadow,false)
  }
})
