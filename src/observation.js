import {MIRROR} from './frame-budget.js'
import {CAPTURE_LAYER} from './survey.js'
import {RearVisibility} from './rear-visibility.js'
import * as T from 'three/webgpu'
import {clamp,damp} from './math.js'
import {StillCamera} from './still-camera.js'
import {Viewfinder} from './viewfinder.js'
export class Observation {
  constructor(game){
    this.game=game
    this.mirrorCam=new T.PerspectiveCamera(32,3.38,.22,480)
    this.mirrorCam.layers.enable(CAPTURE_LAYER)
    game.stage.rearEye=this.mirrorCam
    this.mirror=new T.RenderTarget(536,158,{type:T.HalfFloatType})
    this.mirror.texture.name='RIVE panoramic mirrors'
    this.mirrorClock=1
    if(game.stage.reflections.rear)this.rearVisibility=new RearVisibility(game.stage)
    this.hidden=[];this.proxies=[]
    this.omit=game.stage.batches.filter(b=>['hero','street','edge','moulding'].includes(b.layer)).map(b=>b.obj)
    this.on=false
    this.offsetX=0;this.offsetY=0;this.last=0
    this.still=new StillCamera(game)
    this.viewfinder=new Viewfinder(this)
    const canvas=game.stage.canvas
    const pointers=new Map()
    const release=e=>{
      const p=pointers.get(e.pointerId)
      pointers.delete(e.pointerId)
      this.last=.5
      if(p?.tap&&game.state==='photo'&&e.type==='pointerup'){
        this.viewfinder.pick(e.clientX,e.clientY)
      }
      if(p?.use&&game.state==='play'&&e.type==='pointerup')game.interactions.aim(e,true)
    }
    const clear=()=>{pointers.clear();this.last=.5}
    canvas.addEventListener('contextmenu',e=>{if(game.state==='photo')e.preventDefault()})
    canvas.addEventListener('pointerdown',e=>{
      if(!['play','photo'].includes(game.state))return
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:0,tap:e.button===0&&game.state==='photo',use:e.button===0&&game.state==='play'})
      if(pointers.size>1)for(const p of pointers.values())p.tap=p.use=false
    })
    canvas.addEventListener('pointermove',e=>{
      const p=pointers.get(e.pointerId)
      if(!p){
        if(game.state==='play')game.interactions.aim(e)
        return
      }
      const dx=e.clientX-p.x,dy=e.clientY-p.y
      p.moved+=Math.abs(dx)+Math.abs(dy)
      if(p.moved>5)p.tap=p.use=false
      if(game.state==='photo'){
        if(pointers.size>1){
          const q=[...pointers.values()].find(other=>other!==p)
          const gap=Math.max(8,Math.hypot(p.x-q.x,p.y-q.y))
          const next=Math.max(8,Math.hypot(e.clientX-q.x,e.clientY-q.y))
          this.still.zoom(Math.log(gap/next))
          this.still.pan(-dx/innerWidth,-dy/innerHeight)
        }else if(e.shiftKey||e.buttons&2)this.still.pan(-2*dx/innerWidth,-2*dy/innerHeight)
        else if(!p.tap)this.still.drag(dx,dy)
      }else if(game.state==='play'){
        game.interactions.pointer=null
        if(game.boarding.active)return
        if(game.walk.active)game.walk.look(dx,dy)
        else{
          this.offsetX=clamp(this.offsetX-dx*.0032,-1.47,1.47)
          this.offsetY=clamp(this.offsetY+dy*.004,-1,1)
        }
      }
      p.x=e.clientX;p.y=e.clientY
    })
    canvas.addEventListener('pointerleave',()=>{if(game.interactions)game.interactions.pointer=null})
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release)
    window.addEventListener('blur',clear)
    document.addEventListener('visibilitychange',clear)
    canvas.addEventListener('wheel',e=>{
      if(game.state!=='photo')return
      e.preventDefault()
      this.still.zoom(e.deltaY*.0011,e.shiftKey)
    },{passive:false})
    this.dragging=()=>pointers.size>0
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
    this.still.open()
    this.viewfinder.open()
  }
  photo(dt,input){
    this.still.update(dt,input)
    this.viewfinder.afterFrame()
  }
  mirrors(dt){
    const {stage,car,model,walk,cam,state}=this.game
    const visible=(state==='play'||state==='photo'&&this.still.locked)&&!walk.active&&cam.mode===2
    if(stage.screenReflection)stage.screenReflection.visible=visible&&stage.quality!=='performance'
    if(visible!==this.on){
      model.setMirrorTexture(visible?this.mirror.texture:null)
      this.on=visible;this.mirrorClock=1
    }
    if(!visible)return
    this.mirrorClock+=dt
    if(!stage.budget.cut&&this.mirrorClock<(stage.quality==='performance'?.092:.046))return
    if(!stage.budget.claim(MIRROR))return
    this.mirrorClock=0
    const rear=this.mirrorCam,renderer=stage.renderer
    // Only the rig's origin is needed to place the rear camera. The
    // render below will walk the whole scene, including the hidden rig.
    if(stage.backend==='WebGPU')model.root.updateWorldMatrix(true,false)
    else model.root.updateMatrixWorld(true)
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
      this.rearVisibility?.begin(rear)
      renderer.render(stage.scene,rear)
      stage.mirrorFrame=stage.frame
    }finally{
      this.rearVisibility?.end()
      renderer.setRenderTarget(old);model.root.visible=visibleBody;shadow.autoUpdate=original
      near.value=prior
      for(const m of hidden)m.visible=true
      for(const m of proxies)m.visible=false
      proxies.length=hidden.length=0
    }
  }
  save(){
    const {stage}=this.game
    // Refresh immediately when Save follows a dial adjustment in the
    // same input event. The canvas never includes the HTML guides.
    this.game.render(0,{lookX:0,lookY:0})
    stage.canvas.toBlob(blob=>{
      if(!blob){this.viewfinder.notice('Could not save photo');return}
      const url=URL.createObjectURL(blob)
      const a=document.createElement('a')
      a.href=url;a.download='Langeais-'+new Date().toISOString().replaceAll(':','-').split('.')[0]+'.png'
      a.click();setTimeout(()=>URL.revokeObjectURL(url),4000)
      this.viewfinder.notice('Photo saved')
    },'image/png')
  }
}
