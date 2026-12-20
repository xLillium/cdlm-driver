import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {vehicleAsset,vehicleFactory} from '../src/vehicles.js'
import {CameraRig} from '../src/camera.js'
import {CockpitActions} from '../src/cockpit-actions.js'

// Keep the real dashboard, shoulder and glove sockets. Only the DOM drawing
// surface and embedded texture decode need stand-ins in Node.
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:()=>()=>draw})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const name of ['rive','rive_cabin','clio','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(name)+'.glb',import.meta.url))
  models[name]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const make=vehicleFactory(models)

function cockpit(id){
  const model=make(id),camera=new PerspectiveCamera(73,16/9,.023,1800)
  const car={id,ignition:true,cockpit:true,wipers:'auto',gear:1}
  const commands=[]
  const cabin={label:id=>id,action:id=>commands.push(id)}
  const game={car,model,stage:{camera},state:'play',promenade:{active:false},cabin}
  const rig=game.cam=new CameraRig(camera,{})
  const pose={x:1488,y:47,z:-2093,yaw:.72}
  model.root.position.set(pose.x,pose.y,pose.z)
  model.root.rotation.y=pose.yaw
  model.batchFinishes()
  model.update(car)
  rig.mode=2
  const controls=new CockpitActions(game)
  for(let i=0;i<120;i++)rig.driving(1/60,pose,car,model,{consoleView:true})
  camera.updateMatrixWorld(true)
  const step=(dt=1/60)=>{
    model.update(car,dt)
    controls.update(dt)
    model.root.updateMatrixWorld(true)
  }
  const pick=world=>{
    const point=world.clone().project(camera)
    return controls.target(point.x,point.y)
  }
  return {game,model,camera,car,controls,commands,pick,step}
}

for(const id of ['clio','rive']){
  test(id+' · console view exposes all six switch faces and the glove touches before actuation',()=>{
    const {model,commands,pick,step,controls}=cockpit(id)
    const {links,base}=model.controls
    const palm=links[1].glove,point=new Vector3()
    assert.deepEqual(controls.panel.targets.map(t=>t.id),
      ['ignition','lights','hazards','wipers','window','passengerWindow'])
    for(const target of controls.panel.targets){
      const location=model.body.localToWorld(target.centre.clone())
      const hit=pick(location)
      assert.equal(hit?.label,target.id)
      hit.use()
      for(let i=0;i<36;i++){
        step()
        if(i<11)assert.equal(commands.length,0)
        if(i===12){
          const vertices=palm.geometry.attributes.position
          let distance=Infinity
          for(let j=0;j<vertices.count;j++){
            point.fromBufferAttribute(vertices,j).applyMatrix4(palm.matrixWorld)
            distance=Math.min(distance,point.distanceTo(location))
          }
          assert.ok(distance<.005,target.id+' hand misses by '+distance)
        }
        for(const [side,arm] of links.entries()){
          const cuff=arm.fore.localToWorld(new Vector3(0,.244,0))
          const grip=arm.glove.localToWorld(new Vector3(side?.016:-.016,-.024,.061))
          assert.ok(cuff.distanceTo(grip)<1e-6)
          assert.ok(arm.fore.scale.y>=.99&&arm.fore.scale.y<1.025)
          if(!side||i===35){
            const radius=arm.glove.getWorldPosition(point).distanceTo(base.getWorldPosition(new Vector3()))
            assert.ok(Math.abs(radius-model.spec.radius)<1e-6)
          }
        }
      }
      assert.deepEqual(commands.splice(0),[target.id])
    }
    model.dispose()
  })

  test(id+' · moving latches follow the doors, photo holds, and leaving cancels pending input',()=>{
    const {game,model,camera,car,controls,commands,pick,step}=cockpit(id)
    const hit=pick(model.body.localToWorld(controls.panel.targets[0].centre.clone()))
    hit.use()
    step(.09)
    const glove=model.controls.links[1].glove
    const start=glove.getWorldPosition(new Vector3())
    game.state='photo'
    step(0)
    assert.ok(glove.getWorldPosition(new Vector3()).distanceTo(start)<1e-6)
    game.state='play'
    car.cockpit=false
    step(.1)
    assert.equal(controls.target(),null)
    assert.deepEqual(commands,[])
    car.cockpit=true
    hit.use()
    step(.12)
    controls.reset()
    step(.2)
    assert.deepEqual(commands,[])
    for(const [door,key] of [[model.driverDoor,'door'],[model.passengerDoor,'passengerDoor']]){
      for(const open of [0,.5,1]){
        car[key+'Open']=open
        step()
        const handle=door.handleWorld(new Vector3(),true)
        camera.lookAt(handle)
        camera.updateMatrixWorld(true)
        assert.equal(controls.target()?.label,key)
        assert.equal(pick(handle)?.label,key)
        const side=key==='door'?-1:1
        const rocker=id==='clio'?new Vector3(side*.646,.511,-.295):new Vector3(side*.571,.651,.129)
        door.leaf.localToWorld(rocker)
        camera.lookAt(rocker)
        camera.updateMatrixWorld(true)
        assert.equal(controls.target()?.label,side<0?'window':'passengerWindow')
      }
    }
    model.dispose()
  })

  test(id+' · key rotation, lit flashers and instruments update at a standstill',()=>{
    const {model,controls,car,step}=cockpit(id)
    const [shell,lamps]=controls.panel.root.children
    const texture=model.screen.material.map
    const key=shell.geometry.attributes.position
    const indicators=lamps.geometry.attributes.color
    step()
    const idle=[key.version,indicators.version,texture.version]
    step()
    assert.deepEqual([key.version,indicators.version,texture.version],idle)
    car.ignition=false
    step()
    assert.ok(key.version>idle[0]&&texture.version>idle[2])
    car.hazards=true
    step()
    const dark=[indicators.version,texture.version]
    car.hazardBlink=1
    step()
    assert.ok(indicators.version>dark[0]&&texture.version>dark[1])
    model.dispose()
  })
}
