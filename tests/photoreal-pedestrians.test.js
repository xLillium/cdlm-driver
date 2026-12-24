import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {walkerFactory} from '../src/vehicle_walker.js'

const letters=[...'abcdef']
const load=async key=>{
  const raw=readFileSync(new URL('../public/assets/vehicle_'+key+'.glb',import.meta.url))
  return (await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')).scene
}
const scenes=await Promise.all(['walker',...letters.map(c=>'local_'+c)].map(load))
const factory=walkerFactory(scenes)
const HAIR=7

// Connected pieces of one textile band. Vertices split at a normal seam
// share a position, so join those before following the triangles.
function pieces(geometry,band){
  const {position:p,_dye:dye}=geometry.attributes,index=geometry.index
  const parent=Uint32Array.from({length:p.count},(_,i)=>i)
  const find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
  const seen=new Map()
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e5)).join()
    if(seen.has(key))parent[find(i)]=find(seen.get(key));else seen.set(key,i)
  }
  for(let i=0;i<index.count;i+=3)for(const k of [1,2])
    parent[find(index.getX(i+k))]=find(index.getX(i))
  const found=new Set()
  for(let i=0;i<p.count;i++)if(dye.getY(i)===band)found.add(find(i))
  return found.size
}

test('hair is laid in separate locks inside the portrait and street budgets',()=>{
  letters.forEach((letter,seed)=>{
    const actor=factory.createLocal(seed),[near,far]=actor.lod.levels.map(l=>l.object)
    assert.ok(pieces(near.geometry,HAIR)>120,letter+' has a moulded hairpiece')
    assert.ok(near.geometry.index.count/3<=60000&&far.geometry.index.count/3<=8000)
    assert.equal(near.material.name,'VertexCloth')
    assert.equal(near.skeleton.bones.length,21)
    actor.dispose()
  })
})

test('fingers curl towards the palm, more at the little finger than the index',()=>{
  letters.forEach((letter,seed)=>{
    const actor=factory.createLocal(seed),mesh=actor.lod.levels[0].object
    const {position:p,skinIndex:j}=mesh.geometry.attributes
    const slot=mesh.skeleton.bones.indexOf(actor.arms[1].hand)
    // Bind pose: +X is the back of the right hand and -Z its index finger.
    const reach=(lo,hi)=>{
      let inner=Infinity
      for(let i=0;i<p.count;i++)if(j.getX(i)===slot&&j.getY(i)===slot&&p.getY(i)<.745&&p.getZ(i)>lo&&p.getZ(i)<hi)
        inner=Math.min(inner,p.getX(i))
      return inner
    }
    const wrist=mesh.skeleton.boneInverses[slot].elements[12]*-1
    const little=wrist-reach(.012,.05),index=wrist-reach(-.045,-.028)
    assert.ok(little>.035&&little<.075,letter+' little finger '+little)
    assert.ok(index>.015&&index<little,letter+' index '+index)
    actor.dispose()
  })
})

test('a stroll keeps one sole on the paving and swings the arms loosely',()=>{
  const v=new Vector3()
  letters.forEach((letter,seed)=>{
    const actor=factory.createLocal(seed),mesh=actor.lod.levels[1].object
    const {position:p}=mesh.geometry.attributes
    const soles=[];for(let i=0;i<p.count;i++)if(p.getY(i)<.03)soles.push(i)
    for(let i=0;i<90;i++)actor.update({speed:1.27},1/60)
    let front=-Infinity,back=Infinity
    for(let i=0;i<72;i++){
      actor.update({speed:1.27},1/60)
      actor.root.updateMatrixWorld(true);mesh.skeleton.update()
      let low=Infinity
      for(const j of soles)low=Math.min(low,mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld).y)
      assert.ok(low>-.006&&low<.0045,letter+' sole at '+low)
      const x=actor.arms[0].upper.rotation.x
      front=Math.max(front,x);back=Math.min(back,x)
    }
    assert.ok(front-back>.28&&front-back<.72,letter+' swing '+(front-back))
    actor.dispose()
  })
})

test('gloss keeps its highlights and no signed base reaches WGSL pow()',()=>{
  const code=readFileSync(new URL('../src/character-craft.js',import.meta.url),'utf8')
  const [,matte,gloss]=code.match(/knee = mix\(([\d.]+), [\d.]+, gloss\), range = mix\([\d.]+, ([\d.]+), gloss\)/)
  assert.ok(+matte<1&&+gloss+1.3>=4.2)
  for(const [,body] of code.matchAll(/wgslFn\(`([^`]*)`/g))assert.doesNotMatch(body,/\bpow\s*\(/)
})
