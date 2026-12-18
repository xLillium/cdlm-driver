// Sample the shipped Three.js animation in the authored bind frame for studio QA.
import { readFileSync,writeFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Matrix4, Vector3 } from 'three'
import { walkerFactory } from '../../../../src/vehicle_walker.js'
const tmp='qa/tmp/baku-chars/residents/', loader=new GLTFLoader()
const keys=['walker',...Array.from('abcdef',l=>'local_'+l)]
const scenes=await Promise.all(keys.map(async name=>{
  const data=readFileSync((process.argv[2]==='draft' && name!=='walker'?tmp:'public/assets/')+'vehicle_'+name+'.glb')
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene
}))
const driver=walkerFactory(scenes)
for(let seed=0;seed<6;seed++){
  const p=driver.createLocal(seed), letter='abcdef'[seed]
  for(const [pose,state] of Object.entries({
      idle:{speed:0,look:[-.19,.18,-.086,.164,-.23,.105][seed],blink:0},
      seated:{pose:'seated',seatHeight:.46,tableHeight:.74,blink:0,look:.29},
      stride:{speed:2.84,look:.19,blink:0}
  })){
    for(let i=0;i<42;i++) p.update(state,1/60)
    p.root.updateMatrixWorld(true)
    const mesh=p.lod.levels[0].object
    mesh.skeleton.update()
    const {position,normal,skinIndex,skinWeight}=mesh.geometry.attributes
    const a=new Vector3(),v=new Vector3(),n=new Vector3()
    const matrices=mesh.skeleton.bones.map((_,i)=>new Matrix4().fromArray(mesh.skeleton.boneMatrices,i*16))
    const result=new Float32Array(position.count*6)
    let floor=2,top=-1
    for(let i=0;i<position.count;i++){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      floor=Math.min(floor,v.y)
      top=Math.max(top,v.y)
      v.toArray(result,6*i)
      n.set(0,0,0)
      for(let j=0;j<2;j++){
        const w=skinWeight.getComponent(i,j)
        if(w)n.addScaledVector(a.fromBufferAttribute(normal,i).transformDirection(matrices[skinIndex.getComponent(i,j)]),w)
      }
      n.normalize().toArray(result,6*i+3)
    }
    console.log(letter,pose,floor.toFixed(5),top.toFixed(3))
    writeFileSync(tmp+pose+'-'+letter+'.bin',result)
  }
  p.dispose()
}
driver.dispose()
