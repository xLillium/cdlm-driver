import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {vehicleAsset, vehicleFactory} from '../src/vehicles.js'
import {vehicleDepth} from '../src/vehicle-depth.js'

// Keep the real embedded images, materials and control ranges. Only canvas
// drawing and pixel decoding require Chromium.
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:()=>()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader()
const models={}
for(const id of ['clio','clio_lod','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const make=vehicleFactory(models,'clio')
function surface(car,name,control){
  let mesh
  car.native.traverse(part=>{
    if(part.material?.name===name&&(!control||part.geometry.userData.clioControls?.[control]))mesh=part
  })
  assert.ok(mesh,name)
  return mesh
}
function centre(mesh,part){
  const [offset,length]=mesh.geometry.userData.clioControls[part]
  const point=new Vector3(),sum=new Vector3()
  for(let i=offset;i<offset+length;i++)sum.add(point.fromBufferAttribute(mesh.geometry.attributes.position,i))
  return mesh.localToWorld(sum.divideScalar(length))
}
function checkArms(car,rightOnWheel=false){
  const {links,base}=car.controls
  car.root.updateMatrixWorld(true)
  for(const [i,arm] of links.entries()){
    const joint=arm.upper.localToWorld(new Vector3(0,.234,0))
    const cuff=arm.fore.localToWorld(new Vector3(0,.244,0))
    const wrist=arm.glove.localToWorld(new Vector3(i?.016:-.016,-.024,.061))
    assert.ok(joint.distanceTo(arm.fore.getWorldPosition(new Vector3()))<1e-6)
    assert.ok(cuff.distanceTo(wrist)<1e-6)
    assert.ok(arm.fore.scale.y>=.99&&arm.fore.scale.y<1.12)
    if(!i||rightOnWheel){
      const radius=arm.glove.getWorldPosition(new Vector3()).distanceTo(base.getWorldPosition(new Vector3()))
      assert.ok(Math.abs(radius-car.spec.radius)<1e-6)
    }
  }
  return links[1].glove.getWorldPosition(new Vector3())
}

test('Chipie has its own cloth, badge, reverse lamp, working cluster and reduced model without a RIVE download',()=>{
  const car=make(),proxy=make('clio',true)
  assert.equal(car.spec.id,'clio')
  assert.equal(car.paint.color.getHex(),0xa3191d)
  assert.equal(car.paint.clearcoat,1)
  assert.equal(surface(car,'Badge_Chipie').material.map.image.type,'image/png')
  assert.ok(surface(car,'Upholstery_Watt').material.normalMap.image.size>0)
  assert.ok(Math.abs(car.headlights.position.z+2.009)<1e-6)
  const lamp=surface(car,'Smoke').material
  car.update({gear:-1,lights:true,cockpit:true},0,634)
  assert.ok(lamp.emissiveIntensity>1)
  const texture=car.screen.material.map
  const textureVersion=texture.version,needle=car.screen.geometry.attributes.position
  const version=needle.version
  car.update({gear:-1,lights:true,cockpit:true,speed:-4},.05,634)
  assert.ok(needle.version>version)
  assert.equal(texture.version,textureVersion)
  car.update({gear:-1,parked:true})
  assert.equal(lamp.emissiveIntensity,0)
  assert.ok(!car.controls.links[1].glove.visible)
  assert.equal(proxy.controls,null)
  assert.equal(proxy.wheels.length,4)
  car.dispose();proxy.dispose()
})

test('right glove follows the actual five-speed cap through each gate and reverse while the left steers',()=>{
  const car=make()
  car.batchFinishes()
  const cap=surface(car,'Dashboard_Print')
  const foreign=make(),other=surface(foreign,'Dashboard_Print')
  const original=centre(other,'selector')
  assert.ok(car.cabin.inside.parts.includes(car.controls.links[1].glove))
  for(const gear of [2,3,4,5,4,3,2,1,-1,1]){
    let before=centre(cap,'selector'),moving=0
    for(let i=0;i<60;i++){
      const input={gear,cockpit:true,steer:.54*Math.sin(i/23),roll:.02,pitch:-.01}
      car.update(input,1/60)
      const hand=checkArms(car,i===59)
      const now=centre(cap,'selector')
      if(i>0&&now.distanceTo(before)>.0001){
        moving++
        // The printed cap is 27 mm above the knob's grasp centre.
        assert.ok(Math.abs(hand.distanceTo(now)-.0269)<.002)
      }
      if(i===13){
        car.update(input,0)
        assert.ok(checkArms(car).distanceTo(hand)<1e-7)
      }
      before=now
    }
    assert.ok(moving>=4)
  }
  assert.deepEqual(centre(other,'selector'),original)
  foreign.dispose();car.dispose()
})

test('short taps and held drifts lift the handle under the glove, then return to the rotating rim',()=>{
  for(const hz of [30,60,120]){
    const car=make(),lever=surface(car,'Liner','parking')
    checkArms(car,true)
    const rest=centre(lever,'parking')
    for(const duration of [.065,1.1]){
      let rise=0
      for(let i=0;i<=hz*2;i++){
        const t=i/hz
        car.update({hand:t<duration?1:0,cockpit:true,steer:.59*Math.sin(t*7)},1/hz)
        const hand=checkArms(car,t===2)
        const handle=centre(lever,'parking')
        rise=Math.max(rise,handle.y-rest.y)
        if(handle.y>rest.y+.003)assert.ok(hand.distanceTo(handle)<.004)
      }
      assert.ok(rise>.047)
      assert.ok(rest.distanceTo(centre(lever,'parking'))<1e-6)
    }
    car.dispose()
  }
})

test('travel and parking interrupt a reach without leaving a hand or an empty driver draw behind',()=>{
  const car=make(),input={wheels:[],gear:1,hand:0,cockpit:true}
  car.batchFinishes()
  car.update(input,0)
  input.hand=1
  for(let i=0;i<30;i++)car.update(input,1/60)
  assert.ok(checkArms(car).y<.45)
  car.update({...input,wheels:[],hand:0},1/60)
  checkArms(car,true)
  car.update({parked:true},1/60)
  assert.equal(car.cabin.inside.mesh.visible,false)
  car.update(input,0)
  assert.equal(car.cabin.inside.mesh.visible,true)
  checkArms(car,true)
  car.dispose()
})

test('a late downshift holds the clutch through the visible throw, even after the torque cut',()=>{
  const car=make(),pedals=surface(car,'Cabin_detail','clutch')
  car.update({gear:3})
  const rest=centre(pedals,'clutch')
  for(let i=0;i<60;i++){
    car.update({gear:2,clutch:i<5?1:0,cockpit:true},1/60)
    if(i<=13)assert.ok(centre(pedals,'clutch').distanceTo(rest)>.02)
  }
  assert.ok(centre(pedals,'clutch').distanceTo(rest)<1e-6)
  car.dispose()
})

test('Clio writes colour and depth together before the street, without reprojecting clear-coated panels',()=>{
  const car=make()
  car.batchFinishes()
  const glass=surface(car,'Glass')
  const order=glass.renderOrder,shadow=car.shadow.renderOrder
  const survey=new Group()
  vehicleDepth({player:car.root,survey},car.spec.id)
  const duplicates=[]
  survey.traverse(o=>{if(o.isMesh&&!o.material.colorWrite)duplicates.push(o.name)})
  assert.deepEqual(duplicates,[])
  for(const name of ['Paint','Brake','Registration','Amber']){
    const panel=surface(car,name)
    assert.equal(panel.renderOrder,-1,name)
    assert.ok(panel.material.colorWrite&&panel.material.depthWrite,name)
  }
  assert.equal(surface(car,'Dashboard_Print').renderOrder,-1)
  assert.equal(glass.renderOrder,order)
  assert.equal(car.shadow.renderOrder,shadow)
  car.dispose()
})
