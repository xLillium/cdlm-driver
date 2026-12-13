import * as T from 'three/webgpu'
import {Stage} from '../src/stage.js'
import {RoadNetwork} from '../src/network.js'
import {Driver,STEP} from '../src/driving.js'
import {CameraRig} from '../src/camera.js'
import {compressed} from '../src/assets.js'
import {loadVehicles} from '../src/vehicles.js'
import {Controls} from '../src/input.js'
import {Exploration} from '../src/navigation.js'
const options=new URLSearchParams(location.search)
async function init(){
  const start=performance.now()
  const stage=new Stage(document.querySelector('canvas'),{webgl:options.has('webgl'),quality:options.get('quality')||'high'})
  const [map,ground,_,factory]=await Promise.all([compressed('world.json',true),compressed('ground.bin'),stage.init(),loadVehicles()])
  const net=new RoadNetwork(map,ground)
  const d=new Driver(net)
  let tour=net.getIntro(true)
  const nav=new Exploration(net,d)
  if(options.has('from')){
    nav.travel(nav.places.find(p=>p.id===options.get('from')))
    tour=net.routeTo(d,nav.places.find(p=>p.id===options.get('to')))
  }
  const cam=new CameraRig(stage.camera,net)
  await stage.world(net)
  const model=factory(options.get('car')||'rive')
  const {root}=model
  stage.scene.add(root)
  let shot='chase',weather={rain:0,night:false},preview=false
  const ctrl=new Controls(name=>{
    if(name==='reset')d.reset()
    if(name==='camera')cam.next()
    if(name==='accept')preview=!preview
  })
  let last=0,acc=0,frame=0
  const render=t=>{
    const dt=Math.max(.001,Math.min(.066,(t-last)*.001));last=t
    const input=ctrl.poll()
    if(!preview){
      acc+=dt
      while(acc>=STEP){d.step(input,weather.rain);acc-=STEP}
    }
    const p=d.interpolate(acc/STEP)
    root.position.set(p.x,p.y+.006,p.z)
    root.rotation.set(d.roadPitch,d.yaw,d.roadRoll,'YXZ')
    d.cockpit=cam.mode===2
    model.update(d,dt)
    if(shot==='beauty')cam.beauty(model,0)
    else if(shot==='high'){
      stage.camera.position.set(p.x+73,p.y+27,p.z-37)
      stage.camera.lookAt(p.x,p.y,p.z)
      stage.camera.fov=52;stage.camera.updateProjectionMatrix()
    }else cam.driving(dt,p,d,model,input)
    stage.update(dt,root.position,weather)
    stage.draw();frame++
    window.metrics={x:d.x,z:d.z,speed:d.speed,frame,stats:stage.stats}
  }
  window.sceneQA={stage,d,tour,cam,model,position:(s,mode='chase')=>{
    preview=true;shot=mode;d.place(tour.at(+s));cam.reset();cam.mode=mode==='hood'?1:mode==='inside'?2:0
    render(performance.now())
    return window.metrics
  },drive:()=>{preview=false;shot='chase'}}
  window.addEventListener('resize',()=>stage.resize())
  window.sceneQA.position(Number(options.get('s')||0),options.get('mode')||'chase')
  console.log('READY',stage.backend,performance.now()-start)
  await stage.renderer.setAnimationLoop(render)
}
init().catch(e=>{console.error(e.message,e.stack);window.fail=e.message})
