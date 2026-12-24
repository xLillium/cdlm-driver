import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshBasicMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {dressTree} from '../src/foliage-craft.js'
import {treeSizes} from '../src/woodland.js'
import {TreeSurvey} from '../src/tree-survey.js'

test('visual variation is deterministic across tiers and leaves the tree survey intact',()=>{
  const rows=Array.from({length:96},(_,i)=>[i*4.5,23,41,12,4,i%6])
  const packed=new TreeSurvey(rows),array=treeSizes(rows),survey=treeSizes(packed)
  const scratch=[],aspects=[]
  for(let i=0;i<rows.length;i++){
    const [x,z,y,h,r,kind]=survey.at(i,scratch)
    assert.deepEqual(array.at(i),scratch)
    assert.deepEqual([x,z,y,12,4,kind],rows[i])
    assert.ok(h>10&&h<14&&r>3.2&&r<4.8)
    aspects.push(h/r)
  }
  assert.ok(Math.max(...aspects)-Math.min(...aspects)>1)
  assert.deepEqual([...packed],rows)
})

test('folded and flat sprays open around their centres and retain the nursery wind joints',async()=>{
  const b=readFileSync(new URL('../public/assets/woodland.glb',import.meta.url))
  const loader=new GLTFLoader().register(()=>({
    name:'geometry',loadMaterial:async()=>new MeshBasicMaterial()
  }))
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  const v=new Vector3()
  function centre(p,i){
    const c=new Vector3()
    for(let j=i;j<i+4;j++)c.add(v.fromBufferAttribute(p,j))
    return c.multiplyScalar(.25)
  }
  for(const tier of ['Tree','Grove'])for(let species=0;species<5;species++){
    const mesh=part=>scene.getObjectByName(tier+species+part).geometry
    const crown=mesh('Crown'),bole=mesh('Bole')
    const {position:p,_pivot,_fork}=crown.attributes
    const original=p.clone(),pivot=_pivot.clone(),fork=_fork.clone()
    const stride=tier==='Tree'?5:4
    assert.equal(p.count%stride,0)
    dressTree(crown,bole,species,tier==='Grove')
    assert.deepEqual(_pivot.array,pivot.array)
    assert.deepEqual(_fork.array,fork.array)
    let before=0,after=0
    for(let i=0;i<p.count;i+=stride){
      const c=centre(original,i)
      assert.ok(centre(p,i).distanceTo(c)<1e-5)
      before+=v.fromBufferAttribute(original,i).distanceToSquared(c)
      after+=v.fromBufferAttribute(p,i).distanceToSquared(c)
    }
    assert.ok(after>before*.3&&after<before*.93)
    assert.ok(bole.boundingBox.min.y<0)
    assert.ok(bole.attributes.color.getX(0)>.88)
  }
})
