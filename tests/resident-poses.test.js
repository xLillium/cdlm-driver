import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Group,Object3D,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {track} from '../src/math.js'
import {Residents} from '../src/walk.js'
import {walkerFactory} from '../src/vehicle_walker.js'

const load=async key=>{
  const bytes=await readFile(new URL('../public/assets/vehicle_'+key+'.glb',import.meta.url))
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
}
const factory=walkerFactory([await load('walker'),await load('local_a')])

// Two identical people in two scenes. One goes through the rig's own matrix
// walk, the other through Three's, and every number has to agree.
function twins(){
  return [0,1].map(()=>{
    const scene=new Group(),actor=factory.createLocal(121)
    scene.position.set(3,1,-2);scene.add(actor.root)
    return {scene,actor}
  })
}
function same(a,b,where){
  for(const key of ['matrix','matrixWorld','bindMatrixInverse'])
    if(a[key])assert.deepStrictEqual(a[key].elements,b[key].elements,where+' '+a.name+' '+key)
  assert.equal(a.matrixWorldNeedsUpdate,b.matrixWorldNeedsUpdate,where+' '+a.name+' pending')
  assert.equal(a.children.length,b.children.length,where+' '+a.name)
  a.children.forEach((child,i)=>same(child,b.children[i],where))
}

test('A resident\'s joints get the matrices Three would give them as props and flags change',()=>{
  const [mine,theirs]=twins()
  const step=(where,edit,force)=>{
    for(const {actor} of [mine,theirs])edit?.(actor)
    mine.scene.updateMatrixWorld(force)
    theirs.scene.updateMatrix();theirs.scene.matrixWorld.copy(theirs.scene.matrix)
    Object3D.prototype.updateMatrixWorld.call(theirs.actor.root,true)
    same(mine.actor.root,theirs.actor.root,where)
  }
  const pose=(speed,extra)=>actor=>{
    actor.update({speed,turn:.7,groundL:.11,groundR:-.04,...extra},1/60)
    actor.root.position.x+=speed/60
  }
  const prop=actor=>actor.arms[1].hand.getObjectByName('prop')
  step('first')
  for(let i=0;i<40;i++)step('walking '+i,pose(1.4))
  step('carrying',pose(1.2,{carry:'bag',gesture:.6}))
  step('seated',actor=>actor.update({pose:'seated',sip:.7},1/60))
  step('a prop in the hand',actor=>{
    const item=new Group();item.name='prop';item.position.set(.1,-.2,0);item.add(new Object3D())
    actor.arms[1].hand.add(item)
  })
  step('the prop moves',actor=>{prop(actor).rotation.y=1;pose(1)(actor)})
  step('passed to the other hand',actor=>actor.arms[0].hand.attach(prop(actor)))
  step('one prop swapped for another',actor=>{
    const hand=actor.arms[0].hand,other=new Group();other.position.z=2
    hand.remove(hand.children.at(-1));hand.add(other)
  })
  step('put down',actor=>actor.arms[0].hand.children.at(-1).removeFromParent())
  step('a frozen joint',actor=>{actor.head.matrixAutoUpdate=false;pose(1)(actor)})
  step('forced',pose(1),true)
  step('a pivot',actor=>{actor.head.matrixAutoUpdate=true;actor.chest.pivot=new Vector3(.1,0,0);pose(1)(actor)})

  const hidden=mine.actor.head.matrixWorld.clone()
  mine.actor.root.visible=false
  pose(2)(mine.actor);mine.scene.updateMatrixWorld()
  assert.deepStrictEqual(mine.actor.head.matrixWorld.elements,hidden.elements)
  pose(2)(theirs.actor);mine.actor.root.visible=true
  step('shown again')
})

test('Joint angles and quaternions stay in step through walking and sitting',()=>{
  const actor=factory.createLocal(122)
  for(const state of [{speed:1.3,carry:'bag'},{speed:0,gesture:1},{pose:'seated',sip:.5},{speed:3.6}]){
    actor.update(state,1/30)
    actor.root.traverse(o=>{
      if(!o.isBone)return
      const q=o.quaternion.clone().setFromEuler(o.rotation)
      assert.ok(Math.abs(q.dot(o.quaternion))>1-1e-9,o.name)
    })
  }
})

test('A full street keeps the fourteen nearest people, nearest first and in map order at ties',()=>{
  const net={map:{ways:[]},floors:{rect(){}},ceilings:{rect(){}},walls:{rect(){},segment(){}},
    trees:{at:()=>[],rect(){}},height:()=>0}
  const stage={scene:new Group(),quality:'quality',hour:.3,rain:0}
  const people=new Residents(stage,net,factory)
  // Rings at the same distances, so most comparisons for a full list are ties.
  for(let i=0;i<60;i++){
    const x=4+(i*7%11)*3,path=track([{x,z:0,y:0},{x,z:.001*30,y:0}])
    people.routes.push({path,mid:{x:i%2?-x:x,z:0},speed:0,delay:0,visit:i===47?'crossing':undefined,
      pose:{x:80,z:0,y:0,yaw:0,speed:0}})
  }
  const focus={x:0,y:0,z:0}
  people.update(focus,1,1/60)
  const rank=r=>r.visit==='crossing'?-1:Math.hypot(r.mid.x,r.mid.z)
  const expected=people.routes.map((r,i)=>i).sort((a,b)=>rank(people.routes[a])-rank(people.routes[b])||a-b).slice(0,14)
  assert.deepStrictEqual(people.candidates.map(r=>people.routes.indexOf(r)),expected)
})
