import {Cabin} from './cabin.js'
import {CockpitActions} from './cockpit-actions.js'
import {Boarding} from './boarding.js'
import {Seating} from './seating.js'
import {Visits} from './visits.js'

// Keep one owner of the walker, its pose and the camera on each tick.
// The parked vehicle remains in the traffic simulation throughout.
export class Interactions {
  constructor(game){
    this.game=game
    game.cabin=new Cabin(game)
    game.boarding=new Boarding(game)
    game.seating=new Seating(game)
    game.visits=new Visits(game)
    game.cockpit=new CockpitActions(game)
    this.pointer=null
  }
  reset(){
    const {boarding,seating,visits,walk,cabin,observation}=this.game
    this.pointer=null
    visits.reset()
    seating.reset()
    boarding.reset()
    walk.enter(true)
    cabin.reset()
    this.game.cockpit.reset()
    this.game.sound?.reset()
    observation.offsetX=observation.offsetY=0
  }
  // Pointer and centre-ray use the same query. Never use a stale cached
  // target after a drag, a camera change, or a step back from an object.
  target(p){
    const {state,walk,visits,seating,boarding,cabin,cam,cockpit,promenade}=this.game
    if(state!=='play'||promenade.active||boarding.active||cabin.open)return null
    if(visits.active)return p?visits.target(p.x,p.y):visits.target()
    if(walk.active){
      if(p)return walk.first&&!seating.active?(visits.target(p.x,p.y)||seating.target(p.x,p.y)):null
      return seating.active?seating.target():visits.target()||seating.target()
    }
    if(cam.mode===2){
      const hit=p?cockpit.target(p.x,p.y):cockpit.target()
      if(hit||p)return hit
    }
    if(!p){
      const ajar=cabin.ajar
      if(ajar)return {label:cabin.label(ajar),use:()=>cabin.action(ajar)}
    }
    return null
  }
  aim(e,click=false){
    const g=this.game
    if(g.walk.active?(!g.walk.first||g.seating.active):g.cam.mode!==2)return
    const box=g.stage.canvas.getBoundingClientRect()
    const p={x:2*(e.clientX-box.left)/box.width-1,y:1-2*(e.clientY-box.top)/box.height}
    this.pointer=p
    if(click)this.target(p)?.use()
  }
  action(k,source){
    const g=this.game,{walk,cabin,boarding,seating,visits,car}=g
    const pad=source==='pad'
    if(k==='reset'){
      const onFoot=walk.active
      this.reset()
      if(!onFoot)car.reset()
      return true
    }
    if(boarding.active)return true
    if(k==='camera'){
      this.pointer=null
      return visits.active
    }
    if(k==='walk'){
      if(seating.active)seating.target()?.use()
      else if(!visits.active)cabin.board()
      else g.notify('Leave through the entrance first')
      return true
    }
    if(!walk.active){
      if(k==='cabin'||pad&&k==='down'){
        cabin.open=!cabin.open
        this.pointer=null
        return true
      }
      if(cabin.open){
        if(k==='cancel'){cabin.open=false;return true}
        if(k==='left'||k==='right'){cabin.cycle(k==='left'?-1:1);return true}
        if(k==='accept'||k==='interact'||pad&&k==='up'){cabin.action(cabin.selected);return true}
      }
      if(['ignition','door','passengerDoor','window','passengerWindow','hazards','wipers','lights'].includes(k)){
        cabin.action(k)
        return true
      }
    }
    if(k==='interact'||!pad&&k==='accept'||pad&&k==='up'){
      const target=!pad&&this.pointer?this.target(this.pointer):null
      const item=target||this.target()
      if(item)item.use()
      else if(!walk.active&&!car.ignition)cabin.action('ignition')
      else if(walk.active&&!seating.active&&!visits.active&&boarding.nearDoor())cabin.board()
      return true
    }
    return false
  }
  step(dt,input){
    const {car,walk,cabin,boarding,seating,visits,traffic}=this.game
    cabin.step(dt)
    // Only ordinary walking is drawn between steps. Transfers, seats and
    // rooms keep the pose of their own latest tick.
    if(boarding.active||visits.active||seating.active)walk.was.live=false
    if(boarding.active){
      boarding.step(dt)
      if(!boarding.active&&!walk.active)cabin.ignite(cabin.restart)
    }else if(visits.active)visits.step(dt,input)
    else if(seating.active)seating.step(dt,input)
    else if(walk.active)walk.step(input,traffic.near)
    else if(!cabin.locked)return false
    // The car sits this tick out. Draw its body as it is, not between two
    // states which it has stopped updating.
    if(car?.prev)car.prev.live=false
    return true
  }
  draw(dt,moveCamera,fraction){
    const {boarding,seating,walk}=this.game
    if(boarding.active)boarding.draw(dt,moveCamera)
    else if(seating.active)seating.draw(dt,moveCamera)
    else walk.draw(dt,moveCamera,fraction)
  }
}
