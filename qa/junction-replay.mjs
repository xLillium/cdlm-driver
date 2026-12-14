import {build} from 'esbuild'
import {inspect} from './session.mjs'
import {readFileSync} from 'node:fs'
import {join,basename} from 'node:path'
import assert from 'node:assert/strict'

// Diagnostic for a reported contact on approach to Rue Gambetta. Reset
// the traffic seed, vary its lead by eighths of a second and replay the
// measured frame intervals on the simulation from each production build.
// The guided input planner is bundled once and identical for both builds.
const code=await build({entryPoints:['qa/pilot.mjs'],bundle:true,format:'iife',globalName:'roadTest',write:false})
const samples=process.argv.slice(2).map(dir=>{
  const d=JSON.parse(readFileSync(join(dir,'drive.json'),'utf8'))
  assert.equal(d.config.from,1360)
  assert.equal(d.config.pace,.85)
  assert.equal(d.config.events,'6/weather,14/time')
  return {name:basename(dir),times:d.records.slice(0,1700).map(r=>r[0])}
})
assert.ok(samples.length)
await inspect('junction',async({page,log})=>{
  await page.addScriptTag({content:code.outputFiles[0].text})
  log.results=await page.evaluate(samples=>{
    const g=window.langeais,{tour,net}=g
    g.hold=true
    const results=[]
    for(const {times,name} of samples)for(const lead of [0,15,30]){
      const car=new g.car.constructor(net)
      const traffic=new g.traffic.constructor(net)
      for(let j=0;j<lead;j++)traffic.step(car)
      car.place(tour.at(1360))
      traffic.makeSpace(car);traffic.frame=0;traffic.step(car)
      const input=roadTest.pilot(tour,car,.85,1360)
      let acc=0,t=0,tick=0,wet=0,rain=0,cmd,contact
      for(const q of traffic.cars){
        const hit=q.hit
        q.hit=function(speed){
          contact??={id:q.id,metres:cmd.s,seconds:tick/120,closing:speed,heading:q.yaw-car.yaw}
          hit.call(q,speed)
        }
      }
      for(const interval of times){
        const dt=interval/1000
        acc+=dt;t+=dt
        cmd=input(wet,traffic.near)
        while(acc>=1/120){
          traffic.step(car,wet)
          car.step(cmd,wet,traffic.near)
          acc-=1/120
          tick++
        }
        if(t>=6){
          rain+=(1-rain)*(1-Math.exp(-1.4*dt))
          wet+=(rain-wet)*(1-Math.exp(-1.08*dt))
        }
        if(t>=8)break
      }
      if(t<8)throw Error('Insufficient recorded driving time')
      results.push({name,lead,contact,collisions:car.collisions,distance:cmd.s})
    }
    return results
  },samples)
  for(const lead of [0,15,30]){
    const rows=log.results.filter(r=>r.lead===lead)
    console.log(lead,'ticks of initial traffic',rows.map(r=>[r.collisions,r.contact?.id,r.contact?.metres.toFixed(2)]))
  }
})
