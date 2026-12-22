import test from 'node:test'
import assert from 'node:assert/strict'
import {Water} from '../src/rain-glass.js'

// The windscreen water is optimised only by changes which keep every bit.
// These references were taken from the unoptimised simulation over a made-up
// pane and wiper, so no asset can move them. A deliberate change to how the
// rain behaves replaces them; a speed-up must not.
function pane(){
  // Two crossing times per texel, with an unswept margin and a folded band.
  const data=new Float32Array(2*1024*768)
  for(let y=0;y<768;y++)for(let x=0;x<1024;x++){
    const i=2*(x+1024*y),a=y>690||x<60?1:((x*7+y*3)%1024)/2100
    data[i]=a;data[i+1]=a>.5?0:Math.min(.5,a+((x+y)%97)/900)
  }
  return {image:{data}}
}
// Two blades of nine stations each, swinging across the pane.
function wipers(){
  return [-1,1].map(side=>Array.from({length:7},(_,pose)=>Array.from({length:9},(_,i)=>{
    const lean=pose/6,along=.08+i*.055
    // The second blade reaches across the centre line, like the Clio's.
    return {x:side*(.62-along*(1-lean*.6)-lean*.3)-(side>0?.34:0),y:.1+along*lean+i*.004,
      nx:side*.6,ny:.8,radius:.004+i*.0002}
  })))
}
// Run, stall mid-sweep, park and restart, as the wiper crank does.
function crank(opposed){
  return {opposed,phase:0,frequency:0,previousRest:0,swept:0,
    step(tick,dt){
      const stalled=tick%210>=150,parked=tick%210>=185
      this.frequency=stalled?0:.9+.3*(tick%3)
      if(parked)this.phase=0
      else this.phase=(this.phase+dt*this.frequency)%1
      if(tick%210===0)this.previousRest=.4
      // A triangle wave keeps the reference free of library trigonometry.
      this.swept=1-Math.abs(2*this.phase-1)
    }}
}
function run(opposed){
  const water=new Water(pane(),wipers(),crank(opposed))
  const bytes=new DataView(new ArrayBuffer(8))
  let hash=0x811c9dc5,marks=0
  const eat=v=>{
    bytes.setFloat64(0,v)
    hash=Math.imul(hash^bytes.getUint32(0),16777619)>>>0
    hash=Math.imul(hash^bytes.getUint32(4),16777619)>>>0
  }
  const field={clear(){},finish(){},mark(x,y,dx,dy,r,power,alpha,bend=0){
    marks++
    eat(x);eat(y);eat(dx);eat(dy);eat(r);eat(power);eat(alpha);eat(bend)
  }}
  water.start(.9,.6)
  water.deposit(field)
  for(let tick=0;tick<420;tick++){
    const dt=[1/144,1/120,1/60,.031][tick%11%4]
    water.blades.step(tick,dt)
    const rain=tick<250?1:tick<300?0:.45
    water.advance(dt,rain,tick<120?1.2:tick<320?-.8:0,tick>=230&&tick<260)
    water.deposit(field)
    for(const p of water.drops){
      eat(p.delay);eat(p.x);eat(p.y);eat(p.r);eat(p.n)
    }
  }
  for(const p of water.drops){
    for(const v of [p.vx,p.vy,p.lastX,p.lastY,p.path,p.seed,p.age,p.life,p.head,p.bend])eat(v)
    for(const v of p.tail)eat(v)
  }
  for(const lip of water.lips)for(const v of lip)eat(v)
  return {hash,marks,seed:water.seed,shed:water.shed,amount:water.amount,clock:water.clock}
}

test('opposed wipers reproduce the reference water exactly',()=>{
  assert.deepEqual(run(true),{hash:3996582185,marks:3197664,seed:2707212025,shed:87,
    amount:.4423791697633212,clock:.399017616666667})
})

test('parallel wipers reproduce the reference water exactly',()=>{
  assert.deepEqual(run(false),{hash:1132215309,marks:3191947,seed:804679635,shed:88,
    amount:.4423791697633212,clock:.399017616666667})
})
