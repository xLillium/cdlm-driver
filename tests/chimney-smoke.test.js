import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,MeshBasicMaterial,PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {geometryParts} from '../src/contact.js'
import {groundRoofFixtures} from '../src/roof-seams.js'
import {activeHearths,ChimneySmoke,hearthBreeze,hearthSurvey,landmarkPots,smokePoint} from '../src/chimney-smoke.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const near=(p,x,y,z)=>Math.hypot(p.x-x,p.y-y,p.z-z)<.001

test('seated house shafts emit from the actual pot lids, with stable village spacing',()=>{
  const data=gunzipSync(read('public/map/houses.bin.gz'))
  const batches=geometryParts(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
    .map(part=>({part,obj:{name:'houses / '+part.g.m}}))
  const survey=hearthSurvey(batches,[])
  const stats=groundRoofFixtures(batches,null,survey.observe)
  const stacks=survey.finish()
  assert.equal(stacks.filter(s=>s[0].kind==='legacy').length,stats.legacy)
  // Reject former procedural pot lids on the replaced shop roofs
  // as well as the spurious pot over the fuel canopy.
  assert.equal(stacks.filter(s=>s[0].kind==='stack').length,2244)
  for(const [x,z] of [[42.05,-59.07],[38.67,-59.85],[38.33,-59.67],
    [21.933,27.865],[21.467,27.555],[43.576,34.314],[43.114,33.966],
    [36.182,35.028],[36.458,35.252],[7.135,35.650],[-19.040,-113.230],
    [-14.120,-133.600],[164.802,-272.824],[234.556,-256.760],
    [23.333,-69.700],[45.050,-71.500],[-11.569,74.969],[9.405,-109.534],[27.510,-152.895],
    [-37.715,79.019],[-30.300,92.870],[-26.818,-168.293],[-22.449,-173.125],[-9.975,-36.772],[-30.749,-82.227]])
    assert.ok(!stacks.flat().some(p=>Math.hypot(p.x-x,p.z-z)<.02))
  assert.ok(!stacks.flat().some(p=>Math.hypot(p.x-1485.59,p.z+885.9)<8))
  assert.ok(stacks.every(s=>s.length===1||s.length===2))
  assert.ok(stacks.flat().every(p=>Number.isFinite(p.y)&&p.kind!=='dormer'))
  const active=activeHearths(stacks)
  assert.deepEqual(active,activeHearths(stacks.slice().reverse()))
  assert.ok(active.length>stacks.length*.25&&active.length<stacks.length*.35)
  for(let i=0;i<active.length;i++)for(let j=0;j<i;j++)
    assert.ok(Math.hypot(active[i].x-active[j].x,active[i].z-active[j].z)>=8)
  // Route de Nantes, north riverbank and Château square.
  assert.ok(active.some(p=>near(p,-601.309,54.867,406.750)))
  assert.ok(active.some(p=>near(p,-49.855,51.346,233.710)))
  assert.ok(active.some(p=>near(p,57.355,53.278,-26.810)))
})

test('landmark openings follow the transformed Matte caps, including La Fringale',async()=>{
  const world=JSON.parse(gunzipSync(read('public/map/world.json.gz')))
  const sites=JSON.parse(read('src/landmarks.json')).concat(world.quarters)
  const loader=new GLTFLoader().register(parser=>({
    name:'geometry',
    loadMaterial:i=>Promise.resolve(new MeshBasicMaterial({name:parser.json.materials[i].name}))
  }))
  const landmarks=[]
  for(const [name,count] of [['fringale',18],['mairie',6],['chateau',35]]){
    const b=read('public/assets/landmark_'+name+'.glb')
    const {position,yaw}=sites.find(s=>s.asset===name)
    const {scene:high}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
    high.position.set(...position)
    high.rotation.y=yaw??0
    high.updateMatrixWorld(true)
    assert.equal(landmarkPots({name,high}).length,count)
    landmarks.push({name,high})
  }
  const stacks=hearthSurvey([],landmarks).finish()
  assert.equal(stacks.length,9+2+11)
  const restaurant=stacks.filter(([p])=>p.kind==='fringale'&&Math.abs(p.y-52.30)<.001)
  assert.equal(restaurant.length,3)
  const hot=activeHearths(restaurant)
  assert.ok(hot.length>=1&&hot.length<=2)
  assert.ok(hot.some(p=>near(p,251.7995,52.30,60.7611)))
})

const calm={speed:{value:0},force:{value:.63}}
test('the zero-clock column rises, bends and curls reproducibly without advancing a simulation',()=>{
  const origin={x:22,y:48,z:-34,phase:.47},wind=hearthBreeze(calm)
  assert.ok(wind>=1.2&&wind<=1.6)
  assert.notEqual(wind,hearthBreeze({speed:{value:3},force:{value:.69}}))
  const point=(age,t)=>smokePoint(new Vector3(),origin,age,t,wind)
  assert.deepEqual(point(0,0),new Vector3(22,48,-34))
  assert.ok(point(6,0).y>53&&point(6,0).x>27&&point(6,0).z< -34)
  assert.ok(point(2,0).distanceTo(point(2,.5))>.05)
  assert.deepEqual(point(2,0),point(2,0))
})

test('quad condensation follows the sprung body only in cool, exterior, low-speed views',()=>{
  const smoke=new ChimneySmoke([])
  const body=new Group(),model={body,spec:{id:'rive'}}
  const stage={hour:1,dusk:0,rain:0,time:0,wind:calm,camera:new PerspectiveCamera()}
  const car={speed:0,cockpit:false}
  assert.ok(smoke.update(stage,model,car))
  const count=smoke.count,points=smoke.points.array.slice(0,4*count)
  assert.equal(count,4*14)
  assert.ok(smoke.flow.array[1]<.03)
  for(let i=0;i<count;i++){
    assert.ok(points[i*4+1]<.45&&points[i*4+2]>2.18)
    assert.ok(Math.abs(points[i*4])>.4)
  }
  body.position.set(1,2,3)
  smoke.update(stage,model,car)
  assert.ok(Math.abs(smoke.points.array[0]-points[0]-1)<1e-6)
  assert.equal(smoke.update(stage,model,{...car,cockpit:true}),false)
  assert.equal(smoke.update(stage,model,{...car,speed:14}),false)
  assert.equal(smoke.update({...stage,rain:1},model,car),false)
  assert.equal(smoke.update({...stage,hour:0},model,car),false)
  smoke.dispose()
})
