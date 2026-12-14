import test from 'node:test'
import assert from 'node:assert/strict'
import {TyrePlumes,maxPuffs,SPRAY,DUST,SMOKE} from '../src/tyre-plumes.js'

function setup(){
  const wheels=[0,1,2,3].map(i=>({contact:{x:i%2?.795:-.795,y:43,z:i>1?1.31:-1.31},gap:0}))
  const driver={speed:20,x:0,z:0,yaw:0,v:0,parked:false,skid:0,
    wheels:wheels.map(()=>({asphalt:true,curb:false}))}
  const pool=new TyrePlumes()
  const points=new Float32Array(maxPuffs*4),props=points.slice()
  const step=(dt,water,traffic=null)=>{
    driver.z-=driver.speed*dt
    for(const w of wheels)w.contact.z-=driver.speed*dt
    pool.step(dt,driver,wheels,water,traffic)
    assert.equal(pool.pack(points,props,2.4,-.92),pool.count)
    assert.ok(pool.count<=maxPuffs)
    return pool.count
  }
  return {wheels,driver,step,pool,points,props}
}

test('tyre spray follows all four contact patches and falls away after a stop',()=>{
  const counts=[]
  for(const fps of [30,60,90,120,144]){
    const {driver,step,pool,points,props}=setup()
    for(let i=0;i<fps;i++)step(1/fps,1)
    counts.push(pool.count)
    assert.ok(pool.count>70)
    let left=0,right=0
    for(let i=0;i<pool.count;i++){
      const k=i*4
      assert.ok(points[k+1]>43&&points[k+1]<44.7)
      assert.ok(points[k+2]>driver.z-1.6&&points[k+2]<driver.z+19)
      if(points[k]<-.76)left++
      if(points[k]>.76)right++
      assert.equal(props[k+2],SPRAY)
      assert.ok(props[k+1]>=0&&props[k+1]<.3)
    }
    assert.ok(left>30&&right>30)
    driver.speed=0
    assert.ok(step(1/fps,1)>0)
    for(let i=0;i<fps;i++)step(1/fps,1)
    assert.equal(pool.count,0)
  }
  assert.ok(Math.max(...counts)-Math.min(...counts)<16)
})

test('no dry haze when rolling, in the air or parked, different material on gravel',()=>{
  const {wheels,driver,step,pool,props}=setup()
  for(let i=0;i<30;i++)assert.equal(step(1/60,0),0)
  driver.skid=1
  for(const w of wheels)w.gap=.13
  for(let i=0;i<10;i++)assert.equal(step(1/60,0),0)
  for(const w of wheels)w.gap=0
  driver.parked=true
  for(let i=0;i<10;i++)assert.equal(step(1/60,1),0)
  driver.parked=false
  for(const type of [SMOKE,DUST,SPRAY]){
    pool.reset()
    for(const w of driver.wheels)w.asphalt=type!==DUST
    for(let i=0;i<40;i++)step(1/60,type===SPRAY?1:0)
    assert.ok(pool.count>40)
    for(let i=0;i<pool.count;i++)assert.equal(props[4*i+2],type)
  }
  pool.reset()
  assert.equal(pool.count,0)
  for(const p of pool.particles)assert.equal(p.life,0)
})

test('bounded traffic wakes do not displace the player pool or survive a new scene',()=>{
  const {wheels,driver,step,pool,points,props}=setup()
  const traffic=Array.from({length:12},(_,i)=>({x:i-6,z:0,y:43,yaw:0,speed:14,active:true}))
  const snapshot=[]
  for(let repeat=0;repeat<2;repeat++){
    for(let i=0;i<120;i++){
      for(const v of traffic)v.z=driver.z-10
      step(1/60,1,traffic)
    }
    assert.ok(pool.count>150&&pool.count<=maxPuffs)
    assert.ok(points.every(Number.isFinite)&&props.every(Number.isFinite))
    const recent=points.slice(0,4*pool.count)
    assert.equal(step(0,1),pool.count)
    assert.deepEqual(recent,points.slice(0,4*pool.count))
    snapshot.push(recent)
    pool.reset()
    driver.z=0
    for(const [i,w] of wheels.entries())w.contact.z=i>1?1.31:-1.31
  }
  assert.deepEqual(snapshot[0],snapshot[1])
})
