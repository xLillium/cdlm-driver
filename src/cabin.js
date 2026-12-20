import {clamp,smooth} from './math.js'

// Doors and power windows use independent drives. A command in mid-stroke
// reverses from the actual position, including the easing at either stop.
const controls=['ignition','door','passengerDoor','window','passengerWindow','hazards','wipers','lights']
const drives=[
  ['door','doorOpen',.72],['passengerDoor','passengerDoorOpen',.72],
  ['window','windowOpen',1.45],['passengerWindow','passengerWindowOpen',1.45]
]
const modes=['auto','on','off']

function stop(car){
  car.speed=car.v=car.omega=car.throttle=car.brake=car.hand=car.steer=0
  car.park()
  Object.assign(car.prev,{x:car.x,y:car.y,z:car.z,yaw:car.yaw})
}

export class Cabin {
  get open(){return this.game.controls.browsing}
  set open(value){this.game.controls.browsing=value}
  constructor(game){
    this.game=game
    this.motors=drives.map(([id,field,seconds])=>({id,field,seconds}))
    this.reset()
  }
  reset(){
    const {car}=this.game
    this.open=false
    this.index=this.flash=this.cranking=0
    this.restart=car.ignition=true
    car.wipers='auto'
    car.hazards=false
    car.hazardBlink=0
    for(const m of this.motors)car[m.field]=m.position=m.goal=0
  }
  get selected(){return controls[this.index]}
  get ajar(){
    return this.motors[0].goal?'door':this.motors[1].goal?'passengerDoor':null
  }
  get locked(){
    const {car}=this.game
    return !car.ignition||this.cranking>0||car.doorOpen>0||car.passengerDoorOpen>0
  }
  label(id=this.selected){
    const {car}=this.game
    if(id==='ignition')return this.cranking?'Starting engine':car.ignition?'Stop engine':'Start engine'
    if(id==='lights')return car.lights?'Headlights off':'Headlights on'
    if(id==='hazards')return car.hazards?'Hazards off':'Hazards on'
    if(id==='wipers')return 'Wipers · '+car.wipers
    const motor=this.motors.find(m=>m.id===id)
    if(!motor)return ''
    const side=id.startsWith('passenger')?'passenger':'driver'
    if(id.toLowerCase().endsWith('window'))return (motor.goal?'Raise ':'Lower ')+side+' window'
    return (motor.goal?'Close ':'Open ')+side+' door'
  }
  cycle(direction){
    this.index=(this.index+direction+controls.length)%controls.length
  }
  action(id){
    const game=this.game,{car,notify,walk}=game
    if(walk.active||game.promenade.active||game.state!=='play')return
    const motor=this.motors.find(m=>m.id===id)
    const door=id==='door'||id==='passengerDoor'
    if((door||id==='ignition')&&Math.abs(car.speed)>.15){
      notify(door?'Stop to open the door':'Stop to switch off the engine')
      return
    }
    if(motor){
      if(door){
        if(!motor.goal&&!game.boarding.clearDoor(id==='passengerDoor')){
          notify('No room to open the door')
          return
        }
        stop(car)
      }
      motor.goal=1-motor.goal
      return
    }
    if(id==='ignition'){
      if(this.cranking)return
      stop(car)
      this.ignite(!car.ignition)
      notify(car.ignition?'Engine starting':'Engine off')
      return
    }
    if(id==='lights'){
      game.lightSwitch=!car.lights
      notify(game.lightSwitch?'Headlights on':'Headlights off')
      return
    }
    if(id==='hazards'){
      car.hazards=!car.hazards
      this.flash=0
      notify(car.hazards?'Hazards on':'Hazards off')
    }else if(id==='wipers'){
      car.wipers=modes[(modes.indexOf(car.wipers)+1)%modes.length]
      notify(this.label(id))
    }else return
    game.sound?.hit('switch',.65)
  }
  ignite(on){
    const {car}=this.game
    car.ignition=on
    car.rpm=0
    this.cranking=on?.52:0
  }
  board(){
    const {walk,car,boarding,controls,observation}=this.game
    const entering=walk.active
    if(!boarding.start(entering))return
    this.open=false
    this.motors[0].goal=this.motors[0].position=0
    if(!entering){
      // Automatic restart is only for a driver who left the key on.
      this.restart=car.ignition
      this.ignite(false)
    }
    controls.stopRumble()
    observation.offsetX=observation.offsetY=0
  }
  step(dt){
    const {car,boarding}=this.game
    if(car.hazards){
      this.flash=(this.flash+dt)%.74
      car.hazardBlink=1-smooth(.31,.38,this.flash)
    }else car.hazardBlink=0
    for(const m of this.motors){
      if(m.position===m.goal||m.id==='door'&&boarding.active)continue
      m.position=clamp(m.position+(m.goal?dt:-dt)/m.seconds,0,1)
      car[m.field]=smooth(0,1,m.position)
    }
    if(this.cranking){
      this.cranking=Math.max(0,this.cranking-dt)
      const t=.52-this.cranking,idle=car.id==='clio'?810:942
      car.rpm=185*smooth(0,.09,t)+(idle+65)*smooth(.18,.41,t)-250*smooth(.41,.52,t)
    }
  }
}
