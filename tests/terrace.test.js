import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,MeshStandardMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {walkerFactory} from '../src/vehicle_walker.js'
import {accessories,holdItem} from '../src/errand-props.js'

async function localRig(key){
  const data=readFileSync(new URL('../public/assets/vehicle_'+key+'.glb',import.meta.url))
  const glb=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  return glb.scene
}

test('Coffee moves from the table to the lips across the six local rigs',async()=>{
  const keys=['walker','local_a','local_b','local_c','local_d','local_e','local_f']
  const pool=walkerFactory(await Promise.all(keys.map(localRig)))
  const row={carry:'coffee'},p=new Vector3()
  accessories([row],[],new Group(),new MeshStandardMaterial())
  for(let seed=121;seed<=126;seed++){
    const actor=pool.createLocal(seed)
    for(const sip of [0,.25,.5,.75,1,.75,.5,.25,0]){
      actor.update({pose:'seated',seatHeight:.46,tableHeight:.74,sip},1/60)
      actor.root.updateMatrixWorld(true)
      holdItem(row,actor,sip)
      const cup=row.item.position
      assert.ok(Math.abs(cup.x)<.17&&cup.y>.77&&cup.z<-.16)
      if(!sip)assert.ok(Math.abs(cup.y-.782)<.014)
      if(sip===1){
        actor.head.getWorldPosition(p)
        assert.ok(Math.abs(cup.x-p.x)<.046)
        assert.ok(Math.abs(cup.y-p.y+.05)<.035)
        assert.ok(Math.abs(cup.z-p.z+.15)<.04)
      }
    }
    actor.dispose()
  }
})
