import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const report=name=>JSON.parse(read('qa/landmarks/landmark_'+name+'.json'))
const loader=new GLTFLoader().register(parser=>({
  name:'geometry',
  loadMaterial:i=>Promise.resolve(new MeshBasicMaterial({name:parser.json.materials[i].name}))
}))

async function landmark(name){
  const b=read('public/assets/landmark_'+name+'.glb')
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  const parts=[]
  scene.traverse(m=>{if(m.isMesh)parts.push(m)})
  const {materials,draws}=report(name)
  assert.equal(parts.length,draws)
  assert.deepEqual(parts.map(m=>m.material.name).sort(),materials.sort())
  const a=new Vector3(),b1=new Vector3(),c=new Vector3(),n=new Vector3(),tmp=new Vector3()
  for(const {geometry:{index,attributes}} of parts){
    const {position,normal,color}=attributes
    assert.ok(index&&color.normalized&&color.itemSize===4)
    for(const attr of Object.values(attributes))assert.ok(attr.array.every(Number.isFinite))
    for(let i=0;i<index.count;i+=3){
      const u=index.getX(i),v=index.getX(i+1),w=index.getX(i+2)
      a.fromBufferAttribute(position,u)
      b1.fromBufferAttribute(position,v).sub(a)
      c.fromBufferAttribute(position,w).sub(a)
      n.fromBufferAttribute(normal,u).add(tmp.fromBufferAttribute(normal,v)).add(tmp.fromBufferAttribute(normal,w))
      assert.ok(b1.cross(c).dot(n)>0,'non-degenerate triangle facing its exported normals')
    }
  }
  return parts
}

for(const suffix of ['','_lod']){
  test('middle tower stone crosses stand forward of all three lights '+suffix,async()=>{
    const parts=await landmark('chateau'+suffix)
    const {facade_angle_rad:yaw,towers_local:towers}=report('chateau')
    const [x,y,r]=towers[1],axis=new Vector3(0,1,0)
    const centre=new Vector3(x,0,-y).applyAxisAngle(axis,yaw)
    const direction=new Vector3(0,0,-1).applyAxisAngle(axis,yaw+.055)
    const right=new Vector3(1,0,0).applyAxisAngle(axis,yaw+.055)
    function cast(u,h){
      const origin=centre.clone().addScaledVector(right,u).addScaledVector(axis,h)
        .addScaledVector(direction,-r-1)
      const [hit]=new Raycaster(origin,direction,0,2).intersectObjects(parts,false)
      assert.ok(hit,'missing surface at '+u+', '+h)
      return hit
    }
    for(const z of [7.341,11.413,15.364]){
      const mullion=cast(0,z+.91),transom=cast(.24,z+1.30)
      for(const x of [-.24,.24])for(const h of [.91,1.66]){
        const pane=cast(x,z+h)
        if(!suffix)assert.match(pane.object.material.name,/Plomb$/)
        assert.ok(pane.distance-Math.max(mullion.distance,transom.distance)>.32)
      }
    }
  })

  test('Gambetta zinc projects beyond both surveyed cornices '+suffix,async()=>{
    const parts=await landmark('gambetta'+suffix)
    const {facades,origin}=JSON.parse(read('blender_src/gambetta_site.json'))
    for(const name of ['boulanger','boucher']){
      const {origin:[x,y,z],length,angle,outline}=facades[name]
      const height=Math.min(...outline.flatMap(row=>row.slice(2)))
      const start=new Vector3(length*.5,height-.072,1).applyAxisAngle(new Vector3(0,1,0),angle)
        .add(new Vector3(x-origin[0],z-origin[2],origin[1]-y))
      const ray=new Raycaster(start,new Vector3(-Math.sin(angle),0,-Math.cos(angle)),0,.67)
      const [hit]=ray.intersectObjects(parts,false)
      assert.ok(hit,name+' gutter')
      if(!suffix)assert.match(hit.object.material.name,/Iron$/)
    }
    if(suffix)return
    const {rooms}=report('gambetta')
    const centres=rooms.map(()=>new Vector3())
    const counts=rooms.map(()=>0)
    for(const mesh of parts.filter(m=>/Logis|Veille/.test(m.material.name))){
      const {position,uv}=mesh.geometry.attributes
      for(let i=0;i<position.count;i++){
        const probe=Math.round(uv.getY(i)/4)
        centres[probe].add(new Vector3().fromBufferAttribute(position,i))
        counts[probe]++
      }
    }
    assert.equal(rooms.length,67)
    rooms.forEach(({centre:[x,y,z]},i)=>{
      assert.equal(counts[i],4)
      assert.ok(centres[i].multiplyScalar(.25).distanceTo(new Vector3(x,z,-y))<.00002)
    })
  })
}
