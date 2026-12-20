import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
import {STEP} from '../src/driving.js'
import {bearing} from '../src/math.js'
import {doorways,Visits} from '../src/visits.js'

const idle={gas:0,brake:0,moveZ:0,steer:0,analog:false,lookX:0,lookY:0}
function fixture(){
  const sounds=[],animations=[]
  const renderer={toneMappingExposure:1.04,info:{reset(){}},render(scene,camera){
    this.scene=scene
    assert.ok(scene.isScene&&camera.isPerspectiveCamera)
    assert.equal(this.toneMappingExposure,1)
  }}
  const canvas={animate(){
    const fade={pause(){this.paused=true},cancel(){this.canceled=true},play(){this.paused=false}}
    animations.push(fade)
    return fade
  }}
  const stage={renderer,canvas,camera:new PerspectiveCamera(71,16/9),hour:.48,rain:.15,daylight:{utc:16.5},
    optics:{taa:{reset(){this.clean=true}}}}
  const walk={active:true,heading:.45,pitch:.1,first:false,stop(){this.speed=0}}
  const game={settings:{motion:true},walk,stage,cam:{reset(){}},playTime:6,
    notify(){},sound:{hit(type){sounds.push(type)}}}
  const v=new Visits(game)
  function run(seconds,input=idle){
    for(let i=0;i<Math.round(seconds/STEP)&&v.active;i++){
      v.step(STEP,input)
      if(v.active&&i%2===0)v.draw(STEP*2)
    }
    if(v.active)v.draw(0)
  }
  function enter(door){
    Object.assign(walk,door)
    const target=v.target()
    assert.ok(target.label.includes(door.name))
    target.use()
    assert.equal(v.room.id,door.id)
    assert.equal(v.target(),null)
    assert.equal(v.game.walk.first,true)
    run(1)
    assert.equal(renderer.scene,v.room.scene)
    assert.equal(renderer.toneMappingExposure,1.04)
    assert.equal(v.camera.aspect,stage.camera.aspect)
  }
  return {game,v,enter,run,walk,sounds,animations}
}

test('A visit only starts on foot at street level in front of the correct opening',()=>{
  const {v,walk}=fixture()
  for(const d of doorways){
    Object.assign(walk,d)
    assert.ok(v.target().label.includes(d.name))
    walk.active=false
    assert.equal(v.target(),null)
    walk.active=true
    walk.y+=1.2
    assert.equal(v.target(),null)
    Object.assign(walk,d)
    walk.x-=Math.sin(d.yaw)*1.4
    walk.z-=Math.cos(d.yaw)*1.4
    assert.equal(v.target(),null)
    walk.x+=Math.sin(d.yaw)*4
    walk.z+=Math.cos(d.yaw)*4
    assert.equal(v.target(),null)
  }
})

test('A first-person click must intersect the door panel from the pavement side',()=>{
  const {v,walk,game}=fixture(),eye=game.stage.camera
  for(const d of doorways){
    Object.assign(walk,d,{first:true})
    eye.position.set(d.x,d.y+1.66,d.z)
    eye.rotation.set(-.08,d.yaw,0,'YXZ')
    assert.ok(v.target(0,0)?.label.includes(d.name))
    assert.equal(v.target(.98,0),null)
    eye.rotation.set(0,d.yaw+Math.PI,0,'YXZ')
    assert.equal(v.target(0,0),null)
    walk.x-=Math.sin(d.yaw)*1.48
    walk.z-=Math.cos(d.yaw)*1.48
    eye.position.set(walk.x,d.y+1.66,walk.z)
    assert.equal(v.target(0,0),null)
  }
})

test('Walk up to furniture, stop, turn and exit to the original exterior view in all four rooms',()=>{
  const {v,game,walk,enter,run,sounds}=fixture()
  for(const door of doorways){
    enter(door)
    const start=v.position.z
    run(8,{...idle,gas:1})
    assert.ok(v.position.z<start-.52,door.id)
    assert.ok(walk.speed<.001,'Footfalls stop at contact')
    assert.ok(v.position.z>=.26-v.room.depth/2-1e-6)
    for(const b of v.room.obstacles){
      const gap=Math.hypot(Math.max(0,Math.abs(b.x)-b.w/2),
        Math.max(0,Math.abs(v.position.z-b.z)-b.d/2))
      assert.ok(gap>=.25999,door.id)
    }
    walk.heading=Math.PI
    run(8,{...idle,gas:1})
    assert.ok(v.target()?.label.includes('Leave'),door.id)
    v.target().use()
    run(1)
    assert.ok(!v.active)
    assert.ok(game.stage.optics.taa.clean)
    assert.deepEqual([walk.x,walk.y,walk.z],[door.x,door.y,door.z])
    assert.deepEqual([walk.first,walk.heading,walk.pitch,walk.speed],[false,.45,.1,0])
  }
  assert.equal(sounds.filter(s=>s==='threshold').length,8)
  assert.equal(v.cache.size,2)
})

// Find a connected standing position in front of each prop using a slightly
// larger radius than the walker, so a barely passable corner cannot suffice.
function floor(room,start){
  const todo=[{...start}],seen=new Set()
  for(const p of todo)for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const x=p.x+dx*.17,z=p.z+dz*.17
    const key=Math.round(x/.17)+','+Math.round(z/.17)
    if(seen.has(key))continue
    seen.add(key)
    if(Math.abs(x)>room.width/2-.31||Math.abs(z)>room.depth/2-.31)continue
    if(room.obstacles.some(b=>Math.abs(x-b.x)<b.w/2+.31&&Math.abs(z-b.z)<b.d/2+.31))continue
    todo.push({x,z})
  }
  return todo
}

test('The reachable side of every working object supports both first-person aim and pointer hits',()=>{
  const {v,walk,enter,sounds,run}=fixture()
  for(const door of doorways){
    enter(door)
    const {room}=v
    const points=floor(room,v.position)
    assert.ok(room.objects.length,door.id)
    for(const o of room.objects){
      const label=typeof o.label==='function'?o.label():o.label
      const reachable=points.some(p=>{
        const dx=o.x-p.x,dz=o.z-p.z,d=Math.hypot(dx,dz)
        if(d<.58||d>(o.reach??2.25))return false
        Object.assign(v.position,p)
        walk.heading=bearing(dx,dz)
        walk.pitch=Math.atan2(1.61-o.y,d)
        if(walk.pitch>1.18||walk.pitch<-.82)return false
        v.pose()
        return v.target()?.label===label
      })
      assert.ok(reachable,door.id+' '+label)
      walk.heading+=.24
      v.pose()
      const projected=new Vector3(o.x,o.y,o.z).project(v.camera)
      const pick=v.target(projected.x,projected.y)
      assert.equal(pick?.label,label)
      const before=sounds.length
      pick.use()
      v.draw(STEP)
      assert.equal(sounds.length,before+1)
      if(o.held){
        const other=room.objects.find(p=>p.sound==='glass'&&p!==o)
        const rest=new Vector3(other.x,other.y,other.z)
        assert.ok(other.disabled)
        run(.8)
        walk.heading+=.75
        v.draw(STEP)
        const raised=v.target(0,0)
        assert.equal(raised?.label,'Put the glasses back')
        raised.use()
        assert.ok(other.disabled)
        run(.7)
        assert.ok(!o.held&&!other.disabled)
        assert.ok(rest.equals(other))
      }
    }
    v.reset()
  }
})

test('Changing location mid-threshold cancels the fade, restores view and leaves the clock usable',()=>{
  const {v,walk,run,game,animations}=fixture()
  game.settings.motion=false
  Object.assign(walk,doorways[0])
  v.target().use()
  run(.1)
  const paused=animations[0].currentTime
  v.draw(0)
  assert.equal(animations[0].currentTime,paused)
  v.reset()
  assert.equal(animations[0].canceled,true)
  assert.ok(!walk.first&&!v.active)
  v.target().use()
  run(1)
  assert.equal(v.camera.position.z,v.position.z)
  assert.equal(v.camera.position.y,1.61)
  v.reset()
})
