import {clamp,smooth} from './math.js'
const actions={
  Enter:'accept',NumpadEnter:'accept',Escape:'pause',KeyP:'pause',KeyC:'camera',
  KeyR:'reset',KeyL:'lights',KeyT:'time',KeyG:'weather',KeyM:'map',KeyH:'hud',
  KeyN:'gps',KeyF:'walk',KeyO:'photo',KeyJ:'promenade',KeyX:'cancel',
  KeyE:'evening',KeyV:'mute',KeyK:'controls',KeyZ:'fovMinus',KeyY:'fovPlus',
  Tab:'cabin',KeyU:'ignition',Digit1:'door',Digit2:'passengerDoor',Digit3:'window',
  Digit4:'passengerWindow',Digit5:'hazards',Digit6:'wipers',
  ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'
}
const padActions={0:'accept',1:'cancel',2:'reset',3:'camera',4:'walk',5:'photo',8:'map',9:'pause',12:'up',13:'down',14:'left',15:'right',10:'lights',11:'hud'}
const buttons=Object.keys(padActions).map(Number)
const axis=v=>Math.sign(v)*Math.max(0,Math.abs(v)-.10)/.9
const value=(pad,i)=>pad?.buttons[i]?.value||0
const silence={duration:0,startDelay:0,strongMagnitude:0,weakMagnitude:0}
const ignore=()=>{}
export class Controls {
  constructor(callback){
    this.action=callback
    this.keys=new Set()
    this.padPressed=[]
    this.touch=new Set()
    this.gamepad=false
    this.enabled=true
    this.input={}
    this.actuator=null
    this.unsupported=false
    this.pulse={duration:58,startDelay:0,strongMagnitude:0,weakMagnitude:0}
    this.rumbling=false;this.cooldown=0
    const handle=e=>{
      if(e.type==='keyup'){this.keys.delete(e.code);return}
      if(e.metaKey||e.ctrlKey||e.altKey||!this.enabled)return
      if(e.target?.tagName==='INPUT')return
      if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space','Tab'].includes(e.code))e.preventDefault()
      this.keys.add(e.code)
      if(actions[e.code]&&(!e.repeat||this.photo&&e.code.startsWith('Arrow')))this.action(actions[e.code],'keyboard')
    }
    window.addEventListener('keydown',handle)
    window.addEventListener('keyup',handle)
    window.addEventListener('blur',()=>this.clear())
    window.addEventListener('pagehide',()=>this.clear())
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear()})
    window.addEventListener('gamepaddisconnected',()=>this.stopRumble())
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
  clear(){this.keys.clear();this.touch.clear();this.input.horn=0;this.stopRumble()}
  stopRumble(){
    if(!this.rumbling)return
    this.rumbling=false;this.cooldown=0
    const a=this.actuator
    try{
      const stopped=a.reset?a.reset():a.playEffect('dual-rumble',silence)
      stopped?.catch(ignore)
    }catch{} // A disconnected device can disappear between polls.
  }
  rumble(d,dt){
    if(!this.actuator?.playEffect||this.unsupported)return
    const moving=smooth(.3,4,Math.abs(d.speed))
    const bite=moving*d.brake*(.28+.17*d.absPulse)
    const strong=clamp(Math.max(d.damagePulse,.82*d.curbImpulse,.69*d.jointImpulse,
      .61*d.shiftImpulse,bite),0,1)
    const weak=clamp(moving*(.29*d.stone+.21*d.grit+.48*d.skid+
      .19*d.throttle*smooth(.62,.97,d.rpm/d.car.red))+.47*d.wheelspin,0,1)
    if(strong<.025&&weak<.025){this.stopRumble();return}
    // Overlap short hardware envelopes at 30 Hz. A new thump can preempt
    // a sustained texture without waiting for the next refresh.
    const pulse=this.pulse
    this.cooldown-=dt
    if(this.cooldown>0&&strong<pulse.strongMagnitude+.11)return
    this.cooldown=1/30-1e-5
    pulse.strongMagnitude=strong;pulse.weakMagnitude=weak
    try{
      this.actuator.playEffect('dual-rumble',pulse)?.catch(ignore)
      this.rumbling=true
    }catch{this.unsupported=true}
  }
  down(key,arrow,touch){
    return this.keys.has(key)||(!this.photo&&!this.browsing&&this.keys.has(arrow))||this.touch.has(touch)?1:0
  }
  poll(){
    const pads=navigator.getGamepads?.()
    let pad=null
    if(pads)for(let i=0;i<pads.length;i++)if(pads[i]?.connected){pad=pads[i];break}
    const actuator=pad?.vibrationActuator??null
    if(this.actuator!==actuator){
      this.stopRumble();this.actuator=actuator
      this.unsupported=!!actuator?.effects&&!actuator.effects.includes('dual-rumble')
    }
    this.gamepad=!!pad
    for(let i=0;i<buttons.length;i++){
      const index=buttons[i],hold=value(pad,index)>.45
      if(hold&&!this.padPressed[index]&&this.enabled)this.action(padActions[index],'pad')
      this.padPressed[index]=hold
    }
    const keyTurn=this.down('KeyA','ArrowLeft','Left')-this.down('KeyD','ArrowRight','Right')
    const stick=axis(pad?.axes[0]??0)
    const input=this.input,shift=this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')
    input.gas=Math.max(this.down('KeyW','ArrowUp','Gas'),value(pad,7))
    input.brake=Math.max(this.down('KeyS','ArrowDown','Brake'),value(pad,6))
    input.hand=Math.max(this.keys.has('Space')||this.touch.has('Hand')?1:0,value(pad,0))
    input.horn=this.keys.has('KeyB')||this.touch.has('Horn')?1:0
    input.steer=clamp(keyTurn-stick,-1,1)
    input.analog=keyTurn===0&&Math.abs(stick)>.01
    input.gamepadSteer=keyTurn===0&&!!pad
    input.lookBack=shift||value(pad,1)>.55
    input.consoleView=this.keys.has('KeyI')
    input.lookX=-axis(pad?.axes[2]||0);input.lookY=axis(pad?.axes[3]||0)
    input.run=shift||value(pad,0)>.4
    input.moveZ=axis(pad?.axes[1]||0)
    return input
  }
}
