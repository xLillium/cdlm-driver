// Standalone geometric and runtime checks. No resident assets, browser or renderer.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group, Vector3, Color, Ray, Matrix4, Box3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {walkerFactory} from '../../../../src/vehicle_walker.js'
import {cockpitRig} from '../../../../src/vehicle_driver.js'
import {playerSpecs,vehicleAsset,vehicleFactory} from '../../../../src/vehicles.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:()=>()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const root=new URL('../../../../',import.meta.url)
const loader=new GLTFLoader()
const read=p=>readFile(new URL(p,root))
async function load(id){
  const raw=await read('public/assets/'+vehicleAsset(id)+'.glb')
  const {scene,parser}=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'')
  return {scene,json:parser.json,size:raw.length}
}
const [driver,walker]=await Promise.all(['driver','walker'].map(load))
const V=Vector3
const point=(p,i)=>new V().fromBufferAttribute(p,i)
const near=(a,b,tol=1e-6)=>assert.ok(a.distanceTo(b)<tol,a.toArray()+' vs '+b.toArray())
const metrics={}
for(const [id,model] of Object.entries({driver,walker})){
  test(id+' GLB has closed oriented components, unit normals, matching bounds, colours, AO and counts',async()=>{
    const {json,scene,size}=model
    const stats=JSON.parse(await read('qa/vehicle/vehicle_'+id+'.json'))
    const walking=id==='walker'
    assert.equal(size,stats.size)
    assert.equal(stats.file,'vehicle_'+id+'.glb')
    assert.deepEqual(json.nodes.map(o=>o.name),Object.keys(stats.parts))
    assert.deepEqual(json.materials.map(m=>m.name).sort(),walking?
      ['VertexCloth','VertexShell','VertexVisor']:['Brass','Lacquer','PaintedStripe','VertexTextile','Visor'])
    let triangles=0,vertices=0,batches=0,minAO=255,partial=0
    const pigments=new Set(),box=new Box3()
    scene.updateMatrixWorld(true)
    scene.traverse(m=>{
      if(!m.isMesh)return
      const {attributes:a,index}=m.geometry
      const {position:p,normal:n,color:c,_dye:d}=a
      assert.ok(d.array instanceof Uint8Array&&!d.normalized&&d.itemSize===4)
      if(walking){
        assert.ok(m.isSkinnedMesh)
        assert.equal(m.skeleton.bones.length,19)
        assert.ok(c.array instanceof Uint16Array&&c.normalized&&c.itemSize===4)
        assert.ok(a.uv.array instanceof Uint16Array&&a.uv.normalized&&a.uv.itemSize===2)
        assert.ok(a.skinIndex.array instanceof Uint8Array&&!a.skinIndex.normalized)
        assert.ok(a.skinWeight.array instanceof Uint8Array&&a.skinWeight.normalized)
      }
      const weld=new Map(),edges=new Map(),ids=[]
      for(let j=0;j<p.count;j++){
        const pos=point(p,j)
        assert.ok(Number.isFinite(pos.length()))
        assert.ok(Math.abs(point(n,j).length()-1)<.0001)
        const key=pos.toArray().map(x=>Math.round(x*1e7)).join(',')
        if(!weld.has(key))weld.set(key,weld.size)
        ids.push(weld.get(key))
        box.expandByPoint(pos.applyMatrix4(m.matrixWorld))
        const ao=d.getZ(j)
        minAO=Math.min(minAO,ao)
        assert.ok(ao>0&&d.getX(j)<=3&&d.getY(j)<=7)
        if(walking){
          assert.equal(Math.floor(a.uv.getY(j)*8),d.getY(j))
          const w=a.skinWeight
          assert.ok(Math.abs(w.getX(j)+w.getY(j)+w.getZ(j)+w.getW(j)-1)<1e-5)
          if(w.getY(j)>0&&w.getY(j)<1)partial++
          for(let k=0;k<4;k++)assert.ok(a.skinIndex.getComponent(j,k)<19)
          assert.ok(Math.max(c.getX(j),c.getY(j),c.getZ(j))<=ao/255+.0021)
        }else if(m.material.name==='VertexTextile'){
          const rgb=new Color().fromBufferAttribute(c,j).getHex()
          pigments.add(rgb)
          if(d.getY(j)===1)assert.ok([0x18272c,0x207980].includes(rgb))
          if(d.getY(j)===4)assert.ok(rgb===0x11181c||m.name.startsWith('Grip')&&rgb===0x25383c)
        }
      }
      for(let j=0;j<index.count;j+=3){
        const vi=[0,1,2].map(k=>index.getX(j+k))
        const [u,v,w]=vi.map(i=>point(p,i))
        assert.ok(v.sub(u).cross(w.sub(u)).length()>1e-10)
        for(let k=0;k<3;k++){
          const a=ids[vi[k]],b=ids[vi[(k+1)%3]]
          assert.notEqual(a,b)
          const key=Math.min(a,b)*p.count+Math.max(a,b)
          const old=edges.get(key)??[0,0]
          edges.set(key,[old[0]+1,old[1]+Math.sign(a-b)])
        }
      }
      const invalid=[...edges.values()].filter(([count,sum])=>count!==2||sum!==0)
      assert.equal(invalid.length,0,m.name+' has '+invalid.length+' non-manifold or misoriented edges')
      triangles+=index.count/3
      vertices+=p.count
      batches++
    })
    for(const node of json.nodes){
      const tris=node.mesh===undefined?0:json.meshes[node.mesh].primitives.reduce((sum,p)=>sum+json.accessors[p.indices].count/3,0)
      assert.equal(stats.parts[node.name],tris)
    }
    assert.equal(batches,walking?3:12)
    assert.equal(stats.batches,batches)
    assert.equal(stats.materials,json.materials.length)
    assert.equal(stats.triangles,triangles)
    assert.ok(triangles>=(walking?35000:24000)&&triangles<(walking?40000:42001))
    assert.ok(minAO<180)
    for(const [i,p] of [box.min,box.max].entries())near(new V(p.z,p.x,p.y),new V(...stats.baseBounds[i]))
    if(walking){
      assert.ok(partial>100)
      assert.equal(stats.bones,19)
      assert.equal(Math.round(stats.minAO*255),minAO)
      assert.ok(Math.abs(box.min.y)<.006)
    }else{
      for(const rgb of [0x11181c,0x25383c,0x18272c,0x207980])assert.ok(pigments.has(rgb))
    }
    metrics[id]={triangles,vertices,batches,minAO,size}
    console.log(id,metrics[id])
  })
}

test('19 named bones, neutral joint centres and inverse binds',()=>{
  const rig={Hips:[0,.929,0],Spine:[0,1.065,0],Chest:[0,1.294,0],Neck:[0,1.487,0],Head:[0,1.611,-.009]}
  for(const s of [-1,1]){
    for(const [name,y,z,x=0] of [['Thigh',.099,.919],['Calf',.099,.499],['Foot',.099,.085],
      ['Clavicle',.037,1.433,.008],['Upper',.199,1.416],['Fore',.199,1.116],['Hand',.199,.854]])
      rig[name+(s<0?'L':'R')]=[s*y,z,x]
  }
  assert.equal(walker.json.meshes.length,1)
  assert.equal(walker.json.nodes.find(n=>n.mesh===0).name,'HumanSurface')
  walker.scene.updateMatrixWorld(true)
  walker.scene.traverse(m=>{
    if(!m.isSkinnedMesh)return
    assert.deepEqual(m.skeleton.bones.map(b=>b.name),Object.keys(rig))
    m.skeleton.bones.forEach((b,i)=>{
      near(b.getWorldPosition(new V()),new V(...rig[b.name]))
      const inv=new Matrix4().multiplyMatrices(b.matrixWorld,m.skeleton.boneInverses[i])
      inv.elements.forEach((n,j)=>assert.ok(Math.abs(n-(j%5===0?1:0))<1e-6))
    })
  })
})

// Signed ray crossings count containing solids. Unlike a pivot-only comparison
// this fails if an arm section ends short of either analytical joint.
function contains(mesh,origin){
  const {index,attributes:{position:p}}=mesh.geometry
  for(const direction of [new V(1,.234,.13),new V(.157,-1,.38),new V(.219,.176,-1)]){
    const ray=new Ray(origin,direction.normalize())
    let count=0
    for(let i=0;i<index.count;i+=3){
      const [a,b,c]=[0,1,2].map(j=>point(p,index.getX(i+j)))
      if(ray.intersectTriangle(a,b,c,false,new V()))count+=Math.sign(b.sub(a).cross(c.sub(a)).dot(direction))
    }
    assert.ok(count>0,mesh.name+' joint lies outside geometry at '+origin.toArray())
  }
}
test('both shoulders, elbows and glove sockets have physical overlap in every link frame',()=>{
  const get=n=>driver.scene.getObjectByName(n)
  assert.equal(get('Helmet').parent,get('Suit'))
  near(get('Helmet').position,new V(0,.544,.077))
  for(const [i,s] of ['L','R'].entries()){
    const sign=i?1:-1
    for(const [name,p] of [['Suit',new V(sign*.173,.361,.095)],['Upper'+s,new V()],['Upper'+s,new V(0,.234,0)],
      ['Fore'+s,new V()],['Fore'+s,new V(0,.244,0)],['Grip'+s,new V(.016*sign,-.024,.061)]]){
      const mesh=get(name)
      near(mesh.position,new V())
      contains(mesh,p)
    }
  }
})
function joints(rig,onRim=true){
  for(const [i,a] of rig.links.entries()){
    near(a.upper.localToWorld(new V(0,.234,0)),a.fore.getWorldPosition(new V()))
    near(a.fore.localToWorld(new V(0,.244,0)),a.glove.localToWorld(new V(i?.016:-.016,-.024,.061)))
    assert.ok(a.fore.scale.y>=.99&&a.fore.scale.y<1.12)
    if(!i||onRim)assert.ok(Math.abs(a.glove.getWorldPosition(new V()).distanceTo(rig.base.getWorldPosition(new V()))-rig.radius)<1e-6)
  }
}
for(const id of ['rive','clio'])test(id+' steering sweep, head pivot and view visibility',()=>{
  const body=new Group(),native=new Group(),wheel=new Group(),spec=playerSpecs[id]
  wheel.name='Handwheel';native.add(wheel);body.add(native)
  const rig=cockpitRig(body,native,driver.scene,spec,[])
  rig.radius=spec.radius
  for(let i=-100;i<=100;i++){
    rig.update({steer:i/100,rimKick:.025*Math.sin(i),ay:4,ax:2,roll:.02,pitch:.01,shiftImpulse:.2,omega:.4,cockpit:i>0})
    body.updateMatrixWorld(true)
    assert.equal(rig.head.visible,i<=0)
    joints(rig)
  }
  rig.update({parked:true,steer:0,rimKick:0})
  assert.ok(!rig.head.visible&&!rig.driver.visible&&rig.links.every(a=>!a.glove.visible))
})
test('real Chipie gear gates and parking lever keep the wrist seated on the glove',async()=>{
  const models={driver:driver.scene}
  for(const key of ['clio','clio_lod'])models[key]=(await load(key)).scene
  const car=vehicleFactory(models,'clio')()
  car.batchFinishes()
  assert.ok(car.cabin.inside.parts.includes(car.controls.links[1].glove))
  car.controls.radius=car.spec.radius
  for(const gear of [2,3,4,5,4,3,2,1,-1,1]){
    for(let i=0;i<60;i++){
      car.update({gear,cockpit:true,steer:.54*Math.sin(i/23),roll:.02,pitch:-.01},1/60)
      car.root.updateMatrixWorld(true)
      joints(car.controls,i===59)
    }
  }
  for(const hz of [30,60,120])for(let i=0;i<=hz*2;i++){
    car.update({hand:i<=hz?1:0,steer:.59*Math.sin(i*7/hz),cockpit:true,gear:1},1/hz)
    car.root.updateMatrixWorld(true)
    joints(car.controls,i===hz*2)
  }
  car.dispose()
})
test('driver alone closes both ankle chains on slopes and passes every gait bound',()=>{
  const player=walkerFactory([walker.scene])
  for(let i=0;i<800;i++){
    const t=i/120
    player.update({speed:Math.sin(t*3.2)*5.3,turn:Math.sin(t*2.7),groundL:.057*Math.sin(t*3),groundR:-.033*Math.cos(t*2.1)},1/120)
    player.root.updateMatrixWorld(true)
    for(const leg of player.legs){
      near(leg.shoe.getWorldPosition(new V()).multiplyScalar(1/player.scale),leg.ankle,.00002)
      assert.ok(leg.foot.y>-.061)
    }
  }
  player.dispose()
  const run=walkerFactory([walker.scene])
  for(const speed of [0,.5,1.25,1.72,2.1,2.5,3.8,4.6,5.3,6.6]){
    const heights=[],velocity=[],h=run.root.getObjectByName('Hips')
    let stable=0,last
    for(let i=0;i<660;i++){
      run.update({speed},1/120)
      if(i<240)continue
      if(heights.length){
        const v=120*(h.position.y-heights.at(-1))
        assert.ok(Math.abs(v)<.72)
        if(velocity.length)assert.ok(120*Math.abs(v-velocity.at(-1))<21)
        velocity.push(v)
      }
      heights.push(h.position.y)
      const foot=run.feet[0]
      if(last&&foot.y<.0001&&last.y<.0001&&Math.abs((foot.z-last.z)*120-speed)<.012)stable++
      last=foot.clone()
    }
    assert.ok(Math.max(...heights)-Math.min(...heights)<.055)
    if(speed>=.7)assert.ok(stable>55)
  }
  run.dispose()
})
