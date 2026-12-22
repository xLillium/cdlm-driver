import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {AttachedBindMode,BoxGeometry,DetachedBindMode,DirectionalLight,Group,Matrix4,Mesh,MeshBasicMaterial,Object3D,PerspectiveCamera,Scene,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {matrixRoster} from '../src/matrix-roster.js'
import {vehicleAsset,vehicleFactory} from '../src/vehicles.js'
import {walkerFactory} from '../src/vehicle_walker.js'

// Three's own walk on a twin graph is the reference: every number of every
// matrix must be the same one, down to the sign of a zero.
function sameMatrix(a,b,where){
  for(let i=0;i<16;i++)if(!Object.is(a.elements[i],b.elements[i]))assert.fail(`${where} [${i}] ${a.elements[i]} !== ${b.elements[i]}`)
}
function sameNode(a,b,where){
  for(const key of ['matrix','matrixWorld','bindMatrixInverse','matrixWorldInverse'])if(a[key])sameMatrix(a[key],b[key],where+' '+key)
  if(a.matrixWorldNeedsUpdate!==b.matrixWorldNeedsUpdate)assert.fail(where+' pending')
}
function sameGraph(a,b,where){
  sameNode(a,b,where+' '+a.type+' '+a.name)
  assert.equal(a.children.length,b.children.length,where)
  for(let i=0;i<a.children.length;i++)sameGraph(a.children[i],b.children[i],where)
}
function random(seed){
  return ()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}

function town(seed,log){
  const next=random(seed),scene=new Scene(),all=[]
  scene.matrixAutoUpdate=seed%3===0
  const note=(o,force)=>log.push(o.name+' '+!!force)
  class Still extends Group{updateMatrixWorld(force){note(this,force)}}
  class Own extends Group{updateMatrixWorld(force){note(this,force);super.updateMatrixWorld(force)}}
  class Composed extends Group{updateMatrix(){super.updateMatrix();this.matrix.elements[13]+=.25}}
  const box=new BoxGeometry(),plain=new MeshBasicMaterial()
  const skin=mode=>{
    const mesh=new SkinnedMesh(box,plain)
    mesh.bindMode=mode;mesh.bindMatrix.makeTranslation(next(),next(),next())
    return mesh
  }
  const make=[
    ()=>new Object3D(),()=>new Object3D(),()=>new Group(),()=>new Group(),()=>new Group(),()=>new Mesh(box,plain),
    ()=>skin(AttachedBindMode),()=>skin(DetachedBindMode),()=>new PerspectiveCamera(),()=>new DirectionalLight(),
    ()=>new Still(),()=>new Own(),()=>new Composed()
  ]
  const value=()=>{const r=next();return r<.15?0:r<.25?-0:r<.3?1:next()*8-4}
  const pose=o=>{
    o.position.set(value(),value(),value())
    if(next()<.6)o.rotation.set(value(),value(),value())
    if(next()<.4)o.scale.set(next()<.2?-1:1,.5+next(),next()<.3?1:next()*2)
  }
  const spawn=(kind=make[Math.floor(next()*make.length)])=>{
    const o=kind()
    o.name='n'+all.length;pose(o)
    if(next()<.12)o.pivot=new Vector3(value(),value(),value())
    if(next()<.15)o.matrixAutoUpdate=false
    if(next()<.08)o.matrixWorldAutoUpdate=false
    all.push(o)
    return o
  }
  const above=(o,child)=>{for(let p=o;p;p=p.parent)if(p===child)return true;return false}
  for(let i=0;i<140;i++){
    const parent=i<20||next()<.2?scene:all[Math.floor(next()*all.length)]
    parent.add(spawn())
  }
  // A mount that borrows another node's world matrix, as the beam mount does.
  const mount=new Group()
  mount.name='mount';mount.matrixWorldAutoUpdate=false;mount.matrixWorld=all[3].matrixWorld
  mount.add(spawn(),spawn())
  scene.add(mount)
  const pick=()=>all[Math.floor(next()*all.length)]
  const stir=()=>{
    for(const o of all){
      if(next()<.15)pose(o)
      if(next()<.02)o.position.x=-o.position.x
      if(next()<.01)o.pivot=o.pivot?null:new Vector3(value(),value(),value())
      if(next()<.01)o.matrixAutoUpdate=!o.matrixAutoUpdate
      if(next()<.01)o.matrixWorldAutoUpdate=!o.matrixWorldAutoUpdate
      // Matrices written from outside, whether Three will keep them or not.
      if(next()<.02)o.matrix.makeTranslation(value(),value(),value())
      if(next()<.02)o.matrixWorld.makeTranslation(value(),value(),value())
      if(next()<.02)o.matrixWorldNeedsUpdate=true
      if(next()<.02)o.visible=!o.visible
      if(next()<.005)o.updateWorldMatrix(next()<.5,next()<.5)
    }
  }
  const edit=()=>{
    const o=pick(),how=Math.floor(next()*5),to=next()<.3?scene:pick()
    if(how===0)o.removeFromParent()
    else if(how===1)scene.add(spawn())
    else if(!above(to,o))how===2?to.attach(o):to.add(o)
  }
  return {scene,all,next,stir,edit}
}

test('the flat walk gives Three\'s matrices and calls on randomised graphs',()=>{
  let flat=0,frames=0
  for(let seed=1;seed<=60;seed++){
    const logs=[[],[]],mine=town(seed,logs[0]),theirs=town(seed,logs[1]),next=random(seed*977)
    const state=matrixRoster({scene:mine.scene})
    for(let frame=0;frame<120;frame++){
      const edit=next()<.05,force=next()<.05?true:undefined
      for(const side of [mine,theirs]){
        side.stir()
        if(edit)side.edit()
        side.scene.updateMatrixWorld(force)
      }
      sameGraph(mine.scene,theirs.scene,`seed ${seed}, frame ${frame}`)
      for(let i=0;i<mine.all.length;i++)sameNode(mine.all[i],theirs.all[i],'detached '+i)
      assert.deepEqual(logs[0],logs[1],`calls at seed ${seed}, frame ${frame}`)
      logs[0].length=logs[1].length=0
      frames++;if(!state.dirty)flat++
    }
  }
  assert.ok(flat>frames/2,flat+' of '+frames)
})

test('only a change to the listed shape sends it back to Three, and it can be switched off',()=>{
  const scene=new Scene(),car=new Group(),wheel=new Group()
  class Actor extends Group{updateMatrixWorld(force){super.updateMatrixWorld(force)}}
  const actor=new Actor(),hand=new Group(),prop=new Group()
  car.add(wheel);actor.add(hand);scene.add(car,actor)
  const state=matrixRoster({scene})
  const settle=()=>{for(let i=0;i<8;i++)scene.updateMatrixWorld()}
  settle()
  const list=state.list
  assert.deepEqual(list.map(e=>e.node),[car,wheel,actor])
  hand.add(prop);hand.remove(prop);settle()
  assert.equal(state.list,list,'A prop inside an actor leaves the list alone')
  wheel.add(prop)
  assert.equal(state.dirty,true)
  prop.position.x=2;scene.updateMatrixWorld()
  assert.equal(prop.matrixWorld.elements[12],2,'A new node is posed at once')
  settle()
  assert.ok(state.list.some(e=>e.node===prop))
  state.enabled=false
  car.position.y=3;scene.updateMatrixWorld()
  assert.equal(prop.matrixWorld.elements[13],3)
})

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}})
const context=new Proxy({},{get:(o,k)=>k in o?o[k]:(o[k]=()=>({width:10,addColorStop(){},data:new Uint8Array(4)})),set:(o,k,v)=>(o[k]=v,true)})
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>context})}
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const load=async key=>{
  const b=await readFile(new URL('../public/assets/'+key+'.glb',import.meta.url))
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}

test('driven cars, the cockpit, the beam mount and residents match Three',async()=>{
  const models={}
  for(const id of ['clio','clio_lod','driver','city_lod'])models[id]=await load(vehicleAsset(id))
  const cars=vehicleFactory(models,'clio')
  const people=walkerFactory([await load('vehicle_walker'),await load('vehicle_local_a')])
  class Survey extends Group{updateMatrixWorld(){}}
  const build=()=>{
    const scene=new Scene(),player=cars('clio'),other=cars('city',true),resident=people.createLocal(121)
    scene.matrixAutoUpdate=false
    const survey=new Survey(),camera=new PerspectiveCamera(58,1,.12,3800),sun=new DirectionalLight()
    scene.add(survey,camera,sun,sun.target,player.root,other.root,resident.root)
    player.mountBeam(scene)
    return {scene,player,other,resident,camera}
  }
  const mine=build(),theirs=build(),state=matrixRoster({scene:mine.scene})
  for(let frame=0;frame<240;frame++){
    const t=frame/144,parked=frame>200
    for(const {scene,player,other,resident,camera} of [mine,theirs]){
      player.root.position.set(12+t*9,30,-7);player.root.rotation.y=t*.3
      player.update({speed:9,v:9,steer:Math.sin(t*4)*.3,roll:.02,pitch:.01,omega:.2,cockpit:frame%90<60,parked,brake:frame%50<10},1/144)
      other.root.position.set(t*4,30,5)
      if(frame<120)other.update({speed:4,v:4,steer:.05},1/144)
      resident.update({speed:1.3,turn:.4},1/144);resident.root.position.x+=1.3/144
      camera.position.copy(player.root.position);camera.position.y+=1.2
      // A car leaves the street and comes back.
      if(frame===100)other.root.removeFromParent()
      if(frame===140)scene.add(other.root)
      scene.updateMatrixWorld()
    }
    sameGraph(mine.scene,theirs.scene,'frame '+frame)
  }
  assert.equal(state.dirty,false)
  assert.ok(state.list.length>100,String(state.list.length))
})
