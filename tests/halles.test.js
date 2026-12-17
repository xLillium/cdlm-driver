import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {parseGlb} from '../pipeline/landmarks.mjs'
import {RoadNetwork} from '../src/network.js'
import {project} from '../src/math.js'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const site=JSON.parse(read('blender_src/quartier_halles.json'))

// Keep the real mapping between the declared footprints and their walls,
// without constructing a second copy of the complete city in this test.
const network=new RoadNetwork({
  extent:[100,-20,200,80],rules:[],ways:[],trees:site.trees,quarters:[structuredClone(site)],
  bridge:{start:[-500,-500],end:[-500,-200]},
  buildings:site.buildings.map(id=>({id:'batiment.'+id,pts:[[132,24],[132,26],[134,26],[134,24],[132,24]]}))
},new ArrayBuffer(10000))

// Both GLBs are local to the same Y-up pivot. Exercise the exported triangles
// directly, so an accidental wall across a passage cannot hide in the sidecar.
function load(suffix){
  const name='landmark_halles'+suffix
  const glb=read('public/assets/'+name+'.glb')
  const info=JSON.parse(read('qa/landmarks/'+name+'.json'))
  const {doc,bin}=parseGlb(glb)
  const material=new MeshBasicMaterial({side:DoubleSide})
  function attribute(index,size){
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView]
    const Type=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
    const data=new Type(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),size*a.count)
    return new BufferAttribute(data,size)
  }
  const meshes=doc.meshes[0].primitives.map(p=>{
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',attribute(p.attributes.POSITION,3))
    geometry.setIndex(attribute(p.indices,1))
    const mesh=new Mesh(geometry,material)
    mesh.position.set(...site.position)
    mesh.updateMatrixWorld()
    return mesh
  })
  const triangles=meshes.reduce((n,m)=>n+m.geometry.index.count/3,0)
  assert.equal(info.bytes,glb.length)
  assert.equal(info.triangles,triangles)
  assert.equal(info.draws,meshes.length)
  assert.equal(info.zeroAreaTriangles,0)
  assert.deepEqual(info.buildings,site.buildings)
  return {meshes,triangles}
}

const a=49.74*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
const hall=(u,v,h)=>new Vector3(132.798+c*u+s*v,h,25.104+s*u-c*v)
function vertical(meshes,u,v,down=false){
  const ray=new Raycaster(hall(u,v,down?55:42),new Vector3(0,down?-1:1,0))
  return ray.intersectObjects(meshes,false)[0]?.point.y
}

for(const suffix of ['','_lod']){
  test('Les Halles '+(suffix?'silhouette':'near mesh')+' keeps the two-tier roof and ten open arches',()=>{
    const {meshes,triangles}=load(suffix)
    assert.ok(triangles<(suffix?11000:95000))
    assert.ok(meshes.length<=(suffix?1:16))
    for(const [u,v] of [[0,0],[1,1.8],[-4,-5.62],[12,0]]){
      const inset=Math.min(13.938-Math.abs(u),7.926-Math.abs(v))
      const fitted=46.847+inset*.4716+(inset>5.08?.594:0)
      assert.ok(Math.abs(vertical(meshes,u,v,true)-fitted)<.075,'surveyed roof at '+[u,v])
    }
    const bays=[...[-9.84,-3.28,3.28,9.84].map(x=>[x,7.32]),[3.28,-7.32],[9.84,-7.32]]
    for(const x of [-13.12,13.12])for(const y of [-3.66,3.66])bays.push([x,y])
    for(const [u,v] of bays){
      assert.ok(Math.abs(vertical(meshes,u,v)-45.725)<.045,'clear crown at '+[u,v])
    }
    for(const y of [-3.32,3.32]){
      const ray=new Raycaster(hall(-16,y,42.22),new Vector3(c,0,s),0,32)
      assert.equal(ray.intersectObjects(meshes,false).length,0,'longitudinal walk-through')
    }
    if(!suffix)for(const [u,v] of [[0,0],[-5,0],[3,-1],[13.45,3.3],[15.1,3.3]]){
      const p=hall(u,v,42)
      const floor=new Raycaster(p,new Vector3(0,-1,0),0,2).intersectObjects(meshes,false)[0]?.point.y
      assert.ok(Math.abs(floor-network.floorAt(p.x,p.z,40.31))<.035,'walk plane at '+[u,v])
    }
  })
}

test('Place de l’Europe keeps the piers solid and the two pedestrian approaches open',()=>{
  assert.deepEqual(site.buildings,[327760,327761,327675])
  assert.equal(site.solids.filter(v=>v.name==='Pile des Halles').length,12)
  const walls=(x,z)=>network.walls.at(x,z).map(seg=>{
    const t=project(seg,x,z)
    return Math.hypot(x-seg.x-seg.dx*t,z-seg.z-seg.dz*t)
  })
  for(const x of [-13.12,-6.56,0,6.56,13.12])for(const y of [-7.32,7.32]){
    const p=hall(x,y,42)
    assert.ok(Math.min(...walls(p.x,p.z))<.43,'missing post at '+[x,y])
  }
  const arrivals=[
    [[156.8,53.1],[149.55,44.43],[148.7,39.4],[143.9,32.9],[132.8,25.1]],
    [[180.47,22.45],[177.77,24.71]]
  ]
  for(const path of arrivals)for(let i=1;i<path.length;i++){
    const [u,v]=path[i-1],[a,b]=path[i]
    for(let j=0;j<=50;j++){
      const x=u+(a-u)*j/50,z=v+(b-v)*j/50
      assert.ok(Math.min(...walls(x,z))>.43,'obstruction at '+[x,z])
      for(const tree of network.trees.at(x,z))assert.ok(Math.hypot(x-tree.x,z-tree.z)>tree.r+.43)
    }
  }
  for(const {ring,ceiling} of site.ceilings){
    const x=ring.reduce((s,p)=>s+p[0],0)/4,z=ring.reduce((s,p)=>s+p[1],0)/4
    assert.ok(Math.abs(network.headroom(x,z,41)-ceiling+.34)<.001,'camera inside shelter')
  }
  assert.equal(network.headroom(132.8,25.1,52),Infinity)
  assert.equal(network.headroom(156.8,53.1,41),Infinity)
})
