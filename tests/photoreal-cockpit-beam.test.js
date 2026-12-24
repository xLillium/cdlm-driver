import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {CustomBlending,Object3D,OneFactor,Vector3,ZeroFactor} from 'three/webgpu'
import {float,uniform} from 'three/tsl'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Grid} from '../src/math.js'
import {BEAM,PassingLights,dippedBeam} from '../src/passing-lights.js'
import {windscreenReflection} from '../src/dash-reflection.js'
import {playerSpecs,vehicleAsset,vehicleFactory} from '../src/vehicles.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const id of ['rive','rive_cabin','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}

// Fold the shipped shading graph itself, instead of a copy of its formula.
function value(node){
  if(node.isConstNode)return node.value
  const [a,b,c]=[node.aNode,node.bNode,node.cNode].map(n=>n&&value(n))
  switch(node.method??node.op){
    case '+':return a+b
    case '-':return a-b
    case '*':return a*b
    case '/':return a/b
    case 'min':return Math.min(a,b)
    case 'max':return Math.max(a,b)
    case 'exp':return Math.exp(a)
    case 'negate':return -a
    case 'smoothstep':{const t=Math.min(1,Math.max(0,(c-a)/(b-a)));return t*t*(3-2*t)}
  }
  if(node.node)return value(node.node)
  throw Error('Unexpected node '+node.type+' '+(node.method??node.op))
}
const beam=(x,y)=>value(dippedBeam(float(x),float(y)))
const lamp=playerSpecs.rive.lamps[1]
// Slope from the lamps to a point `side` metres right, `up` above the road.
const at=(side,ahead,up=0)=>beam(side/ahead,(up-lamp)/ahead)

test('the dipped beam is finite, never negative and peaks inside the driving lane',()=>{
  let peak=0,where
  for(let x=-.6;x<=.6;x+=.02)for(let y=-.5;y<=.4;y+=.005){
    const v=beam(x,y)
    assert.ok(Number.isFinite(v)&&v>=0&&v<=BEAM.peak+.05,`${x} ${y}: ${v}`)
    if(v>peak){peak=v;where=[x,y]}
  }
  assert.ok(peak>BEAM.peak*.6)
  assert.ok(Math.abs(where[0])<.1&&where[1]<0&&where[1]>-.04,String(where))
})

test('the hot core reaches from 15 to 45 metres down the lane',()=>{
  for(const d of [15,20,25,30,35,40,45])assert.ok(at(.3,d)>1.2,`${d} m: ${at(.3,d)}`)
  // The bumper pool stays a fraction of the core, not a hot spot.
  assert.ok(at(0,5)<at(.3,25)*.4)
  assert.ok(at(0,5)>.1)
})

test('the oncoming side ends at a crisp level edge below the horizon',()=>{
  for(const x of [-.4,-.25,-.12,-.04]){
    const lit=beam(x,BEAM.dip-.008),dark=beam(x,.002)
    assert.ok(dark<lit*.03,`${x}: ${dark} / ${lit}`)
    // Under one degree from full light to the shadow side.
    assert.ok(beam(x,BEAM.dip+.008)<lit*.05)
  }
  // Eyes of an oncoming driver, and the upper walls opposite.
  assert.ok(at(-3,30,1.15)<at(.3,30)*.02)
  assert.ok(at(-5,18,2.5)<at(.3,30)*.02)
})

test('the near side climbs onto the kerb, a pedestrian and the shopfronts, then stops',()=>{
  assert.ok(at(3.2,18,.9)>at(-3.2,18,.9)*20)
  assert.ok(at(3.2,18,.12)>.8)
  assert.ok(at(4.5,20,1.4)>.3)
  // Above the crest the first floor is dark on both sides of the street.
  assert.ok(at(4.5,18,3.5)<.02)
  assert.ok(at(-4.5,18,3.5)<.02)
})

test('the lamps are strong at night, discreet by day and drive the return of the road',()=>{
  const car=vehicleFactory(models)('rive')
  const input={lights:true,cockpit:true,ignition:true}
  car.update({...input,night:0})
  const day=car.headlights.intensity
  car.update({...input,night:1})
  const night=car.headlights.intensity
  assert.ok(day>0&&night>day*20)
  const {glow}=car.root.userData.dialLight
  assert.equal(glow.value,1)
  const stage={camera:new Object3D(),quality:'high',hour:1,optics:{wetness:uniform(1)},renderer:{initTexture(){}}}
  stage.camera.position.copy(new Vector3(0,1,0))
  const field=new PassingLights(stage,{walls:new Grid(12)})
  field.attach(car)
  field.update(new Map())
  assert.equal(field.power.value,night)
  car.update({...input,night:1,lights:false})
  field.update(new Map())
  assert.equal(field.power.value,0)
  assert.equal(field.direction.value.w,0)
  assert.equal(glow.value,0)
  car.update({...input,night:1,parked:true})
  assert.equal(glow.value,0)
})

test('the fitted headliner is lit cloth and stays above the sight line',()=>{
  const eye=new Vector3(...playerSpecs.rive.cockpit),p=new Vector3()
  let cloth=0,lowest=90
  models.rive_cabin.updateMatrixWorld(true)
  models.rive_cabin.traverse(o=>{
    if(!o.isMesh)return
    const {position,color}=o.geometry.attributes
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld)
      if(p.y<1.16||Math.abs(p.x)>.5)continue
      if(color){
        cloth++
        assert.ok(color.getX(i)>.03,'a black patch in the lining')
      }
      p.z+=playerSpecs.rive.shift
      if(p.z<eye.z)lowest=Math.min(lowest,Math.atan2(p.y-eye.y,eye.z-p.z)*180/Math.PI)
    }
  })
  assert.ok(cloth>500)
  // The original header ends 21.5 degrees above the driver's eye.
  assert.ok(lowest>22,String(lowest))
})

test('the reflection in the windscreen leaves the wet road alpha alone',()=>{
  const car=vehicleFactory(models)('rive')
  const stage={player:car.root,optics:{sunDir:uniform(new Vector3(0,1,0)),atmosphere:{clouds:{light:float(1)}}},
    skylight:{openness:float(1)},coach:{ambient:uniform(new Vector3()),light:uniform(new Vector3())}}
  const {material}=windscreenReflection(stage)
  assert.equal(material.blending,CustomBlending)
  assert.equal(material.blendSrcAlpha,ZeroFactor)
  assert.equal(material.blendDstAlpha,OneFactor)
  assert.equal(material.depthWrite,false)
})
