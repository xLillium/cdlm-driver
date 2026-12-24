import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const report=name=>JSON.parse(read('qa/landmarks/landmark_'+name+'.json'))
const {facades,origin}=JSON.parse(read('blender_src/gambetta_site.json'))
const up=new Vector3(0,1,0)
function facadeFrame(name){
  const {origin:[x,y,z],length,angle,outline}=facades[name]
  const base=new Vector3(x-origin[0],z-origin[2],origin[1]-y)
  const height=Math.min(...outline.flatMap(row=>row.slice(2)))
  const rotate=v=>v.applyAxisAngle(up,angle)
  return {length,height,rotate,point:(u,h,d)=>rotate(new Vector3(u,h,d)).add(base),
    local:v=>v.sub(base).applyAxisAngle(up,-angle)}
}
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

function checkCables(parts){
  // Inspect the entire mesh strip, including the lowest point of each sag.
  // Heights are local to the survey. Depth is positive towards the street.
  for(const [name,lo,hi] of [['coiffure',3.342,3.552],['pause',3.94,4.211],
    ['boulanger',3.25,3.575],['galerie',3.219,3.643],['porche',2.75,3.483]]){
    const {length,local}=facadeFrame(name)
    for(const kind of ['Matte','Paint']){
      const {position,color}=parts.find(m=>m.material.name.endsWith(' | '+kind)).geometry.attributes
      let first=Infinity,last=-Infinity
      const p=new Vector3()
      for(let i=0;i<position.count;i++){
        // Exclude dark painted fascia boards and house numbers from the porcelain.
        if(kind==='Paint'&&color.getY(i)<.3)continue
        local(p.fromBufferAttribute(position,i))
        if(p.x<.14||p.x>length-.14||p.z<0||p.z>.19||p.y<lo-.12||p.y>hi+.05)continue
        assert.ok(p.y>lo+.02&&p.y<hi-.02,name+' clearance at '+p.toArray())
        assert.ok(p.z<(kind==='Matte'?.032:.041),name+' standoff at '+p.toArray())
        first=Math.min(first,p.x)
        last=Math.max(last,p.x)
      }
      assert.ok(first<.23&&last>length-.23,name+' missing '+kind+' run')
    }
  }
}

function checkDormers(parts,low){
  for(const [name,x,r] of [['cafe',3.793,1.238*.56],['boucher',8.285,1.055*.56],
    ['vert',2.64,1.178/2+.037],['galerie',2.982,1.261/2+.037]]){
    const {point,rotate,local,height,length}=facadeFrame(name)
    for(const side of [-1,1]){
      // Cast from the apron outwards into the closed gutter end. The
      // butcher's right return is too short to carry a separate gutter.
      const edge=x+side*r
      if(length-edge<.3)continue
      const ray=new Raycaster(point(edge,height-.044,.379),rotate(new Vector3(side,0,0)),0,.06)
      const [hit]=ray.intersectObjects(parts,false)
      assert.ok(hit&&Math.abs(hit.distance-.026)<.001,name+' missing endcap '+side)
      assert.ok(hit.face.normal.dot(ray.ray.direction)<-.999,name+' inward endcap')
    }
    if(low)continue
    const {position}=parts.find(m=>m.material.name.endsWith(' | Iron')).geometry.attributes
    const p=new Vector3()
    for(let i=0;i<position.count;i++){
      local(p.fromBufferAttribute(position,i))
      if(p.z>.12&&p.z<.43&&p.y>height-.38&&p.y<height+.04)
        assert.ok(Math.abs(p.x-x)>r,name+' zinc inside apron at '+p.toArray())
    }
  }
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
    checkDormers(parts,Boolean(suffix))
    for(const name of ['boulanger','boucher']){
      const {point,rotate,height,length}=facadeFrame(name)
      const ray=new Raycaster(point(length*.5,height-.072,1),rotate(new Vector3(0,0,-1)),0,.67)
      const [hit]=ray.intersectObjects(parts,false)
      assert.ok(hit,name+' gutter')
      if(!suffix)assert.match(hit.object.material.name,/Iron$/)
    }
    if(suffix)return
    checkCables(parts)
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
