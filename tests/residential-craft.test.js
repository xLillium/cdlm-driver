import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,BufferAttribute,BufferGeometry,Group,Matrix4,Mesh,Vector3} from 'three'
import {geometryParts,SurfaceIndex} from '../src/contact.js'
import {repairRoofSeams,groundRoofFixtures} from '../src/roof-seams.js'
import {frontGardens,plotClearance} from '../src/residential-craft.js'
import {lawnSurvey} from '../src/landscape-craft.js'
import {fitHedges} from '../src/foliage-craft.js'
import {markCivic} from '../src/civic-craft.js'

function readBatches(name){
  const data=gunzipSync(readFileSync(new URL('../public/map/'+name+'.bin.gz',import.meta.url)))
  return geometryParts(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
    .map(part=>({obj:{name:name+' / '+part.g.m},part}))
}

test('the shipped house survey seats all stacks, legacy shafts and dormers without moving crowns',()=>{
  const batches=readBatches('houses')
  repairRoofSeams(batches)
  const crowns=[],pots=[]
  for(const {part} of batches){
    const {g,pos:p,color:c}=part
    if(g.m==='gutter')pots.push([part,p.slice()])
    if(g.m!=='capping')continue
    for(let i=0;i<g.v;i+=4)if(c[i*4]===33&&c[i*4+1]===28&&c[i*4+2]===25){
      crowns.push({part,i:i+24,bed:p.slice(3*(i+48),3*(i+96))})
      i+=92
    }
  }
  let chemin,aprons=0
  const stats=groundRoofFixtures(batches,(a,b,grade)=>{
    assert.ok(Math.abs(grade)<=2)
    assert.ok([...a,...b].every(Number.isFinite))
    assert.ok(Math.hypot(a[0]-b[0],a[2]-b[2])>.008)
    aprons++
  },r=>{
    assert.ok(Number.isFinite(r.low)&&r.low<=r.high)
    assert.ok(r.bottom<=r.low-.19998)
    if(Math.hypot(r.x-280.287,r.z+785.687)<.01)chemin=r
  })
  assert.equal(stats.stack,crowns.length)
  // The library, campground and Carnot meshes replace the generic
  // roofs with their own vents, losing 16 stacks and one legacy shaft.
  assert.equal(stats.stack,2709)
  assert.equal(stats.legacy,62)
  assert.equal(stats.dormer,1092)
  assert.equal(stats.shaftsExtended,166)
  assert.equal(stats.unsupported,0)
  assert.equal(stats.refitted,2)
  assert.ok(aprons>12000)
  assert.equal(chemin.kind,'dormer')
  assert.ok(chemin.base>chemin.high&&Math.abs(chemin.bottom-92.403)<.002)
  for(const {part,i,bed} of crowns){
    const p=part.pos
    assert.deepEqual(p.subarray((i+24)*3,(i+72)*3),bed)
    for(const k of [0,1,4,5,8,9,12,13,20,21,22,23])assert.equal(p[(i+k)*3+1],p[i*3+1])
  }
  for(const [part,original] of pots)assert.deepEqual(part.pos,original)
  assert.equal(groundRoofFixtures(batches,()=>assert.fail('duplicate apron')).extended,0)
  for(const {part:{g,index,pos,color,normal,uv}} of batches){
    assert.equal(index.length,g.i)
    assert.equal(pos.length,g.v*3)
    assert.equal(color.length,g.v*4)
    assert.equal(normal.length,g.v*4)
    assert.equal(uv.length,g.v*2)
    assert.ok(index.every(i=>i<g.v))
  }
})

test('opposite facing panes and their inset strips share a room across a mullion',()=>{
  const geometry=new BufferGeometry(),p=[],n=[],f=[]
  function pane(l,r,z,sign,dx=0){
    const a=p.length/3
    for(const [x,y] of [[l,0],[r,0],[r,1.4],[l,1.4]]){
      p.push(x,y,z);n.push(dx,0,sign)
    }
    f.push(a,a+1,a+2,a,a+2,a+3)
  }
  pane(40,40.55,0,1)
  pane(40.627,41.177,0,-1)
  pane(40.65,40.68,.008,-1,.0008)
  pane(43,43.58,0,-1)
  geometry.setIndex(f)
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
  geometry.setAttribute('normal',new BufferAttribute(new Float32Array(n),3))
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(p.length),3))
  const mesh=new Mesh(geometry),siteFinish=new BufferAttribute(new Float32Array(32),2)
  for(const name of ['residence','motte']){
    const survey={names:new Map([[mesh,name]]),slats:new Set(),apertures:{[name]:0}}
    const data=new Uint8Array(64)
    markCivic(survey,mesh,'Glass',data,0,{siteFinish})
    assert.equal(survey.apertures[name],2)
    assert.ok(data[3]>=4)
    assert.equal(data[3],data[19])
    assert.equal(data[3],data[35])
    assert.ok(data[5]<data[17]&&data[17]<data[33]&&data[33]<data[21])
    assert.ok(Math.abs(siteFinish.getX(8)-1.177)<.001)
  }
})

test('a crossing wall splits a graded hedge into two clear spans, keeping the core upright',()=>{
  const matrix=new Matrix4().makeRotationZ(.13)
  const cells=new Map([[0,[{x:0,z:0,group:1,matrix}]]])
  const pos=new Float32Array(60)
  pos.set([-.11,-.18,-1,.11,-.18,-1,.11,1.4,-1,-.11,1.4,-1])
  pos.set([-.11,1.4,-1,-.11,1.4,1,.11,1.4,1,.11,1.4,-1],48)
  const batches=[{obj:{name:'enclosures / gardenWall'},part:{pos}}]
  const stats=fitHedges({plants:{cells},batches})
  assert.equal(stats.splits,1)
  assert.equal(cells.get(0).length,2)
  for(const row of cells.get(0)){
    const m=row.matrix.elements
    assert.ok(Math.abs(m[12])-1.28*m[0]>.16)
    assert.ok(Math.abs(m[13]-m[12]*Math.tan(.13))<1e-6)
    assert.equal(m[4],0)
  }
})

test('housing and railway weights respect physical plots, side streets and low floodplains',()=>{
  const g={m:'ground',v:4},uv=new Float32Array(8)
  const map={railway:{axes:[[[0,15],[50,15]]]},buildings:[],quarters:[
    {asset:'residence',solids:[{base:80,top:92,ring:[[0,0],[1,1],[2,0]]}]}
  ]}
  const pos=[0,80,0,40,50,16,150,80,43,150,40,43]
  const lawn=lawnSurvey({map,contact:{tiles:[{g,pos,uv}]}},[{walk:true,x:142,z:43,u:1,v:0,len:10}])
  assert.deepEqual([...uv],[.5,.5,0,1,1,0,0,0])
  assert.ok(Math.abs(lawn(0,-2,80)-25/27)<1e-9)
  assert.equal(lawn(800,100,50),0)
})

const V=Vector3
function survey(){
  const stage={batches:[],landmarks:[]}
  const net={map:{quarters:[],buildings:[]},contact:{tiles:[],lookup:(x,z,y,out)=>Object.assign(out,{code:1,y:0})},
    trees:{at:()=>[]},deckAt:()=>null,index:()=>0,water:[0],floorAt:()=>0}
  const clear=()=>plotClearance(stage,net).clear(new V(),new V(1,0,0),new V(0,0,1),.7,.45,-.08,.54,.15)
  return {stage,net,clear}
}

test('the Rue Rabelais flight meets the skewed walk across both cheeks and the bottom riser',()=>{
  const {stage,net}=survey(),door=new V(451.777,67.423,-709.956)
  for(const name of ['houses','land','enclosures'])for(const batch of readBatches(name)){
    const box=new Box3().setFromArray(batch.part.pos)
    if(box.distanceToPoint(door)<4)stage.batches.push({...batch,box})
  }
  const parts=name=>stage.batches.filter(b=>b.obj.name===name).map(b=>b.part)
  net.contact=new SurfaceIndex(stage.batches.filter(b=>b.obj.name.startsWith('land / ')).map(b=>b.part))
  const steps=[],cheeks=[]
  frontGardens(stage,net,{parts},(kind,a,w,h,d)=>{
    if(kind==='marche'&&a.distanceTo(door)<3)steps.push({a,w,h,d})
    if(kind==='limon'&&a.distanceTo(door)<3)cheeks.push({a,w,h,d})
  },[])
  assert.equal(steps.length,7)
  assert.equal(cheeks.length,14)
  const rise=steps[0].a.y-steps[1].a.y
  assert.ok(Math.abs(rise-.14)<.001)
  for(const [i,{a,w,h,d}] of steps.entries()){
    assert.ok(Math.abs(a.y+i*rise-67.437)<.001)
    const [left,right]=cheeks.slice(i*2,i*2+2)
    assert.ok(left.a.clone().add(left.w).distanceTo(a.clone().setY(a.y+.092))<1e-6)
    assert.ok(right.a.distanceTo(a.clone().add(w).setY(a.y+.092))<1e-6)
    assert.ok(w.length()>1.2)
    for(let j=0;j<=16;j++)for(const t of [0,.5,1.034]){
      const p=a.clone().addScaledVector(w,j/16).addScaledVector(d,t)
      const hit=net.contact.lookup(p.x,p.z)
      assert.equal(hit.code,i===6&&t>1?4:1)
      assert.ok(p.y-h.y<hit.y)
    }
  }
  for(const {a,w,d} of [steps.at(-1),...cheeks.slice(-2)])for(const t of [0,.25,.5,.75,1]){
    const edge=a.clone().addScaledVector(w,t).add(d)
    assert.equal(net.contact.lookup(edge.x,edge.z).code,4)
    edge.addScaledVector(d,-.01/d.length())
    assert.equal(net.contact.lookup(edge.x,edge.z).code,1)
  }
  const {a,w,d}=steps.at(-1),toe=a.clone().addScaledVector(w,.5).add(d)
  assert.ok(Math.abs(toe.y-rise-net.contact.lookup(toe.x,toe.z).y)<.001)
})

test('stoops reject thin triangle crossings, transformed landmark LODs, solid interiors and pavement',()=>{
  const pos=Float32Array.of(.29,.11,1,.29,.12,-1,.29,.14,1)
  const part={pos,index:Uint16Array.of(0,1,2),g:{m:'gables'}}
  const {stage,net,clear}=survey()
  assert.equal(clear(),true)
  stage.batches.push({part,box:new Box3().setFromArray(pos)})
  assert.equal(clear(),false)
  stage.batches.length=0
  const low=new Group(),g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(pos,3))
  low.add(new Mesh(g));low.position.x=-.8;low.updateMatrixWorld()
  stage.landmarks.push({high:new Group(),low})
  assert.equal(clear(),false)
  stage.landmarks.length=0
  net.map.quarters.push({solids:[{ring:[[-2,-2],[-2,2],[2,2],[2,-2]],base:-1,top:3}]})
  assert.equal(clear(),false)
  net.map.quarters.length=0
  const pave=Float32Array.of(.79,0,1,.79,0,-1,.815,0,1)
  net.contact.tiles.push({...part,pos:pave,g:{m:'sidewalk'}})
  assert.equal(clear(),false)
  net.contact.tiles.length=0
  net.contact.lookup=(x,z)=>({code:x>.55?2:1,y:0})
  assert.equal(clear(),false)
})
