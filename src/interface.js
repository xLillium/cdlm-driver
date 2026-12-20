import {angle,clamp,smooth,dist} from './math.js'
import {summerTime} from './weather.js'
import {metres} from './navigation.js'
import {Atlas} from './cartography.js'
export const el=id=>document.getElementById(id)
// Keep a single text node even across empty labels. Setting textContent on
// the parent replaces its children, including when the string is unchanged.
function label(id){
  const node=el(id)
  return node.firstChild||node.appendChild(document.createTextNode(''))
}
function write(node,value){
  if(node.data!==value)node.data=value
}
function hide(node,value){
  if(node.hidden!==value)node.hidden=value
}
const keyBindings=[
 ['Accelerate · reverse / brake','W · S  /  ↑ · ↓'],['Steer left · right','A · D  /  ← · →'],
 ['Handbrake · horn','Space · B'],['Look behind','Shift'],['Look around','Drag'],['Cycle cameras','C'],
 ['Park and get out · get in','F'],['Walk · run','WASD · Shift'],['Recover car · return to car','R'],
 ['Use object · sit or stand','Enter · Click'],['Car controls','Tab · ← → · Enter'],['Look at console','Hold I'],
 ['Ignition · doors','U · 1 / 2'],['Windows · hazards · wipers','3 / 4 · 5 · 6'],
 ['Map · GPS display','M · N'],['Toggle HUD · photo mode','H · O'],['Bridge to château · take the wheel','J'],
 ['Headlights · time of day','L · T'],['Evening drive · hold or resume','E'],['Wet weather · mute','G · V'],['Pause · confirm','Esc · Enter']
]
const padBindings=[
 ['Accelerate · brake / reverse','RT · LT'],['Steer · walk','Left stick'],['Look around','Right stick'],
 ['Handbrake · run','A'],['Look behind','B'],['Change camera','Y'],['Get out or in','LB'],
 ['Interact · sit or stand','D-pad up'],['Car controls · browse','D-pad down · ← →'],
 ['Recover · return to car','X'],['Map · pause','View · Menu'],['Choose street','D-pad up / down'],
 ['GPS · start here','A · Y'],['Photo mode','RB'],['Headlights · toggle HUD','L3 · R3'],['Confirm · back','A · B']
]
class Tachometer {
  constructor(clio){
    this.warning=clio?5.5:6.8
    const fg=el('tach')
    this.ctx=fg.getContext('2d')
    const bg=this.bg=document.createElement('canvas')
    bg.width=fg.width;bg.height=fg.height
    const c=bg.getContext('2d')
    const x=295,y=262
    c.translate(x,y)
    const v=c.createRadialGradient(0,0,50,0,0,255)
    v.addColorStop(0,'#000f19ae');v.addColorStop(.7,'#06101763');v.addColorStop(1,'#0c182200')
    c.fillStyle=v;c.fillRect(-x,-y,bg.width,bg.height)
    c.lineCap='butt'
    c.beginPath();c.arc(0,0,226,f(0),f(8));c.lineWidth=7;c.strokeStyle='#f6fbf59a';c.stroke()
    c.beginPath();c.arc(0,0,226,f(clio?5.57:6.86),f(8));c.lineWidth=8;c.strokeStyle='#fe734e';c.stroke()
    c.font='600 25px Bahnschrift,Arial';c.textAlign='center';c.textBaseline='middle'
    for(let i=0;i<=40;i++){
      const n=i/5,theta=f(n),cos=Math.cos(theta),sin=Math.sin(theta),big=i%5===0
      const color=n>this.warning?'#ff8b67':'#fffcf3'
      c.strokeStyle=c.fillStyle=color;c.lineWidth=big?4:2
      const r=big?199:208
      c.beginPath();c.moveTo(cos*218,sin*218);c.lineTo(cos*r,sin*r);c.stroke()
      if(big)c.fillText(String(n),cos*178,sin*178)
    }
    c.beginPath();c.arc(0,-128.5,31,0,Math.PI*2);c.strokeStyle='#fff9eaab';c.lineWidth=3;c.stroke()
    this.speed=label('speed');this.gear=label('gear');this.odometer=label('odo')
  }
  draw(car){
    const c=this.ctx
    const speed=Math.abs(Math.round(car.speed*3.6))
    if(this.lastSpeed!==speed)write(this.speed,String(this.lastSpeed=speed))
    if(this.lastGear!==car.gear){
      this.lastGear=car.gear
      write(this.gear,car.gear<0?'R':String(car.gear))
    }
    const distance=Math.round(car.odometer*.01)
    if(this.lastDistance!==distance){
      this.lastDistance=distance
      write(this.odometer,(distance*.1).toFixed(1)+' km')
    }
    c.clearRect(0,0,this.bg.width,this.bg.height);c.drawImage(this.bg,0,0)
    // Keep the dipped-beam symbol on the dial so it never shifts the
    // odometer or allocates a different compositing layer while driving.
    if(car.lights){
      c.save();c.translate(217,133)
      c.lineCap=c.lineJoin='round';c.lineWidth=3.6;c.strokeStyle='#86ffcc'
      c.beginPath();c.moveTo(0,-11);c.bezierCurveTo(23,-11,23,11,0,11)
      c.quadraticCurveTo(-3,0,0,-11)
      for(let y=-7;y<=7;y+=7){c.moveTo(-8,y);c.lineTo(-19,y+4)}
      c.stroke();c.restore()
    }
    const rev=clamp(car.rpm*.001,.01,8)
    c.save();c.translate(295,262)
    c.beginPath();c.arc(0,0,226,f(0),f(rev));c.lineWidth=9;c.shadowBlur=14
    c.strokeStyle=c.shadowColor=rev>this.warning?'#ff7149':'#80ead9';c.stroke()
    c.rotate(f(rev));c.beginPath();c.moveTo(184,0);c.lineTo(241,-5);c.lineTo(241,5);c.closePath()
    c.fillStyle='#ffcb74';c.fill();c.restore()
  }
}
function f(rpm){return Math.PI*(.848+rpm*.163)}
export class Interface {
  constructor(game){
    this.game=game
    this.tach=new Tachometer(game.car.id==='clio')
    this.toast=el('toast')
    this.message=label('toast')
    this.hint=el('controlsHint')
    this.instruments=el('instruments')
    this.mini=el('mini')
    this.guidance=el('guidance')
    this.turn=el('turn')
    this.turnDistance=label('turnDistance')
    this.turnName=label('turnName')
    this.walkerHint=label('walkerHint')
    this.interactRow=el('interactRow')
    this.carPicker=el('carPicker')
    this.pickerName=label('pickerName')
    this.pickerKey=label('pickerKey')
    this.actionHint=el('actionHint')
    this.actionKey=label('actionKey')
    this.actionLabel=label('actionLabel')
    this.prev=el('prevAction');this.next=el('nextAction')
    this.dot=el('aimDot')
    this.street=label('street')
    this.elevation=label('elevation')
    this.atlas=new Atlas(game.nav,intent=>game.action(intent))
    this.menu=[...el('menu').children]
    this.audio=[...el('mix').children]
    this.audio.forEach((row,index)=>{
      const range=row.querySelector('input')
      // A newly opened panel may appear under a stationary mouse. Keep
      // keyboard and gamepad selection until the pointer actually moves.
      row.addEventListener('pointermove',()=>{if(this.level!==index)this.audioFocus(index)})
      row.addEventListener('pointerdown',()=>this.audioFocus(index))
      if(!range)return
      range.addEventListener('input',()=>{
        game.settings.audio[range.dataset.level]=+range.value
        game.saveSettings()
      })
    })
    this.menu.forEach((b,i)=>b.addEventListener('pointermove',()=>{if(this.selected!==i)this.focus(i)}))
    this.timer=0;this.lastHud=0
    this.refresh()
    for(const button of document.querySelectorAll('[data-do]')){
      button.addEventListener('click',e=>{
        if(e.currentTarget.disabled)return
        e.currentTarget.blur()
        game.action(button.dataset.do,'pointer')
      })
    }
    this.bindings()
  }
  bindings(pad=false){
    const b=el('bindings');b.replaceChildren()
    const inputs=pad?padBindings:keyBindings
    for(const [text,key] of inputs){
      const row=document.createElement('div')
      row.className='binding'
      row.textContent=text
      const label=document.createElement('b')
      label.textContent=key;row.appendChild(label);b.appendChild(row)
    }
  }
  refresh(){
    const {settings,stage,weather}=this.game
    el('audioSetting').textContent=settings.mute?'Muted':'On'
    el('muteSetting').textContent=settings.mute?'On':'Off'
    el('audioStatus').textContent=this.game.sound?.fault?'Audio unavailable · '+this.game.sound.fault:'Use ← and → to adjust levels'
    for(const input of el('mix').querySelectorAll('input')){
      const value=settings.audio[input.dataset.level]
      input.value=value
      input.style.setProperty('--level',value+'%')
      input.parentElement.querySelector('output').value=value+'%'
    }
    el('motionSetting').textContent=settings.motion?'Dynamic':'Steady'
    el('carsSetting').textContent=settings.traffic?'On':'Off'
    const {evening}=this.game
    el('eveningSetting').textContent=evening.active?(evening.held?'Held':'On'):'Off'
    el('weatherSetting').textContent=weather.rain>.01?'Rain':weather.overcast>.1?'Clouding over':'Clear'
    el('lightSetting').textContent=Number.isFinite(weather.utc)?summerTime(weather.utc):weather.night?'Night':weather.dusk?'Golden hour':'Day'
    const auto=settings.quality==='high'
    el('qualitySetting').textContent=auto?'High · Auto 120':settings.quality==='native'?'High · Native':
      stage.quality[0].toUpperCase()+stage.quality.slice(1)
    const scale=auto&&stage.optics.fx?this.game.resolution.scale:1
    const width=Math.floor(stage.canvas.width*scale),height=Math.floor(stage.canvas.height*scale)
    el('device').textContent=stage.backend+'   ·   '+width+' × '+height+' scene   ·   120 Hz physics'
  }
  audioFocus(i){
    this.level=(i+this.audio.length)%this.audio.length
    this.audio.forEach((row,index)=>row.classList.toggle('selected',index===this.level))
    this.audio[this.level].scrollIntoView({block:'nearest'})
  }
  audioInput(k){
    if(k==='down'||k==='up'){this.audioFocus(this.level+(k==='down'?1:-1));return}
    const input=this.audio[this.level].querySelector('input')
    if(!input&&['accept','left','right'].includes(k)){this.game.action('mute','menu');return}
    if(k==='accept'){this.game.change('pause');return}
    if(input&&(k==='left'||k==='right')){
      input.value=clamp(+input.value+(k==='left'?-5:5),0,100)
      input.dispatchEvent(new Event('input'))
    }
  }
  focus(i){
    this.selected=(i+this.menu.length)%this.menu.length
    this.menu.forEach((btn,j)=>btn.classList.toggle('selected',j===this.selected))
    this.menu[this.selected].scrollIntoView({block:'nearest'})
  }
  menuInput(k){
    if(k==='down'||k==='up'){this.focus(this.selected+(k==='down'?1:-1));return true}
    if(k==='accept'||k==='right'||k==='left'){
      this.game.action(this.menu[this.selected].dataset.do,'menu')
      return true
    }
    return false
  }
  notify(s){
    this.timer=2.6
    write(this.message,s)
    if(!this.notified){
      this.toast.classList.add('visible')
      this.notified=true
    }
  }
  state(name){
    document.body.dataset.state=name
    if(name==='pause'){this.refresh();this.focus(0)}
    if(name==='audio'){this.refresh();this.audioFocus(0)}
    if(name==='map')this.atlas.open(this.game.focus)
    if(name==='controls')this.bindings(this.game.controls.gamepad)
    if(name!=='play')this.timer=0
    if(name!=='photo')document.body.classList.remove('cleanPhoto')
  }
  // A tour can hand off during an input event, between rendered frames.
  // Change the driving controls at the same instant as the camera mode.
  tour(){
    const {active}=this.game.promenade
    el('tourLabel').textContent=active?'Take the wheel':'Bridge to château'
    document.body.classList.toggle('promenade',active)
    this.drivingHud()
  }
  drivingHud(){
    const show=this.game.settings.hud&&!this.game.promenade.active
    if(show!==this.shown){
      this.shown=show
      document.body.classList.toggle('nohud',!show)
      this.lastHud=1
    }
    return show
  }
  prompt(){
    const {interactions,walk,visits,car,cam,controls,cabin,seating,boarding,playTime}=this.game
    const pad=controls.gamepad,open=cabin.open
    const aiming=walk.active?walk.first&&!seating.active:cam.mode===2
    const center=interactions.target()
    const hit=aiming&&interactions.pointer&&interactions.target(interactions.pointer)
    const target=hit||center
    const door=boarding.nearDoor()&&!visits.active&&!seating.active
    const stopped=!walk.active&&Math.abs(car.speed)<.15
    const picker=open||stopped&&!target&&(playTime>6||pad||!car.ignition||cabin.locked)
    const action=open?cabin.label():target?.label||(door?'Get in':stopped&&!car.ignition?'Start engine':'')
    hide(this.interactRow,boarding.active||!picker&&!action)
    hide(this.carPicker,!picker)
    hide(this.actionHint,!action)
    hide(this.prev,!open);hide(this.next,!open)
    if(open!==this.pickerOpen){
      this.carPicker.setAttribute('aria-expanded',String(open))
      write(this.pickerName,open?'Close':'Car controls')
      this.pickerOpen=open
    }
    if(picker)write(this.pickerKey,pad?'↓':'Tab')
    if(action){
      write(this.actionKey,door&&!target?(pad?'LB':'F'):(pad?'↑':'Enter'))
      write(this.actionLabel,action)
    }
    hide(this.dot,!aiming||open||center?.held||!visits.active&&!pad&&!center)
    if(this.dot.classList.contains('ready')!==!!center)this.dot.classList.toggle('ready',!!center)
    let returnHint=''
    if(walk.active&&!visits.active&&!action&&!seating.active&&!boarding.active){
      const distance=dist(walk,car)
      returnHint=distance<4.4?'Move to the driver’s door':(pad?'X':'R')+'   ·   '+car.car.name+'    '+metres(distance)
    }
    write(this.walkerHint,returnHint)
  }
  draw(dt,state=this.game.state){
    const {settings,car,walk,nav,focus,cam,controls,playTime}=this.game
    this.timer=Math.max(0,this.timer-dt)
    if(!this.timer&&this.notified){
      this.toast.classList.remove('visible')
      this.notified=false
    }
    if(state!=='play'||!this.drivingHud())return
    this.lastHud+=dt
    // Let the compositor finish one fade. Retargeting the CSS transition
    // on every animation frame restarts style resolution for a full second.
    const fading=playTime>=6&&playTime<7.5
    const opacity=!walk.active&&!controls.gamepad&&playTime<6&&this.interactRow.hidden?'':'0'
    if(opacity!==this.opacity){
      if(this.hint.classList.contains('dismissed')!==fading)this.hint.classList.toggle('dismissed',fading)
      this.hint.style.opacity=this.opacity=opacity
    }
    hide(this.instruments,walk.active||cam.mode===2)
    const inside=this.game.visits.active
    hide(this.mini,!settings.gps||inside||this.game.boarding.active||this.game.seating.active)
    const showNav=nav.route&&settings.gps&&!walk.active
    hide(this.guidance,!showNav)
    if(playTime<.16||this.lastHud>.039){
      const road=focus.road
      const location=this.game.seating.seat?.riverView!=null?'Guinguette Langeais-Loire':this.game.visits.room?.name
      write(this.street,location||road?.way.name||road?.way.ref||'Langeais')
      const elevation=Math.round(focus.y)
      if(elevation!==this.metres)write(this.elevation,(this.metres=elevation)+' m')
      if(!walk.active)this.tach.draw(car)
      if(!this.mini.hidden)this.atlas.hud(focus,walk.active?walk.heading:cam.yaw??car.yaw,this.lastHud)
      if(showNav){
        const g=nav.guidance
        const href=g?(g.left?'#i-left':'#i-right'):'#i-route'
        if(this.turn.getAttribute('href')!==href)this.turn.setAttribute('href',href)
        write(this.turnDistance,metres(g?g.distance:nav.remaining))
        write(this.turnName,g?.name||nav.goal.name)
      }
      this.prompt()
      this.lastHud=0
    }
  }
}
