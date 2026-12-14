import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Frustum,Box3,Vector3 as V,BufferAttribute,FrontSide,DoubleSide,Matrix4} from 'three'
import {StreetSelection} from '../src/ranges.js'
import {rectangles,asWall,WallCone,partition,StreetVisibility} from '../src/visibility.js'

const positions=new BufferAttribute(new Float32Array([
  -2,0,-4, 2,0,-4, 2,4,-4, -2,4,-4,
  1,4,-4, 2,4,-4.01
]),3)
function scan(indices,transform=null,side=FrontSide){
  const walls=[]
  rectangles(positions,indices,transform,side,(a,b,facing)=>walls.push(asWall(a,b,facing)))
  return walls
}

test('occluders require two opaque triangles with matching elevations and diagonal',()=>{
  assert.equal(scan([0,1,2,2,3,0]).length,1)
  assert.equal(scan([0,1,2]).length,0)
  assert.equal(scan([0,1,2,0,1,2]).length,0)
  assert.equal(scan([0,1,4,0,4,3]).length,0)
  assert.equal(scan([0,1,5,0,5,3]).length,0)
  assert.equal(scan([0,1,2,0,3,2]).length,0)
  assert.equal(scan([0,1,2,2,3,0],new Matrix4().makeRotationZ(.18)).length,0)
  assert.equal(scan([0,1,2,2,3,0],new Matrix4().makeScale(-1,1,1)).length,0)
})

test('the cone only hides boxes fully behind the visible wall',()=>{
  const [wall]=scan([0,1,2,2,3,0])
  const cone=new WallCone()
  const box=(x,y,z)=>new Box3(new V(x-.5,y-.5,z-.5),new V(x+.5,y+.5,z+.5))
  assert.equal(cone.set(wall,new V(0,2,0)),true)
  assert.equal(cone.contains(box(0,2,-9)),true)
  assert.equal(cone.contains(box(0,2,-3)),false)
  assert.equal(cone.contains(box(0,2,-4)),false)
  assert.equal(cone.contains(box(-4,2,-8)),false)
  assert.equal(cone.contains(box(4,2,-8)),false)
  assert.equal(cone.contains(box(0,6,-8)),false)
  assert.equal(cone.contains(box(0,-2,-8)),false)
  assert.equal(cone.set(wall,new V(0,2,-7)),false)
  assert.equal(cone.set(wall,new V(0,2,-3.9)),false)
})

test('transformed double-sided walls hide through neither the top nor ends',()=>{
  const m=new Matrix4().makeRotationY(Math.PI/2).setPosition(101,43,91)
  const [wall]=scan([3,0,1,3,1,2],m,DoubleSide)
  const cone=new WallCone()
  const box=new Box3(new V(91,44,90),new V(92,45,92))
  assert.ok(cone.set(wall,new V(101,44,91)))
  assert.ok(cone.contains(box))
  box.max.y=51
  assert.ok(!cone.contains(box))
  assert.ok(cone.set(wall,new V(92,44,91)))
  assert.ok(!cone.contains(box))
})

test('only the covered span of a gable is an occluder',()=>{
  const geometry=positions.clone()
  geometry.setY(3,3.3)
  geometry.setY(1,.4)
  const walls=[]
  rectangles(geometry,[0,1,2,2,3,0],null,FrontSide,(a,b,f)=>walls.push(asWall(a,b,f)))
  assert.equal(walls.length,1)
  assert.ok(Math.abs(walls[0].lo-.4)<1e-6&&Math.abs(walls[0].hi-3.3)<1e-6)
})

test('reuse region remains covered for every eye position and wall bearing',()=>{
  const cached=new WallCone(),exact=new WallCone(),travel=.46,lift=.17
  const p=new V(),extent=new V(.56,.73,.32),vertices=new Box3()
  let seed=37130,accepted=0
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<180;i++){
    const angle=rnd()*Math.PI,dist=2+rnd()*18
    const basis=new Matrix4().makeRotationY(angle).setPosition(167,45,-112)
    const eye=new V((rnd()-.5)*12,rnd()*12-2,0).applyMatrix4(basis)
    const a=new V(-4,0,-dist).applyMatrix4(basis)
    const b=new V(4,6,-dist).applyMatrix4(basis)
    const w=asWall(a,b,0)
    assert.ok(cached.set(w,eye,travel,lift))
    for(let j=0;j<90;j++){
      p.set((rnd()-.5)*30,(rnd()-.5)*20,-dist-rnd()*24).applyMatrix4(basis)
      vertices.setFromCenterAndSize(p,extent)
      if(!cached.contains(vertices))continue
      accepted++
      for(let k=0;k<12;k++){
        const yaw=k*Math.PI/6
        const camera=new V(eye.x+travel*Math.sin(yaw),eye.y+(k%2?lift:-lift),eye.z+travel*Math.cos(yaw))
        assert.ok(exact.set(w,camera)&&exact.contains(vertices))
      }
    }
  }
  assert.ok(accepted>1100)
})

test('spatial sections keep full triangles, sort centres and original index order',()=>{
  const count=1401
  const p=new Float32Array(count*9),indices=new Uint32Array(count*3)
  for(let i=0;i<indices.length;i++){
    indices[i]=i
    p[i*3]=i*.051
    p[i*3+1]=Math.sin(i*.025)
    p[i*3+2]=i%3===2&&i%17===2?96:0
  }
  const position=new BufferAttribute(p,3)
  const tile={indices,box:new Box3().setFromArray(p),c:new V(80,0,1)}
  partition(tile,position)
  assert.ok(tile.chunks.length>1)
  let i=0
  const v=new V()
  for(const q of tile.chunks){
    assert.equal(q.indices.length%3,0)
    assert.equal(q.indices.buffer,indices.buffer)
    assert.equal(q.c,tile.c)
    for(const k of q.indices){
      assert.ok(q.box.containsPoint(v.fromBufferAttribute(position,k)))
      assert.equal(indices[i++],k)
    }
  }
  assert.equal(i,indices.length)
})

test('reused section list contains every box in the moving frustum',()=>{
  const visibility=new StreetVisibility({mats:{},landmarks:[],surfaces:[],architecture:[]})
  const camera=new PerspectiveCamera(58,16/9,.12,3800)
  const f=new Frustum(),m=new Matrix4()
  const tile={chunks:[]}
  const size=new V(2,2,2)
  for(const z of [-3,-9,-30,-70,-120,-1300,-3750]){
    for(let i=-106;i<=106;i++){
      const centre=new V(z*i/100,-2,z)
      tile.chunks.push({box:new Box3().setFromCenterAndSize(centre,size)})
    }
  }
  for(let i=0;i<60;i++){
    camera.position.set(i*.033,.09*Math.sin(i),i*.027)
    camera.rotation.set(.03*Math.sin(i/15),.009*i,0)
    camera.fov=58+.24*i
    camera.updateProjectionMatrix()
    visibility.update(camera)
    camera.updateMatrixWorld()
    const listed=new Set(visibility.sections(tile)??tile.chunks)
    f.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const part of tile.chunks)if(f.intersectsBox(part.box))assert.ok(listed.has(part))
  }
  assert.ok(visibility.revision>1&&visibility.revision<60)
})

test('every stable decision agrees with independent box tests through turns, zooms and LOD changes',()=>{
  const view=new StreetVisibility({mats:{},landmarks:[],surfaces:[],architecture:[]})
  const camera=new PerspectiveCamera(58,16/9,.12,3800)
  const exact=new Frustum(),matrix=new Matrix4()
  const boxes=[],chosen=[]
  const selection=new StreetSelection()
  for(let i=0;i<630;i++){
    const r=[.16,1,16,150,920,3780,3990][i%7]
    const angle=Math.PI*2*i/630
    const centre=new V(854+r*Math.sin(angle),75+r*Math.sin(i*.155)*.3,-561+r*Math.cos(angle))
    boxes.push(new Box3().setFromCenterAndSize(centre,new V(i%9+1,i%12+.5,i%6+.1)))
  }
  let reused=0,boundary=0
  for(let i=0;i<270;i++){
    camera.position.set(854+i*.026,75+.14*Math.sin(i*.1),-561-i*.03)
    camera.rotation.set(.013*Math.cos(i*.05),i*.0022,0)
    camera.fov=i<173?58+i*.02:37
    camera.updateProjectionMatrix()
    if(i===12)view.sites++
    view.enabled=!(i>=114&&i<122)
    view.update(camera)
    camera.updateMatrixWorld()
    exact.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const reuse=selection.reuse(exact,view,view.sites)
    if(i===12||!view.enabled)assert.equal(reuse,false)
    if(reuse)reused++
    for(const [j,box] of boxes.entries()){
      if(!reuse)chosen[j]=selection.sees(box,exact,view)
      assert.equal(chosen[j],exact.intersectsBox(box))
    }
    boundary+=selection.edge.length
  }
  assert.ok(reused>100)
  assert.ok(boundary>100)
})
