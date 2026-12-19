// Rescore the recorded game on a 48 kHz sample clock. Split into four
// stereo stems per take with handles for sound bridges across cuts.
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {DriveSynth} from '../../src/sound/synth.js'
import {spatialSources} from '../../src/sound/acoustics.js'
const odyssey=process.env.CUT==='odyssey'
const {timeline}=await import(odyssey?'./odyssey/timeline.mjs':'./timeline.mjs')

const root=odyssey?'artifacts/tmp/odyssey':'artifacts/tmp/rive-film'
const rate=48000, count=rate/60, lead=15, tail=26
const clip=(x,l=0,h=1)=>Math.min(h,Math.max(l,x))
const select=process.argv.slice(2)
writeFileSync(root+'/cuts.json',JSON.stringify(timeline))
for(const {id,n} of timeline){
  if(select.length&&!select.includes(id))continue
  const path=root+'/master/'+id
  if(!existsSync(path+'/telemetry.json'))throw Error('Missing capture '+path)
  const {rows}=JSON.parse(readFileSync(path+'/telemetry.json','utf8'))
  if(rows.length!==n)throw Error('Incomplete take '+id)
  const out=Array.from({length:3+spatialSources.length},(_,i)=>
    Array.from({length:i<3?2:1},()=>new Float32Array(count)))
  const data=new Float32Array((lead+n+tail)*count*8),synth=new DriveSynth(rate)
  const hit=(kind,power=1,pan=0)=>synth.message({type:'hit',kind,power,pan})
  const pans=new Float32Array(spatialSources.length)
  let gear=rows[0].gear,blade=0
  for(let i=-lead;i<n+tail;i++){
    const f={...rows[clip(i,0,n-1)]},u=clip(i/(n-1))
    const {dist}=f, prev=rows[clip(i-1,0,n-1)]
    if(gear!==f.gear)hit('shift',Math.sign(f.gear-gear))
    gear=f.gear
    const direction=Math.sign(f.blade-prev.blade)
    if(f.cabin&&i>=0&&direction&&direction!==blade)hit('wiper',.95,direction*.26)
    if(direction)blade=direction
    if(id==='halo'||id==='street'||id==='diner'||id==='reignite'){
      const rev=clip((u-(id==='halo'?.26:id==='reignite'?.41:.51))/(id==='halo'?.74:id==='reignite'?.59:.49))
      f.rpm+=rev**1.4*(id==='halo'?3190:2050);f.throttle=clip(rev*2.7)*.98
    }
    if(['flytight','fastpan','swerve','drift','blitz','cityhall','lefur','vortex','slingshot','speed','halls','schoolwide'].includes(id)){
      // Reconstruct relative radial speed, including the receding side
      // of the pass after the car has left the picture.
      const speed=(i>=n?30:(dist-prev.dist)*60)
      f.rpm*=343/(343+clip(speed,-45,45))
      if(i>=n){f.rpm*=1-.005*(i-n);f.throttle*=.5}
    }
    if(id==='arch'||id==='hoodtown')f.hood=1
    if(id==='fire'&&u>.55)f.throttle=0
    if(id==='red'&&i===9)hit('splash',.9,.26)
    if(id==='spray'&&i===3)hit('splash',.82,-.4)
    if(id==='wetroad'&&i===4)hit('splash',1,-.28)
    if(id==='drift'&&i===27)hit('splash',1,.29)
    if(id==='arch'&&i===9)hit('shift',-1)
    if(id==='floor'&&i===6)hit('shift',1)
    if(odyssey){
      if(id==='accelerate'&&i===0)hit('shift',1)
      if(id==='underpass'&&i===83)hit('shift',1)
      if(id==='halls'&&i===88)hit('splash',.93,-.42)
      if(id==='ascend'&&i===7)hit('splash',.71,-.25)
      if(id==='cinemascope'&&i===5)hit('shift',1)
      if(id==='exhaust'&&i===0)hit('shift',1)
      if(id==='push'&&i===9)hit('shift',1)
      if(id==='rush'&&i===7)hit('shift',1)
      if(id==='pull'&&i===8)hit('splash',.9,.26)
      if(id==='run'&&i===14)hit('splash',.93,-.42)
      if(id==='slingshot'&&i===26)hit('splash',1,.29)
      if(id==='wheel'&&i===6)hit('splash',.94,-.4)
      if(id==='runoff'&&i===9)hit('shift',1)
      if(id==='applause'&&i===122)hit('shift',-1)
    }
    const voices=f.voices.concat(f.places)
    synth.message(f)
    synth.render(out)
    const rates=voices.map(({x,z})=>x/Math.hypot(2,x,z))
    for(let j=0;j<count;j++){
      const offset=((i+lead)*count+j)*8
      for(let k=0;k<3;k++){
        data[offset+k*2]=out[k][0][j]
        data[offset+k*2+1]=out[k][1][j]
      }
      for(let k=0;k<voices.length;k++){
        const pan=pans[k]+=(rates[k]-pans[k])*.002
        const sample=out[k+3][0][j]*[1.9,.84,.59,1.05,1.05,.86,1,.76][k]
        data[offset+6]+=sample*Math.sqrt(.5-.46*pan)
        data[offset+7]+=sample*Math.sqrt(.5+.46*pan)
      }
    }
  }
  writeFileSync(path+'/buses.f32',new Uint8Array(data.buffer))
  console.log(id,rows.length)
}
