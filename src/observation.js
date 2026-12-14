import {CAPTURE_LAYER} from './survey.js'
import * as T from 'three/webgpu'
import {angle,clamp,damp,mix} from './math.js'
const V=T.Vector3
const point=new V(),aim=new V()
export class Observation {
  constructor(game){
    this.game=game
    this.mirrorCam=new T.PerspectiveCamera(32,3.38,.22,480)
    this.mirrorCam.layers.enable(CAPTURE_LAYER)
    this.mirror=new T.RenderTarget(536,158,{type:T.HalfFloatType})
    this.mirror.texture.name='RIVE panoramic mirrors'
    this.mirrorClock=1
    this.hidden=[];this.proxies=[]
    this.omit=game.stage.batches.filter(b=>['hero','street','edge','moulding'].includes(b.layer)).map(b=>b.obj)
    this.on=false
    this.offsetX=0;this.offsetY=0;this.last=0;this.fov=43;this.distance=7
    const canvas=game.stage.canvas
    let drag
    canvas.addEventListener('pointerdown',e=>{
      if(!['play','photo'].includes(game.state))return
      canvas.setPointerCapture(e.pointerId)
      drag=e.pointerId
    })
    canvas.addEventListener('pointermove',e=>{
      if(e.pointerId!==drag)return
      const dx=e.movementX,dy=e.movementY
      if(game.state==='photo'){
        this.phi=angle(this.phi-dx*.006)
        this.theta=clamp(this.theta+dy*.004,-.68,1.48)
      }else if(game.walk.active)game.walk.look(dx,dy)
      else{
        this.offsetX=clamp(this.offsetX-dx*.0032,-1.47,1.47)
        this.offsetY=clamp(this.offsetY+dy*.004,-1,1)
      }
    })
    canvas.addEventListener('lostpointercapture',()=>{drag=undefined;this.last=.5})
    canvas.addEventListener('wheel',e=>{
      if(game.state!=='photo')return
      e.preventDefault()
      if(e.shiftKey)this.fov=clamp(this.fov+e.deltaY*.06,21,89)
      else this.distance=clamp(this.distance*Math.exp(e.deltaY*.0011),1.25,56)
    },{passive:false})
    this.dragging=()=>drag!==undefined
  }
  input(input,dt){
    if(!this.dragging()){
      this.last-=dt
      if(this.last<=0){
        this.offsetX=damp(this.offsetX,0,6,dt);this.offsetY=damp(this.offsetY,0,6,dt)
      }
    }
    input.lookX+=this.offsetX;input.lookY+=this.offsetY
  }
  openPhoto(){
    const {focus,walk}=this.game
    this.distance=walk.active?4.7:7.8
    this.theta=walk.active?.12:.082;this.phi=focus.yaw+Math.PI+.63
    this.fov=walk.active?37:39
    this.aimY=walk.active?1.09:.8
    this.frame=0
  }
  photo(dt,input){
    const {stage,focus,cam}=this.game
    this.phi=angle(this.phi+(input.steer+input.lookX)*dt*1.65)
    this.theta=clamp(this.theta+input.lookY*dt*1.3,-.67,1.48)
    this.distance=clamp(this.distance*Math.exp(dt*(input.brake-input.gas)),1.25,56)
    const v=Math.cos(this.theta)*this.distance
    point.set(focus.x+Math.sin(this.phi)*v,focus.y+this.aimY+this.distance*Math.sin(this.theta),focus.z+Math.cos(this.phi)*v)
    aim.set(focus.x,focus.y+this.aimY,focus.z)
    cam.avoid(aim,point)
    stage.camera.position.copy(point);stage.camera.lookAt(aim)
    stage.camera.near=.04;stage.camera.fov=this.fov;stage.camera.updateProjectionMatrix()
  }
  mirrors(dt){
    const {stage,car,model,walk,cam,state}=this.game
    const visible=state==='play'&&!walk.active&&cam.mode===2
    if(visible!==this.on){
      model.setMirrorTexture(visible?this.mirror.texture:null)
      this.on=visible;this.mirrorClock=1
    }
    if(!visible)return
    this.mirrorClock+=dt
    if(this.mirrorClock<(stage.quality==='performance'?.092:.046))return
    this.mirrorClock=0
    const rear=this.mirrorCam,renderer=stage.renderer
    model.root.updateMatrixWorld(true)
    rear.position.set(0,1.15,.82).applyMatrix4(model.root.matrixWorld)
    rear.rotation.set(-car.roadPitch-.012,Math.PI+car.yaw,-car.roadRoll,'YXZ')
    const old=renderer.getRenderTarget()
    const shadow=stage.sun.shadow
    const original=shadow.autoUpdate
    const {hidden,proxies}=this
    const near=stage.woodland.far.near,prior=near.value
    const visibleBody=model.root.visible
    try{
      for(const o of this.omit)if(o.visible){hidden.push(o);o.visible=false}
      // A 158-pixel-high mirror needs the street silhouette, traffic and
      // close façades. Far masonry and trees use the same measured proxies
      // as river captures. Keep the driver's full scene intact.
      for(const o of stage.woodland.parts)if(o.visible){hidden.push(o);o.visible=false}
      near.value=0
      for(const site of stage.landmarks){
        if(!site.high.visible||!site.low||site.box.distanceToPoint(rear.position)<Math.max(28,.15*site.distance))continue
        hidden.push(site.high);site.high.visible=false
        if(!site.low.visible){proxies.push(site.low);site.low.visible=true}
      }
      shadow.autoUpdate=false
      model.root.visible=false
      renderer.setRenderTarget(this.mirror)
      renderer.render(stage.scene,rear)
      stage.mirrorFrame=stage.frame
    }finally{
      renderer.setRenderTarget(old);model.root.visible=visibleBody;shadow.autoUpdate=original
      near.value=prior
      for(const m of hidden)m.visible=true
      for(const m of proxies)m.visible=false
      proxies.length=hidden.length=0
    }
  }
  save(){
    const {stage}=this.game
    stage.draw()
    stage.canvas.toBlob(blob=>{
      if(!blob){this.game.notify('Could not save photo');return}
      const url=URL.createObjectURL(blob)
      const a=document.createElement('a')
      a.href=url;a.download='Langeais-'+new Date().toISOString().replaceAll(':','-').split('.')[0]+'.png'
      a.click();setTimeout(()=>URL.revokeObjectURL(url),4000)
      this.game.notify('Photo saved')
    },'image/png')
  }
}
