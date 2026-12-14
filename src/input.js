import {clamp} from './math.js'
const actions={
  Enter:'accept',NumpadEnter:'accept',Escape:'pause',KeyP:'pause',KeyC:'camera',
  KeyR:'reset',KeyL:'lights',KeyT:'time',KeyG:'weather',KeyM:'map',KeyH:'hud',
  KeyN:'gps',KeyF:'walk',KeyO:'photo',KeyJ:'promenade',KeyX:'cancel',
  KeyE:'evening',KeyV:'mute',KeyK:'controls',KeyZ:'fovMinus',KeyY:'fovPlus',
  ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'
}
const padActions={0:'accept',1:'cancel',2:'reset',3:'camera',4:'walk',5:'photo',8:'map',9:'pause',12:'up',13:'down',14:'left',15:'right',10:'lights',11:'hud'}
const axis=v=>Math.sign(v)*Math.max(0,Math.abs(v)-.10)/.9
export class Controls {
  constructor(callback){
    this.action=callback
    this.keys=new Set()
    this.padPressed=[]
    this.touch=new Set()
    this.gamepad=false
    this.enabled=true
    const handle=e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||!this.enabled)return
      if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space','Tab'].includes(e.code))e.preventDefault()
      if(e.type==='keydown'){
        this.keys.add(e.code)
        if(actions[e.code]&&(!e.repeat||this.photo&&e.code.startsWith('Arrow')))this.action(actions[e.code],'keyboard')
      }else this.keys.delete(e.code)
    }
    window.addEventListener('keydown',handle)
    window.addEventListener('keyup',handle)
    window.addEventListener('blur',()=>this.clear())
    window.addEventListener('pointerup',e=>this.touch.delete(e.pointerId))
    for(const button of document.querySelectorAll('[data-hold]')){
      const k=button.dataset.hold
      const up=e=>{this.touch.delete(k);button.classList.remove('held')}
      button.addEventListener('pointerdown',e=>{
        e.preventDefault();button.setPointerCapture(e.pointerId)
        this.touch.add(k);button.classList.add('held')
      })
      for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,up)
    }
  }
  clear(){this.keys.clear();this.touch.clear()}
  poll(){
    const pads=navigator.getGamepads?.()
    const pad=pads&&Array.from(pads).find(p=>p?.connected)
    const v=i=>pad?.buttons[i]?.value||0
    const down=(...keys)=>keys.some(k=>(!this.photo||!k.startsWith('Arrow'))&&(this.keys.has(k)||this.touch.has(k)))?1:0
    this.gamepad=!!pad
    for(const [index,name] of Object.entries(padActions)){
      const hold=v(+index)>.45
      if(hold&&!this.padPressed[index]&&this.enabled)this.action(name,'pad')
      this.padPressed[index]=hold
    }
    const keyTurn=down('KeyA','ArrowLeft','Left')-down('KeyD','ArrowRight','Right')
    const stick=axis(pad?.axes[0]??0)
    return {
      gas:Math.max(down('KeyW','ArrowUp','Gas'),v(7)),brake:Math.max(down('KeyS','ArrowDown','Brake'),v(6)),
      hand:Math.max(down('Space','Hand'),v(0)),steer:clamp(keyTurn-stick,-1,1),
      analog:keyTurn===0&&Math.abs(stick)>.01,gamepadSteer:keyTurn===0&&!!pad,lookBack:!!(down('ShiftLeft','ShiftRight')||v(1)>.55),
      lookX:-axis(pad?.axes[2]||0),lookY:axis(pad?.axes[3]||0),
      run:!!(down('ShiftLeft','ShiftRight')||v(0)>.4),moveZ:axis(pad?.axes[1]||0)
    }
  }
}
