import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshBasicMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {dressTree} from '../src/foliage-craft.js'
import {standPigments} from '../src/foliage-shading.js'
import {summer,treeSizes} from '../src/woodland.js'
import {treeForm} from '../src/thicket.js'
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

async function nursery(){
  const b=readFileSync(new URL('../public/assets/woodland.glb',import.meta.url))
  const loader=new GLTFLoader().register(()=>({
    name:'geometry',loadMaterial:async()=>new MeshBasicMaterial()
  }))
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  return (tier,species,part)=>scene.getObjectByName(tier+species+part).geometry.clone()
}
const library=nursery()

test('folded and flat sprays open around their centres and retain the nursery wind joints',async()=>{
  const mesh=await library,v=new Vector3()
  function centre(p,i){
    const c=new Vector3()
    for(let j=i;j<i+4;j++)c.add(v.fromBufferAttribute(p,j))
    return c.multiplyScalar(.25)
  }
  for(const tier of ['Tree','Grove'])for(let species=0;species<5;species++){
    const crown=mesh(tier,species,'Crown'),bole=mesh(tier,species,'Bole')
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

test('broadleaf Grove spray area stays within 5% of the detailed tree used for the impostor',async()=>{
  const mesh=await library
  function area(tier,species){
    const crown=mesh(tier,species,'Crown')
    dressTree(crown,mesh(tier,species,'Bole'),species,tier==='Grove')
    const vertex=(v,i)=>v.fromBufferAttribute(crown.attributes.position,crown.index.getX(i))
    const a=new Vector3(),u=new Vector3(),v=new Vector3()
    let sum=0
    for(let i=0;i<crown.index.count;i+=3){
      vertex(a,i)
      sum+=vertex(u,i+1).sub(a).cross(vertex(v,i+2).sub(a)).length()*.5
    }
    return sum
  }
  for(let i=0;i<4;i++){
    const ratio=area('Grove',i)/area('Tree',i)
    assert.ok(Math.abs(ratio-1)<.05,`species ${i} Grove/Tree area ${ratio}`)
  }
})

test('summer oak warmth stays bounded through branch, survey and stand tinting',async()=>{
  const mesh=await library,[red,green]=summer[0]
  const {base,grove,shoot,groveAxis,shootAxis}=standPigments
  for(const tier of ['Tree','Grove']){
    const crown=mesh(tier,0,'Crown')
    dressTree(crown,mesh(tier,0,'Bole'),0,tier==='Grove')
    const {color}=crown.attributes
    let r=0,g=0
    for(let j=0;j<color.count;j++){r+=color.getX(j);g+=color.getY(j)}
    const samples=[]
    for(let id=0;id<2048;id++){
      const x=id*13.7-900,z=271*Math.sin(id*1.7)
      const {warmth}=treeForm([x,z,40,12,4,0],id,{r:4,h:12})
      const phase=axis=>axis[0]*x+axis[1]*z
      const tint=k=>base[k]+grove[k]*Math.sin(phase(groveAxis))+shoot[k]*Math.cos(phase(shootAxis))
      samples.push((r/g)*(red/green)*(1+warmth)*tint(0)/tint(1))
    }
    samples.sort((a,b)=>a-b)
    const p95=samples[Math.floor(.95*samples.length)]
    assert.ok(p95<=1.08&&samples.at(-1)<1.15,`${tier} oak R/G p95 ${p95}, max ${samples.at(-1)}`)
  }
})
