import {clamp} from './math.js'
import {stops,focusAt,focusMark} from './photography.js'

const el=id=>document.getElementById(id)
const signed=(value,digits=1)=>(value>0?'+':'')+value.toFixed(digits)
const dials=[
  ['mm','Focal length',9,180,1,v=>Math.round(v)+' mm'],
  ['stop','Aperture',0,stops.length-1,1,v=>v?'ƒ/'+stops[v]:'Deep'],
  ['focus','Focus',0,120,1,v=>v===0?'Auto':v>=200?'∞':v.toFixed(v<10?2:1)+' m'],
  ['ev','Exposure',-2,2,.1,v=>signed(v)+' EV'],
  ['kelvin','Balance',3000,8500,100,v=>v+' K'],
  ['roll','Roll',-45,45,.5,v=>signed(v)+'°']
]

export class Viewfinder {
  constructor(observation){
    this.observation=observation
    this.game=observation.game
    this.shot=observation.still
    this.range=el('stillRange')
    this.spot=el('spot')
    this.buttons=dials.map(([,label],i)=>{
      const b=document.createElement('button')
      const name=document.createElement('small')
      name.textContent=label
      b.append(name,document.createElement('output'))
      b.onclick=()=>{b.blur();this.select(i)}
      b.onwheel=e=>{e.preventDefault();this.select(i);this.nudge(-Math.sign(e.deltaY))}
      el('dials').append(b)
      return b
    })
    this.range.oninput=()=>this.change(+this.range.value)
    this.range.onpointerup=()=>this.range.blur()
    this.range.onkeydown=e=>{
      // The global bindings already move the dial and select neighbours.
      if(e.key.startsWith('Arrow'))e.preventDefault()
    }
    el('dial').onwheel=e=>{e.preventDefault();this.nudge(-Math.sign(e.deltaY))}
    this.request=0
  }
  open(){
    this.request++
    this.spot.classList.remove('show')
    el('stillStreet').textContent=this.game.focus.road?.way.name||'Langeais'
    this.notice('')
    this.select(0)
    this.refresh()
  }
  notice(text){
    clearTimeout(this.timer)
    el('stillNotice').textContent=text
    if(text)this.timer=setTimeout(()=>{el('stillNotice').textContent=''},1750)
  }
  read(){
    const prop=dials[this.index][0]
    return prop==='focus'&&this.shot.focus?focusMark(this.shot.focus):this.shot[prop]
  }
  change(value){
    const [name,,min,max,step]=dials[this.index]
    const v=clamp(Math.round(value/step)*step,min,max)
    if(name==='mm')this.shot.automatic=false
    if(name==='focus'){
      this.request++
      if(v&&!this.shot.stop)this.shot.stop=6
    }
    this.shot[name]=name==='focus'?focusAt(v):+v.toFixed(2)
    this.values()
  }
  nudge(direction){
    // Leave autofocus on the current focus plane, not at the minimum distance.
    if(this.index===2&&this.shot.focus===0&&direction>0){
      this.change(focusMark(this.game.stage.optics.lens.focus.value))
      return
    }
    this.change(this.read()+direction*dials[this.index][4])
  }
  select(i){
    this.index=(i+dials.length)%dials.length
    const [,label,min,max,step]=dials[this.index]
    this.buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===this.index?'true':'false'))
    const {range}=this
    range.setAttribute('aria-label',label)
    range.min=min;range.max=max;range.step=step
    this.values()
  }
  values(){
    for(const [i,[prop,,,,,format]] of dials.entries()){
      const output=this.buttons[i].lastChild
      const value=format(this.shot[prop])
      if(output.value!==value)output.value=value
      if(i===this.index)this.range.setAttribute('aria-valuetext',value)
    }
    this.range.value=this.read()
    this.mm=this.shot.mm
  }
  refresh(){
    const {locked,grid,canRestore}=this.shot
    el('thirds').hidden=!grid
    el('stillGrid').setAttribute('aria-pressed',String(grid))
    const button=el('stillSwap')
    button.disabled=!canRestore
    const label=locked?'Orbit camera':this.game.promenade.active?'Tour view':'Driving view'
    button.querySelector('span').textContent=label
    button.title=label+' (F)'
    button.setAttribute('aria-label','Switch to '+label.toLowerCase())
    this.pad=this.game.controls.gamepad
    const verb=locked?'Pan':'Orbit'
    el('stillHint').textContent=this.pad?'Stick to aim · Triggers to zoom · A to save':
      'Drag to '+verb.toLowerCase()+' · Scroll to zoom · Click to focus'
    el('adjustHint').hidden=this.pad
    this.values()
  }
  afterFrame(){
    if(this.pad!==this.game.controls.gamepad)this.refresh()
    if(this.mm!==this.shot.mm)this.values()
  }
  async pick(x,y){
    if(document.body.classList.contains('cleanPhoto')){
      document.body.classList.remove('cleanPhoto')
      return
    }
    const token=++this.request
    const {stage}=this.game
    const rect=stage.canvas.getBoundingClientRect()
    try{
      const z=await stage.optics.lens.measure(stage.renderer,(x-rect.left)/rect.width,(y-rect.top)/rect.height)
      if(token!==this.request||this.game.state!=='photo')return
      if(!z){this.notice('Focus unavailable');return}
      this.shot.focus=z
      if(!this.shot.stop)this.shot.stop=7
      this.select(2)
      const {spot}=this
      spot.style.left=x+'px';spot.style.top=y+'px'
      spot.classList.remove('show')
      void spot.offsetWidth
      spot.classList.add('show')
    }catch{this.notice('Use the focus dial')}
  }
  action(k){
    const {shot}=this
    if(k==='hud')document.body.classList.toggle('cleanPhoto')
    if(k==='save'||k==='accept')this.observation.save()
    if(k==='reset'){this.request++;shot.reset(false);this.select(0);this.refresh()}
    if(k==='walk'){this.request++;shot.switchView();this.refresh()}
    if(k==='camera'){shot.grid=!shot.grid;this.refresh()}
    if(k==='fovMinus'||k==='fovPlus')shot.zoom(k==='fovMinus'?-.1:.1,true)
    if(k==='left'||k==='right')this.select(this.index+(k==='left'?-1:1))
    if(k==='down'||k==='up')this.nudge(k==='up'?1:-1)
  }
}
