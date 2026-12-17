import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three/webgpu'
import {bool,positionLocal,vec4} from 'three/tsl'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {nursery} from '../src/foliage-craft.js'
import {canopyNormals} from '../src/foliage-shading.js'
import {canopyDepth,packJoints} from '../src/woodland.js'
import {STREET_LAYER} from '../src/survey.js'
import {Wind} from '../src/wind.js'
import {stationCedars} from '../src/planting.js'
import {kioskDisplay,markCivic} from '../src/civic-craft.js'
import {geometryParts,SurfaceIndex} from '../src/contact.js'
import {track} from '../src/math.js'
import {gratePose,surveyPlaza,transitLayout} from '../src/plaza-craft.js'
import {repairCharts} from '../src/road-craft.js'

// Use the shipped indices, custom attributes, split normals and transforms.
// Only skip browser image decoding when importing the meshes in Node.
async function library(name){
  const b=readFileSync(new URL('../public/assets/'+name+'.glb',import.meta.url))
  const loader=new GLTFLoader().register(parser=>({
    name:'geometry',
    loadMaterial:i=>Promise.resolve(new T.MeshBasicMaterial({name:parser.json.materials[i].name}))
  }))
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}

test('leaf depth shares coverage and transforms, stays behind the colour surface and never enters reflections',()=>{
  const m=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,
    alphaTest:.395,alphaToCoverage:true})
  m.positionNode=positionLocal
  m.colorNode=vec4(1)
  m.maskNode=bool(true)
  const frame=new T.MeshStandardNodeMaterial()
  const g=new T.PlaneGeometry()
  const make=material=>new T.InstancedMesh(g,material,12)
  const first=make(m),second=make(m),bark=make(frame)
  first.setColorAt(0,new T.Color())
  first.count=3
  first.intersectsFrustum=f=>f.inView
  canopyDepth([first,second,bark],m)
  const z=first.canopyDepth
  assert.equal(z.parent,first)
  assert.equal(z.count,3)
  assert.equal(z.geometry,g)
  assert.equal(z.instanceMatrix,first.instanceMatrix)
  assert.equal(z.instanceColor,first.instanceColor)
  assert.equal(z.material,second.canopyDepth.material)
  assert.equal(z.material.contextNode.value.invariant,true)
  for(const key of ['positionNode','colorNode','maskNode','contextNode'])assert.equal(z.material[key],m[key])
  assert.equal(bark.children.length,0)
  assert.equal(z.layers.mask,1<<STREET_LAYER)
  assert.equal(z.castShadow,false)
  assert.equal(z.material.colorWrite,false)
  assert.ok(z.material.polygonOffset&&z.material.polygonOffsetUnits>0)
  assert.ok(z.material.alphaToCoverage&&z.material.alphaTest>m.alphaTest)
  assert.equal(z.intersectsFrustum({inView:false}),false)
  assert.equal(z.intersectsFrustum({inView:true}),true)
  m.visible=false
  assert.equal(z.intersectsFrustum({inView:true}),false)
})

test('all twenty woodland streams share their branch pivots and fit the instance vertex budget',async()=>{
  const root=await library('woodland')
  root.traverse(o=>{
    if(!o.isMesh)return
    const n=o.geometry.attributes.normal
    for(let i=0;i<n.count;i++)assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.01)
  })
  for(let i=0;i<3;i++)assert.ok(root.getObjectByName('Brush'+i+'Foliage').isMesh)
  for(const tier of ['Tree','Grove'])for(let i=0;i<5;i++){
    const tree=root.getObjectByName(tier+i)
    const joints=new Set()
    for(const part of ['Crown','Bole']){
      const g=tree.getObjectByName(tree.name+part).geometry
      const {normal,position,_pivot,_fork,_flex,uv}=g.attributes
      const crown=part==='Crown'
      if(crown)canopyNormals(g)
      const shell=g.attributes.leafShell
      packJoints(g)
      const {branchPivot:a,twigPivot:b}=g.attributes
      const slots=new Set(Object.values(g.attributes).map(v=>v.data??v))
      assert.equal(slots.size,4)
      assert.equal(!!g.attributes.leafShell,crown)
      let roots=0
      for(let j=0;j<position.count;j++){
        assert.ok(Math.abs(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))-1)<.01)
        assert.equal(a.getY(j),_pivot.getY(j))
        assert.equal(b.getZ(j),_fork.getZ(j))
        assert.equal(a.getW(j),_flex.getX(j))
        assert.equal(b.getW(j),_flex.getY(j))
        assert.equal(g.attributes.uv.getX(j),uv.getX(j))
        if(crown)assert.equal(g.attributes.leafShell.getX(j),shell.getX(j))
        if(!a.getW(j)){roots++;continue}
        assert.ok(a.getY(j)>1&&Math.hypot(a.getX(j),a.getZ(j))<.25)
        assert.ok(a.getW(j)<=1&&b.getW(j)>=0&&b.getW(j)<=1)
        const key=[a.getX(j),a.getY(j),a.getZ(j),a.getW(j)].join('/')
        if(crown)joints.add(key)
        else assert.ok(joints.has(key),'unclothed limb in '+tree.name)
      }
      if(crown)assert.equal(roots,0)
      else assert.ok(roots>25)
    }
    if(i===4)assert.equal(joints.size,tier==='Tree'?62:21)
  }
})

test('lower conifer whorls droop and recover with folded sprays at both the collar and tip',async()=>{
  const root=await library('woodland')
  for(const tier of ['Tree','Grove']){
    const {_pivot:p,_fork:f,_flex:w}=root.getObjectByName(tier+'4Crown').geometry.attributes
    const branches=new Map()
    for(let i=0;i<p.count;i++){
      if(!w.getY(i))continue
      const y=p.getY(i)
      if(!branches.has(y))branches.set(y,new Map())
      branches.get(y).set(Math.hypot(f.getX(i)-p.getX(i),f.getZ(i)-p.getZ(i)),f.getY(i))
    }
    assert.equal(branches.size,tier==='Tree'?61:20)
    for(const [y,forks] of branches){
      const ring=[...forks].sort(([a],[b])=>a-b)
      assert.equal(ring.length,tier==='Tree'?6:3)
      assert.ok(ring[0][0]/ring.at(-1)[0]<.18)
      if(y<3){
        const bottom=Math.min(...forks.values())
        assert.ok(bottom<y-.068)
        assert.ok(ring.at(-1)[1]>bottom+.06)
      }
    }
  }
  const wind=new Wind(),stage={time:14,rain:1}
  wind.update(stage,1/60)
  const before=wind.speed.value
  for(let i=0;i<120;i++)wind.update(stage,0)
  assert.equal(wind.speed.value,before)
})

test('both cut faces are sealed, recessed behind folded sprays, and overlap on 2.4 m centres',async()=>{
  const root=await library('palissage')
  for(const name of ['Troene','Charmille']){
    const core=root.getObjectByName(name+'Core').geometry
    const leaves=root.getObjectByName(name+'Foliage').geometry
    const tips=nursery(name,core,leaves,true).attributes.position
    const p=core.attributes.position,edges=new Map()
    const at=i=>[p.getX(i),p.getY(i),p.getZ(i)].join(',')
    for(let j=0;j<core.index.count;j+=3)for(let k=0;k<3;k++){
      const a=at(core.index.getX(j+k)),b=at(core.index.getX(j+(k+1)%3))
      assert.notEqual(a,b)
      if(!edges.delete(b+'/'+a))edges.set(a+'/'+b,true)
    }
    assert.equal(edges.size,0)
    for(const sign of [-1,1]){
      let reach=0,n=0
      for(let i=0;i<p.count;i++){
        reach=Math.max(reach,p.getX(i)*sign)
        if(Math.abs(p.getZ(i))>.21)assert.ok(p.getX(i)*sign<1.12)
      }
      assert.ok(reach>1.2&&reach<1.23)
      for(let i=0;i<tips.count;i++){
        assert.ok(Math.abs(tips.getX(i))<1.28001&&Math.abs(tips.getZ(i))<.56001)
        if(tips.getX(i)*sign>reach)n++
      }
      assert.ok(n>200)
    }
  }
})

test('station upgrades retain the two trunk collars, both LODs, and only the two timetable faces',async()=>{
  for(const low of [false,true]){
    const root=await library(low?'landmark_parvis_lod':'landmark_parvis')
    root.position.set(356,43.85,57)
    root.updateMatrixWorld()
    const triangles=()=>{
      let n=0
      root.traverse(o=>{if(o.isMesh)n+=o.geometry.index.count/3})
      return n
    }
    const before=triangles(),pads=stationCedars(root,low)
    assert.equal(triangles()-before,(low?54:136)*18)
    for(const [x,z,y] of [[290.479,52.762,53.5718],[293.816,51.439,51.9606]]){
      let apex=0,collar=0
      root.traverse(o=>{
        if(!o.isMesh||!o.material.name.endsWith(low?' | Matte':' | Chene'))return
        const p=new T.Vector3(),a=o.geometry.attributes.position
        for(let i=0;i<a.count;i++){
          p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
          const d=Math.hypot(p.x-x,p.z-z)
          if(d<.03&&Math.abs(p.y-y)<.001)apex++
          if(Math.abs(d-.298)<.001&&p.y<42)collar++
        }
      })
      assert.ok(apex>=11&&collar>=11)
    }
    if(low){assert.equal(pads.length,0);continue}
    assert.equal(pads.length,136*12)
    for(const {at,n,top} of pads){
      assert.ok(Math.abs(n.length()-1)<1e-6&&at.y>44.7&&at.y<top-.08)
      assert.ok(Math.hypot(at.x-295.93,at.z-56.2)>1.65)
    }
    kioskDisplay(root)
    let glass=0
    root.traverse(m=>{
      if(!m.isMesh||!m.material.name.endsWith(' | Matte'))return
      const {position}=m.geometry.attributes
      const data=new Uint8Array(4*position.count)
      const siteFinish=new T.BufferAttribute(new Float32Array(2*position.count),2)
      markCivic({names:new Map([[m,'parvis']]),slats:new Set()},m,'Matte',data,0,{siteFinish,position})
      for(let i=0;i<position.count;i++)if(data[i*4]===68){
        assert.ok(Math.abs(siteFinish.getX(i)-.276)<.003&&Math.abs(siteFinish.getY(i)-1.007)<.003)
        glass++
      }
    })
    assert.equal(glass,8)
  }
})

test('Martin and the three avenue runs sit on their actual TIN, clear of the kerb, signs and parking',async()=>{
  const read=file=>gunzipSync(readFileSync(new URL('../public/map/'+file+'.gz',import.meta.url)))
  const map=JSON.parse(read('world.json'))
  for(const w of map.ways)if([39195804,109834634,109834635].includes(w.id))
    w.route=track(w.p.map(([x,z,y])=>({x,z,y})))
  const land=geometryParts(read('land.bin').buffer)
  const net={map,contact:new SurfaceIndex(land,map.extent)}
  const stage={batches:[],landmarks:[],scene:new T.Scene()}
  for(const part of [...land,...geometryParts(read('roadwork.bin').buffer)])
    stage.batches.push({part,box:new T.Box3().setFromArray(part.pos)})
  for(const site of ['parvis','juillet']){
    const high=await library('landmark_'+site)
    high.position.set(...map.quarters.find(t=>t.asset===site).position)
    high.updateMatrixWorld()
    stage.landmarks.push({high})
  }
  const proposals=transitLayout(net)
  surveyPlaza(stage,net,proposals)
  const fitted=proposals.filter(q=>!q.blocked&&(q.type!=='grate'||gratePose(q)))
  const stop=fitted.filter(q=>q.district==='Martin')
  assert.equal(stop.filter(q=>q.type==='studs'&&q.code===4).length,1)
  assert.deepEqual(stop.filter(q=>q.mark).map(q=>q.mark).sort(),[1,2,3,3,4,4])
  const zig=stop.find(q=>q.mark===1),bus=stop.find(q=>q.mark===2)
  const along=q=>(q.x-zig.x)*zig.c-(q.z-zig.z)*zig.s
  const across=q=>(q.x-zig.x)*zig.s+(q.z-zig.z)*zig.c
  assert.ok(Math.abs(along(bus))<1e-6)
  // The actual 45-degree stroke recedes to -1.25 m at the central fold.
  assert.ok(across(bus)-bus.d-(bus.w-1.25)-.05*Math.SQRT2>.65)
  const guide=stop.find(q=>q.mark===0&&Math.abs(along(q))<1.6&&q.d<.055)
  assert.ok(across(guide)-guide.d-across(bus)-bus.d>.8)
  assert.ok(stop.filter(q=>q.code===8).length>=6)
  for(const street of ['Martin','39195804','109834634','109834635']){
    const rows=fitted.filter(q=>q.district.split('/')[0]===street)
    assert.ok(rows.filter(q=>q.type==='grate').length>=4)
    assert.ok(rows.filter(q=>q.type==='resin').length>=30)
  }
  for(const q of fitted){
    assert.ok(Math.abs(q.area-4*q.w*q.d)<1e-6)
    const pose=q.type==='grate'&&gratePose(q)
    for(let i=0;i<q.vertices.length;i+=3){
      const triangle=q.vertices.slice(i,i+3)
      const [u,v,h]=[0,1,2].map(j=>triangle.reduce((sum,p)=>sum+p[j]/3,0))
      const x=q.x+q.c*u+q.s*v,z=q.z-q.s*u+q.c*v
      const hit=net.contact.lookup(x,z,h)
      assert.equal(hit?.code,q.code)
      assert.ok(Math.abs(hit.y-h)<.0002)
      if(pose){
        const placed=new T.Vector3(-v,0,u).applyMatrix4(pose)
        assert.ok(Math.hypot(placed.x-x,placed.z-z)<1e-6)
        assert.ok(placed.y>=h&&placed.y<h+.00241)
      }
    }
  }
})

test('a casting cannot bridge a step even when its four outer corners agree',()=>{
  const q={x:0,y:42,z:0,w:.34,d:.21,c:1,s:0,vertices:[]}
  for(const u of [-q.w,q.w])for(const v of [-q.d,q.d])q.vertices.push([u,v,42+u*.026])
  assert.ok(gratePose(q))
  q.vertices.push([.05,-.08,42.007])
  assert.equal(gratePose(q),undefined)
})

test('footprint reservations include buried solids, both landmark LODs, props, hedges and parked car overhangs',()=>{
  const stage={scene:new T.Scene(),landmarks:[],batches:[]}
  const solid={base:-1,top:2,ring:[[-2,-2],[2,-2],[2,2],[-2,2]]}
  const map={quarters:[{solids:[solid]}],parked:[{id:'traffic',x:128,z:0,yaw:0}]}
  const obstacle=new T.BoxGeometry(.4,.8,.4)
  const at=x=>new T.Matrix4().makeTranslation(x,.28,0)
  function landmark(x){
    const m=new T.Mesh(obstacle)
    m.position.x=x;m.updateMatrixWorld()
    return m
  }
  stage.landmarks.push({high:landmark(20),low:landmark(40)})
  stage.plants={groups:[[{meshes:[new T.Mesh(obstacle)]}]],cells:new Map([[0,[{group:0,matrix:at(60)}]]])}
  const object=new T.InstancedMesh(obstacle,new T.MeshBasicMaterial(),1)
  object.name='Ville fleurie / fixture'
  object.setMatrixAt(0,at(80))
  stage.scene.add(object)
  const part={pos:[99,0,-1,101,0,-1,100,0,1],g:{m:'kerb'}}
  stage.batches.push({part,box:new T.Box3().setFromArray(part.pos)})
  const rows=Array.from({length:8},(_,i)=>({
    type:'scatter',x:i*20,z:0,y:0,w:i===6?7.57:.27,rx:i===6?7.57:.27,d:.2,rz:.2,c:1,s:0
  }))
  surveyPlaza(stage,{map,contact:{tiles:[]}},rows)
  assert.deepEqual(rows.map(q=>!!q.blocked),[true,true,true,true,true,true,true,false])
})

test('rotated utility cuts retain positions, grey levels and complete seals across interior diagonals',()=>{
  const pos=[],bytes=[]
  const c=Math.cos(.43),s=Math.sin(.43)
  for(const x of [288,306])for(const ink of [19,8]){
    const w=ink===19?1.39:1.42,d=ink===19?.55:.58
    for(const [u,v] of [[-w,-d],[-w,d],[w,d],[-w,-d],[w,d],[w,-d]]){
      pos.push(x+u*c+v*s,42+.03*u,62-u*s+v*c)
      bytes.push(ink,ink,ink,255)
    }
  }
  const before=pos.slice(),uv=new Float32Array(pos.length/3*2),color=new Uint8Array(bytes)
  assert.equal(repairCharts({pos,uv,color}),2)
  assert.deepEqual(pos,before)
  for(let i=0;i<pos.length/3;i++){
    assert.equal(color[i*4],bytes[i*4])
    assert.equal(color[i*4+3],255)
    assert.equal(color[i*4+1],142)
    assert.equal(color[i*4+2],58)
    if(bytes[i*4]===8)assert.ok(Math.abs(uv[2*i])>.99&&Math.abs(uv[2*i+1])>.99)
  }
})
